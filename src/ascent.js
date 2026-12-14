import {RUN_SPEED,WALK_SPEED,mobility,exert} from './pace.js'
import {local,onStair,storey,stairHeight} from './stairs.js'
import {dist,heading,sub,turn,decay,clamp} from './geo.js'

// Follow two flights and the landing at street speed. Both the manual and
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
  // Enter at a run without having to release W first. A fresh direction,
  // jump, attack or E still hands control back immediately.
  a.forwardHeld??=input.w
  if(!input.w)a.forwardHeld=false
  if(input.w&&!a.forwardHeld||input.s||input.a||input.d||input.jump||input.hit||g.stagger||g.evading||g.air){
    g.climbing=null;g.sprint=false
    return false
  }
  const {s,sign,points}=a
  if(g.stamina<2)g.exhausted=true
  if(g.stamina>21)g.exhausted=false
  const run=g.sprint=!g.exhausted&&!input.slow
  const speed=(run?RUN_SPEED:WALK_SPEED)*mobility(g)*(1-g.horde.tangle)
  // Carry residual travel across corners. Rounding down to one waypoint a
  // frame makes the same landing take far longer at low frame rates.
  let budget=speed*dt,path=0
  while(a.i<points.length&&budget>1e-6){
    const target=points[a.i],v=sub(target,g.p),d=dist(g.p,target)
    if(d<.002){a.i++;continue}
    const travel=Math.min(d,budget),k=travel/d,old=g.p
    g.p=g.space.move(old,[v[0]*k,v[1]*k],g.y,.33,1.74)
    const actual=dist(old,g.p)
    path+=actual;budget-=travel
    g.y=decay(g.y,stairHeight(s,g.p,g.y),37,travel/speed)
    const yaw=heading(v),step=travel/speed
    g.yaw+=turn(g.yaw,yaw)*clamp(step*19)
    if(!input.looking){
      g.camYaw+=turn(g.camYaw,yaw)*clamp(step*10.4)
      const flat=a.i>=3&&a.i<=6
      g.pitch=decay(g.pitch,flat?.317:sign>0?.127:.493,6,step)
    }
    if(dist(g.p,target)>.002)break
    a.i++
  }
  g.speed=path/dt;g.stats.distance+=path
  g.volume=path<.003?1.24:(run?25:10)*(g.equip.feet==='trainers'?.64:1)
  if(run)exert(g,path/speed)
  else g.stamina=Math.min(g.staminaLimit,g.stamina+dt*7.3)
  a.stuck=g.speed<.16?a.stuck+dt:0
  if(a.i===points.length||a.stuck>.19){
    g.climbing=null;g.sprint=false;g.speed=0;g.volume=1.24;g.updateContext()
  }
  return true
}
