import {districtVisits,enterDistrict} from './district-visits.js'
import {buildingVisits,enterBuildingVisit} from './venues/visits.js'
import {metroVisit,enterMetro} from './underworld-visits.js'
import {encounters,enterEncounter} from './encounter-visits.js'
import {stairVisits,stairDestinations} from './stair-visits.js'
import {stairCatalog,stairConcepts} from '../Elsewhere/src/stair-concepts.js'
import {installationCatalog} from '../Elsewhere/src/installation.js'
import {neighbourhoods,destinations} from './field-addresses.js'
import {unitAt} from './room-power.js'

// Fixed observation points in the shipped Arcades and Blue Hour neighbourhoods. Never silently
// move a blocked view to another room and report incomparable timings.
const scenes={
  clinic:{label:'Clinic',id:'p0/0/0/ward/2t~bbaaaba/lot6-2',p:[14.704,125.945],yaw:.18},
  cafe:{label:'Café',id:'p0/0/0/ward/2t~bbaabb/lot2-1',p:[-15.067,120.992],yaw:.048},
  tailor:{label:'Clothing shop',id:'p0/0/0/ward/2t~bbaabb/lot2-2',p:[-30.606,119.556],yaw:1.661},
  office:{label:'Open office',id:'p0/0/0/ward/2t~bbaabb/lot4-2',level:1,p:[-68.764,81.137],yaw:-2.851},
  loft:{label:'Studio above the tailor',id:'p0/0/0/ward/2t~bbaabb/lot2-2',level:2,p:[-35.072,124.172],yaw:.804,pitch:-.06,activity:'music'},
  gallery:{label:'Studio gallery',id:'p0/0/0/ward/2t~bbaabb/lot2-2',level:3,p:[-35.985,123.799],yaw:1.022,pitch:.506},
  kitchen:{label:'Island kitchen',id:'p0/0/0/ward/2t~bbaaaba/lot1-0',level:1,p:[17.803,104.947],yaw:-2.332,activity:'cooking'},
  flat:{label:'Studio B beside the kitchen',id:'p0/0/0/ward/2t~bbaaaba/lot1-0',level:1,p:[23.097,102.299],yaw:1.644,pitch:.148},
  music:{label:'Analogue studio',id:'p0/0/0/ward/2t~bbaaabb/lot1-0',level:2,p:[57.1239,177.0844],yaw:-.2705,activity:'music'},
  records:{label:'Record room',id:'p0/0/0/ward/2t~bbaaabb/lot1-0',level:3,p:[56.5908,174.5882],yaw:-2.0107,activity:'records'},
  collecting:{label:'Collector’s flat',id:'p0/0/0/ward/2t~bbaaaba/lot5-0',level:1,p:[64.559,127.494],yaw:-2.505,activity:'collecting'},
  gaming:{label:'Games lounge',id:'p0/74/-25/b1g6twrv~babaaba/lot1-7',level:1,p:[3968207.6724,-1348942.3809],
    yaw:.974,pitch:.154,activity:'gaming',point:[3968279.491496423,-1348942.2283717173]}
}

// Field visits are a closed set of inspected addresses. A URL cannot
// inject player coordinates or turn a tour into a performance benchmark.
const field=new Map(Object.entries(destinations).map(([label,stop])=>{
  const id=installationCatalog[label]
  if(!id)throw Error('Unknown fitted detail '+label)
  const [index,parcel,level,x,z,yaw,pitch,address]=stop
  const [seed,a,b]=neighbourhoods[index]
  return ['aat-'+id,{label,id:parcel,level,p:[x,z],yaw,pitch,address,point:[a,b],seed}]
}))
for(const [key,ref] of stairVisits)field.set(key,ref)
for(const [detail,[place,x,z,yaw,pitch]] of Object.entries(stairDestinations)){
  const id=String(stairCatalog[detail]),base=stairVisits.get('stair-'+place)
  const stop={...base,detail:id}
  if(x!=null)Object.assign(stop,{p:[x,z],yaw,pitch})
  field.set('stair-aat-'+id,stop)
  if(!field.has('aat-'+id))field.set('aat-'+id,stop)
}

