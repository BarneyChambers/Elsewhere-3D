import {add,dist2,hash,inShape,lane,normal,random,sub,TAU,tileAt,unit,width} from './geo.js'
import {grazeSites,shireFlock} from './shire-herds.js'
import {holdingWildlife} from './outskirts/encounters.js'

// Distances in metres, gait speeds match the authored in-place cycles.
function animal(label,focus,radius,walk,trot,shy,feed='graze'){
  return {label,focus,radius,walk,trot,shy,feed}
}
export const species={
  'hooded-crow':animal('Hooded crow',.15,.14,0,0,7,'peck'),
  'mountain-hare':animal('Mountain hare',.25,.2,0,4,12,'idle'),
  'red-fox':animal('Red fox',.36,.28,1,2.5,15),
  'roe-deer':animal('Roe deer',.64,.4,1.2,3,21),
  reindeer:animal('Reindeer',.98,.51,1.2,3.2,22),
  moose:animal('Moose',1.45,.71,1.5,4,18),
  sheep:animal('Sheep',.54,.4,1,2.5,4.5),
  pig:animal('Pig',.47,.47,1,1,3,'root'),
  'dairy-cow':animal('Dairy cow',1,.68,1.1,2.6,3.5),
  bat:animal('Bat',0,.1,0,0,3,'fly')
}
const farm=new Set(['meadow','farmland','farmyard','pasture'])
const cover=new Set(['forest','wood','scrub','orchard','park','heath','grassland','grass','wetland'])
const cold=new Set(['taiga','alpine','tundra'])
export const domestic=kind=>kind==='pig'||kind==='dairy-cow'||kind==='sheep'

function villageRoad(d,r){
  const paths=d.roads.filter(f=>lane(f.tags)&&!f.tags.bridge&&!f.tags.tunnel&&f.tags.highway!=='motorway')
  if(!paths.length)return
  const road=r.pick(paths),i=r.int(1,road.p.length-1)
  const dir=sub(road.p[i],road.p[i-1])
  const p=add(road.p[i-1],dir,r(.24,.76)),u=unit(dir)
  return {p:add(p,normal(u),(width(road.tags)*.5-.57)*r.pick([-1,1])),u}
}
function pasturePoint(area,d,r){
  for(let i=0;i<20;i++){
    const p=add(d.origin,[r(-56,56),r(-56,56)])
    if(inShape(p,area))return p
  }
  const edge=r.pick(area.p)
  for(let i=0;i<7;i++){
    const p=add(edge,[r(-9,9),r(-9,9)])
    if(tileAt(p)===d.key&&inShape(p,area))return p
  }
}
export function encounters(d,day,night){
  const result=[],biome=d.env.biome
  if(d.env.ocean||biome==='ice'||biome==='glacier')return result
  const base=hash('fauna/'+d.key+'/'+day,d.seed),r=random(base)
  const areas=d.features.filter(f=>f.kind==='area')
  const land=f=>f.tags.landuse||f.tags.natural||f.tags.leisure
  const fields=areas.filter(f=>farm.has(land(f))&&f.tags['elsewhere:village']!=='english')
  const open=areas.filter(f=>cover.has(land(f)))
  const town=d.rooms.length>6
  const group=(kind,n,p,u=null)=>{
    if(!p)return
    const key=hash(kind,base)
    result.push({kind,n,p,u,key})
  }
  if(d.isles){
    const field=fields.find(f=>f.tags.livestock==='cattle')
    if(field){
      // A single herd owns the paddock, even when the fence spans a seam.
      const p=[(field.box[0]+field.box[2])*.5,(field.box[1]+field.box[3])*.5]
      if(tileAt(p)===d.key)group('dairy-cow',5,p)
      return result
    }
  }
  // Offshore sand and salt grass have no farm access. Foraging birds
  // can land on either island type, subject to the normal water mask.
  if(d.env.delta||d.env.tidal){
    const bank=areas.find(f=>f.delta&&f.tags.place==='islet')
    if(bank&&!night&&r()<.36)group('hooded-crow',r.int(2,5),pasturePoint(bank,d,r))
    return result
  }
  if(r()<(town?.56:.47)){
    const road=villageRoad(d,r)
    if(road)group('hooded-crow',r.int(2,5),road.p,road.u)
  }
  const snowy=cold.has(biome)||d.env.temperature<.29
  const dry=biome==='desert'||biome==='dunes'
  const flock=shireFlock(d,areas,day)
  const visitors=!flock&&!town&&holdingWildlife(d,areas,day,night,snowy)
  if(visitors?.kind==='bat'||visitors?.kind==='hooded-crow'&&!result.length)result.push(visitors)
  if(flock)result.unshift(flock)
  else if(fields.length&&r()<.7){
    const area=r.pick(fields)
    const barn=land(area)==='farmyard'
    const kind=r.pick(barn?['pig','pig','dairy-cow','sheep']:['sheep','sheep','dairy-cow','dairy-cow','pig'])
    group(kind,r.int(2,kind==='sheep'?5:3),pasturePoint(area,d,r))
  }else if(visitors&&visitors.kind!=='hooded-crow'&&visitors.kind!=='bat')result.push(visitors)
  else if(r()<(town?open.length?.35:.07:dry?.14:.69)){
    const spot=open.length?pasturePoint(r.pick(open),d,r):null
    const wild=dry?['red-fox']:snowy?['reindeer','reindeer','moose','mountain-hare','red-fox']:
      town?['red-fox','mountain-hare','hooded-crow']:
      ['roe-deer','roe-deer','mountain-hare','red-fox','red-fox','mountain-hare',biome==='wetland'?'moose':'roe-deer']
    const kind=r.pick(wild)
    group(kind,kind==='reindeer'||kind==='roe-deer'?r.int(2,3):kind==='mountain-hare'?r.int(1,3):1,
      spot||add(d.origin,[r(-44,44),r(-44,44)]))
  }
  if(night){
    const at=r.pick(d.lights||[])?.p||add(d.origin,[r(-46,46),r(-46,46)])
    if(!snowy&&visitors?.kind!=='bat'&&r()<(d.lights?.length?.74:.34))group('bat',r.int(3,6),at)
    return result.filter(x=>x.kind!=='hooded-crow')
  }
  return result
}

