import {Matrix4} from 'three'
import {Form} from '../infected-form.js'
import {heads,portrait} from '../infected-head.js'
import {Tailor,tint} from './tailor.js'
import {garments,detail} from './catalogue.js'
import {cuts,bottoms,torso,skirt,sides,sleeve,sleeveLength,onSide,lower,leg} from './patterns.js'
import {accessories,accessoriesIds,hand,gloves,foot,shoes} from './equipment.js'
import {headgear} from './headgear.js'
import {luggage} from './luggage.js'
import {costumes} from './costumes.js'

const kit={...headgear,...luggage,...costumes,...Object.fromEntries(accessoriesIds.map(id=>[id,accessories]))}
const registry=new Set([...Object.keys(kit),...Object.keys(cuts),...Object.keys(bottoms),...Object.keys(shoes),
  ...Object.keys(gloves),'kilt','tutu','skirt'])
export const hasPattern=id=>registry.has(id)
const layers=['costume','coat','jacket','midlayer','suit','dress','shirt','undershirt']
const bruised=g=>g&&Math.max(g.condition.torn||0,g.condition.burned||0,g.condition.punctured||0,g.condition.deteriorated||0)>.34
const openShoe=g=>!g||['flipFlops','sandals'].includes(g.id)
const part=g=>garments[g.id].slot
const skinTones=[0xc98e6b,0x945a41,0xe2ad8b,0x72402f,0xbd825c,0xe7b799]
const hairTones=[0x38271d,0x1d1a1c,0x5a3829,0xa77e4f,0x8b4831,0x422d24]
const skinAt=({seed,stage})=>stage<0?skinTones[Math.abs(seed)%6]:
  [0xc1987b,0xa69b7d,0x979479,0x828269,0x6c745c,0x645d48][stage]
const portraitCache=new Map()
function face(b,state,covered,skin){
  const model=b.model,key=[model,b.lod,state.stage<0,covered].join('/')
  let head=portraitCache.get(key)
  if(!head){
    head=new Form({bones:[{name:'Head'}],boneInverses:[new Matrix4()]},model,b.lod)
    portrait(head,state.stage<0,covered)
    portraitCache.set(key,head)
  }
  const [x0,y0,z0,xs,ys,zs]=heads[model]
  const grey=state.preset===13||state.seed%29===13
  const hair=grey?0x978e81:hairTones[Math.abs(Math.floor(state.seed/15))%6]
  const pigment=[0,skin,0x965548,hair,state.stage<0?0x30251e:0x89947a,0xe1d9c5,0x462c25,hair,skin,0xeae1c9]
  const offset=b.points.length
  for(let i=0;i<head.points.length;i++){
    const {x,y,z}=head.points[i],id=head.ink[3*i]
    b.add('Head',pigment[id]||skin,(x-x0)/xs,1640+(y-y0)/ys,(z-z0)/zs,head.ink[3*i+1])
    b.normals[offset+i].copy(head.normals[i])
  }
  for(const index of head.triangles)b.triangles.push(index+offset)
}
function build(b,state,single){
  const items=state.items
  const at=(slot,s)=>items.find(g=>part(g)===slot&&(!s||onSide(g,s)))
  const stack=layers.map(slot=>at(slot)).filter(Boolean)
  const costume=at('costume'),full=at('suit'),main=stack.find(g=>g!==costume)
  const bottom=full||at('trousers')||at('shorts')||at('underwear')
  const kilt=at('skirt')||at('dress')
  const skin={color:skinAt(state),condition:state.stage>=2?{blood:.47}:{},fit:1,length:1,sleeve:1}
  const emit=(item,draw,...args)=>{
    if(!item||single&&item.id!==single)return
    b.start(item)
    draw(b,item,...args)
  }
  if(!single){
    b.start(skin)
    const sealed=['hazmatHood','eodHelmet','spaceHelmet','raceHelmet','powerHelmet','greatHelm','scrapHelmet']
    if(!costume&&!sealed.includes(at('helmet')?.id))face(b,state,!!(at('helmet')||at('headwear')||at('faceCovering')?.id==='balaclava'),skin.color)
    b.loft('Spine02',skin.color,[[1378,65,69],[1461,57,59],[1568,55,58,0,15]],12)
    if(!main&&!costume||bruised(main))torso(b,skin,null,true)
    if(!bottom)lower(b,skin,true)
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
    if(!bottom||['shorts','underwear'].includes(part(bottom))||bottom.length<.94||bottom.id==='paddedPants'||bruised(bottom))
      emit(skin,leg,s,true,kilt?.id==='weddingDress'?116:0)
    else if(!sock)emit(skin,leg,s,true,248)
    emit(bottom,leg,s)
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
export function outfitMesh(sk,model,state,{lod=0,skinned=false,blood=true,single}={}){
  const b=new Tailor(sk,model,lod,state.seed,blood)
  if(single){
    const items=state.items.filter(g=>g.id===single)
    if(!items.length)throw Error('Item is not equipped '+single)
    build(b,{...state,items},single)
  }else build(b,state)
  return b.finish(skinned)
}
