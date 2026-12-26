import {isBike} from './cycles/catalogue.js'
import {add,sub,normal,facing,clamp,dot,dist,dist2,turn,decay,rect} from './geo.js'
import {camper,hitch,socket,makeCaravan,caravanHit,onAxle,settleCaravan,insideCaravan} from './caravan.js'
import {impact} from './car-impact.js'
import {brushBike} from './car-pair.js'
import {carSpec} from './range.js'
import {coveredBridgeSupport} from './levels.js'
import {cargoWeight} from './items.js'

const topAngle=camper.limit
const draw=camper.arm
const parked=v=>v&&!v.tumble&&!v.rolling&&Math.hypot(v.v||0,v.lateral||0)<=.35&&!v.airborne

// The drawbar end must coincide with the ball at every step. The tyre
// contact patch has zero displacement normal to the mean wheel heading.
// Solving both together gives an arc with no accumulated stretch, including
// in reverse. At zero speed there is no automatic straightening.
export function followAxle(t,ball){
  const delta=sub(ball,socket(t))
  const along=dot(delta,t.u),side=dot(delta,normal(t.u))
  const yaw=t.yaw+2*Math.atan2(side,2*draw+along),u=facing(yaw)
  return {yaw,u,p:add(ball,u,-draw)}
}

function hit(space,t,puller,pad=0,from=t.p,brush){
  let best
  space.each(t.p,2.55+pad,s=>{
    if(s.entity===t.id||s.entity===puller)return
    if(coveredBridgeSupport(space,s,from,t.y,t.p))return
    const c=caravanHit(t,s,pad)
    if(c&&brush&&s.entity&&brush(space.decks.get(s.entity)))return
    if(c&&(!best||best.depth<c.depth))best=c
  })
  return best
}
function traversable(space,t,puller,setup=false,driver){
  const ps=setup?rect(t.p,t.u,4.12,2.294):[t.p,add(t.p,t.u,-1.827),add(t.p,t.u,1.835)]
  let missing
  for(const p of ps){
    if(!space.get(p))missing=p
    else if(space.water(p,t.y))return false
  }
  if(missing){
    if(driver)driver.waitingTerrain=missing
    return false
  }
  if(!setup)return true
  if(space.room(t.p,t.y)||space.water(t.p,t.y)||hit(space,t,puller,.153))return false
  const heights=ps.map(p=>space.height(p,t.y))
  if(Math.max(...heights)-Math.min(...heights)>1.01)return false
  return space.cast(add(t.p,t.u,1.84),t.y+.437,add(t.p,t.u,3.11),t.y+.437,.139,t.id)>.988
}
export function vacantHitch(g,v){
  if(isBike(v)||!parked(v)||v.tow)return false
  const t=makeCaravan(v,'preview')
  if(!g.space.get(t.p))return false
  t.y=g.space.height(t.p,v.y)
  return traversable(g.space,t,v.id,true)&&
    (g.driving===v.id||!insideCaravan(t,g.p,.45))&&
    !(g.partner?.p&&!g.partner.ride&&insideCaravan(t,g.partner.p,.43))&&
    !g.enemies?.some(z=>z.hp>0&&insideCaravan(t,z.p,.39))
}
export function workshopTrailer(g,v,station){
  const t=makeCaravan(v,'tour/bay/'+station)
  t.modified=true
  g.caravans[t.id]=t;v.tow=t.id;v.modified=true
  g.cache[t.id]={}
  settleCaravan(g.space,t,v)
  g.reindex()
  return t
}
export function hitchGuide(g,v){
  if(!v||isBike(v)||g.board||g.dead||g.flight)return
  if(v.tow&&g.caravans[v.tow]){
    const t=g.caravans[v.tow]
    return {t,attached:true,label:'Unhitch',ready:parked(v)}
  }
  const ball=hitch(v)
  let chosen,best=6.51
  for(const t of Object.values(g.caravans)){
    if(t.puller||dist2(v.p,t.p)>12.3**2)continue
    const d=dist(socket(t),ball)
    if(d>=best||Math.abs(t.y-v.y)>1.862)continue
    best=d;chosen=t
  }
  if(!chosen)return
  const t=chosen,offset=dot(sub(socket(t),ball),normal(v.u))
  const aligned=Math.abs(turn(v.yaw,t.yaw))<.906
  let label='Hitch caravan',ready=false
  if(best>1.587)label='Hitch '+best.toFixed(1)+' m'+(Math.abs(offset)>.618?offset>0?' right':' left':'')
  else if(!aligned)label='Straighten the car'
  else if(!parked(v))label='Stop to hitch'
  else{
    const delta=sub(ball,socket(t)),n=Math.ceil(best/.233)||1
    ready=true
    for(let i=1;i<=n;i++){
      const p=add(t.p,delta,i/n)
      if(!traversable(g.space,{...t,p},v.id,true)){
        label='Hitch blocked';ready=false;break
      }
    }
  }
  return {t,ready,label,distance:best,offset}
}
export function couple(g){
  const v=g.vehicles[g.driving]
  if(!v||g.board||g.dead||g.flight)return
  if(!parked(v)){g.message('Stop before using the hitch');return false}
  const guide=hitchGuide(g,v)
  if(!guide?.ready){g.message(guide?.label||'Reverse up to the caravan drawbar');return false}
  const {t,attached}=guide
  if(attached){
    delete v.tow;delete t.puller
    settleCaravan(g.space,t)
    g.message('Caravan parked · Stand beside it to make camp',3)
  }else{
    v.tow=t.id;t.puller=v.id
    t.p=add(hitch(v),t.u,-draw)
    settleCaravan(g.space,t,v)
    g.message('Hitched · allow extra braking distance',3)
  }
  v.modified=t.modified=true
  v.v=v.lateral=v.spin=0;g.speed=0;g.velocity=[0,0]
  g.sound(attached?'carOpen':'carClose',socket(t),.78)
  g.reindex()
  return true
}

