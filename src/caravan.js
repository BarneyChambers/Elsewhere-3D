import {lerp,add,clamp,dist2,dot,facing,hash,inShape,normal,rect,sub,turn} from './geo.js'
import {bodyContact} from './body-contact.js'
import {commissioned,coachPlan} from './coach/plan.js'

// Centre of the axle is also the local origin of the coachwork. +X points
// to the socket and +Z to the door. Values are in metres on the map.
export const camper={x:1.89,z:1.019,roof:2.334,arm:3.163,ball:2.429,eye:.437,
  mass:641,capacity:124,limit:1.142,wheel:.325,track:.927}
export const socket=t=>add(t.p,t.u,camper.arm)
export const hitchLength=v=>commissioned(v)?coachPlan(v).L*.5+.199:camper.ball
export const hitch=v=>add(v.p,v.u,-hitchLength(v))
export const linked=(g,v)=>v?.tow?g.caravans?.[v.tow]:undefined

export function makeCaravan(v,id){
  const p=add(hitch(v),v.u,-camper.arm)
  return {p,y:v.y,u:v.u.slice(),yaw:v.yaw,id,type:'caravan',paint:hash(id)%5,
    puller:v.id,caravan:true,v:0,lateral:0,travel:0}
}
export function trailerShape(t){
  return {id:t.id,p:t.p,u:t.u,y:t.y,w:2*camper.x,d:2*camper.z,h:camper.roof,coach:t}
}
export function localCoordinates(t,p){
  const d=sub(p,t.p)
  return [dot(d,t.u),dot(d,normal(t.u))]
}
export function insideCaravan(t,p,pad=0){
  const [x,z]=localCoordinates(t,p)
  return Math.abs(x)<camper.x+pad&&Math.abs(z)<camper.z+pad
}
export function caravanHit(t,s,margin=0){
  if(s.y>t.y+camper.roof||s.y+s.h<t.y+.162)return
  // Only the guards and wheels project outside the metal shell. Using
  // their width right out to the corners turns a graze into an end hit.
  const body=bodyContact(t.p,t.u,s,1.854+margin,.914+margin)
  const wheel=s.y<t.y+.735?bodyContact(t.p,t.u,s,.415+margin,camper.z+margin):null
  return wheel&&(!body||body.depth<wheel.depth)?wheel:body
}

// Some parked cars still have a holiday trailer. Only attach a pair if
// both ends and their margins fit on one fully surveyed piece of road.
// Keeping the owner unchanged also preserves all existing loot IDs.
export function holidayTraffic(tile){
  const trailers=[]
  for(const car of tile.vehicles){
    if(car.homeGarage||car.layby||car.military||hash(car.id+'/holiday',tile.seed)%7)continue
    const t=makeCaravan({...car,u:facing(car.yaw)},'tour/'+car.id)
    const ps=rect(t.p,t.u,5.375,2.683)
    if(!ps.every(p=>tile.owns(p))||tile.blocks.some(f=>ps.some(p=>inShape(p,f))))continue
    const heights=ps.map(p=>tile.h(p))
    if(Math.max(...heights)-Math.min(...heights)>.643)continue
    t.y=tile.h(t.p)
    if(tile.vehicles.some(b=>b!==car&&dist2(t.p,b.p)<5.347**2)||
      trailers.some(b=>dist2(t.p,b.p)<5.347**2))continue
    if(tile.containers.some(c=>insideCaravan(t,c.p,.438))||
      tile.fixtures.some(c=>insideCaravan(t,c.p,.846)))continue
    if(tile.solids.some(s=>caravanHit(t,s,.259)))continue
    trailers.push(t)
  }
  return trailers
}

