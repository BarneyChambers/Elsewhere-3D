import {bikeBounds,tipPose} from './balance.js'
import {add,clamp,dist,dist2,normal} from '../geo.js'
import {bodyContact} from '../body-contact.js'
import {coveredBridgeSupport} from '../levels.js'
import {roadContact} from '../road-grip.js'
import {roadWetness,poolAt,pooledTyre} from '../road-water.js'
import {roadBed} from '../road-plume.js'
import {slideDirt} from '../road-dirt.js'

// The passenger sits inboard of the hub. Match the outboard wheel in
// wheels.js for support, bank, grip, standing water and the visible track.
const lead=.308,offset=.396
export function sidecarTyre(p,q,u,side=normal(u)){
  return add(add(q,u,p.rear+lead),side,p.sideZ+offset)
}
export function sidecarLoad(p,kg,occupied){
  // About a quarter of the unladen outfit is in the chair assembly. Use
  // its moment about the bike's centreline, including the actual passenger.
  return (p.kg*.26+(occupied?74:0))*p.sideZ/(kg*(p.sideZ+offset))
}
function tyreScale(p,loose){
  const tread=p.kit.tyres
  return loose?(tread==='Off road'?1.19:tread==='Slick'?.76:1)*(p.trail?1.07:.934):
    tread==='Off road'?.954:tread==='Slick'?1.045:1
}
function contact(space,g,q,y,winter,wet,loss){
  const pool=poolAt(g,q,y)
  const s=roadContact(space,q,winter,wet>.66||pool>.66,y)
  return pooledTyre(s,pool,wet,loss)
}

// Two tyre patches carry the frame. A sidecar's outrigger controls roll
// separately. Use the lane at the bike's elevation on bridges and in tunnels.
export function contactPlane(space,v,p,weather,share=.16){
  const back=add(v.p,v.u,p.rear),nose=add(v.p,v.u,p.front)
  const level=q=>space.get(q)?space.height(q,v.y):v.y
  const a=level(back),b=level(nose)
  const ground=(a+b)*.5
  const pitch=clamp(Math.atan2(b-a,p.base),-.53,.53)
  const side=p.sidecar&&sidecarTyre(p,v.p,v.u),c=side&&level(side)
  const roll=side?clamp(Math.atan2(a+(b-a)*lead/p.base-c,p.sideZ+offset),-.3,.3):0
  if(!weather)return {pitch,roll,ground}
  const wet=roadWetness(weather)
  const winter=weather.packSnow>.48
  const loss=p.kit.tyres==='Slick'?.341:winter?.057:.188
  const rear=contact(space,weather,back,a,winter,wet,loss),front=contact(space,weather,nose,b,winter,wet,loss)
  const outer=side&&contact(space,weather,side,c,winter,wet,loss)
  const loose=rear.name!=='asphalt'||front.name!=='asphalt'
  const exposed=wet*(2-Number(!!rear.covered)-Number(!!front.covered))*.5
  let grip=(rear.grip+front.grip)*.5*tyreScale(p,loose)*(1-exposed*loss)
  let drag=(rear.drag+front.drag)*.5*(loose&&p.trail?.843:1)
  let rough=(rear.bump+front.bump)*.5
  if(outer&&(outer!==rear||outer!==front)){
    const soft=outer.name!=='asphalt'
    const sideGrip=outer.grip*tyreScale(p,soft)*(outer.covered?1:1-wet*loss)
    grip+=(sideGrip-grip)*share
    drag+=(outer.drag*(soft&&p.trail?.843:1)-drag)*share
    rough+=(outer.bump-rough)*share
  }
  const mixed=rear.name!==front.name||outer&&rear.name!==outer.name
  const same=rear.label===front.label&&(!outer||rear.label===outer.label)
  return {pitch,roll,ground,grip,rough,drag,surface:rear.name,label:mixed?'Mixed':same?rear.label:undefined,
    rear,front,outer}
}
export function settleBike(space,v,p,road=contactPlane(space,v,p)){
  v.pitch=road.pitch
  if(v.tip&&!p.sidecar){
    const shoulder=add(v.p,normal(v.u),Math.sign(v.tip))
    const high=space.get(shoulder)?space.height(shoulder,v.y):road.ground
    const cross=clamp(Math.atan(high-road.ground),-.31,.31)*clamp(Math.abs(v.tip)*1.68)
    v.bank=v.tip-Math.sign(v.tip)*cross
    const support=tipPose(p,v.tip,v.crank)
    v.pitch+=support.pitch
    const lift=support.height/(Math.cos(cross)*Math.cos(road.pitch))
    v.ride=clamp(road.ground-v.y,-.37,.37)+lift-.004
    return support
  }
  v.bank=p.sidecar?road.roll:v.lean||0
  // The tyre sidewall raises the ground contact as the bike banks.
  v.ride=clamp(road.ground-v.y,-.37,.37)-.006+p.width*.45*(1-Math.cos(v.bank))
}
// Pegs and fairings dig into loose ground. A hard surface loses friction
// in rain or snow, except on a covered level such as a bunker floor.
export function slideDrag(g,v,p,speed){
  const pool=poolAt(g,v.p,v.y)
  const wet=Math.max(pool,clamp(g.wet||0)),snow=clamp(g.packSnow||0)
  const road=roadContact(g.space,v.p,snow>.48,wet>.71,v.y)
  const resistance=p.pedal?8.4+.026*speed*speed:8.9+.02*speed*speed
  if(road.covered)return resistance*(1-.26*pool)
  if(road.name==='snow')return resistance*(.69-.12*wet)
  if(road.name!=='asphalt')return resistance*(1+.21*(road.drag-1)-.13*wet)
  return resistance*(1-.26*wet-.27*snow)
}

