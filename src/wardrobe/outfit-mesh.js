import {BufferAttribute} from 'three'
import {underwearField} from './physique.js'
import {shapeBody} from './morph.js'
import {features,face} from './portrait.js'
import {fitInfectedHead} from './infected-face.js'
import {stageCuts,stageShoes,stageSkirts} from './stagewear.js'
import {costumeProps} from './costume-props.js'
import {Tailor} from './tailor.js'
import {garments,detail} from './catalogue.js'
import {cuts,bottoms,torso,foundation,skirt,sides,sleeve,sleeveLength,onSide,lower,leg,hemAt,cutaway} from './patterns.js'
import {accessories,accessoriesIds,hand,gloves,foot,shoes,plates} from './equipment.js'
import {headgear} from './headgear.js'
import {luggage} from './luggage.js'
import {winterLayers} from './winter-shell.js'
import {costumes} from './costumes.js'

const kit={...headgear,...luggage,...costumes,...costumeProps,...Object.fromEntries(accessoriesIds.map(id=>[id,accessories]))}
const registry=new Set([...Object.keys(kit),...Object.keys(cuts),...Object.keys(bottoms),...Object.keys(shoes),
  ...Object.keys(gloves),...Object.keys(stageSkirts),'kilt','tutu','skirt'])
export const hasPattern=id=>registry.has(id)
const layers=['costume','coat','jacket','midlayer','suit','dress','shirt','undershirt']
const openShoe=g=>!g||['flipFlops','sandals'].includes(g.id)
const part=g=>garments[g.id].slot
function build(b,state,single,helmet){
  // The loaned helmet is visual only. Leave the saved clothing and every
  // layer's condition intact, including when the rider changes bikes.
  const items=helmet?state.items.filter(g=>{
    const slot=part(g)
    return slot!=='headwear'&&(helmet==='open'||!['respirator','faceCovering','eyewear'].includes(slot))
  }):state.items
  const at=(slot,s)=>items.find(g=>part(g)===slot&&(!s||onSide(g,s)))
  const stack=layers.map(slot=>at(slot)).filter(Boolean)
  const costume=at('costume'),full=at('suit'),main=stack.find(g=>g!==costume)
  const bottom=full||at('trousers')||at('shorts')||at('underwear')
  const kilt=at('skirt')||at('dress')
  const person=b.person
  const underwear=!single&&!costume&&person.traits?.[underwearField]===1
  b.bra=underwear&&!main
  b.stringBottom=underwear&&!bottom&&!kilt
  // Dungarees go over a shirt but under outer clothing and armour.
  b.bibExposed=!costume&&(!main||['shirt','undershirt'].includes(part(main)))&&!at('chestArmour')
  b.cropped=main?.length<.9&&['tee','stringer','satinShirt','blouse','tank'].includes(main.id)
  b.tucked=!!bottom&&!b.cropped&&['satinShirt','blouse','uniformShirt','rolledShirt','dressShirt','stringer'].includes(main?.id)
  const armour=at('chestArmour')?.id
  b.underVest=armour==='vest'?main:null
  b.armour=b.hero&&plates[armour]
  b.softVest=b.hero&&armour==='vest'
  b.waistband=b.tucked||b.cropped||!main&&!b.stringBottom||['patrolShorts','denimHotpants','danceTrousers'].includes(bottom?.id)
  const specialist=at('specialist')
  b.toolRig=specialist?.id==='toolRig'
  // The padded wing frame covers the yoke and folds a hood down just
  // like a pack. Small costume tails leave that part of the coat exposed.
  const back=at('backpack')?.id
  b.hasPack=b.hero&&(back==='featherWings'||Object.hasOwn(luggage,back))
  // When the load includes tools or hard armour, keep the extra cloth
  // samples at moving joints and use longer panels on straight runs.
  b.layeredPack=b.hasPack&&!!(specialist||armour&&!b.softVest)
  b.kneePad=b.toolRig&&at('kneeProtection')
  const bareShoulder=person.female&&['satinShirt','blouse'].includes(main?.id)
  const skin={color:person.skin,loss:person.loss,condition:person.loss?{blood:.08+.37*person.loss}:{},fit:1,length:1,sleeve:1}
  const emit=(item,draw,...args)=>{
    if(!item||single&&item.id!==single)return
    b.start(item)
    draw(b,item,...args)
  }
  // Close the outside sleeve onto its own armhole. A torn or
  // missing sleeve retains the complete layer underneath it.
  const setIn=state.stage<0||b.infectedRig&&main?.id!=='fieldJacket'&&main?.id!=='raincoat'
  if(!single&&b.close&&!costume&&setIn&&main&&!bareShoulder&&!stageCuts[main.id]){
    // Leave enough length below the shoulder for the 1297 mm course.
    b.sleeveSides=sides.filter(s=>sleeveLength(main,s)>.27&&!cutaway(b,main,'arm',s))
    b.sleeveTop=main.id
  }
  if(!single){
    b.start(skin)
    const sealed=['dinosaurHead','hazmatHood','eodHelmet','spaceHelmet','raceHelmet','powerHelmet','greatHelm','scrapHelmet']
    if(!costume&&helmet!=='closed'&&!sealed.includes(at('helmet')?.id)){
      // The wound and teeth are modelled separately from cloth stains.
      b.stain=0
      face(b,person,{
        helmet:helmet||at('helmet')?.id,hat:at('headwear')?.id,mask:at('faceCovering')?.id,
        glasses:!!at('eyewear'),respirator:!!at('respirator'),collar:!!at('neckwear'),
        hood:state.stage<0&&cuts[main?.id]?.[2]==='hood',
        pack:!!at('backpack')||stack.some(g=>g.id==='hoodie')
      })
      b.start(skin)
    }
    if(b.close&&costume?.id!=='dinosaur'){
      const bare=s=>bareShoulder||stack.every(g=>g===costume||sleeveLength(g,s)<=0)
      b.armholes=sides.filter(bare)
    }
    const tear=main&&cutaway(b,main,'torso')
    if(!main&&!costume||tear||b.cropped||garments[main?.id]?.openChest){
      const covered=full&&full.id!=='mankini'||tear&&!b.cropped&&!garments[main.id].openChest
      const body=b.base=torso(b,skin,null,true,covered?1141:b.stringBottom?997:b.waistband&&bottom?1002:0)
      if(!b.bra&&person.female&&(!main||tear))foundation(b,body,!main)
    }else{
      const low=b.armholes?.length||main&&['stringer','tank','blouse','satinShirt','dressShirt','rolledShirt'].includes(main.id)
      // A fitted coat has a continuous facing right up to the throat.
      // Keep the lower courses for tears and open armholes.
      const intact=b.sleeveSides?.length===2
      const high=intact&&['rolledShirt','dressShirt'].includes(main.id)
      // The spine bends almost horizontal in a lunge. Use the closed
      // facing in place of a floating neckline and hidden chest rows.
      b.boundNeck=b.infectedRig&&intact&&['tee','graphicTee','thermal','jumper','cardigan',
        'polo','rolledShirt','dressShirt','workShirt','flannel','uniformShirt',
        'hoodie','fleece','skiJacket'].includes(main.id)
      b.openNeck=b.boundNeck&&!stack[1]&&cuts[main.id][2]==='shirt'
      const lined=b.boundNeck||intact&&(main.id==='raincoat'||main.id==='fieldJacket'||b.hero&&winterLayers.has(main.id))
      b.base=torso(b,skin,null,true,lined?1466:high?1384:low?1265:1342)
    }
    if(!bottom&&!b.stringBottom)lower(b,{...skin,color:0x262a35},true)
  }
  if(!costume)emit(main,torso,stack[1]?.color??skin.color)
  // Show the folded hood and the inner neck binding even when a jacket
  // occludes the rest of the sweatshirt. Drop hidden cuffs and panels.
  if(!single&&!costume&&stack.length>1){
    const hood=stack.slice(1).find(g=>g.id==='hoodie')
    if(hood&&cuts[main.id][2]!=='hood'){
      b.start(hood)
      b.loft('Spine02',hood.color,[[1280,101,53,0,-136],[1398,155,97,0,-131],[1486,126,99,0,-71],[1510,103,77,0,-64]],14)
      for(const s of sides)b.tube('Spine02',hood.color,[[s*109,1451,-19],[s*95,1450,57],[s*62,1419,118]],28)
    }
  }

  if(costume?.id!=='dinosaur')emit(bottom,lower)
  if(kilt)emit(kilt,skirt)
  for(const s of sides){
    if(costume?.id==='dinosaur')continue
    const glove=at('gloves',s)
    b.glove=glove&&!single?{hem:860+gloves[glove.id][1]}:null
    let len=0
    for(const g of stack){
      if(g===costume||bareShoulder)continue
      const to=sleeveLength(g,s)
      if(to<=len)continue
      emit(g,sleeve,s,false,len)
      len=to
    }
    const damaged=main&&cutaway(b,main,'arm',s)
    if(!single&&(len<.99||damaged))emit(skin,sleeve,s,true,damaged?0:len)
    const sock=at('socks',s),shoe=at('footwear',s)
    emit(glove||skin,hand,s,!glove)
    const height=shoes[shoe?.id]?.[0]??0
    b.boot=height>=94&&!openShoe(shoe)?height:0
    b.bareAnkle=b.stringBottom&&!sock&&!shoe
    const end=bottom?hemAt(b,bottom):844
    // A narrow cut enters the boot at the collar. A loose cut falls
    // over it. Each foot can have a different shoe, or none at all.
    b.cuff=null
    if(bottom&&end<=height&&height>170&&!stageShoes[shoe.id]){
      const tucked=bottoms[bottom.id]?.[2]<55
      b.cuff={item:bottom,tucked,hem:tucked?height:end}
    }
    // Build only the skin exposed below a hem, above a sock or just
    // behind a torn knee. A full hidden second leg costs more than the
    // outer trousers and is prone to poking through on deep bends.
    if(!single){
      const top=b.stringBottom?997:kilt?.id==='weddingDress'?116:Math.min(903,end+39)
      const low=sock&&sock.id!=='fishnets'?(bottoms[sock.id]?.[0]||0)-32:0
      if(low<top&&(!bottom||end>Math.max(b.boot,hemAt(b,skin,true))))
        emit(skin,leg,s,true,top,Math.max(low,b.boot-8))
      if(bottom&&cutaway(b,bottom,'leg',s)&&end<553&&low<559&&top<597)
        emit(skin,leg,s,true,599,427)
    }
    emit(bottom,leg,s)
    if(!bottom&&!single&&!b.stringBottom)emit({...skin,id:'briefs',color:0x262a35},leg,s)
    if(sock){
      // The upper sock is inside the trouser leg. Clip only the hidden
      // part and keep a little overlap for ankle flexion and torn knees.
      const edge=bottom?end:900
      const knee=bottom&&cutaway(b,bottom,'leg',s)
      const length=bottoms[sock.id]?.[0]||900
      const exposed=!bottom||edge>Math.max(b.boot,hemAt(b,sock))
      // A tear can expose stockings and tall socks at the knee. A
      // shorter sock is still entirely under the trouser and boot.
      const ripped=knee&&length>427
      const top=Math.min(length,Math.max(edge+28,ripped?604:0))
      if(exposed||ripped)emit(sock,leg,s,false,top,exposed?b.boot-8:427)
    }
    if(openShoe(shoe))emit(sock||skin,foot,s,true,shoe?shoes[shoe.id][3]:0)
    // Only shoes with an actual opening expose an underlying foot.
    // A damaged but closed heel has a different arch from a bare foot.
    else if(['clogs','sabatons','platforms'].includes(shoe.id)&&shoe.condition.torn>.7&&
      shoe.zone===(s===1?'leftFoot':'rightFoot'))emit(sock||skin,foot,s,true)
    emit(shoe,foot,s)
  }
  for(const g of items){
    if(!hasPattern(g.id))throw Error('Missing pattern '+g.id)
    if(b.far&&detail.culled.has(part(g))&&!single)continue
    // An ordinary trouser belt is completely covered below a long
    // untucked shirt. Keep utility belts and everything carried on them.
    if(g.id==='belt'&&b.outer?.ys[0]<963&&!b.waistband)continue
    const draw=kit[g.id]
    if(draw)emit(g,draw)
  }
}

