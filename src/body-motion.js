import {Euler,Quaternion} from 'three'
import {clamp,decay,turn} from './geo.js'
import {coasting,steps} from './ground-motion.js'
import {deckFloor} from './mantle.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const pulse=(t,start,peak,end)=>smooth((t-start)/(peak-start))*smooth((end-t)/(end-peak))
const gravity=12.25

// These offsets are local to the imported skeleton. The camera, capsule,
// interaction targets and saved character transform stay in world space.
// Reuse the last *solved* local pose, including the hand IK. An interrupt
// clears the interaction immediately. Only its visual residual decays, and
// a new action always owns the bones on its first frame.
export class ReachRelease{
  constructor(actor){
    this.bones=actor.mesh.skeleton.bones.map(b=>[b,b.quaternion.clone()])
    this.root=actor.hips.position.clone()
    this.origin=actor.root.position.clone()
    this.turn=actor.root.quaternion.clone()
    this.reset()
  }
  reset(){this.bike=this.pending=false;this.weight=0;this.age=Infinity}
  advance(g,dt){
    if(g.interaction||g.air||g.vault||g.dead||g.board||g.driving||g.helm||g.evading||g.stagger||
      g.attack||g.swimming||g.seat||g.focus||g.effects?.toss||g.melee?.active){this.reset();return}
    if(this.pending){
      this.age=0;this.pending=false
    }
    if(!Number.isFinite(this.age))return
    this.age+=dt
    this.weight=1-smooth(this.age/this.duration)
  }
  save(actor,f){
    if(!f?.gesture||f.progress>=.92)return
    this.capture(actor,actor.poseYaw,f.name==='Fixing_Kneeling'?.283:.206)
  }
  // A lifted bike can drop back into the player's space. The capsule
  // steps clear at once. Keep the visual position in world coordinates
  // so the character can finish stepping back without a one-frame jump.
  startLift(actor,g){
    this.origin.set(g.p[0],g.y,g.p[1]).sub(actor.root.position)
  }
  finishLift(actor,b){
    this.origin.add(actor.root.position)
    this.turn.copy(actor.root.quaternion)
    this.capture(actor,b.direction,.334,true)
  }
  capture(actor,yaw,duration,bike=false){
    for(const [bone,q] of this.bones)q.copy(bone.quaternion)
    this.root.copy(actor.hips.position)
    this.yaw=yaw
    this.duration=duration
    this.bike=bike
    this.pending=true
  }
  apply(actor,g){
    if(!this.weight)return
    if(this.bike){
      const p=actor.root.position
      p.x+=(this.origin.x-g.p[0])*this.weight
      p.y+=(this.origin.y-g.y)*this.weight
      p.z+=(this.origin.z-g.p[1])*this.weight
      actor.root.quaternion.slerp(this.turn,this.weight)
    }
    actor.hips.position.lerp(this.root,this.weight)
    for(const [bone,q] of this.bones)bone.quaternion.slerp(q,this.weight)
  }
}