// Gravity projected onto the supporting plane, in the frame's horizontal
// axes. The visible bank includes the fall, so measure crossfall from
// the road. Ignore a discontinuity at a cliff, bridge or unloaded seam.
function driftDownhill(space,v,p,road,side,dt){
  if(!dt||v.v*v.v+v.lateral*v.lateral<.04**2)return
  const x=Math.tan(road.pitch)
  let z=0
  if(p.sidecar)z=-Math.tan(road.roll)
  else{
    const a=add(v.p,side,-.5),b=add(v.p,side,.5)
    if(space.get(a)&&space.get(b)){
      const left=space.height(a,v.y),right=space.height(b,v.y)
      if(Math.max(Math.abs(left-v.y),Math.abs(right-v.y))<.29)z=right-left
    }
  }
  const slope=x*x+z*z
  if(slope<1e-10||slope>.52**2)return
  const fall=9.81*dt/(1+slope)
  v.v-=fall*x
  v.lateral-=fall*z
}

// A rejected translation leaves the tyres at the last clear position.
// Gravity still turns the bike there unless the falling side meets a
// wall. A low kerb may stop the tyres without propping up the bars.
export function blockedBike(g,v,p,prior){
  v.v=v.lateral=v.spin=0
  if(v.fall&&!v.fall.hit&&Math.abs(v.tip)>Math.abs(prior)){
    const {w,d,h,offset}=bikeBounds(p,v.tip,v.crank)
    const centre=add(v.p,normal(v.u),offset)
    const braced=g.space.each(centre,Math.hypot(w,d)*.5+.24,s=>{
      if(s.entity||s.y+s.h<v.y+.37||s.y>v.y+h||coveredBridgeSupport(g.space,s,v.p,v.y,centre))return
      const c=bodyContact(centre,v.u,s,w*.5,d*.5)
      return c&&c.nz*Math.sign(v.tip)<-.5
    })
    if(braced){
      v.tip=prior
      delete v.fall
      g.fallingBikes.delete(v)
    }
  }
  settleBike(g.space,v,p)
}

