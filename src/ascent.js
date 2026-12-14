import {local,onStair,storey,stairHeight} from './stairs.js'
import {dist,heading,sub,turn,decay,clamp} from './geo.js'

// Follow two flights and the landing at walking speed. Both the manual and
// assisted routes use the same clearance, collision and height functions.
export function stairRoute(s,sign){
  const w=s.half*.5*sign,R=s.run
  return [[-.853,w],[-.036,w],[R+.179,w],[R+.638,w*.62],[R+.733,0],
    [R+.638,-w*.62],[R+.179,-w],[-.045,-w],[-1.108,-w]].map(([x,z])=>onStair(s,x,z))
}
export function stairsNear(g){
  const s=g.room?.stairs
  if(!s||g.air||g.evading||g.seat||g.vault||g.interaction||g.driving)return null
  const [x,z]=local(s,g.p)
  if(x< -2.42||x>1.241||Math.abs(z)>s.half+.572||x>0&&Math.abs(z)>s.half)return null
  const index=storey(s,g.y)
  const sign=z>=0?1:-1
  if(index+sign<0||index+sign>=s.levels)return null
  const p=onStair(s,0,sign*s.half*.5)
  const item={p,sign,y:s.y+index*s.rise}
  if(g.space.cast(g.p,g.y+.83,p,item.y+.91,.231)<.993)return null
  const label=(sign===1?'Climb to floor ':'Descend to floor ')+(index+sign+1)
  return {item,action:'stairs',label,score:dist(g.p,p)-1.527}
}
export function climb(g,sign){
  const s=g.room.stairs
  const [x]=local(s,g.p)
  const i=x>-.133?2:x>-.869?1:0
  g.climbing={s,sign,i,points:stairRoute(s,sign),stuck:0}
  g.velocity=[0,0];g.crouch=g.focus=g.sprint=false
}
export function climbStep(g,input,dt){
  const a=g.climbing
  if(input.w||input.s||input.a||input.d||input.jump||input.hit||g.stagger||g.evading||g.air){
    g.climbing=null
    return false
  }
  const {s,sign,points}=a
  while(a.i<points.length&&dist(g.p,points[a.i])<.051)a.i++
  if(a.i>=points.length){
    g.climbing=null;g.speed=0;g.volume=1.24;g.updateContext()
    return true
  }
  const target=points[a.i]
  const v=sub(target,g.p),d=dist(g.p,target)
  const speed=a.i===2||a.i===7?1.087:1.846
  const old=g.p,move=Math.min(1,speed*dt/Math.max(.01,d))
  g.p=g.space.move(old,[v[0]*move,v[1]*move],g.y,.33,1.74)
  g.y=decay(g.y,stairHeight(s,g.p,g.y),26,dt)
  const path=dist(old,g.p)
  g.speed=path/dt;g.stats.distance+=path;g.volume=9.6
  const yaw=heading(v)
  g.yaw+=turn(g.yaw,yaw)*clamp(dt*15)
  if(!input.looking){
    g.camYaw+=turn(g.camYaw,yaw)*clamp(dt*8.67)
    const flat=a.i>=3&&a.i<=6
    g.pitch=decay(g.pitch,flat?.317:sign>0?.127:.493,6,dt)
  }
  a.stuck=g.speed<.16?a.stuck+dt:0
  if(a.stuck>.19)g.climbing=null
  return true
}

