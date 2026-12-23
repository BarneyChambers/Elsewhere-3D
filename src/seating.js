import {add,dist,dist2,dot,heading,facing,lerp,normal,sub,turn,clamp} from './geo.js'

const ease=t=>clamp(t)**2*(3-2*clamp(t))

// Keep the collision body in the aisle, behind tucked chairs and in
// front of free seats.
// The pelvis moves back onto the cushion during the authored transition.
// Interruptions and saved games can therefore always resume on solid ground.
function seatView(g,p,yaw){
  const view={eye:!!g.walkView,yaw:g.camYaw,pitch:g.pitch,previous:g.camYaw,tilt:g.pitch,time:0}
  if(g.walkView){
    // Follow the seated body only when looking into the backrest.
    // A sideways or forward glance belongs to the player.
    const angle=turn(g.camYaw,yaw)
    if(Math.abs(angle)<=Math.PI*.5)return null
    return {...view,to:g.camYaw+angle,down:clamp(g.pitch,-.25,.28)}
  }
  // Pick the unobstructed front quarter that needs the smallest orbit.
  let score=-Infinity,to=g.camYaw
  for(const angle of [2.23,-2.23,2.68,-2.68,Math.PI]){
    const a=yaw+angle,delta=turn(g.camYaw,a)
    const path=g.space.cast(p,g.y+1.24,add(p,facing(a),-3.3),g.y+1.44,.2)
    const value=path*3-Math.abs(delta)*.46
    if(value>score){score=value;to=g.camYaw+delta}
  }
  return {...view,to,down:.096}
}
export function sit(g,f){
  if(g.air||g.swimming||g.evading||g.vault||g.driving||g.attack>0||g.cooldown>0)return false
  const front=f.front,space=g.space
  const side=normal(front)
  let depth=f.stand?dot(front,sub(f.stand,f.p)):f.depth*.5+.438
  let across=f.stand?dot(side,sub(f.stand,f.p)):0
  const shift=clamp(dot(side,sub(g.p,f.p)),-f.span,f.span)
  const middle=add(f.p,front,depth)
  let spot
  for(const lane of f.stand?[across]:[shift,0,-f.span,f.span]){
    const q=add(middle,side,lane)
    const floor=space.ground(q,g.y)
    if(space.solid(q,floor,.334)||space.water(q,floor)||Math.abs(floor-f.floor)>.24)continue
    if(space.cast(g.p,g.y+.32,q,floor+.32,.278)<.998)continue
    if(dist2(space.move(g.p,sub(q,g.p),g.y,.33),q)<.004){spot=q;break}
  }
  // A return, floor lamp or coffee table can rule out the straight
  // approach. Allow a short diagonal sit from the occupied aisle if
  // the survivor can step directly to the cushion on this floor.
  if(!spot&&!f.stand&&f.room&&g.room?.id===f.room&&Math.abs(g.y-f.floor)<.12){
    const target=add(f.p,side,shift),delta=sub(g.p,target)
    const ahead=dot(front,delta),lane=dot(side,delta)
    if(ahead>f.depth/2+.334&&ahead<f.depth/2+1.07&&Math.abs(lane)<.735&&
      !space.solid(g.p,g.y,.334)&&!space.water(g.p,g.y)&&
      space.cast(g.p,g.y+.43,target,f.y,.109,f.id)>=.998){
      spot=g.p.slice()
      depth=ahead
      across=lane
    }
  }
  if(!spot){g.message(f.stand?'Come around behind the chair':'Come around to the front of the seat');return false}
  const distance=dist(g.p,spot),yaw=heading(front)
  const step=distance>.16?heading(sub(spot,g.p)):g.yaw
  g.seat={phase:'approach',time:0,seat:f,from:g.p.slice(),to:spot,yaw,step,heading:g.yaw,
    duration:Math.max(.12,distance/1.74,Math.abs(turn(g.yaw,yaw))*.128),depth,across,weight:0}
  g.velocity=[0,0];g.crouch=g.focus=g.sprint=false;g.gesture=null
  // Keep first-person table, stool and bench views under player control.
  if(!g.walkView||f.backrest)g.seat.view=seatView(g,spot,yaw)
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
  g.focus=g.sprint=g.crouch=false;g.volume=.39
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
  hiker:{above:.193,ahead:.191,rest:.658,z:-.200},
  'female-mechanic':{above:.204,ahead:.183,rest:.607,z:-.285},
  fisherman:{above:.23,ahead:.204,rest:.601,z:-.213}
}
export function seatedPose(g,actor){
  const s=g.seat
  if(!s?.weight)return
  const f=fit[actor.name]
  const p=actor.hips.position,w=s.weight
  const h=s.seat.y-g.y+f.above
  const z=s.seat.depth*.5-.32+f.ahead-s.depth
  if(s.across)p.x+=s.across*w
  p.z+=(z-f.z)*w
  p.y+=(h-f.rest)*w
  // Fade the excess root height from the transition clips at the cushion.
  p.y+=(h-p.y)*w*w*w
  actor.lowerBack.rotateX(.084*w)
}