export function onAxle(space,t,v){
  const k=camper.track,w=normal(t.u)
  // A surveyed viaduct and its river share the same map coordinates.
  // Follow the puller's road even when the old trailer height still
  // points at the water, including at the transition off the span.
  const ref=v?.y??t.y
  const height=p=>space.get(p)?space.height(p,ref):t.y
  const left=height(add(t.p,w,-k)),right=height(add(t.p,w,k))
  const floor=(left+right)*.5
  const bank=clamp(Math.atan((left-right)/(k*2)),-.41,.41)
  const atEye=v?v.y+(v.ride||0)-Math.sin(v.pitch||0)*hitchLength(v):height(socket(t))
  const pitch=clamp(Math.atan((atEye-floor)/camper.arm),-.56,.56)
  return {floor,pitch,bank}
}
export function settleCaravan(space,t,v){
  const axle=onAxle(space,t,v)
  t.y=axle.floor;t.pitch=axle.pitch;t.bank=axle.bank
  t.ride=t.heaveSpeed=t.rollRate=t.angleRate=t.v=t.lateral=0
  t.bend=v?turn(v.yaw,t.yaw):0
}

export function integrateCaravans(g,tile){
  for(const t of tile.caravans||[]){
    const v=g.vehicles[t.puller]
    if(!v||v.modified||v.tow||g.caravans[t.id])continue
    g.caravans[t.id]={...t,generated:true}
    v.tow=t.id
    settleCaravan(g.space,g.caravans[t.id],v)
  }
}

const holiday=[
  ['Puffin',{flask:1,cassette:1,chocolate:1,roadbook:1}],
  ['Sunbird',{rice:2,beans:2,apple:1,lemon:1}],
  ['Merlin',{wrench:1,wire:2,cloth:2,ticket:1}],
  ['Albatross',{camera:1,slides:1,postcard:1,book:1}],
  ['Wagtail',{watch:1,letter:1,worms:3,matches:1}]
]
export const camperName=t=>holiday[t.paint][0]+' caravan'
export const campStock=f=>({water:2,...holiday[f.paint][1]})

// The locker can be opened from either side. Project onto the closest
// face so walking around the far end never puts the handle out of reach.
export function campSource(g){
  if(!g.caravans||g.dead||g.flight||g.driving||g.room||g.vault||g.descent||g.seat||g.support||g.board||g.air||g.swimming)return
  let source,best=1.82**2
  for(const t of Object.values(g.caravans)){
    if(dist2(g.p,t.p)>4.1**2||Math.abs(g.y-t.y)>1.26)continue
    const [x,z]=localCoordinates(t,g.p)
    const p=add(add(t.p,t.u,clamp(x,-1.875,1.875)),normal(t.u),clamp(z,-.958,.958))
    const d=dist2(g.p,p)
    if(d>=best||g.space.cast(g.p,g.y+1.28,p,t.y+1.07,.032,t.id)<.987)continue
    best=d
    source={id:t.id,caravan:true,name:camperName(t),p,y:t.y+.954,kind:'crate',storage:true,
      paint:t.paint,capacity:camper.capacity,attached:!!t.puller}
  }
  return source
}
export function rememberCaravan(g,f){
  const t=g.caravans[f.id]
  if(!t)return
  t.modified=true
  if(t.puller&&g.vehicles[t.puller])g.vehicles[t.puller].modified=true
}

// A detached trailer stays in view while moving away from its socket.
// Blend back to the normal chase distance over the next few metres.
export function towFraming(g,v){
  const attached=linked(g,v)
  if(attached)return {t:attached,amount:1,focus:lerp(v.p,attached.p,.51)}
  const b=hitch(v)
  let best=5.83,coach
  for(const t of Object.values(g.caravans)){
    if(t.puller||dist2(t.p,v.p)>12**2||Math.abs(t.y-v.y)>3.14)continue
    const d=Math.sqrt(dist2(b,socket(t)))
    if(d>=best||dot(v.u,t.u)<.34)continue
    best=d;coach=t
  }
  if(coach){
    const amount=clamp((5.83-best)/3.938)
    return {t:coach,amount,focus:add(v.p,v.u,-2.85*amount)}
  }
}
