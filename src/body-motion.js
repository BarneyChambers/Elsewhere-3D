import {clamp,decay,turn} from './geo.js'
import {deckFloor} from './mantle.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const pulse=(t,start,peak,end)=>smooth((t-start)/(peak-start))*smooth((end-t)/(end-peak))
const gravity=12.25

// These offsets are local to the imported skeleton. The camera, capsule,
// interaction targets and saved character transform stay in world space.
export class BodyMotion{
  constructor(actor){
    this.offset=actor.face.offset
    this.reset()
  }
  reset(){
    this.offsetYaw=this.inertia=this.cruise=this.scan=this.squat=0
    this.impact=this.landing=this.shield=this.chill=this.idle=0
    this.shiftX=this.shiftZ=0
    this.stopLoad=this.stopShift=this.stopTurn=0
    this.attention=null;this.checkAt=0
    this.standing=true;this.launch=Infinity;this.brake=this.takeoff=null
    this.plantClock=Infinity;this.plantForce=0
  }
  prepare(actor,g,dt){
    const active=g.seat||g.board||g.driving||g.air||g.vault||g.swimming||g.evading||g.down||
      g.dead||g.attack||g.stagger||g.interaction||g.melee?.active||g.effects?.toss||g.talking
    // The eyes and shoulders can follow a small change of view alone.
    // Let the boots catch up for an extended glance to either side, but
    // allow a full orbit around a resting character.
    const loose=!active&&!g.equip.gun&&!g.equip.blade&&!actor.motion&&!g.room?.stairs
    const free=loose&&!g.focus
    const yaw=turn(g.yaw,g.camYaw),a=Math.abs(yaw)
    const turnIn=free&&g.speed<.18?smooth((a-.56)/1.16)*smooth((2.907-a)/.819):0
    const desired=Math.sign(yaw)*turnIn*.974
    if(free)this.offsetYaw=decay(this.offsetYaw,desired,turnIn?7.2:14,dt)
    else if(loose&&this.offsetYaw){
      // An unarmed guard turns the capsule towards the camera. Yield the
      // angle already covered by the boots as the simulation catches up.
      const delta=turn(actor.lastYaw??g.yaw,g.yaw)
      const side=Math.sign(this.offsetYaw)
      this.offsetYaw=side*delta>0?side*Math.max(0,Math.abs(this.offsetYaw)-.76*Math.abs(delta)):
        decay(this.offsetYaw,0,22,dt)
    }else this.offsetYaw=0
    actor.poseYaw=g.yaw+this.offsetYaw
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
    if(!free||g.room?.stairs||g.support||g.crouch||actor.land>.001){
      this.launch=Infinity
      this.brake=null
    }else if(this.brake){
      this.brake.age+=dt
      if(this.brake.age>.391||speed>this.cruise+.42)this.brake=null
    }else if(this.cruise>1.11&&speed<this.cruise*.768&&actor.move>.69){
      // At sprint toe-off the lower boot can be half a metre behind the
      // pelvis and already out of reach. Let the incoming foot take the load.
      const legs=actor.feet.legs
      const c=Math.cos(g.yaw),s=Math.sin(g.yaw)
      const cost=l=>l.height+Math.max(0,(l.lastZ-g.p[1])*c-(l.lastX-g.p[0])*s-.24)
      const lead=cost(legs[0])<cost(legs[1])?legs[0]:legs[1]
      this.brake={lead,age:0,x:lead.lastX,z:lead.lastZ,scale:clamp(this.cruise/4)}
      this.launch=Infinity
    }
    if(free&&!actor.land&&this.standing&&speed>.075&&!g.crouch&&!g.support){
      this.brake=null
      this.launch=0
      const lead=actor.feet.legs[0]
      this.takeoff={lead,x:lead.lastX,z:lead.lastZ}
    }
    this.launch+=speed*dt
    if(this.launch>.524||speed<.02)this.takeoff=null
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
    if(this.standing&&speed>.075){
      actor.phase=Math.PI*1.867
      this.standing=false
    }
    return (actor.phase/(Math.PI*2)+(rest?0:speed*dt/stride))%1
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
    if(this.launch>=.933||!leg.offset)return 0
    const fraction=clamp(this.launch/(.479+.454*clamp(this.cruise/3)))
    return Math.sin(Math.PI*fraction**.713)*.142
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
      const reach=smooth(1-remaining/.206)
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
    const rest=this.idle%period
    const after=7.03+.21*this.offset-4.41*this.chill
    const fold=calm&&g.speed<.18?smooth((rest-after)/1.1)*smooth((after+5.11+this.chill*3.9-rest)/1.31):0
    const rain=wet>.29&&this.chill<.45
    const shade=rain||!g.room&&g.degrees>24&&g.dark===false
    const attentive=g.prompt&&(g.melee||g.prompt.action!=='partner')
    const shelter=calm&&shade&&!attentive&&g.speed<.05?
      smooth((rest-1.57-.074*this.offset)/.88)*smooth((5.247-rest)/1.21):0
    this.shield=decay(this.shield,shelter,calm&&!g.room?12:23,dt)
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
    return fold
  }
  apply(actor,g,free){
    this.shiftX=this.shiftZ=0
    if(!free||actor.treads||g.seat||g.down||g.interaction||actor.motion||g.talking||
       actor.blade||g.effects?.toss||g.melee?.active||g.reload||actor.brace>.12)return
    const {hips,chest,lowerBack,head,move,crouch,breath}=actor
    const idle=this.brake?0:smooth((actor.rest-.126)/.67)*(1-move)
    const t=actor.time+.73*this.offset
    // Settle over one supporting leg. A slow, asymmetric weight transfer
    // and a much smaller chest counterbend keep the face relatively level.
    const bias=Math.tanh(2.42*Math.sin(t*.803+.475*Math.sin(t*.619)))
    const ease=idle*(1-.42*crouch)
    const sway=ease*(.052*bias+.004*Math.sin(breath))
    const dip=4*crouch*(1-crouch)
    const squat=dip*(1-.68*move)
    const air=actor.land>0?pulse(1-actor.land/this.recovery,0,.231,.85):0
    const load=air*(.033+.048*this.landing)
    const plant=this.plantForce*pulse(this.plantClock,0,.108,.394)
    const push=this.inertia*(1-.59*crouch)
    const carry=actor.carry.x*.012
    this.shiftX=sway+.012*ease*Math.sin(.566*t)+this.stopShift
    this.shiftZ=.056*push+.019*ease*Math.cos(.74*t)+.035*squat-.023*air-.061*plant
    hips.position.x+=this.shiftX
    hips.position.z+=this.shiftZ
    hips.position.y-=.022*Math.abs(sway/.052)+.032*Math.abs(push)+.028*squat+load*move+.174*plant+.051*this.stopLoad
    const lean=.067*push+.087*squat+carry+load+.091*this.chill*idle+.247*plant+.102*this.stopLoad
    lowerBack.rotateX(lean)
    lowerBack.rotateZ(sway*.987-.76*this.stopShift)
    chest.rotateZ(-sway*.29+.42*this.stopShift)
    chest.rotateY(-this.scan*.254+.147*this.stopTurn)
    if(this.stopTurn)head.rotateY(-.119*this.stopTurn)
    head.rotateZ(-sway*.59)
    head.rotateX(-.68*lean+.036*air)
  }
}
