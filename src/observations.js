import {dist,sub,facing} from './geo.js'
import {species} from './habitats.js'

export const speciesOrder=Object.keys(species)

export function restoreSightings(raw){
  const entries={}
  for(const key of speciesOrder){
    const record=raw?.[key]
    if(!Array.isArray(record?.p)||record.p.length!==2||!record.p.every(n=>Number.isFinite(n)&&Math.abs(n)<1e9)||
      !Number.isSafeInteger(record.day)||record.day<1||!Number.isFinite(record.range))continue
    const {p,day,range,photo,time,where,activity}=record
    entries[key]={p:p.slice(),day,range,photo:photo===true,time:String(time??'').slice(0,5),
      where:String(where??'').slice(0,90),activity:String(activity??'').slice(0,22)}
  }
  return entries
}

export function behaviour(a){
  if(a.action==='fly')return a.kind==='bat'?'Hunting at dusk':'In flight'
  if(a.alert)return 'Startled'
  return {walk:'Wandering',graze:a.kind==='red-fox'?'Sniffing':'Grazing',hop:'Hopping',root:'Rooting',peck:'Pecking'}[a.action]||'At rest'
}

// Test the angular extent of the animal against the centre of the lens.
// Only candidates inside the view cone need a terrain and wall test.
export function inLens(g,p,y,axis,fov,photo=false){
  if(!g.wildlife?.animals.length)return null
  let best=Infinity,seen=null
  const lens=Math.tan(fov*Math.PI/360)
  for(const a of g.wildlife.animals){
    if(a.down)continue
    const q=a.p,h=a.y+species[a.kind].focus*a.size
    const [x,z]=sub(q,p),dy=h-y
    const forward=x*axis[0]+dy*axis[1]+z*axis[2]
    if(forward<.4||forward>142)continue
    const rayError=Math.sqrt(Math.max(0,x*x+z*z+dy*dy-forward*forward))
    const scale=Math.max(.14,a.radius)*1.32
    const coverage=scale/(lens*forward)
    if(coverage<(photo?.058:.036))continue
    const miss=rayError/(forward*lens*(photo?.33:.092)+scale)
    const score=miss+.017/coverage
    if(miss>1||score>=best)continue
    const d=dist(q,p)
    let blocked=false
    for(let i=.68;i<d-.32;i+=1.12){
      const t=i/d,point=[p[0]+x*t,p[1]+z*t]
      if(!g.space.get(point)||g.space.height(point)>y+dy*t){blocked=true;break}
    }
    if(blocked||g.space.cast(p,y,q,h,.012,null,false,true)<.999)continue
    seen={a,label:species[a.kind].label,d:Math.hypot(d,dy),activity:behaviour(a)}
    best=score
  }
  return seen
}

export function throughGlasses(g){
  if(!g.glasses)return null
  const [x,z]=facing(g.camYaw),c=Math.cos(g.pitch)
  const fov=g.aim?.fov??Math.atan(.66/g.glasses)*360/Math.PI
  return inLens(g,g.p,g.y+(g.crouch?1.08:1.594),[x*c,-Math.sin(g.pitch),z*c],fov)
}

export function noteAnimal(g,seen,photo=false,silent=false){
  if(!seen)return false
  const {a,d,label,activity}=seen
  const entries=g.sightings??={},previous=entries[a.kind]
  const where=g.space.road(a.p)
  entries[a.kind]={p:a.p.slice(),day:g.day,time:g.date,range:Math.round(d),activity,
    where:where?.name&&where.d<46?where.name:g.town,photo:photo||!!previous?.photo}
  const first=!previous
  if(first){
    g.log('Spotted a '+label.toLowerCase()+' near '+entries[a.kind].where+'.')
    g.train('forage',6)
    g.mood=Math.min(100,g.mood+7)
    if(Object.keys(entries).length===speciesOrder.length){
      g.log('All ten species recorded in my field guide.')
      g.train('forage',32)
    }
  }
  if(!photo&&!silent){
    const count=Object.keys(entries).length
    g.message((first?'Recorded ':'Updated ')+label+'  ·  Journal / Wildlife  ·  '+count+' of '+speciesOrder.length,3.8)
    g.sound('page')
    g.onSave()
  }
  return true
}

export function animalPin(g,key){
  if(!Object.hasOwn(species,key))return null
  return g.sightings?.[key]?.p?.slice()||null
}
