import {dist2,turn} from './geo.js'
import {stride} from './pace.js'

// Each held command spans zero or more local substeps. The authoritative
// acknowledgement includes the time actually integrated under that command.
// Replay the residual, including frames between two network sends.
export class MovementHistory{
  steps=[]
  corrections=0
  visible=0
  resets=0
  error=0
  record(g,input,dt,seq){
    if(this.steps.length>=240)this.steps.shift()
    const v=g.driving&&g.vehicles[g.driving]
    this.current={seq,dt,jump:!!input.jump,low:g.crouch,seat:g.driving,
      p:v&&v.p.slice(),yaw:v&&v.yaw,at:g.time}
    this.steps.push(this.current)
    g.motionHistory=this
  }
  stride(motion,vel,air,attack){
    if(this.current)Object.assign(this.current,{motion,vel,air,attack})
  }
  finish(g){
    const step=this.current,v=step?.seat&&g.vehicles[step.seat]
    if(v&&step.p&&g.driving===step.seat){
      step.dx=v.p[0]-step.p[0];step.dz=v.p[1]-step.p[1];step.turn=turn(step.yaw,v.yaw)
    }
    this.current=null
  }
  reconcile(g,f,ack,seconds,reset){
    const steps=this.steps
    while(steps.length&&(steps[0].seq<ack||steps[0].at<g.time-1))steps.shift()
    const car=g.driving&&g.vehicles[g.driving]
    let p=f.p.slice(),skip=seconds||0,yaw=f.yaw,vertical=f.actor.vertical,air=f.actor.air
    const velocity=f.velocity.slice()
    let speed=f.speed,y=f.y
    if(reset||f.dead||g.passenger||g.flight||g.pilot)steps.length=0
    for(const step of steps){
      if(step.seat!==g.driving)continue
      const dt=step.dt-(step.seq===ack?Math.min(skip,step.dt):0)
      skip=Math.max(0,skip-step.dt)
      if(dt<=1e-6)continue
      if(car&&step.dx!=null){
        const fraction=dt/step.dt
        p=[p[0]+step.dx*fraction,p[1]+step.dz*fraction]
        yaw+=step.turn*fraction
        speed=g.speed
      }else if(step.motion&&!car){
        stride(velocity,step.motion,step.vel,step.air,step.attack,dt)
        const next=g.space.move(p,[velocity[0]*dt,velocity[1]*dt],y,.33,step.low?1.24:1.74)
        speed=Math.sqrt(dist2(p,next))/dt
        p=next
        if(step.jump&&!air&&!step.low&&!g.swimming&&!g.focus){air=true;vertical=4.08}
        if(air){
          vertical-=12.25*dt
          y+=vertical*dt
          const floor=g.space.ground(p,y)
          if(y<=floor){air=false;y=floor;vertical=0}
        }
      }
    }
    this.authority=f.p
    this.target=p
    const error=this.error=Math.sqrt(dist2(g.p,p))
    const hard=reset||f.dead||g.passenger||error>(car?6:2.5)
    const k=hard?1:error<.025&&speed>.01?0:error>.65?.55:.22
    if(!reset&&error>.04)this.corrections++
    if(!reset&&error*k>.16)this.visible++
    if(hard)this.resets++
    g.p=[g.p[0]+(p[0]-g.p[0])*k,g.p[1]+(p[1]-g.p[1])*k]
    if(hard||car||!steps.length)g.yaw+=turn(g.yaw,yaw)*(hard?1:.32)
    if(hard||Math.abs(y-g.y)>.3||!air&&!steps.length)g.y=y
    if(car&&!hard&&steps.length){
      car.p=g.p.slice();car.yaw=g.yaw
      car.u=[Math.sin(g.yaw),-Math.cos(g.yaw)]
      g.space.reposition(car)
    }
    g.velocity=car&&!hard?g.velocity:velocity
    g.speed=speed
    g.air=air
    g.vertical=vertical
  }
}