// A complete character uses one indexed draw. Pass single only to inspect
// a standalone pattern in tools, without skin or other worn layers.
export function outfitMesh(sk,model,state,{lod=0,skinned=false,blood=true,single,foldedId,female=model===1,helmet=null,traits,build:body,bodySeed,crowd=false,hero=false,performance=false,refinish}={}){
  const b=new Tailor(sk,model,lod,state.seed,blood,features(state,female,traits,body,bodySeed))
  b.crowd=crowd&&!skinned&&!single
  // The live swarm and its full-density wardrobe preview share the
  // same bind points. A survivor inspecting decay keeps their own rig.
  b.infectedRig=!skinned&&!single&&state.stage>=0
  if(b.infectedRig)fitInfectedHead(b)
  b.flexHands=skinned&&b.close&&state.stage<0&&!single
  // Reserve the extra tailoring for the local survivor and studio. The
  // shared street meshes and outfit previews keep their own budgets.
  b.hero=hero&&b.flexHands
  b.performance=performance&&!b.hero&&b.flexHands
  b.refinish=refinish
  if(single){
    b.foldedId=foldedId
    const items=state.items.filter(g=>g.id===single)
    if(!items.length)throw Error('Item is not equipped '+single)
    build(b,{...state,items},single)
  }else build(b,state,null,helmet)
  refinish?.seal(b)
  const geo=b.finish(skinned,true)
  shapeBody(geo,b.anchor,b.person,state.seed)
  // The morph Jacobian needs float normals. Quantise only the completed
  // result to signed normalised shorts (max component error 0.000016).
  // Align to a native four-short format. The fourth component is zero.
  const normal=geo.attributes.normal,n=normal.array,unit=new Int16Array(normal.count*4)
  for(let i=0,k=0;i<n.length;i+=3,k+=4){
    unit[k]=Math.round(n[i]*32767)
    unit[k+1]=Math.round(n[i+1]*32767)
    unit[k+2]=Math.round(n[i+2]*32767)
  }
  geo.setAttribute('normal',new BufferAttribute(unit,4,true))
  return geo
}
