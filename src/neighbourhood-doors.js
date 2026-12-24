import {shireDoor} from './shire-doors.js'
import {districtFor} from '../Elsewhere/src/districts.js'
import {hash,scale} from './geo.js'
import {Batch,T} from './mesh.js'
import {doorHeight,doorHandle} from './interaction.js'
import {estateApartment} from './russian-panels.js'
import {estateDoor,estateLeaves,cottageDoor,cottageLeaves,hallDoor,hallLeaves} from './russian-doors.js'
import {perimeterBlock} from './russian-attics.js'
import {timberHome} from './russian-verges.js'
import {russianShopDoor,russianShopLeaf} from './russian-shop-doors.js'
import {courtyardDoor,courtyardLeaf} from './arabian-gates.js'
import {boulevardDoor} from './arabian-lobbies.js'

// Select from the mapped home itself. Preserve specialist doors, leases,
// ventilation grilles and the openings used by working garage shutters.
export function districtLeaf(f,rooms){
  if(f.shireLeaf)return f.shireLeaf
  if(!f.tags||f.metro||f.roller||f.venueLeaf||f.farmLeaf||
    f.shopfront)return
  if(f.store&&f.w===1.83&&!f.entrance){
    const parcel=districtFor(f.tags)
    if(f.tags.building==='commercial'&&parcel?.region==='ar'&&parcel.district==='boulevard')return 'ar/boulevard/'+parcel.form
    const q=parcel||rooms?.find(r=>r.id===f.id)?.district
    if(q?.region==='ru')return russianShopLeaf(f,q)
  }
  if(f.w!==1.42||f.store)return
  const q=districtFor(f.tags)
  if(q?.region==='ar'&&f.entrance!=='modern')return courtyardLeaf(f,q)
  if(f.entrance==='grille'||f.entrance==='louver')return
  if(f.tags.building==='shed'&&f.shedLeaf)return f.shedLeaf
  if(estateApartment(q))return estateLeaves[hash(f.id)%estateLeaves.length]
  if(timberHome(q))return cottageLeaves[hash(f.id)%cottageLeaves.length]
  if(perimeterBlock(q)){
    const leaves=f.tags['building:material']==='wood'?cottageLeaves:f.entrance==='modern'?estateLeaves:hallLeaves
    return leaves[hash(f.id)%leaves.length]
  }
  if(f.entrance==='modern')return
  if(q?.region!=='zh'||q.district!=='lilong')return
  const rural=q.form==='court'||q.form==='homestead'
  if(rural)return hash(f.id)%3?'chestnut':'lacquer'
  return hash(f.id)%6?'ebony':'lacquer'
}

const tones={ebony:0x282726,chestnut:0x562c18,lacquer:0x782d26}
const metal=0x2b2625,oldGold=0xac7f42
// All the relief lives on the swinging mesh in hinge space. The outer
// handle sits on the same side as the survivor's hand. Both faces render
// since the atlas can wind a parcel in either direction.
export function gateLeaf(kind){
  if(kind.startsWith('shire/'))return shireDoor(kind)
  if(kind.startsWith('ru/shop/'))return russianShopDoor(kind)
  if(estateLeaves.includes(kind))return estateDoor(kind)
  if(kind.startsWith('ar/boulevard/'))return boulevardDoor(kind)
  if(kind.startsWith('ar/'))return courtyardDoor(kind)
  if(cottageLeaves.includes(kind))return cottageDoor(kind)
  if(hallLeaves.includes(kind))return hallDoor(kind)
  const m=new Batch(),u=[1,0],w=1.42,c=w/2
  const door={a:[0,0],out:[0,1],u,y:0,w}
  const wood=tones[kind],dark=scale(wood,.671),bronze=scale(oldGold,.574)
  const panel=(x,y,b,h,d,colour,t=T.woodwork)=>m.panel([x,d],u,y,b,h,colour,t,b,h)
  m.box([c,0],0,w,doorHeight,.076,wood,T.woodwork,u,true)
  for(const side of [-1,1]){
    for(const offset of [-1,1]){
      const mid=c+offset*.315
      for(const [y,h] of [[.163,.478],[.742,1.437]]){
        panel(mid,y,.551,h,.041*side,dark)
        panel(mid,y+.035,.484,h-.07,.043*side,wood)
      }
      const ring=c+offset*.142
      const p=[ring,1.434,.068*side]
      m.beam([ring,1.434,.037*side],p,.122,bronze,T.brass,8,.095,true)
      m.beam(p,[ring,1.434,.107*side],.057,oldGold,T.brass,8,.031,true)
      const at=t=>[ring+.096*Math.cos(t),1.349+.096*Math.sin(t),side*(.103-.011*Math.sin(t))]
      for(let k=0;k<10;k++)m.beam(at(k*Math.PI/5),at((k+1)*Math.PI/5),.014,oldGold,T.brass,4)
    }
    panel(c,.012,.026,doorHeight-.021,.045*side,dark)
    panel(c,.064,w-.071,.057,.049*side,metal,T.metal)
    if(kind==='chestnut'||kind==='lacquer'){
      panel(c,1.806,1.096,.313,side*.045,dark)
      m.panel([c,side*.049],u,1.815,1.078,.295,scale(wood,1.53),T.screen,6,1)
    }
    for(const h of [.346,1.842]){
      m.box([.14,side*.048],h,.25,.069,.018,metal,T.metal,u,true)
      for(const x of [.073,.217])m.beam([x,h+.034,.05*side],[x,h+.034,.069*side],.018,bronze,T.brass,5,.013,true)
    }
    const {p:[x,z],y}=doorHandle(door,0,side)
    m.box([x+.049,.051*side],y-.159,.107,.235,.019,bronze,T.brass,u)
    m.beam([x+.066,y,.06*side],[x+.066,y,z],.027,oldGold,T.brass,6)
    m.beam([x+.079,y,z],[x-.08,y,z],.024,oldGold,T.brass,6,.017,true)
  }
  return m.bake()
}
