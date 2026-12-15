import {hash,random} from './geo.js'
import {cars} from './car-models.js'

// These same 128 labels are baked into one GPU texture. The save ID,
// never a potentially repeated plate or nickname, identifies a vehicle.
const makePlates=()=>{
  const r=random(91734),letters='ABCDEFGHJKLMNPRSTUWXYZ'
  const letter=()=>letters[r.int(0,letters.length-1)]
  return Array.from({length:128},()=>letter()+letter()+' '+r.int(10,99)+' '+letter()+r.int(1,9)+letter())
}
export const plates=makePlates()
export const registration=v=>plates[hash(v.id)%plates.length]
export const odometer=v=>2000+hash(v.id)%97000+Math.floor((v.metres||0)/1000)
export const carName=v=>v.nick||cars[v.model||0].name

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
    .filter(v=>v.id===g.driving||v.tripTime!=null||v.parked||v.metres>0)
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
