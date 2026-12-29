import {add,dist,dist2,dot,heading,facing,lerp,normal,sub,turn,clamp} from './geo.js'
import {strideNoise} from './action-noise.js'

const ease=t=>clamp(t)**2*(3-2*clamp(t))

// Keep the collision body in the aisle, behind tucked chairs and in
// front of free seats.
// The pelvis moves back onto the cushion during the authored transition.
// Interruptions and saved games can therefore always resume on solid ground.
// Camera and body settle by the seat height. A bar stool leaves the
// eyes roughly a handspan higher than an ordinary bench.
export const seatDrop=(seat,y)=>.337-clamp(seat.y-y-.492,0,.253)
function seatView(g,p,yaw,seat,depth){
  const view={eye:!!g.walkView,yaw:g.camYaw,pitch:g.pitch,previous:g.camYaw,tilt:g.pitch,time:0}
  if(g.walkView){
    // Follow the seated body only when looking into the backrest.
    // A sideways or forward glance belongs to the player.
    const angle=turn(g.camYaw,yaw)
    if(Math.abs(angle)<=Math.PI*.5)return null
    return {...view,to:g.camYaw+angle,down:clamp(g.pitch,-.25,.28)}
  }
  // Test the actual seated boom. A clear standing view of a high stool
  // may be blocked by a counter once the survivor sits down. At a desk,
  // favour the aisle side instead of looking out through a monitor.
  const room=!!g.room,reach=room?1.96:3.38
  const lift=g.y+1.23-seatDrop(seat,g.y)
  const down=seat.stand?.269:seat.y-g.y>.605?.174:.108
  const target=seat.stand?add(seat.p,seat.front,.105):add(p,seat.front,.23-depth)
  const shoulder=(g.shoulder??1)*(room?.31:.46)*.29
  const angles=seat.stand?[1.21,-1.21,.867,-.867,.493,-.493,0]:[2.23,-2.23,2.68,-2.68,Math.PI,1.78,-1.78]
  let score=-Infinity,to=g.camYaw
  for(const angle of angles){
    const a=yaw+angle,delta=turn(g.camYaw,a)
    const u=facing(a),aim=add(target,normal(u),shoulder)
    const end=add(aim,u,-reach*Math.cos(down))
    const path=g.space.cast(p,lift,end,lift+reach*Math.sin(down),.21)
    const side=seat.stand?.46*Math.abs(Math.sin(angle)):0
    const value=path*3+side-Math.abs(delta)*.297
    if(value>score){score=value;to=g.camYaw+delta}
  }
  return {...view,to,down}
}
// A public gathering needs to know whether the actual sit can finish
// before accepting the seat. Keep one collision and diagonal policy.
export function seatApproach(space,p,y,room,f){
  const front=f.front
  const side=normal(front)
  let depth=f.stand?dot(front,sub(f.stand,f.p)):f.depth*.5+.438
  let across=f.stand?dot(side,sub(f.stand,f.p)):0
  const shift=clamp(dot(side,sub(p,f.p)),-f.span,f.span)
  const middle=add(f.p,front,depth)
  let spot
  for(const lane of f.stand?[across]:[shift,0,-f.span,f.span]){
    const q=add(middle,side,lane)
    const floor=space.ground(q,y)
    if(space.solid(q,floor,.334)||space.water(q,floor)||Math.abs(floor-f.floor)>.24)continue
    if(space.cast(p,y+.32,q,floor+.32,.278)<.998)continue
    if(dist2(space.move(p,sub(q,p),y,.33),q)<.004){spot=q;break}
  }
  // A return, floor lamp or coffee table can rule out the straight
  // approach. Allow a short diagonal sit from the occupied aisle if
  // the survivor can step directly to the cushion on this floor.
  if(!spot&&!f.stand&&f.room&&room?.id===f.room&&Math.abs(y-f.floor)<.12){
    const target=add(f.p,side,shift),delta=sub(p,target)
    const ahead=dot(front,delta),lane=dot(side,delta)
    if(ahead>f.depth/2+.334&&ahead<f.depth/2+1.07&&Math.abs(lane)<.735&&
      !space.solid(p,y,.334)&&!space.water(p,y)&&
      space.cast(p,y+.43,target,f.y,.109,f.id)>=.998){
      spot=p.slice()
      depth=ahead
      across=lane
    }
  }
  return {front,spot,depth,across}
}
export function sit(g,f){
  if(g.air||g.swimming||g.evading||g.vault||g.driving||g.attack>0||g.cooldown>0)return false
  const {front,spot,depth,across}=seatApproach(g.space,g.p,g.y,g.room,f)
  if(!spot){g.message(f.stand?'Come around behind the chair':'Come around to the front of the seat');return false}
  const distance=dist(g.p,spot),yaw=heading(front)
  const step=distance>.16?heading(sub(spot,g.p)):g.yaw
  g.seat={phase:'approach',time:0,seat:f,from:g.p.slice(),to:spot,yaw,step,heading:g.yaw,
    duration:Math.max(.12,distance/1.74,Math.abs(turn(g.yaw,yaw))*.128),depth,across,weight:0}
  g.velocity=[0,0];g.crouch=g.focus=g.sprint=false;g.gesture=null
  // Keep first-person table, stool and bench views under player control.
  if(!g.walkView||f.backrest)g.seat.view=seatView(g,spot,yaw,f,depth)
  return true
}

