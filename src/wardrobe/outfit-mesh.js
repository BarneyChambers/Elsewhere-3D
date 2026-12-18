import {shapeBody} from './morph.js'
import {features,face,neck} from './portrait.js'
import {stageSkirts} from './stagewear.js'
import {costumeProps} from './costume-props.js'
import {Tailor} from './tailor.js'
import {garments,detail} from './catalogue.js'
import {cuts,bottoms,torso,foundation,skirt,sides,sleeve,sleeveLength,onSide,lower,leg} from './patterns.js'
import {accessories,accessoriesIds,hand,gloves,foot,shoes} from './equipment.js'
import {headgear} from './headgear.js'
import {luggage} from './luggage.js'
import {costumes} from './costumes.js'

const kit={...headgear,...luggage,...costumes,...costumeProps,...Object.fromEntries(accessoriesIds.map(id=>[id,accessories]))}
const registry=new Set([...Object.keys(kit),...Object.keys(cuts),...Object.keys(bottoms),...Object.keys(shoes),
  ...Object.keys(gloves),...Object.keys(stageSkirts),'kilt','tutu','skirt'])
export const hasPattern=id=>registry.has(id)
const layers=['costume','coat','jacket','midlayer','suit','dress','shirt','undershirt']
const bruised=g=>g&&Math.max(g.condition.torn||0,g.condition.burned||0,g.condition.punctured||0,g.condition.deteriorated||0)>.34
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
  const skin={color:person.skin,condition:person.loss?{blood:.08+.37*person.loss}:{},fit:1,length:1,sleeve:1}
  const emit=(item,draw,...args)=>{
    if(!item||single&&item.id!==single)return
    b.start(item)
    draw(b,item,...args)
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
        pack:!!at('backpack')||stack.some(g=>g.id==='hoodie')
      })
      b.start(skin)
    }
    neck(b,skin.color)
    if(!main&&!costume||bruised(main)||garments[main?.id]?.openChest){
      torso(b,skin,null,true)
      if(person.female&&(!main||bruised(main)))foundation(b,!main)
    }
    if(!bottom)lower(b,{...skin,color:0x262a35},true)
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
    const inner=stack.at(-1)
    b.start(inner)
    b.loft('Spine02',inner.color,[[1449,76,75],[1472,70,71]],12)
  }
  if(!single&&main&&stack[1]&&!costume&&bruised(main)){
    const inner=stack[1]
    b.start(inner)
    b.loft('Spine02',inner.color,[[1079,147,109],[1306,173,125]],12,.8)
  }
  if(costume?.id!=='dinosaur')emit(bottom,lower)
  if(kilt)emit(kilt,skirt)
  for(const s of sides){
    if(costume?.id==='dinosaur')continue
    let len=0
    for(const g of stack){
      if(g===costume)continue
      const to=sleeveLength(g,s)
      if(to<=len)continue
      emit(g,sleeve,s,false,len)
      len=to
    }
    if(!single&&(len<.99||bruised(main)))emit(skin,sleeve,s,true,bruised(main)?0:len)
    const glove=at('gloves',s),sock=at('socks',s),shoe=at('footwear',s)
    emit(glove||skin,hand,s,!glove)
    if(!bottom||garments[bottom?.id]?.shortLegs||['shorts','underwear'].includes(part(bottom))||bottom.length<.94||bottom.id==='paddedPants'||bruised(bottom))
      emit(skin,leg,s,true,kilt?.id==='weddingDress'?116:0)
    else if(!sock)emit(skin,leg,s,true,248)
    emit(bottom,leg,s)
    if(!bottom&&!single)emit({...skin,id:'briefs',color:0x262a35},leg,s)
    if(sock)emit(sock,leg,s)
    if(openShoe(shoe)||bruised(shoe))emit(sock||skin,foot,s,true)
    emit(shoe,foot,s)
  }
  for(const g of items){
    if(!hasPattern(g.id))throw Error('Missing pattern '+g.id)
    if(b.far&&detail.culled.has(part(g))&&!single)continue
    const draw=kit[g.id]
    if(draw)emit(g,draw)
  }
}

// A complete character uses one indexed draw. Pass single only to inspect
// a standalone pattern in tools, without skin or other worn layers.
export function outfitMesh(sk,model,state,{lod=0,skinned=false,blood=true,single,female=model===1,helmet=null,traits}={}){
  const b=new Tailor(sk,model,lod,state.seed,blood,features(state,female,traits))
  if(single){
    const items=state.items.filter(g=>g.id===single)
    if(!items.length)throw Error('Item is not equipped '+single)
    build(b,{...state,items},single)
  }else build(b,state,null,helmet)
  const geo=b.finish(skinned,true)
  shapeBody(geo,b.anchor,b.person,state.seed)
  return geo
}