export function free(space,p,radius,air=0){
  const sector=space.get(p)
  if(!sector||space.room(p)||space.water(p))return false
  const y=space.height(p)+air
  return !space.solid(p,y,radius,Math.max(.24,2.2*radius))
}

export function makeAnimal(kind,p,y,id,group=id){
  const info=species[kind],r=random(id),size=r(.89,1.07),v=r(.83,1.1)
  const action=kind==='bat'?'fly':r()<.43?'idle':info.feed
  return {kind,p,home:p.slice(),y,id,group,size,radius:info.radius*size,
    yaw:r(-Math.PI,Math.PI),pitch:0,bank:0,air:0,action,phase:r(0,5),previous:0,blend:0,
    speed:0,gait:0,alert:0,timer:r(.8,6),sense:r(0,.18),scan:r(0,.26),
    angle:r(0,TAU),tint:[v*r(.97,1.05),v*r(.94,1.01),v*r(.87,1.03)],r}
}
export function populate(space,d,plan,animals,limit){
  const {kind,n,p:centre,u,key}=plan,r=random(key),bird=kind==='hooded-crow',bat=kind==='bat'
  if(plan.meadow){
    for(const {p,y,id,yaw} of grazeSites(space,d,plan,animals,limit,species[kind].radius,free)){
      const a=makeAnimal(kind,p,y,id,key)
      a.sector=d.key;a.meadow=plan.meadow;a.winged=false;a.yaw=yaw
      if(a.r()<.62)a.action='graze'
      animals.push(a)
    }
    return
  }
  const span=bird?2.4:domestic(kind)?6.5:4.5
  for(let i=0;i<n&&animals.length<limit;i++){
    const id=hash(String(i),key)
    if(animals.some(a=>a.id===id))continue
    for(let k=0;k<10;k++){
      const p=u?add(add(centre,u,r(-span,span)),normal(u),r(-.64,.64)):
        add(centre,[r(-span,span),r(-span,span)])
      const radius=species[kind].radius,h=bat?r(3.6,6.8):0
      if(tileAt(p)!==d.key||!free(space,p,Math.max(.29,1.38*radius),h))continue
      const y=space.height(p)
      if(!Number.isFinite(y)||Math.abs(space.height([p[0]+.44,p[1]])-y)>.21)continue
      if(!bird&&!bat){
        const road=space.road(p)
        if(road&&road.d<width(road.feature.tags)*.5+radius*1.65)continue
      }
      if(animals.some(a=>dist2(p,a.p)<Math.max(.48,(radius+a.radius)*1.5)**2))continue
      const a=makeAnimal(kind,p,y+h,id,key)
      a.air=h;a.sector=d.key;a.winged=bird||bat
      animals.push(a)
      break
    }
  }
}
