import {tipPose} from './balance.js'
import {add,clamp,dist2,normal} from '../geo.js'
import {bodyContact} from '../body-contact.js'
import {coveredBridgeSupport} from '../levels.js'
import {roadContact} from '../road-grip.js'

// Two tyre patches carry the frame. A sidecar's outrigger controls roll
// separately. Use the lane at the bike's elevation on bridges and in tunnels.
export function contactPlane(space,v,p,weather){
  const back=add(v.p,v.u,p.rear),nose=add(v.p,v.u,p.front)
  const level=q=>space.get(q)?space.height(q,v.y):v.y
  const a=level(back),b=level(nose)
  const ground=(a+b)*.5
  const pitch=clamp(Math.atan2(b-a,p.base),-.53,.53)
  const roll=p.sidecar?clamp(Math.atan2(ground-level(add(v.p,normal(v.u),p.sideZ)),p.sideZ),-.3,.3):0
  if(!weather)return {pitch,roll,ground}
  const wet=clamp(((weather.wet||0)-.25)*1.42)
  const winter=weather.packSnow>.48
  const rear=roadContact(space,back,winter,wet>.66,a),front=roadContact(space,nose,winter,wet>.66,b)
  const loose=rear.name!=='asphalt'||front.name!=='asphalt'
  const tread=p.kit.tyres
  const traction=loose?(tread==='Off road'?1.19:tread==='Slick'?.76:1)*(p.trail?1.07:.934):
    tread==='Off road'?.954:tread==='Slick'?1.045:1
  const exposed=wet*(2-Number(!!rear.covered)-Number(!!front.covered))*.5
  const grip=(rear.grip+front.grip)*.5*traction*(1-exposed*(tread==='Slick'?.341:winter?.057:.188))
  const drag=(rear.drag+front.drag)*.5*(loose&&p.trail?.843:1)
  const rough=(rear.bump+front.bump)*.5
  return {pitch,roll,ground,grip,rough,drag,surface:rear.name,
    label:rear.name!==front.name?'Mixed':rear.label===front.label?rear.label:undefined}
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
    return
  }
  v.bank=p.sidecar?road.roll:v.lean||0
  // The tyre sidewall raises the ground contact as the bike banks.
  v.ride=clamp(road.ground-v.y,-.37,.37)-.006+p.width*.45*(1-Math.cos(v.bank))
}
function strike(g,v,c,speed){
  if(speed<2.7||g.carImpact&&g.time-g.carImpact.time<.234)return
  const intensity=clamp((speed-2)/17,.06,1)
  const loss=clamp((speed-2)**1.33*.834,1,100)
  const side=normal(v.u),pos=add(add(v.p,v.u,c.x),side,c.z)
  const out=add([v.u[0]*c.nx,v.u[1]*c.nx],side,c.nz)
  g.carImpact={id:v.id,time:g.time,speed,p:pos,y:v.y+.55,out,x:c.x,z:c.z,intensity}
  g.damageCar(loss)
  g.sound('crash',pos,.195+.805*intensity)
  g.horde.hear(pos,26+65*intensity,1.7)
  if(!v.hp)g.message('Bike disabled · use a repair kit',4)
  else if(loss>7)g.message('Impact · '+Math.ceil(v.hp)+'% condition',1.9)
}

// The narrow frame, bars and sidecar need different outlines. Resolve a
// grazing strike along the wall so a kerb doesn't stop the rider dead.
export function advanceBike(g,v,p,q,u){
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
        if(c&&(!best||c.depth>best.depth))best=c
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
  for(const point of [q,add(q,u,p.front),add(q,u,p.rear),...(p.sidecar?[add(q,side,p.sideZ)]:[])]){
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