export class BodyMotion{
  constructor(actor){
    this.offset=actor.face.offset
    this.angle=new Euler(0,0,0,'YXZ')
    this.gaze=new Quaternion();this.neck=new Quaternion()
    this.release=new ReachRelease(actor)
    this.reset()
  }
  reset(){
    this.release.reset()
    this.departure?.reset()
    this.approach=0;this.arrival=false
    this.offsetYaw=this.turnSpeed=this.inertia=this.cruise=this.scan=this.squat=0
    this.impact=this.landing=this.shield=this.chill=this.idle=this.settled=0
    this.shiftX=this.shiftZ=0
    this.stopLoad=this.stopShift=this.stopTurn=0
    this.attention=null;this.checkAt=0
    this.afterRun=this.urgent=this.listening=this.huddle=0
    this.repose=this.elbow=0;this.reposeAt=1.09
    this.phaseTail=0;this.restep=Infinity
    this.exhaleUntil=this.breathAt=this.warnUntil=this.warnAt=0
    this.listenAt=3.6+this.offset*.64;this.listenStart=-4;this.listens=0
    this.standing=true;this.launch=Infinity;this.brake=this.takeoff=null
    this.meter=this.facing=null;this.distance=this.travel=this.nextSide=0
    this.pushLoad=this.pushShift=this.turnLoad=this.corner=0
    this.lag=this.follow=this.sightTurn=0
    this.fired=null
    this.carryPhase=this.lowered=this.carryYaw=this.carryPitch=this.carryLift=this.carryRoll=0
    this.cutAge=Infinity;this.cutFoot=null
    this.plantClock=Infinity;this.plantForce=0
  }
  // An airborne clip takes over a solved stance. Capture the visible
  // pose before the mixer restores its keys, including the ankle bend.
  depart(actor){
    this.departure??=new ReachRelease(actor)
    this.departure.capture(actor,actor.poseYaw,.147)
  }
  prepare(actor,g,dt){
    this.arrival=actor.air&&!g.air
    const meter=g.groundTravel
    if(this.meter!==meter){
      this.meter=meter
      this.distance=meter?meter.distance-meter.last:0
    }
    // syncHelm reports hull velocity for both seats. Neither has a ground
    // contact to push from or brake against while the boat owns the pose.
    this.travel=g.helm?0:meter?clamp(meter.distance-this.distance,0,.61):g.speed*dt
    if(meter)this.distance=meter.distance
    const active=g.seat||g.board||g.driving||g.helm||g.air||g.vault||g.swimming||g.evading||g.down||
      g.dead||g.attack||g.stagger||g.interaction||g.melee?.active||g.effects?.toss||g.talking
    // The eyes and shoulders can follow a small change of view alone.
    // Let the boots catch up for an extended glance to either side, but
    // allow a full orbit around a resting character.
    // A lowered tool or sling leaves both legs available for the same
    // push, brake and catch as an empty hand. Sighted aim and live
    // actions still own the turn, including a shot from the hip.
    const aiming=g.equip.gun&&(g.focus||g.cooldown||g.reload||actor.fieldPose.raise>.013)
    const available=!active&&!actor.motion&&!g.room?.stairs
    const loose=available&&!aiming
    const free=loose&&!g.focus
    // The sight layer already fades in with the trigger. Releasing both
    // offsets on that first frame would jerk the stock into the shoulder.
    const carried=available&&(g.equip.gun||free&&g.equip.blade)
    this.carryPhase=clamp(this.carryPhase+dt*(carried?5.12:g.melee?.active?-10.8:-4.32))
    this.lowered=smooth(this.carryPhase)
    const yaw=turn(g.yaw,g.camYaw),a=Math.abs(yaw)
    const turnIn=free&&g.speed<.18?smooth((a-.56)/1.16)*smooth((2.907-a)/.819):0
    const desired=Math.sign(yaw)*turnIn*.974
    if(free)this.offsetYaw=decay(this.offsetYaw,desired,turnIn?7.2:14,dt)
    else if(available&&this.offsetYaw){
      // An unarmed guard turns the capsule towards the camera. Yield the
      // angle already covered by the boots as the simulation catches up.
      const delta=turn(actor.lastYaw??g.yaw,g.yaw)
      const side=Math.sign(this.offsetYaw)
      this.offsetYaw=side*delta>0?side*Math.max(0,Math.abs(this.offsetYaw)-.76*Math.abs(delta)):
        decay(this.offsetYaw,0,22,dt)
    }else this.offsetYaw=0
    this.release.advance(g,dt)
    // Simulation spends the shot against the last displayed camera ray.
    // A new mouse event can already have changed camYaw by the time this
    // frame draws the flash. Capture the firing ray once, before camera().
    const fx=aiming&&g.cooldown&&g.shotFX
    const fire=fx&&fx.id===g.equip.gun&&fx.time!==this.fired&&g.time-fx.time<.076
    const ray=fire&&g.aim?.axis
    const bearing=ray?Math.atan2(ray[0],-ray[2]):g.yaw
    let target=bearing+this.offsetYaw
    if(this.release.weight)target+=turn(target,this.release.yaw)*this.release.weight
    // Keep the capsule and simulation yaw responsive. Give the visible
    // pelvis time to follow a reversal instead of turning both loaded
    // knees through a half circle in two frames. Aiming and actions own
    // the pose immediately.
    const turning=available&&this.facing!==null&&!g.support&&(!g.cooldown||aiming)
    const pivot=turning&&g.speed<.12
    const angle=turning?turn(this.facing,target):0
    const large=Math.abs(angle)>steps.pivot.quarter
    const yawRate=pivot?(aiming?7.52:large?6.57:5.64):10.1+1.87*actor.sprint
    // Integrate the easing over the frame. A one-frame flick of the
    // controls must not accelerate the shoulders instantly to full speed.
    const acceleration=32
    const previousRate=this.turnSpeed
    const wanted=clamp(angle*26,-yawRate,yawRate)
    const next=turning?decay(this.turnSpeed,wanted,acceleration,dt):0
    const step=clamp(wanted*dt+(this.turnSpeed-next)/acceleration,Math.min(0,angle),Math.max(0,angle))
    this.turnSpeed=step===angle?0:next
    // The free arm trails the advancing shoulder on a pivot and carries
    // on briefly as the hips slow down. Subtract the slower response so
    // a sustained turn returns gradually to its normal swing.
    this.lag=decay(this.lag,clamp(this.turnSpeed/5.7,-1,1),17,dt)
    this.follow=decay(this.follow,this.lag,5.6,dt)
    const speedOfTurn=dt&&!pivot?Math.abs(step)/dt:0
    this.corner=decay(this.corner,smooth((speedOfTurn-1.78)/6.53),speedOfTurn>4?32:12,dt)
    this.turnLoad=decay(this.turnLoad,(pivot?1:.39)*clamp(angle/.741,-1,1),18,dt)
    this.facing=actor.poseYaw=turning?this.facing+step:target
    // The shoulders can aim across the hips while the soles step into
    // a quick turn. The sight keeps its original bearing on small turns.
    const ahead=aiming&&(turning||fire)?turn(actor.poseYaw,bearing):0
    const reach=clamp(ahead,Math.min(-.843,this.sightTurn),Math.max(.843,this.sightTurn))
    if(fire){
      this.fired=fx.time
      this.elevation=ray?Math.atan2(-ray[1],Math.hypot(ray[0],ray[2])):g.focus||g.firstPerson?g.pitch:0
      // The left shoulder already leads a long gun by about forty
      // degrees. Turning left unwinds that lead before it loads the spine.
      // Near a half turn, favour that side unless already moving right.
      const reverse=pivot&&ahead>0&&previousRate<3.2&&turn(this.facing-step,bearing)>2.724
      const sweep=reverse?ahead-2*Math.PI:ahead
      this.sightTurn=clamp(sweep,pivot?-2.275:-1.97,1.22)
      this.facing=this.facing+sweep-this.sightTurn
      actor.poseYaw=this.facing
    }else this.sightTurn+=clamp(reach-this.sightTurn,-dt*9.2,dt*9.2)
    // A constant-duration ease lets the knees flex progressively instead
    // of dropping most of the body height in the first frame.
    this.squat=clamp(this.squat+dt*(g.crouch?3.35:-2.89))
    actor.crouch=smooth(this.squat)
    if(g.vault){
      this.plantClock=g.vault.progress>.85?0:Infinity
      this.plantForce=g.vault.support?.24:clamp((g.vault.top-g.vault.floor)/2.04,.23,1)
    }else this.plantClock=active?Infinity:this.plantClock+dt
    const speed=active?0:Math.min(g.speed,6.4)
    this.cruise=decay(this.cruise,speed,6.65,dt)
    this.inertia=decay(this.inertia,active?0:clamp((speed-this.cruise)/2.72,-1,1),21,dt)
    // A sprint reversal can stall the distance clock with both feet
    // in the air. Catch the turn with the lower boot on the new side
    // of the body without advancing the stride or footfall markers.
    const steering=Math.abs(turn(actor.lastYaw??g.yaw,g.yaw))
    this.cutAge+=dt
    if(!free||g.support||g.crouch||actor.land>.001||this.takeoff||
       this.cutAge<steps.cut.end&&Math.hypot(this.cutX-g.p[0],this.cutZ-g.p[1])>1.1)this.cutAge=Infinity
    else if(this.cutAge>steps.cut.end&&steering>dt*12&&this.cruise>3.7&&speed<this.cruise*.741&&actor.move>.9&&
        actor.feet.legs.every(leg=>!leg.locked&&leg.clearance>.044)){
      const [left,right]=actor.feet.legs
      const foot=this.cutFoot=left.clearance<right.clearance?left:right
      // Place the foot on its own side of the anticipated hip line at
      // touchdown. The visible root may still be halfway through the turn.
      this.cutYaw=actor.poseYaw+clamp(turn(actor.poseYaw,g.yaw)*1.88,-.84,.84)
      const c=Math.cos(this.cutYaw),s=Math.sin(this.cutYaw)
      const across=foot.offset?.159:-.159
      const along=clamp((foot.lastZ-g.p[1])*c-(foot.lastX-g.p[0])*s,-.112,.081)
      this.cutX=g.p[0]+across*c-along*s
      this.cutZ=g.p[1]+across*s+along*c
      this.cutAge=0
    }
    // Focused steps use the shorter contact cycle, including the first
    // landing. A forward launch would keep the passing boot airborne.
    if(!free||g.room?.stairs||g.support||g.crouch||actor.land>.001){
      this.launch=Infinity
      this.brake=null
    }else if(this.brake){
      this.brake.age+=dt
      if(speed>actor.feet.pace+.04&&actor.move<.33){
        const [left,right]=actor.feet.legs
        const lift=leg=>leg.lastY-leg.shadow.y-leg.profile.bottom
        this.nextSide=lift(left)<=lift(right)?0:1
        this.standing=true
        this.brake=null
      }else if(this.brake.age>steps.brake.end||speed>actor.feet.pace+.02&&speed>this.cruise+.42)this.brake=null
    }else if((this.cruise>1.11&&speed<this.cruise*.768&&actor.move>.69||
        this.takeoff&&coasting(actor.feet.pace,g.speed,dt))&&steering<dt*2.5&&this.cutAge>steps.cut.end){
      // The velocity also dips while steering around a tight corner.
      // Keep the stride through that change of heading. A full braking
      // step would release a planted foot until speed recovered.
      // At sprint toe-off the lower boot can be half a metre behind the
      // pelvis and already out of reach. Let the incoming foot take the load.
      const legs=actor.feet.legs
      const c=Math.cos(g.yaw),s=Math.sin(g.yaw)
      const cost=l=>l.height+Math.max(0,(l.lastZ-g.p[1])*c-(l.lastX-g.p[0])*s-.24)
      const lead=this.takeoff&&this.launch<.244?this.takeoff.lead:cost(legs[0])<cost(legs[1])?legs[0]:legs[1]
      this.nextSide=lead.offset?0:1
      // A tap can interrupt the first push before the pelvis has even
      // come off its resting hip. Start the brake from that same load.
      this.brake={lead,age:0,x:lead.lastX,z:lead.lastZ,scale:clamp(this.cruise/4),
        launch:this.launch,lean:this.settled*(1-actor.move)}
      this.launch=Infinity
    }
    if(this.takeoff)this.takeoff.age+=dt
    if(free&&!actor.land&&this.standing&&speed>.075&&!g.crouch&&!g.support){
      this.brake=null
      this.launch=0
      const [x,z]=g.velocity
      const side=x*Math.cos(g.camYaw)+z*Math.sin(g.camYaw)
      const pick=Math.abs(side)>.042?(side<0?1:0):this.nextSide
      const lead=actor.feet.legs[pick]
      this.pushSide=pick?-1:1
      const passing=actor.feet.legs[1-pick]
      this.takeoff={lead,x:lead.lastX,z:lead.lastZ,passX:passing.lastX,passZ:passing.lastZ,age:0}
    }
    this.launch+=this.travel
    if(this.launch>steps.push.release)this.takeoff=null
    if(!loose||g.support||g.crouch||speed<.02){this.launch=Infinity;this.takeoff=null}
    const drive=this.takeoff?pulse(this.launch,0,.106,steps.push.release):
      this.brake&&Number.isFinite(this.brake.launch)?
        pulse(this.brake.launch,0,.106,steps.push.release)*(1-smooth(this.brake.age/.117)):0
    this.pushLoad=decay(this.pushLoad,drive,37,dt)
    this.pushShift=decay(this.pushShift,(this.pushSide||1)*drive*.046,39,dt)
    // Mirror a short braking phrase about the planted side. Load that knee
    // first, pass the weight to the catching foot, then let the chest settle.
    // An interrupted stop releases visually without delaying the controller.
    const b=this.brake,side=b?.lead.offset?-1:1
    const load=b?pulse(b.age,0,.073,.205)*b.scale:0
    const catchStep=b?pulse(b.age,.137,.239,.362)*b.scale:0
    const turnBack=b?pulse(b.age,.022,.119,.375)*b.scale:0
    const rate=b?51:24
    this.stopLoad=decay(this.stopLoad,load+.46*catchStep,rate,dt)
    this.stopShift=decay(this.stopShift,side*(.064*load-.039*catchStep),rate,dt)
    this.stopTurn=decay(this.stopTurn,side*turnBack,rate,dt)
  }
  // The foot about to push off is determined by the stance, never by
  // how long an idle loop happened to play before movement began.
  phase(actor,speed,stride,dt){
    const rest=speed<.075&&actor.move<.049
    if(rest)this.standing=true
    this.restep+=dt
    if(this.standing&&speed>.075){
      const right=this.takeoff?this.takeoff.lead.offset:actor.goLeft>actor.goRight
      const previous=actor.phase
      actor.phase=Math.PI*(right?.867:1.867)
      // A tap can interrupt a brake with part of the last arm swing
      // still visible. Keep the exact new contact and distance clock,
      // but let the clip pass through the nearest part of the old arc.
      this.phaseTail=actor.move>.039?turn(actor.phase,previous)/(Math.PI*2):0
      this.restep=0
      this.standing=false
    }
    // Jump_Land always reaches forward with the left foot. Start the
    // new stride just after its heel marker, without spending an extra
    // step or replaying the impact sound emitted by the controller.
    if(this.arrival&&actor.move>.12)actor.phase=this.touchPhase(actor)*Math.PI*2
    this.advance=rest?0:this.travel/stride
    this.phaseOffset=this.phaseTail*(1-smooth(this.restep/.173))
    return (actor.phase/(Math.PI*2)+this.advance)%1
  }
  touchPhase(actor){
    return 1-steps.contact.lead+steps.contact.sprintDelay*actor.sprint+.009
  }
  // Offset only the swing leg during the transition out of a standing
  // pose. Distance controls the first arc even during a slow walk.
  stepLift(leg){
    const b=this.brake
    if(b){
      const lead=b.lead===leg
      const phase=clamp((b.age-(lead?.18:.004))/(lead?.201:.256))
      return Math.sin(Math.PI*phase)**2*(lead?.078:.103)*b.scale
    }
    if(this.launch>=steps.push.end||(this.pushSide<0)===!!leg.offset)return 0
    const fraction=clamp(this.launch/(.479+.454*clamp(this.cruise/3)))
    return Math.sin(Math.PI*fraction**.713)*(.09+.052*smooth(this.cruise/2.62))
  }
  // Match the anticipation of contact to actual time remaining, including
  // walk-offs from moving poses. Grounded recovery borrows less from the
  // landing clip when running, so the gait can continue through touchdown.
  jump(actor,g,dt,overlay){
    if(g.air){
      if(!actor.air){actor.jump=actor.land=0;this.impact=0}
      actor.jump+=dt
      actor.air=true
      const d=g.descent
      const drop=d?gravity*d.duration*d.progress-d.vertical:-(g.vertical||0)
      let remaining=Infinity
      if(d)remaining=d.duration*(1-d.progress)
      else if(drop>0){
        // Pass the current elevation in a multi-storey room, just as
        // movement does, so an upstairs jump lands on that same floor.
        const floor=g.room?.stairs?g.space.ground(g.p,g.y):deckFloor(g.space,g)
        const h=Math.max(0,g.y-floor+.89*(g.immersion||0))
        remaining=(Math.sqrt(drop*drop+2*gravity*h)-drop)/gravity
      }
      this.impact=Math.max(this.impact,drop)
      const reach=this.approach=smooth(1-remaining/.206)
      if(!d)overlay('Jump_Start',smooth(actor.jump/.061),.063+.235*clamp(actor.jump/.18))
      overlay('Jump_Loop',smooth((actor.jump-(d?0:.069))/(d?.14:.11)),.074+actor.jump*.32)
      if(reach>0)overlay('Jump_Land',reach,.027*reach)
    }else{
      if(actor.air){
        this.landing=clamp((this.impact-1.52)/4.94)
        actor.land=this.recovery=.307+.184*this.landing
      }
      actor.air=false
      if(actor.land>0){
        actor.land=Math.max(0,actor.land-dt)
        const f=1-actor.land/this.recovery
        const load=(.55+.45*this.landing)*(1-.59*actor.move)
        const w=(1-(1-load)*smooth(f/.213))*smooth((1-f)/.733)
        overlay('Jump_Land',w,.027+.56*f*(1-.738*Math.exp(-5*f)))
      }
    }
  }
  // Borrow the horde's sight results. Re-evaluate the closest pursuer in
  // front at most five times a second and favour the one already watched.
  // This doesn't steer the camera, change the capsule or cast extra rays.
  watchThreat(actor,g){
    if(!g.enemies||g.horde.nearest>10){
      this.attention=null
      return 0
    }
    if(this.checkAt<=actor.time){
      this.checkAt=actor.time+.205
      const x=Math.sin(actor.poseYaw),z=-Math.cos(actor.poseYaw)
      let pick=null,best=100
      for(const enemy of g.enemies){
        if(!enemy.see||enemy.hp<=0)continue
        const dx=enemy.p[0]-g.p[0],dz=enemy.p[1]-g.p[1],d=dx*dx+dz*dz
        if(d>100||dx*x+dz*z<.11*Math.sqrt(d))continue
        const score=d*(enemy===this.attention?.69:1)
        if(score<best){pick=enemy;best=score}
      }
      this.attention=pick
    }
    const a=this.attention
    if(!a?.see||a.hp<=0)return 0
    const angle=turn(actor.poseYaw,Math.atan2(a.p[0]-g.p[0],g.p[1]-a.p[1]))
    return clamp(angle,-.74,.74)*smooth((1.731-Math.abs(angle))/.414)*(1-actor.sprint*.628)
  }
  reactions(actor,g,dt,mobile,calm,cold){
    const t=actor.time
    const still=calm&&g.speed<.21&&!g.room?.stairs
    const danger=mobile&&g.horde.alerted&&g.horde.nearest<6.5
    if(danger&&t>=this.warnAt){
      this.warnUntil=t+.92;this.warnAt=t+4.6
    }
    if(!danger)this.warnUntil=0
    if(!still){this.exhaleUntil=0;this.listenStart=-4}
    else if(actor.exertion>.45&&t>=this.breathAt){
      this.exhaleUntil=t+2.56;this.breathAt=t+7.48
    }
    if(still&&t>=this.listenAt&&this.idle>1.12&&t>this.exhaleUntil&&actor.fold<.1&&this.shield<.1){
      this.listenStart=t
      this.listens++
      this.listenAt=t+9.43+2.21*Math.sin(this.listens*2.385+this.offset)
    }
    const breath=pulse(t,this.exhaleUntil-2.56,this.exhaleUntil-2.11,this.exhaleUntil)
    const listen=pulse(t,this.listenStart,this.listenStart+.44,this.listenStart+1.88)
    const warn=pulse(t,this.warnUntil-.92,this.warnUntil-.74,this.warnUntil)
    this.urgent=decay(this.urgent,danger?warn:0,danger?28:24,dt)
    this.afterRun=decay(this.afterRun,still?breath:0,still?15:24,dt)
    this.listening=decay(this.listening,still?listen:0,still?12:26,dt)
    this.huddle=decay(this.huddle,still?cold*(1-breath)*(1-listen):0,still?5:18,dt)
  }
  posture(actor,g,guarding){
    if(g.attack||g.seat||g.board||g.vault||g.dead||g.swimming||g.down||g.air||g.evading||
      g.interaction||g.effects?.toss||actor.motion||g.focus&&!guarding||g.melee?.active)return
    if(g.talking){
      if(actor.face?.conversation?.active)return
      const n=this.offset+actor.face.chat
      const nod=actor.face.listening*Math.sin(n*6.83)
      actor.head.rotateX(.089*nod)
      actor.head.rotateZ(.072*actor.face.listening)
      actor.chest.rotateY(.059*actor.face.listening)
      return
    }
    const free=1-(actor.treads?.amount||0)
    const listening=this.listening*free,afterRun=this.afterRun*free,huddle=this.huddle*free,urgent=this.urgent*free
    if(Math.max(urgent,listening,afterRun,huddle)<.001)return
    const side=this.listens%2?1:-1
    const breath=afterRun*(.82+.18*Math.cos(actor.breath*1.31))
    const dip=.176*breath+.097*urgent+.063*huddle
    actor.lowerBack.rotateX(dip)
    actor.chest.rotateZ(.039*breath-.051*side*listening)
    actor.chest.rotateY(-.119*side*listening)
    actor.head.rotateY(-.204*side*listening)
    actor.head.rotateZ(.113*side*listening-.027*breath)
    actor.head.rotateX(-.73*dip+.048*listening)
    actor.hips.position.y-=.032*breath+.026*urgent+.009*huddle
  }
  ambient(actor,g,dt){
    const mobile=!g.seat&&!g.driving&&!g.board&&!g.vault&&!g.air&&!g.stagger&&!g.attack&&
      !g.swimming&&!g.evading&&!g.dead&&!g.talking&&!g.down&&!g.focus&&!actor.motion&&!g.interaction&&!g.melee?.active
    const calm=mobile&&actor.brace<.09&&!g.crouch&&!g.horde.alerted&&!g.effects?.toss&&!g.equip.gun&&!g.equip.blade
    const r=actor.rest
    const wet=g.room?0:g.rain||0
    const cold=clamp((9-(g.degrees??16))/12+.27*wet)
    this.chill=decay(this.chill,calm?cold:0,5.3,dt)
    // Each rig has its own timing so travelling companions don't stop,
    // look around, shelter their eyes and fold their arms in unison.
    const period=19.8+this.offset*.61
    this.idle=calm&&g.speed<.18&&actor.crouch<.05?this.idle+dt:0
    this.reactions(actor,g,dt,mobile,calm,cold)
    const rest=this.idle%period
    const after=7.03+.21*this.offset-4.41*this.chill
    const fold=calm&&g.speed<.18?smooth((rest-after)/1.1)*smooth((after+5.11+this.chill*3.9-rest)/1.31):0
    const rain=wet>.29&&this.chill<.45
    const shade=rain||!g.room&&g.degrees>24&&g.dark===false
    const attentive=g.prompt&&(g.melee||g.prompt.action!=='partner')
    const shelter=calm&&shade&&!attentive&&g.speed<.05?
      smooth((rest-1.57-.074*this.offset)/.88)*smooth((5.247-rest)/1.21):0
    this.shield=decay(this.shield,shelter,calm&&!g.room?12:23,dt)
    // A new arrival lets both arms swing down before one elbow finds
    // the waist. A reach, a changing stance or a threat frees it again.
    if(dt&&(!this.idle||Math.abs(this.turnSpeed)>1.3||g.room?.stairs))
      this.reposeAt=actor.time+(actor.crouch>.05||actor.land||g.air?2.72:1.76)+actor.exertion
    const waiting=smooth(Math.min(rest,actor.time-this.reposeAt)/.739)*smooth((5.87-rest)/1.024)
    const settle=waiting*(1-fold)*(1-this.shield)*(1-this.afterRun)
    // Release the elbow first, then the hand, without jumping to the
    // maximum wrist velocity on the first frame of a walking start.
    this.elbow=decay(this.elbow,settle,settle>this.elbow?22:16.6,dt)
    this.repose=decay(this.repose,this.elbow,this.elbow>this.repose?7.7:16.6,dt)
    const watch=(r+.86*this.offset)%13.31
    const scan=.56*pulse(watch,1.12,1.92,4.45)-.49*pulse(watch,6.44,7.32,8.59)
    const available=mobile&&!g.equip.gun&&!g.equip.blade&&Math.abs(turn(actor.poseYaw,g.camYaw))<.58
    const alert=available&&g.horde.alerted
    let look=0
    if(alert)look=this.watchThreat(actor,g)
    else{
      this.attention=null;this.checkAt=0
      if(available&&calm&&g.speed<.19)look=smooth((r-.58)/.54)*scan
    }
    this.scan=decay(this.scan,look,!mobile?24:alert?11:6.4,dt)
    return fold*(1-this.listening)*(1-this.afterRun)
  }
  // A lowered gun or tool is carried ahead of the hips. Keep a little
  // flexion in the supporting knee and let the mass trail the shoulder.
  // Apply this to the prop before both hands are solved against it.
  carry(actor,g){
    const {fieldPose,blade,head,root,hips}=actor
    // The gun layer brings the spine of a standing clip into a crouch.
    // Hinge about the pelvis in the direction of travel, independently
    // of which shoulder leads. The head and palms settle on the sight
    // after the change in spine angle.
    if(!g.seat&&!g.air&&!g.stagger&&!g.attack&&!g.vault&&!g.evading&&!g.swimming&&!g.down&&
       !actor.motion&&!actor.treads&&!g.interaction&&!g.melee?.active&&!g.effects?.toss){
      const {crouch,move}=actor
      const still=(1-move)*(1-smooth(actor.land/.16))
      const gun=fieldPose.blend,aim=gun*fieldPose.raise
      const hinge=(.419*gun*crouch+.251*aim*(1-crouch))*(1-.38*move)
      const lead=gun*this.sightTurn
      if(hinge||lead){
        const swivel=lead-clamp(lead*(1-(lead<0?.216:.34)*still),-1.53-.155*aim,.556)
        if(swivel)hips.quaternion.premultiply(this.gaze.setFromEuler(this.angle.set(0,-swivel,0)))
        const arms=clamp(lead*.206,-.115,.17)
        this.gaze.setFromEuler(this.angle.set(hinge,swivel-lead+arms,0))
          .premultiply(this.neck.copy(hips.quaternion).invert()).multiply(hips.quaternion)
        actor.lowerBack.quaternion.premultiply(this.gaze)
      }
      const brace=still*aim*(1-crouch)
      const low=still*crouch
      hips.position.y-=.034*brace
      hips.position.z+=.085*low-.033*brace
      hips.position.x-=.026*low
    }
    const w=this.lowered*(blade?1:fieldPose.blend*(1-fieldPose.raise))
    if(w<.001||!blade&&!fieldPose.show||g.melee?.active){
      this.carryYaw=this.carryPitch=this.carryLift=this.carryRoll=0
      return
    }
    const t=actor.time+.73*this.offset
    const shift=Math.sin(.859*t),sigh=Math.sin(actor.breath-.41)
    const lag=this.lag-this.follow
    const standing=w*(1-actor.move)*(1-actor.crouch)
    this.carryYaw=w*(.027*shift+.213*lag)
    this.carryPitch=w*(.021*sigh-.074*this.inertia)
    this.carryLift=w*(.009*sigh-.024*this.stopLoad)
    this.carryRoll=w*(.053*shift+.104*lag)
    hips.position.y-=standing*.018
    hips.position.z-=standing*.042
    actor.lowerBack.rotateX(standing*.124)
    actor.chest.rotateZ(standing*(.026+.047*shift))
    // The imported low-ready clips point the face down at the wrists.
    // Look beyond the prop, keeping a glance towards the camera heading.
    head.parent.updateWorldMatrix(true,false)
    const pitch=.064+.46*actor.tilt+.01*sigh
    this.gaze.setFromEuler(this.angle.set(pitch,-actor.look*.451,.043*shift))
      .premultiply(root.quaternion).multiply(fieldPose.headRest)
      .premultiply(this.neck.setFromRotationMatrix(head.parent.matrixWorld).invert())
    head.quaternion.slerp(this.gaze,.931*w)
  }
  apply(actor,g,free,dt){
    this.shiftX=this.shiftZ=0
    if(g.air&&this.departure?.pending){
      const pose=this.departure
      pose.weight=1-smooth(actor.jump/pose.duration)
      pose.apply(actor,g)
      if(!pose.weight)pose.reset()
    }
    // Carry the weight on the supporting leg into a raised guard. The
    // fists start moving before the pelvis and shoulders square up.
    const exchange=actor.face?.conversation?.active
    if(!free||g.seat||g.down||g.interaction||actor.motion&&!actor.motion.welcome||g.talking&&!exchange||
       g.effects?.toss||g.melee?.active||g.reload)return
    // The hand follows the pelvis even when the stair layer has barely
    // started. Crossfade launch, braking and lean on the same curve.
    const weight=1-smooth((actor.brace-.12)/(exchange?.52:.77))
    const w=(1-(actor.treads?.amount||0))*weight*(1-actor.fieldPose.raise)
    if(w<=0){
      if(g.focus)this.settled=0
      return
    }
    const {hips,chest,lowerBack,head,move,crouch,breath}=actor
    // The rest clock clears as soon as speed rises. Carry the last lean
    // into the first step and let the same blend as the idle clip release it.
    if(!this.takeoff&&!g.focus){
      const planted=smooth((actor.rest-.126)/.67)
      this.settled=actor.brace>.001?decay(this.settled,planted,13,dt):planted
    }
    const idle=this.brake?this.brake.lean*(1-smooth(this.brake.age/.127)):this.settled*(1-move)
    const t=actor.time+.73*this.offset
    // Settle over one supporting leg. A slow, asymmetric weight transfer
    // and a much smaller chest counterbend keep the face relatively level.
    const bias=Math.tanh(1.82*Math.sin(t*.803+.475*Math.sin(t*.619)))
    const ease=idle*(1-.42*crouch)
    const sway=ease*(.052*bias+.004*Math.sin(breath))
    // A resting hip settles over the supporting leg. Tilt the belt,
    // counter-turn the ribcage and let each elbow relax independently.
    // Keep the original planted ankle positions through the sway.
    const relaxed=ease*(1-crouch)*(1-actor.fold)*(1-actor.talk)*weight*(1-this.shield)
    const leanBack=this.repose*relaxed
    this.shiftZ=-.012*leanBack
    lowerBack.rotateX(.022*leanBack)
    head.rotateX(-.036*leanBack)
    if(relaxed>.001){
      const hang=relaxed*(bias+.23*Math.sin(breath-.48))
      hips.rotateZ(.049*hang)
      hips.rotateY(.091*hang)
      lowerBack.rotateZ(-.014*hang)
      chest.rotateZ(.034*hang)
      chest.rotateY(-.164*hang)
      head.rotateY(.073*hang)
      head.rotateZ(-.062*hang)
      actor.clips.Standing.settle(actor.swing.arms,relaxed,bias,t,breath)
    }
    const dip=4*crouch*(1-crouch)
    const squat=dip*(1-.68*move)
    const air=actor.land>0?pulse(1-actor.land/this.recovery,0,.231,.85):0
    const load=air*(.033+.048*this.landing)
    const plant=this.plantForce*pulse(this.plantClock,0,.108,.394)
    const cut=pulse(this.cutAge,0,.089,steps.cut.end)
    const push=this.inertia*(1-.59*crouch)
    const trailing=w*(1-.89*move)*(1-actor.talk)*(1-actor.fold)*(1-this.shield)*(1-crouch)
    if(!g.equip.gun&&!g.equip.blade&&trailing>.001)
      actor.clips.Standing.trail(actor.swing.arms,trailing,push,this.lag-this.follow)
    const carry=({satchel:1,flightbag:1,postbag:1,pack:2,ruck:3}[g.equip?.back]||0)*.012
    this.shiftX=w*(sway+.012*ease*Math.sin(.566*t)+this.stopShift+this.pushShift)
    this.shiftZ+=w*(.056*push+.019*ease*Math.cos(.74*t)+.035*squat-.023*air-.061*plant)
    hips.position.x+=this.shiftX
    hips.position.z+=this.shiftZ
    hips.position.y-=w*(.022*crouch*Math.abs(sway/.052)+.032*Math.abs(push)+.028*squat+load*move+.174*plant+.051*this.stopLoad+.041*this.pushLoad+.086*cut)
    const lean=.067*push+.087*squat+carry+load+.091*this.chill*idle+.247*plant+.102*this.stopLoad
    lowerBack.rotateX(w*lean)
    lowerBack.rotateZ(w*(sway*.622-.76*this.stopShift-.69*this.pushShift))
    chest.rotateZ(w*(-sway*.29+.42*this.stopShift))
    chest.rotateY(w*(-this.scan*.254+.147*this.stopTurn-.128*this.pushShift-.119*this.turnLoad))
    if(this.stopTurn)head.rotateY(w*-.119*this.stopTurn)
    head.rotateZ(w*-sway*.59)
    head.rotateX(w*(-.68*lean+.036*air))
  }
}
