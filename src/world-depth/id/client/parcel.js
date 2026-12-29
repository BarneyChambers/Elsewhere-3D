import {World} from '../../../../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {admitSeed} from '../../../../Elsewhere/src/world-depth/admit.js'
import {rankCandidates,roleRequirements} from '../../../../Elsewhere/src/world-depth/index.js'
import {resolveRole as lookup} from '../../../../Elsewhere/src/world-depth/resolve.js'
import {readResolveRole} from '../../../../Elsewhere/src/world-depth/id/owner/read.js'
import {add,at,centerBox,centroid,dist2,hash,lerp,tileAt} from '../../../geo.js'
import {Land} from '../../../tiles.js'
import {Space} from '../../../space.js'
import {gameFormat} from '../../../saves.js'
import {parcelFitting,parcelOffice,parcelSurvivor} from '../../../parcel-label.js'
import {drawTable} from '../../../stock/drop-table.js'
import {specialties} from '../../../stock/specialties.js'
import {walkingRoute,walkStep} from '../../../walking-route.js'
import {withinReach,reachRadius} from '../../../vicinity.js'

// F445, attainable public interiors. Each parcel belongs to a real wall
// rack. It is distinct from the visible display, the till, and personal
// mail promised by a note. The usual search and transfer own all stock.
const {roles,aliasOf,belongsTo}=roleRequirements()
const interiors=roles.filter(r=>r.startsWith('T035-')&&!aliasOf[r]&&!belongsTo[r])
const surveys=new WeakMap()
const same=(p,q)=>p&&q&&dist2(p,q)<1e-10
const one=rows=>rows.length===1?rows[0]:undefined
const fail=(next,reason,field)=>({ok:false,next,events:[],reason,receipt:{field}})

function fixed(value){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const item of Object.values(value))fixed(item)
    Object.freeze(value)
  }
  return value
}

// The ground-floor sorting hall's publicPlan fits one records shelf.
// Test its roll before requesting the full sector.
// The interior key here can only eliminate candidates. The actual fitting,
// its position, its stock and its legal approach must still be observed.
function possible(id,seed){
  let n=0
  drawTable(specialties.sorting,id,seed,0,(item,count=1)=>{if(item==='parcel')n+=count})
  return n===1
}

// Survey an isolated full sector. Only its main door is opened on the
// private collision copy. Verify the same walk in reverse before binding.
function pathTo(data,door,kerb,f){
  const space=new Space()
  space.add(data)
  const outside=add(door.p,door.out,1.16)
  if([kerb,outside,door.p,f.p].some(p=>tileAt(p)!==data.key))return
  const h=space.ground(kerb)
  if(!Number.isFinite(h)||space.room(kerb,h)||space.solid(kerb,h,.36)||space.water(kerb,h))return
  const valid=(p,y)=>dist2(p,f.p)<1.6**2&&withinReach({space,p,y},f)
  const step=(from,to,y)=>{
    const n=Math.ceil(Math.sqrt(dist2(from,to))/.2)
    let p=from
    for(let i=1;i<=n;i++){
      const q=lerp(from,to,i/n)
      y=walkStep(space,p,q,y,.35)
      if(!Number.isFinite(y))return
      p=q
    }
    return y
  }
  const a=step(kerb,outside,h)
  if(!Number.isFinite(a)||space.room(outside,a)||space.blocked.has(door.id))return
  space.open.add(door.id)
  function cross(_,from,to,y){
    const h=step(from,to,y)
    if(Number.isFinite(h)&&space.room(to,h)?.id===f.room)return h
  }
  // Shift the walking grid's origin along the entrance, never its
  // clearance. This keeps real narrow aisles usable on rotated buildings.
  for(const depth of [.88,1.15,1.42]){
    const inside=add(door.p,door.out,-depth)
    const b=cross(space,outside,inside,a)
    if(!Number.isFinite(b))continue
    const route=walkingRoute(space,inside,b,f.p,valid,640,cross)
    if(!route.points)continue
    const path=[kerb,outside,...route.points]
    let y=route.y
    for(let i=path.length-1;i>0&&Number.isFinite(y);i--)y=step(path[i],path[i-1],y)
    if(Math.abs(y-h)<.02)return path
  }
}