export function stand(g,hurry=false){
  const s=g.seat
  if(!s)return
  if(s.phase==='approach'||s.phase==='enter'&&s.time<.22){g.seat=null;return}
  if(s.phase==='exit'){if(hurry)s.hurry=true;return}
  if(s.phase==='enter'&&s.time<.67){s.cancel=true;return}
  s.phase='exit';s.time=0;s.hurry=hurry
}

export function seatWeight(phase,time){
  if(phase==='enter')return ease((time-.19)/.45)
  if(phase==='exit')return 1-ease((time-.095)/.52)
  return phase==='idle'?1:0
}

export function restStep(g,input,dt){
  const s=g.seat
  g.focus=g.sprint=g.crouch=false;g.volume=0
  const danger=g.stagger>0||g.horde.nearest<2.41
  if((input.hit||input.a||input.d||input.w||input.s)&&s.time>.1||danger)stand(g,true)
  if(!g.seat){g.speed=0;return}
  const v=s.view
  if(v){
    // A manual orbit immediately takes over, including keyboard look.
    if(!!g.walkView!==v.eye||g.camYaw!==v.previous||g.pitch!==v.tilt)s.view=null
    else{
      v.time+=dt
      const t=ease(v.time/(s.duration+.46))
      g.camYaw=v.previous=v.yaw+(v.to-v.yaw)*t
      g.pitch=v.tilt=v.pitch+(v.down-v.pitch)*t
      if(t>=1)s.view=null
    }
  }
  s.time+=dt*(s.hurry?2.58:1)
  if(s.phase==='approach'){
    const f=clamp(s.time/s.duration)
    const q=lerp(s.from,s.to,f)
    const next=g.space.move(g.p,sub(q,g.p),g.y,.33)
    if(dist2(next,q)>.005){g.seat=null;g.speed=0;return}
    g.speed=dist(next,g.p)/dt
    g.volume=strideNoise(g,true)
    g.p=next;g.y=g.space.ground(g.p,g.y)
    const walking=s.heading+turn(s.heading,s.step)*ease(f*3.11)
    g.yaw=walking+turn(walking,s.yaw)*ease((f-.41)/.59)
    if(f>=1){s.phase='enter';s.time=0}
    return
  }
  g.yaw=s.yaw;g.speed=0
  if(s.phase==='enter'){
    s.weight=seatWeight(s.phase,s.time)
    if(s.cancel&&s.time>=.67){stand(g,true);return}
    if(s.time>=1){s.phase='idle';s.time=0}
  }else if(s.phase==='idle'){
    if(input.jump)g.sleep(30)
    if(g.dead)return
    g.stamina=Math.min(g.staminaLimit,g.stamina+dt*24)
    g.energy=Math.min(100,g.energy+dt*.29)
    if(g.mood<75)g.mood=Math.min(75,g.mood+dt*.14)
  }else{
    s.weight=seatWeight(s.phase,s.time)
    if(s.time>=.84)g.seat=null
  }
}

