import {dist2,turn} from './geo.js'
import {carrySwimmer} from './swim.js'
import {stride} from './pace.js'
import {advanceDrive,applyDrive,driveBaseline,motorInput,replayDrive} from './vehicle-replay.js'
import {PassengerMotion} from './passenger-motion.js'
import {helmInput,replayHelm} from './boats/replay.js'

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
    if(g.passenger||g.helmSeat>0)return
    if(this.steps.length>=240)this.steps.shift()
    this.current={seq,dt,jump:!!input.jump,low:g.crouch,seat:g.driving,
      helm:g.helm?.id,input:g.helm?helmInput(input):g.driving&&motorInput(input),at:g.time}
    this.steps.push(this.current)
    g.motionHistory=this
  }
  stride(motion,vel,air,attack,afloat){
    if(this.current)Object.assign(this.current,{motion,vel,air,attack,afloat})
  }
  finish(){this.current=null}
  motor(g,input,dt){
    if(!this.base||this.base.car.id!==g.driving)return false
    this.drive??=replayDrive(g,this.base,g.time-dt,[])
    advanceDrive(g,this.base,this.drive,input,dt)
    return true
  }
  reconcile(g,f,ack,seconds,reset){
    const steps=this.steps
    while(steps.length&&(steps[0].seq<ack||steps[0].at<g.time-1))steps.shift()
    this.drive=null
    if(g.helm){
      this.base=this.rider=null
      const from=g.p
      this.authority=g.helm.p.slice()
      replayHelm(g,f,steps,ack,seconds,reset)
      this.target=g.p.slice()
      this.error=Math.sqrt(dist2(from,this.target))
      if(!reset&&this.error>.04)this.corrections++
      if(!reset&&this.error>.16)this.visible++
      if(reset||this.error>6)this.resets++
      return
    }
    this.base=driveBaseline(g,f,reset?null:this.base)
    if(g.passenger&&this.base){
      this.rider??=new PassengerMotion()
      this.rider.receive(f,this.base,reset)
      if(!f.transport)applyDrive(g,this.base)
    }else this.rider=null
    const car=g.driving&&this.base,commands=[]
    let p=f.p.slice(),skip=seconds||0,yaw=f.yaw,vertical=f.actor.vertical,air=f.actor.air
    const velocity=f.velocity.slice()
    let speed=f.speed,y=f.y
    if(reset||f.dead||g.passenger||g.flight||g.pilot)steps.length=0
    for(const step of steps){
      if(step.helm||step.seat!==g.driving)continue
      const dt=step.dt-(step.seq===ack?Math.min(skip,step.dt):0)
      skip=Math.max(0,skip-step.dt)
      if(dt<=1e-6)continue
      if(car&&step.input){
        commands.push({input:step.input,dt})
      }else if(step.motion&&!car){
        stride(velocity,step.motion,step.vel,step.air,step.attack,dt)
        const delta=[velocity[0]*dt,velocity[1]*dt]
        if(step.afloat)carrySwimmer(g.space,p,delta,dt)
        const next=g.space.move(p,delta,y,.33,step.low?1.24:1.74)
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
    if(car){
      // A stalled server clock can repeat the same local timestamp.
      // Bound residual work by actual command durations as well.
      let remaining=1
      for(let i=commands.length-1;i>=0;i--){
        if(commands[i].dt>=remaining){
          commands[i].dt=remaining
          commands.splice(0,i)
          break
        }
        remaining-=commands[i].dt
      }
      const result=this.drive=commands.length?replayDrive(g,car,f.time,commands):null
      this.target=(result||car).car.p.slice()
      this.error=Math.sqrt(dist2(g.p,this.target))
      if(!reset&&this.error>.04)this.corrections++
      if(!reset&&this.error>.16)this.visible++
      if(reset||this.error>6)this.resets++
      // Correct the entire chassis and hitch together. Blending position
      // separately would push it back through a wall after an impulse.
      g.velocity=velocity;g.speed=speed
      applyDrive(g,car,result)
      return
    }
    this.target=p
    const error=this.error=Math.sqrt(dist2(g.p,p))
    const hard=reset||f.dead||g.passenger||error>2.5
    const k=hard?1:error<.025&&speed>.01?0:error>.65?.55:.22
    if(!reset&&error>.04)this.corrections++
    if(!reset&&error*k>.16)this.visible++
    if(hard)this.resets++
    g.p=[g.p[0]+(p[0]-g.p[0])*k,g.p[1]+(p[1]-g.p[1])*k]
    if(hard||!steps.length)g.yaw+=turn(g.yaw,yaw)*(hard?1:.32)
    if(hard||Math.abs(y-g.y)>.3||!air&&!steps.length)g.y=y
    g.velocity=velocity
    g.speed=speed
    g.air=air
    g.vertical=vertical
    if(g.passenger&&this.base){
      // Keep the full-precision vehicle position on receipt and whenever
      // no timed peer pose is available between frames.
      const v=this.base.car
      g.p=v.p.slice();g.y=v.y;g.yaw=v.yaw
      this.target=v.p
    }
  }
}