// A loose cycle has neither a rider nor a car-sized roof. Its contact
// patch moves sideways as the frame falls onto the bars and the pedal.
export function slideBike(g,v,p,q,u,shunt,carry,dt){
  const space=g.space,side=normal(u)
  const {w,d,h,offset=0}=bikeBounds(p,v.tip,v.crank)
  let pinned=false
  for(let pass=0;pass<3;pass++){
    const centre=add(q,side,offset)
    let best,bumper,frame
    space.each(centre,Math.hypot(w,d)*.5+.24,s=>{
      if(s.entity===v.id||s.y+s.h<v.y+.06||s.y>v.y+h)return
      if(coveredBridgeSupport(space,s,v.p,v.y,q))return
      const c=bodyContact(centre,u,s,w*.5,d*.5)
      if(v.pushedBy&&s.entity===v.pushedBy){
        // After the bounce the engine case can still catch a bumper
        // while sliding. Once a wheel is over it, let the car ride over.
        const high=v.fall||!p.pedal&&v.v*v.v+v.lateral*v.lateral>16
        if(!pass&&!p.sidecar&&c&&(!bumper||c.depth>bumper.depth)&&
          (Math.abs(v.tip||0)<.85||high&&c.depth<.24))bumper=c
        return
      }
      if(!c)return
      const deck=s.entity&&space.decks.get(s.entity)
      if(deck?.plan?.cycle){
        // A leaning frame leaves space under the much wider bounds of
        // the bars. A solid wall always takes priority over that space.
        if(pinned||p.sidecar&&deck.v.pushedBy===v.id&&(deck.v.fall||deck.v.tip))return
        if(!frame||c.depth>frame.depth)frame=c
      }else if(!best||c.depth>best.depth)best=c
    })
    if(best)pinned=true
    else best=frame
    // Carry the frame ahead of the moving bumper until it folds down.
    // Walls always win, including on the recheck after this correction.
    if(bumper&&!best&&!pinned&&bumper.depth<.46){
      carry(g,v,p,u,bumper)
      q=add(add(q,u,bumper.nx*bumper.depth),side,bumper.nz*bumper.depth)
      continue
    }
    if(!best)break
    const {nx,nz,depth}=best
    if(pass||!best.entity||!shunt?.(g,v,p,centre,u,w,d,best.entity)){
      const inward=Math.min(0,v.v*nx+v.lateral*nz)
      v.v-=nx*inward;v.lateral-=nz*inward
      v.spin*=.35
    }
    q=add(add(q,u,nx*(depth+.001)),side,nz*(depth+.001))
    if(pass===2||dist2(q,v.p)>.52**2)return false
  }
  for(const point of [q,add(q,u,p.front),add(q,u,p.rear),...(p.sidecar?[sidecarTyre(p,q,u,side)]:[])]){
    if(!space.get(point)||space.water(point,v.y)||Math.abs(space.height(point,v.y)-v.y)>.52)return false
  }
  const old=v.p,axis=v.u
  v.y=space.height(q,v.y);v.p=q;v.u=u
  const road=contactPlane(space,v,p)
  driftDownhill(space,v,p,road,side,dt)
  const support=settleBike(space,v,p,road)
  if(!v.fall&&support?.along!=null){
    // Use the same resting peg as the visible cut, including yaw about
    // the tyre line. Neither a bounce nor a stationary fall drags it.
    const {along,across}=support
    const peg=add(add(q,u,along),side,across)
    const drag=dist(peg,add(add(old,axis,along),normal(axis),across))
    if(drag>.00001){
      const bed=roadBed(g,peg,v.y)
      if(bed&&Math.abs(bed.y-v.y)<.51)slideDirt(v,bed,drag)
    }
  }
  return true
}
function strike(g,v,c,speed){
  if(speed<2.7||g.carImpact&&g.time-g.carImpact.time<.234)return
  const intensity=clamp((speed-2)/17,.06,1)
  const loss=clamp((speed-2)**1.33*.834,1,100)
  const side=normal(v.u),pos=add(add(v.p,v.u,c.x),side,c.z)
  const out=add([v.u[0]*c.nx,v.u[1]*c.nx],side,c.nz)
  g.carImpact={id:v.id,time:g.time,speed,p:pos,y:v.y+.55,out,x:c.x,z:c.z,intensity}
  g.damageCar(loss)
  g.sound('crash',pos,.195+.805*intensity,v.y)
  g.horde.hear(pos,26+65*intensity,1.7,false,v.y,null,v.id)
  if(!v.hp)g.message('Bike disabled · use a repair kit',4)
  else if(loss>7)g.message('Impact · '+Math.ceil(v.hp)+'% condition',1.9)
}

// The narrow frame, bars and sidecar need different outlines. Resolve a
// grazing strike along the wall so a kerb doesn't stop the rider dead.
export function advanceBike(g,v,p,q,u,brush){
  const space=g.space,side=normal(u)
  for(let pass=0;pass<4;pass++){
    let best
    const rider=add(q,u,p.seatX),bars=add(q,u,p.barX)
    const car=p.sidecar&&add(add(q,u,-.193),side,p.sideZ)
    const half=p.pedal?.149:p.kit.panniers?.364:.207
    space.each(q,p.sidecar?2.18:p.F+.49,s=>{
      if(s.entity===v.id||s.y+s.h<v.y+.085||s.y>v.y+Math.max(p.top,p.seat+.98))return
      if(coveredBridgeSupport(space,s,v.p,v.y,q))return
      const contact=(pt,l,w)=>{
        const c=bodyContact(pt,u,s,l,w)
        if(!c)return
        if(s.entity&&brush){
          const recoil=brush(space.decks.get(s.entity),pt,u,l,w)
          if(recoil!=null){
            v.v+=recoil
            strike(g,v,c,Math.abs(recoil))
            return
          }
        }
        if(!best||c.depth>best.depth)best=c
      }
      if(s.y<v.y+Math.max(p.rr,p.fr)*2+.166)contact(q,p.F-.029,half)
      contact(rider,.37,.273)
      if(s.y<v.y+p.top&&s.y+s.h>v.y+p.barY-.28)contact(bars,.181,p.handleW+.044)
      if(car&&s.y<v.y+1.1)contact(car,.881,.47)
    })
    if(!best)break
    const {nx,nz,depth}=best
    const close=-v.v*nx
    if(close>0){
      strike(g,v,best,close)
      v.v*=1-clamp(nx*nx+.036)
    }
    q=add(add(q,u,nx*(depth+.001)),side,nz*(depth+.001))
    if(pass===3||dist2(q,v.p)>.61**2){
      v.v=0;return false
    }
  }
  for(const point of [q,add(q,u,p.front),add(q,u,p.rear),...(p.sidecar?[add(q,side,p.sideZ),sidecarTyre(p,q,u,side)]:[])]){
    if(!space.get(point)){
      g.waitingTerrain=point;v.v=0;return false
    }
    if(space.water(point,v.y)||Math.abs(space.height(point,v.y)-v.y)>.77){
      v.v=0;return false
    }
  }
  v.y=space.height(q,v.y);v.p=q;v.u=u
  return true
}