export function fieldAddress(key){
  const ref=field.get(key)
  if(ref)return ref.address+' · Floor '+(ref.level+1)
}

export function interiorVisits(){
  return [...Object.entries(scenes),...stairVisits].map(([key,{label}])=>[key,label])
}

export function interiorRun(key){
  const stop=stairVisits.get(key)
  if(stop)return {seed:stop.seed,point:stop.point.slice(),mode:'explore',nonce:47,benchmark:true,interior:key}
  if(Object.hasOwn(scenes,key))return {seed:'Salt-1XQQGTC',point:scenes[key].point?.slice()||[10.348199007958826,135.59859704339453],
    mode:'explore',nonce:47,benchmark:true,interior:key}
}

// A visit is an ordinary, separately saved game. It shares the
// reference address, never the benchmark nonce, sweep or results panel.
export function visitRun(key){
  const start=metroVisit(key)||encounters.run(key)
  if(start)return start
  const ref=interiorRun(key)||field.get(key)||buildingVisits.get(key)||districtVisits.get(key)
  if(ref)return {seed:ref.seed,point:ref.point.slice(),mode:'explore',visit:key,
    nonce:crypto.getRandomValues(new Uint32Array(1))[0]}
}

export function positionVisit(g,key){
  if(enterMetro(g,key)||enterEncounter(g,key)||enterBuildingVisit(g,key)||enterDistrict(g,key))return
  if(g.benchmark||g.mode!=='explore'||!Object.hasOwn(scenes,key)&&!field.has(key))throw Error('Expected an Explore visit')
  enterRoom(g,key)
  g.walkView=true
}

export function positionInterior(g,key){
  if(!g.benchmark||g.mode!=='explore'||!Object.hasOwn(scenes,key)&&!stairVisits.has(key))throw Error('Expected an interior benchmark')
  g.interiorTest=enterRoom(g,key)
}

function enterRoom(g,key){
  const {label,p,id,yaw,level=0,activity,pitch=.13,stair,detail}=field.get(key)||scenes[key]
  let room
  for(const sector of g.space.sectors.values()){
    room=sector.rooms.find(r=>r.id===id)
    if(room)break
  }
  if(level&&room)room=g.space.level(room,level)
  const expected=stair?room?.stairs?.kind===stair&&(!detail||stairConcepts(room.stairs).includes(detail)):
    field.has(key)?room?.fittings?.length:key==='flat'?unitAt(room,p)?.letter==='B':key==='gallery'?room?.gallery?.deck:
    activity?(unitAt(room,p)?.brief||room?.brief)?.activity===activity:
    key==='office'?room?.layout==='office':room?.workplace
  if(!expected||g.space.room(p,room.y)!==room||g.space.solid(p,room.y,.36))
    throw Error('Reference room missing or blocked · '+label)
  g.p=p.slice();g.y=room.y;g.room=room
  g.camYaw=g.yaw=g.skyYaw=yaw;g.pitch=pitch
  g.updateContext()
  return {key,label,id:room.id,level,p:p.slice(),yaw,pitch,fittings:room.fittings.length,layout:room.layout}
}

// The sweep only belongs to an unattended run. A look during warm-up
// also takes control, and releasing the button never resumes the sweep.
export function takeCamera(run,dx,dy){
  if(run&&(dx||dy))run.manualLook=true
}

export function benchmarkCamera(g,run,elapsed){
  if(g.interiorTest&&g.room?.id!==g.interiorTest.id)run.flag('Left reference room')
  if(run.manualLook||elapsed<0)return
  if(g.interiorTest){
    g.camYaw=g.interiorTest.yaw+1.25*Math.sin(elapsed*Math.PI*.2)
    g.pitch=g.interiorTest.pitch-.008+.111*Math.sin(elapsed*.89)
    return
  }
  g.camYaw=g.skyYaw+.39+Math.sin(elapsed*.78)*.33
  g.pitch=.235+Math.sin(elapsed*.35)*.064
}
