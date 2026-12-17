import {add,dist2,hash,heading,normal,random,rect} from '../geo.js'
import {bodyContact} from '../body-contact.js'
import {buildOrder,orderVehicle} from '../coach/catalogue.js'
import {motorbikes,bicycles} from './catalogue.js'

const errands=['citybike','mixte','commute','roadcycle','mountain','utility','folding','tourcycle','bmx','beach','fixed','gravel']
const town=['scooter','cafe','naked','moped','streetfighter','postie','standard','superbike','delivery','cub','chopper','bobber','electric','maxiscooter','mod','tourer']
const country=['adventure','dualsport','enduro','mx','scrambler','expedition','boxer','trials','dualsport','dispatch']
const solo=motorbikes.filter(t=>!t.flags.includes('side'))

// Each pitch owns a private seed. These are reservations, kept out of the
// car survey and holiday traffic until both have finished placing vehicles.
export function reserveCycle(tile,ref,p,u,basket,trail=false){
  const seed=tile.seed+'/rider/'+ref
  const r=random(hash(seed))
  const pedal=basket||r()<(trail?.31:.377)
  const regular=basket?['citybike','citybike','utility','mixte','commute','folding']:
    pedal?trail?['mountain','gravel','bikepack','trailcycle']:errands:trail?country:town
  const key=r()<.827?r.pick(regular):r.pick(pedal?bicycles:solo).key
  const order=buildOrder(seed,key)
  if(basket&&key!=='cargo'&&key!=='baker')order.spec={cargo:6}
  const v={...orderVehicle(order,'bike/'+order.stamp),p,y:tile.h(p),yaw:heading(u)}
  if(basket)v.basket=ref
  const pitches=tile.cyclePitches??=[]
  pitches.push({v,u})
}

export function parkCycles(tile,out){
  if(!tile.cyclePitches)return
  const cycles=[]
  const clear=(v,u,p)=>{
    if(!tile.owns(p)||cycles.some(b=>dist2(b.p,p)<2.69**2))return false
    if([...tile.vehicles,...tile.wrecks,...out.caravans||[]].some(b=>dist2(b.p,p)<2.29**2))return false
    if(tile.scenery.some(b=>dist2(b.p,p)<1.29**2))return false
    if(tile.solids.some(s=>s.y+s.h>v.y+.086&&s.y<v.y+1.93&&bodyContact(p,u,s,1.44,.526)))return false
    return rect(p,u,2.57,1.02).every(q=>Math.abs(tile.h(q)-v.y)<.38)
  }
  for(const {v,u} of tile.cyclePitches.sort((a,b)=>Number(!!b.v.basket)-Number(!!a.v.basket))){
    const candidates=[v.p]
    if(v.basket)for(const sign of [1,-1]){
      candidates.push(add(v.p,u,sign*1.52),add(v.p,normal(u),sign*.37))
    }
    const p=candidates.find(p=>clear(v,u,p))
    if(p)cycles.push({...v,p,y:tile.h(p)})
    else if(v.basket){
      // Rare obstructed pitches still carry their original searchable loot.
      tile.prop('box',v.p,u,v.y,0x95764c,0,.64)
      tile.loot(v.basket,v.p,v.y+.28,'bag','Bicycle basket')
    }
  }
  if(cycles.length)out.cycles=cycles
}