// Sampled from the three skinned pelvis shapes and the seated poses. The
// anatomical joint is above the actual lower surface of the trousers.
const fit={
  hiker:{above:.222,ahead:.191,rest:.658,z:-.200},
  'female-mechanic':{above:.227,ahead:.183,rest:.607,z:-.285},
  fisherman:{above:.252,ahead:.204,rest:.601,z:-.213}
}
// Both releases, including the immediate turn after a cancelled sit,
// travel the same arc backwards. Finish planting before that turn.
export function seatBeat(s){
  return s.phase==='exit'?.74-s.time:s.phase==='enter'?s.time:.74
}
// The island frame and separate bar stool have distinct footprints.
// Check the depth as well as the height so a bench above a sloping
// pavement never inherits a brass foot rail. Both travel to peers.
export function stoolSeat(s,y){
  return s.seat.y-y>.605&&Math.abs(s.seat.depth-(s.depth<0?.386:.577))<.006
}
export function seatedPose(g,actor,clothes){
  const s=g.seat
  if(!s||s.phase==='approach')return
  const f=fit[actor.name]
  const p=actor.hips.position,w=s.weight
  const t=seatBeat(s),tucked=s.depth<0
  const high=stoolSeat(s,g.y)
  const h=s.seat.y-g.y+f.above+(clothes?.padding??0)
  const packed=high?0:clothes?.pack??0
  const z=s.seat.depth*.5-.32+f.ahead-s.depth
  if(packed){
    // Shift forward and hinge at the hips so a full pack clears
    // the raised back, including the lowest slat on street benches.
    const pack=packed*(tucked?ease((t-.264)/.246):ease((t-.394)/.263))
    actor.hips.rotateX((tucked?.442:.127)*pack)
    actor.lowerBack.rotateX((tucked?.218:.212)*pack)
    actor.head.rotateX(-(tucked?.53:.256)*pack)
  }
  if(tucked){
    // A desk or dining chair is approached from behind. Step beside
    // the upright before turning in, keeping the capsule in the aisle.
    const side=s.across<0?-1:1
    const out=ease((t-.099)/.228),across=ease((t-.361)/.285)
    const open=out*(1-across)
    p.x+=out*(s.across-side*.527*(1-across))
    const desk=s.seat.depth>.46
    const belt=desk?(actor.name==='fisherman'?.046:.019):0
    const inset=high?.004:-.049+.055*packed-belt*(1-packed)
    p.z+=ease((t-.166)/.313)*(z+inset-p.z)
    const sit=ease((t-.47)/.199)
    p.y+=(1.011-p.y)*open
    p.y+=(h-p.y)*sit
    actor.hips.rotateY(-side*.282*open)
    actor.chest.rotateY(side*.214*open)
    actor.lowerBack.rotateX(-.21*open+(high?.187:.084)*sit)
    return
  }
  if(!w)return
  if(s.across)p.x+=s.across*w
  p.z+=(z-f.z+(high?-.072:packed*(s.seat.depth<.71?.081:.057)))*w
  p.y+=(h-f.rest)*w
  // Fade the excess root height from the transition clips at the cushion.
  p.y+=(h-p.y)*w*w*w
  const load=Math.sin(Math.PI*clamp((t-.19)/.429))**2
  p.x+=.024*load
  actor.lowerBack.rotateZ(-.087*load)
  actor.lowerBack.rotateX(.084*w)
}