function survey(world,key){
  const sites=new Map()
  const rows=world.nearby(world.home.p,'post office',{radius:2400,limit:24})
  const land=new Land(world)
  for(const shop of rows){
    const siteId=shop.id
    if(shop.type!=='post_office'||!siteId.endsWith('/business')||!shop.name?.trim())continue
    const id=siteId.slice(0,-'/business'.length),rack=id+'/interior/shelf/1'
    if(!possible(rack,world.s))continue
    const features=world.query(centerBox(shop.p,56),17)
    const feature=key=>one(features.filter(f=>f.id===key))
    const lot=feature(id),access=feature(id+'/access'),portal=feature(id+'/door')
    if(lot?.kind!=='area'||!lot.tags.building||feature(siteId)?.tags.amenity!=='post_office'||
      access?.tags.highway!=='footway'||access.tags.access!=='customers'||access.p.length!==2||
      portal?.tags.entrance!=='main'||portal.tags.access!=='customers'||
      !same(access.p[1],portal.p[0]))continue
    const sector=tileAt(centroid(lot.p))
    const data=land.generate(...sector.split(':').map(Number),0,'survival','full',0)
    const rows=data.containers.filter(c=>c.id===rack)
    if(rows.length>1)return {duplicate:true}
    const f=rows[0]
    const door=one(data.doors.filter(d=>d.id===id))
    const room=one(data.rooms.filter(r=>r.id===id))
    if(!parcelFitting(f,id,world.s)||!room||room.level||!same(door?.p,access.p[1])||
      !same(room.door,door.p))continue
    const path=pathTo(data,door,access.p[0].slice(),f)
    if(!path)continue
    const source=f.id
    if(sites.has(source))return {duplicate:true}
    sites.set(source,{source,key:sector,siteId,room:id,access:access.id,at:at(f.p,f.y),
      landmark:shop.name,street:shop.feature.tags['addr:street'],name:f.name,path})
  }
  const selected=[],bindings=[]
  // Allocate only measured public fittings. Additional qualifying shops
  // take the next canonical ID. Never pad out missing register entries.
  for(const role of interiors){
    if(!sites.size)break
    const [source]=rankCandidates(world.seed,'A',role,[...sites.keys()])
    if(!source)break
    const site=sites.get(source)
    sites.delete(source)
    const {siteId,at}=site
    const id=JSON.stringify([key,'entity',role,0])
    bindings.push({role,id,siteId,at,level:0,slot:0,source})
    const input={schema:1,planKey:key,role,entity:id,level:0,slot:0,source}
    selected.push({input,site})
  }
  return fixed({selected,plan:{key,seed:world.seed,version:1,bindings}})
}

// Explicit cold lookup of one requested site. Keep the remaining bindings
// private to the owner. Do not put a partial manifest on a
// World or retry with a sample when a published provider is unavailable.
export function readParcelSite(world,state,pair,role=interiors[0]){
  if(!(world instanceof World))return fail(state,'missing_provider','world')
  if(world.generatorId!==GENERATOR_ID||world.lakeStage!=='current'||pair?.game!==gameFormat||
    pair.generator!==GENERATOR_ID||pair.pin!==GENERATOR_ID||pair.atlas!==GENERATOR_ID)
    return fail(state,'version_conflict','pair')
  const seed=world.seed
  try{admitSeed(seed)}catch{return fail(state,'invalid_seed','world.seed')}
  if(hash(seed)!==world.s)return fail(state,'version_conflict','world.seed')
  const key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  if(state?.planKey!==key)return fail(state,'version_conflict','state.planKey')
  if(!interiors.includes(role))return fail(state,'missing_required_role','role')
  if(world.worldPlan&&world.worldPlan.key!==key)return fail(state,'version_conflict','world.worldPlan')
  if('roleSource' in world||'worldPlan' in world)return fail(state,'missing_provider','world.plan')
  let result=surveys.get(world)
  if(!result||result.plan.key!==key)result=survey(world,key)
  if(result.duplicate)return fail(state,'duplicate_binding','source')
  const {plan}=result
  const pick=result.selected.find(row=>row.input.role===role)
  if(!pick)return fail(state,'missing_required_role','world.parcel')
  const r=readResolveRole(state,pick.input,{world,pair,plan,lookup})
  if(!r.ok)return r
  surveys.set(world,result)
  return {...r,receipt:fixed({site:pick.site,reading:r.receipt})}
}

// A contact can confirm a searched rack in reach, never another office.
// Use one indistinguishable answer while the location is remote, unknown,
// unloaded or still hidden. The inspection plan stays inside the WeakMap.
export function readParcelContact(world,state,pair,g,role=interiors[0]){
  const refuse=field=>fail(state,'missing_required_role',field)
  const hiddenContact=()=>refuse('parcel.contact')
  if(!g||!world||g.seed!==world.seed||g.seedInt!==world.s)return fail(state,'version_conflict','game.seed')
  if(!parcelSurvivor(g))return refuse('game.mode')
  // Avoid surveying distant areas on a prompt refresh. An ordinary
  // peek does not create an entry in the survivor's searched stock.
  const room=g.space.room(g.p,g.y)
  if(!room||!g.space.nearby(g.p,'containers',reachRadius).some(f=>
    f.room===room.id&&f.business==='post_office'&&f.fitting==='rack'&&Object.hasOwn(g.cache,f.id)))
    return hiddenContact()
  const r=readParcelSite(world,state,pair,role)
  if(!r.ok)return r.reason==='missing_required_role'?hiddenContact():r
  const {site,reading}=r.receipt
  if(room.id!==site.room||!Object.hasOwn(g.cache,site.source)||g.mission?.cache===site.source)return hiddenContact()
  const d=g.space.sectors.get(site.key)
  if(!d||d.seed!==world.s)return hiddenContact()
  const cells=d.containers.filter(c=>c.id===site.source)
  if(cells.length>1)return fail(state,'duplicate_binding','source')
  const f=cells[0]
  if(!parcelFitting(f,site.room,world.s)||!Array.isArray(f.p)||f.p.length!==2||
    !at(f.p,f.y).every((v,i)=>v===site.at[i]))return refuse('parcel.fitting')
  if(!withinReach(g,f))return hiddenContact()
  if(g.cache[site.source]?.parcel!==1)return refuse('parcel.stock')
  if(parcelOffice(g,f)!==site.landmark)return hiddenContact()
  return {...r,receipt:fixed({reading})}
}
