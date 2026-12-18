import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {actorLimit,sceneFormat,sceneLimit,sceneRadius,wallLimit} from '../src/scene-report.js'
import {tile,tileAt,tileKey} from '../src/geo.js'

const numeric=Number.isFinite
const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(numeric)
const position=v=>vector(v,2)&&v.every(x=>Math.abs(x)<21000000)
const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
const text=v=>typeof v==='string'&&v.length>0&&v.length<=512
const revision=s=>text(s)&&/^(?:development|[a-f0-9]{40,64}(?:-modified)?)$/.test(s)
const count=n=>Number.isSafeInteger(n)&&n>=0
const flag=v=>typeof v==='boolean'
function check(value,field){
  if(!value)throw Error('Invalid scene field '+field)
}
function fields(value,field,keys,optional=''){
  const required=keys.split(' '),allowed=new Set([...required,...(optional?optional.split(' '):[])])
  check(record(value)&&required.every(k=>Object.hasOwn(value,k))&&Object.keys(value).every(k=>allowed.has(k)),field)
}
function list(value,field,limit){
  check(Array.isArray(value)&&value.length<=limit,field)
  return value
}

export function readScene(json){
  if(typeof json!=='string'||Buffer.byteLength(json)>sceneLimit)throw Error('Expected a scene of at most 192 KiB')
  const d=JSON.parse(json)
  fields(d,'report','format generator source atlas seed nonce mode clock time player camera tiles doors probes actors actorCount moving wallCount')
  check(d.format===sceneFormat,'format')
  if(d.generator!==GENERATOR_ID)throw Error('Generator mismatch. Use the matching atlas checkout.')
  check(revision(d.source)&&revision(d.atlas),'revisions')
  check(text(d.seed)&&d.seed.length<=80&&d.seed.trim(),'seed')
  check(count(d.nonce),'nonce')
  check(['explore','survival','horde'].includes(d.mode),'mode')
  check(numeric(d.clock)&&d.clock>=0&&numeric(d.time)&&d.time>=0,'clock')
  const p=d.player,c=d.camera
  fields(p,'player','p y yaw camYaw pitch')
  check(position(p.p)&&[p.y,p.yaw,p.camYaw,p.pitch].every(numeric),'player')
  fields(c,'camera','origin position rotation fov aspect near far zoom')
  check(position(c.origin)&&vector(c.position,3)&&vector(c.rotation,4)&&Math.abs(Math.hypot(...c.rotation)-1)<1e-6,'camera pose')
  check([c.fov,c.aspect,c.near,c.far,c.zoom].every(v=>numeric(v)&&v>0)&&
    c.fov<180&&c.near<c.far&&c.aspect>=.1&&c.aspect<=10,'camera lens')
  const home=tileAt(p.p),seen=new Set()
  for(const address of list(d.tiles,'tiles',9)){
    check(vector(address,2)&&address.every((v,i)=>Number.isInteger(v)&&Math.abs(v-tile(p.p[i]))<=1),'tile address')
    const id=tileKey(...address)
    check(!seen.has(id),'repeated tile')
    seen.add(id)
  }
  check(seen.has(home),'missing player tile')
  for(const door of list(d.doors,'doors',512)){
    fields(door,'door','id open phase')
    check(text(door.id)&&flag(door.open)&&numeric(door.phase)&&door.phase>=0&&door.phase<=1,'door state')
  }
  const local=q=>position(q)&&q.every((v,i)=>Math.abs(v-p.p[i])<=sceneRadius)
  for(const row of list(d.probes,'probes',9)){
    fields(row,'probe','p surface floor wet blocked')
    check(local(row.p)&&numeric(row.surface)&&numeric(row.floor)&&flag(row.wet)&&flag(row.blocked),'probe')
  }
  check(d.probes.some(row=>row.p[0]===p.p[0]&&row.p[1]===p.p[1]),'missing player reading')
  const targets=['memory','rally','search','home'],extra=['memoryY','rallyY','searchUntil','wait','stagger']
  for(const actor of list(d.actors,'actors',actorLimit)){
    fields(actor,'actor','id p y yaw hp speed alert attack sight forced dormant',[...targets,...extra].join(' '))
    check(text(actor.id)&&local(actor.p)&&[actor.y,actor.yaw,actor.hp,actor.speed,actor.alert,actor.attack].every(numeric),'actor state')
    check([actor.sight,actor.forced,actor.dormant].every(flag),'actor flags')
    for(const k of targets)if(Object.hasOwn(actor,k))check(position(actor[k]),'actor '+k)
    for(const k of extra)if(Object.hasOwn(actor,k))check(numeric(actor[k]),'actor '+k)
  }
  for(const w of list(d.moving,'moving',wallLimit)){
    fields(w,'wall','a b y h r')
    const bounded=q=>position(q)&&q.every((v,i)=>Math.abs(v-p.p[i])<192)
    check(bounded(w.a)&&bounded(w.b)&&[w.y,w.h,w.r].every(numeric)&&w.h>0&&w.h<128&&w.r>=0&&w.r<=2,'wall')
  }
  check(count(d.actorCount)&&d.actors.length===Math.min(d.actorCount,actorLimit),'actorCount')
  check(count(d.wallCount)&&d.moving.length===Math.min(d.wallCount,wallLimit),'wallCount')
  return d
}
