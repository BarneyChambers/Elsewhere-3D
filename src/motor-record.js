import {bikeType} from './cycles/catalogue.js'
import {hash,random} from './geo.js'
import {carSpec} from './range.js'

// These same 128 labels are baked into one GPU texture. The save ID,
// never a potentially repeated plate or nickname, identifies a vehicle.
const makePlates=()=>{
  const r=random(91734),letters='ABCDEFGHJKLMNPRSTUWXYZ'
  const letter=()=>letters[r.int(0,letters.length-1)]
  return Array.from({length:128},()=>letter()+letter()+' '+r.int(10,99)+' '+letter()+r.int(1,9)+letter())
}
export const plates=makePlates()
export function plateIndex(v){
  const id=typeof v.source==='string'?v.source:String(v.id??'')
  const at=Math.max(id.lastIndexOf('~EM1-'),id.lastIndexOf('~EB1-'))
  // Match the style and stamp across the studio, garage, save and room.
  // A fleet made from one catalogue seed still gets different plates.
  const end=at<0?-1:id.indexOf('-',at+5)
  return hash(end<0?id:id.slice(at+5,end+17))%plates.length
}
export const registration=v=>plates[plateIndex(v)]
export const odometer=v=>2000+hash(v.id)%97000+Math.floor((v.metres||0)/1000)
export const carName=v=>v.nick||bikeType(v)?.name||carSpec(v).name

export function nameCar(v,label){
  const value=String(label||'').replace(/\s+/g,' ').trim().slice(0,24)
  if(value)v.nick=value
  else delete v.nick
  v.modified=true
}

export function logDrive(g,v){
  v.modified=true
  v.tripTime=g.time
  v.lastTown=g.town
  v.lastRoad=g.space.road(v.p)?.name||''
}
export function drivenCars(g){
  return Object.values(g.vehicles)
    .filter(v=>v.id===g.driving||v.tripTime!=null||v.parked&&!v.generated||v.metres>0)
    .sort((a,b)=>Number(b.id===g.driving)-Number(a.id===g.driving)||
      Number(!!b.favourite)-Number(!!a.favourite)||(b.tripTime||0)-(a.tripTime||0))
}

// A record can point outside the streamed tiles. Checking only cached
// contents prevents a remote visit from opening an unsearched boot.
export function bootRecord(g,v){
  const key='boot/'+v.id
  if(v.sealed||!Object.hasOwn(g.cache,key))return null
  g.checkStorage(key)
  return g.cache[key]
}