export function towLoad(g,t){
  const cargo=cargoWeight(g,t.id)
  return {t,cargo,mass:camper.mass+cargo}
}

function springs(g,t,v,load,dt){
  const {floor,bank,pitch}=onAxle(g.space,t,v)
  const target=floor-load*.026
  const body=t.y+(t.ride||0),vy=clamp((floor-t.y)/dt,-10,10)
  const rate=t.heaveSpeed||0
  const a=target-body<-.147?-12.7:clamp((target-body)*155+(vy-rate)*15,-15.2,56)
  t.heaveSpeed=clamp(rate+a*dt,vy-8,vy+8)
  t.ride=clamp(body+t.heaveSpeed*dt-floor,-.143,.436)
  t.y=floor
  t.pitch=clamp(pitch-Math.atan(t.ride/draw),-.66,.66)
  const turnLoad=clamp((t.angleRate||0)*t.v*.0127,-.149,.149)
  t.rollRate=((t.rollRate||0)+(bank-turnLoad-(t.bank||0))*128*dt)*Math.exp(-12.5*dt)
  t.bank=clamp((t.bank||0)+t.rollRate*dt,-.53,.53)
  t.lean=bank-t.bank
}

function restore(v,old){
  v.p=old.p;v.u=old.u;v.y=old.y;v.yaw=old.yaw
  v.spin=v.v=v.lateral=0;v.brake=true
}

// Try the small arcs available to a hinged axle before resolving an
// impact as a stop. A projecting corner can initially touch the leading
// face or the side depending on frame phase. Find the same separating
// pose in either case, or refuse if a second wall pins the other side.
function deflect(g,v,t,next,ball,contact,dt){
  const side=Math.sign(contact.z)||-Math.sign(contact.nz)
  if(!side||Math.abs(contact.z)<.59)return 0
  const limit=clamp(dt*6.67,.052,.076)
  const pose={p:next.p,u:next.u,y:t.y,id:t.id}
  const free=angle=>{
    pose.u=facing(next.yaw+side*angle)
    pose.p=add(ball,pose.u,-draw)
    return Math.abs(turn(v.yaw,next.yaw+side*angle))<topAngle&&
      !hit(g.space,pose,v.id,0,t.p)&&traversable(g.space,pose,v.id)
  }
  let l=0
  for(let i=1;i<=4;i++){
    let h=limit*i/4
    if(!free(h)){l=h;continue}
    for(let j=0;j<8;j++){
      const a=(h+l)*.5
      if(free(a))h=a
      else l=a
    }
    next.yaw+=side*h
    next.u=facing(next.yaw)
    next.p=add(ball,next.u,-draw)
    return h
  }
  return 0
}

// The joint is bilateral. A side-swipe can rotate the caravan about the
// ball. When the tongue folds too far or its tail is pinned, both bodies
// stop at the last legal pair of poses. The driver can pull forward again.
export function advanceTow(g,v,tow,old,dt){
  const {t,cargo}=tow,ball=hitch(v)
  const pose=followAxle(t,ball)
  const next={...pose,y:t.y,id:t.id}
  const previous=turn(old.yaw,t.yaw)
  const folding=()=>Math.abs(turn(v.yaw,next.yaw))>topAngle&&Math.abs(turn(v.yaw,next.yaw))>Math.abs(previous)
  const moving=dist2(t.p,next.p)>1e-14||dist2(t.u,next.u)>1e-14
  if(folding()||!traversable(g.space,next,v.id,false,moving&&g.driving===v.id?g:null)){
    const jack=folding()
    restore(v,old);t.v=t.lateral=t.angleRate=0
    if(jack&&g.time>=(g.bendAt||0)){
      g.message('Hitch at its limit · pull forward to straighten',2.7)
      g.bendAt=g.time+2.71
    }
    return
  }
  // A reversing caravan meets the bicycle before the tow car does.
  // Only a moving rig can shunt it. Hitch and placement probes stay pure.
  const contact=hit(g.space,next,v.id,0,t.p,deck=>{
    if(!deck?.plan?.cycle)return false
    const delta=sub(next.p,t.p)
    const body={id:t.id,v:dot(delta,next.u)/dt,lateral:dot(delta,normal(next.u))/dt,spin:turn(t.yaw,next.yaw)/dt}
    const kg=tow.mass+carSpec(v).kg+cargoWeight(g,'boot/'+v.id)+(v.id===g.driving?g.load:0)
    const recoil=brushBike(g,body,deck,kg,next.p,next.u,camper.x,camper.z)
    if(recoil==null)return false
    v.v+=recoil*dot(v.u,next.u)
    return true
  })
  if(contact){
    const {nx,nz,arm}=contact
    const speed=dot(sub(next.p,t.p),add([next.u[0]*nx,next.u[1]*nx],normal(next.u),nz))/dt
    const closing=Math.max(0,-speed-turn(t.yaw,next.yaw)*arm/dt)
    const slide=Math.abs(v.v)
    const world=add([next.u[0]*nx,next.u[1]*nx],normal(next.u),nz)
    const normalHit={...contact,x:-2.19,z:clamp(contact.z,-.85,.85),nx:dot(world,v.u),nz:dot(world,normal(v.u))}
    const angle=deflect(g,v,t,next,ball,contact,dt)
    const strike=angle?Math.min(closing,draw*angle*17.44):closing
    impact(g,v,normalHit,strike,slide,.53)
    if(!angle){
      restore(v,old);t.v=t.lateral=t.angleRate=0
      return
    }
    v.v*=Math.exp(-1.42*dt)
  }
  const delta=sub(next.p,t.p),rotation=turn(t.yaw,next.yaw)
  t.v=dot(delta,next.u)/dt;t.lateral=dot(delta,normal(next.u))/dt
  t.travel=(t.travel||0)+t.v*dt
  t.angleRate=decay(t.angleRate||0,rotation/dt,16,dt)
  t.bend=turn(v.yaw,next.yaw)
  t.p=next.p;t.u=next.u;t.yaw=next.yaw
  springs(g,t,v,cargo/camper.capacity,dt)
  g.space.reposition(t)
}
