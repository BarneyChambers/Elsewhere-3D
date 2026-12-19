import {Euler,Quaternion,Vector3} from 'three'
import {clamp,decay,TAU} from './geo.js'
import {arms,legs,leftArm,rightArm,leftLeg,rightLeg,head,trunk} from './injury.js'
import {soleProfile} from './treads.js'
import {reach} from './grip.js'
import {weaponFit} from './weapon-design.js'
import {raiderDescent} from './raider-injury.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const up=new Vector3(0,1,0)
const ankle=new Vector3(),knee=new Vector3(),joint=new Vector3()
const rotation=new Quaternion(),tilt=new Quaternion(),angle=new Euler()

// One movement controller per shared skeleton. Keep blend clocks on the
// individual, including the distance already spent on the current step.
export class RaiderMotion{
  gait(rig,e,time,dt){
    const a=e.actor,missing=e.missing&legs
    const speed=a.speed||0,travel=a.travel??time*speed
    const ground=missing===legs
    this.limp=missing&&!ground?missing:0
    this.floor=ground
    const low=!missing&&(a.crouched||e.folded)?1:0
    const search=a.state==='search'||a.state==='investigate'
    const turn=(a.moveYaw??a.yaw)-a.yaw
    const blend=(key,target,rate=15)=>e[key]=decay(e[key]??target,target,rate,dt)
    const duck=this.duck=blend('duck',low,24)
    const stalk=this.stalk=blend('stalk',search?1:0,10)
    const side=this.side=blend('sideStep',Math.sin(turn))
    const forward=this.forward=blend('along',Math.cos(turn))
    const move=rig.move=blend('pace',ground?0:clamp(speed/.68),20)
    const run=rig.sprint=clamp((speed-1.85)/1.48)*(1-duck)*(missing?0:1)
    const stride=this.stride=missing?.64:1.32-.31*duck+1.03*run-
      (.29+.79*run)*Math.abs(side)-.75*run*Math.max(0,-forward)
    // Remote odometers arrive in packets, while the actual position
    // glides between them. Let the rendered step follow that glide.
    const delta=a.motion&&e.lastX!=null?Math.min(.48,Math.hypot(a.p[0]-e.lastX,a.p[1]-e.lastZ)):
      travel-(e.tracked??0)
    e.tracked=travel;e.lastX=a.p[0];e.lastZ=a.p[1]
    e.step=((delta<0?e.phase:e.step??e.phase)+Math.max(0,delta)/stride)%1
    rig.phase=e.step*TAU
    rig.exertion=move*.75
    rig.sample('Idle_Loop',rig.time/rig.poses.Idle_Loop.duration%1)
    if(!ground&&move>.001){
      rig.sample('walk',(e.step+.54)%1,move)
      if(run)rig.sample('run',(e.step+.366)%1,run)
      if(forward<0)rig.sample('Walking_Backwards',(e.step+.838)%1,forward**2*move)
      if(Math.abs(side)>.025)
        rig.sample(side<0?'Running_Strafe_Left':'Running_Strafe_Right',(e.step+.175)%1,side**2*move)
    }
    if(ground&&e.groundedAt===undefined)e.groundedAt=a.groundedAt??
      (e.sampled===undefined?time-2:Math.max(e.sampled,Math.min(e.hitAt??time,time)))
    else if(!ground)e.groundedAt=undefined
    this.sink=raiderDescent(e,time)
    this.raise=blend('steady',a.state==='aim'||a.state==='warn'?1:0,19)
    this.scan=blend('scan',a.state==='guard'?.42:a.state==='patrol'?.31:search?.63:
      a.state==='retreat'?.28:a.state==='return'?.24:0,14)
  }

  // Resolve the incoming world vector in the actor's current frame. The
  // quick leading kick and slower recovery are driven by the original hit
  // time. A later shot replaces that impulse instead of accumulating it.
  hit(e,time,weight=1){
    const a=e.actor,part=this.part=a.hitPart||trunk
    const t=(time-(e.hitAt??-Infinity))/(part&legs?.62:part===head?.36:.48)
    const pulse=t>=0&&t<1?Math.sin(Math.PI*Math.sqrt(t))*(1-t)*1.21:0
    const power=this.power=pulse*(.42+.66*(a.hitForce??.73))*weight
    const dir=(a.hitYaw??(a.yaw+Math.PI))-a.yaw
    this.x=-Math.sin(dir)*power;this.z=Math.cos(dir)*power
    this.hand=part===leftArm?1:part===rightArm?-1:0
    this.knee=part===leftLeg?1:part===rightLeg?-1:0
    this.kick=this.hand?-.37*power:this.knee?.19*power:-.24*power
  }

  flinch(rig,e){
    const {power:f,x,z,hand,knee,part}=this
    const {head:neck,lowerBack,chest}=rig
    if(!f)return
    const high=part===head,body=part===trunk
    const weight=body?.28:knee?.15:.19
    lowerBack.rotateX(weight*z+.074*f)
    lowerBack.rotateZ(-weight*x+.12*hand*f)
    chest.rotateY(-.42*hand*z+.27*knee*f+e.side*.091*f)
    chest.rotateX(hand?-.14*f:.073*z)
    chest.rotateZ(-.13*x+.14*hand*f)
    neck.rotateX(high?.43*z+.19*f:.132*f)
    neck.rotateY(high?-.39*x+e.side*.23*f:-.19*hand*f)
    neck.rotateZ(high?-.49*x:.091*x)
  }

  stance(rig,e,time,space){
    const {power:f,x,z,hand,knee,stalk,limp,floor,sink,duck,side,scan,raise}=this
    const {head,hips,lowerBack,chest,move}=rig
    const t=rig.time,s=limp===leftLeg?-1:1
    const land=limp?.5+.5*Math.cos(rig.phase):0
    const aim=raise*(1-duck)
    const low=limp?.168+move*(land-.5)*.103:(e.model===1?.287:.381)*duck+.055*aim+.041*stalk*(1-raise)
    const transfer=Math.sin(rig.phase)**2
    const step=limp?0:move*(1-duck)*(.016+.044*transfer+.026*Math.abs(side))
    const drop=floor?.168:low+step+f*(knee?.152:hand?.029:.052)
    const weight=1-sink
    const glide=Math.sin(rig.phase)*move
    hips.position.x+=weight*((limp?s*(.034+.036*land):.019*glide)+x*.061-.047*knee*f)
    hips.position.y+=(rig.standing.y-drop-hips.position.y)*(floor||limp?1:Math.max(f,duck,aim,stalk,move))
    hips.position.z+=weight*(.055*z+.016*duck+.019*stalk)+.021*aim
    if(floor){
      const bounce=Math.max(0,time-e.groundedAt-.4)
      const lift=Math.abs(Math.sin(bounce*19))*Math.exp(-8*bounce)*.042
      hips.position.y+=(.194+lift-hips.position.y)*sink
      hips.position.z-=.055*sink
    }
    const lean=floor?.24-.533*sink:limp?.24:.41*duck+.104*aim+.072*stalk
    const peek=scan*Math.tanh(2.2*Math.sin(t*1.61+.67*Math.sin(t*.91)))
    lowerBack.rotateX(lean+.014*Math.sin(t*2.23))
    lowerBack.rotateZ(.082*side*move+.046*glide+(limp?-.104*s*land:0))
    chest.rotateX(.011*Math.sin(t*2.23+.7))
    chest.rotateY(.29*peek+.051*glide*(1-raise))
    head.rotateX(-.63*lean+.078*scan*Math.sin(t*2.19))
    head.rotateY(peek)
    // A crouch, a stagger and a limp all shorten the leg chain. Solve
    // against the ground rather than lowering the boots through it.
    if(!floor&&(move>.001||drop>.001))this.plant(rig,e,space)
  }

  plant(rig,e,space){
    const {limp,side,forward,duck,stride,power,knee:kick,raise}=this
    const move=rig.move,wide=.121+.038*duck+.102*Math.abs(side)*move
    const a=e.actor,onGround=space?.ground&&e.d<24**2&&move>.01
    const yaw=a.yaw,c=Math.cos(yaw),sn=Math.sin(yaw)
    rig.root.updateMatrixWorld(true)
    for(let i=0;i<2;i++){
      if(limp&(i?rightLeg:leftLeg))continue
      const leg=rig.feet.legs[i],s=i?-1:1
      const {upper,lower,boot}=leg
      const {bind,bottom,toe,localToe}=leg.profile??=soleProfile(leg,rig.mesh)
      const phase=(e.step+(i&&!limp?.5:0))%1
      const stance=limp?.32:.224-.06*rig.sprint
      const swing=clamp((phase-stance)/(1-2*stance))
      const lift=Math.sin(swing*Math.PI)**2
      const slide=(smooth(swing)-phase)*stride*move
      const hop=kick===s?power:0
      const aim=.118*raise*(1-move)
      ankle.set(s*(limp?.086:wide)-side*slide+s*.077*hop,
        bottom+.005+(.109-.045*duck+.056*rig.sprint)*lift*move+.125*hop,
        forward*slide-.055+s*(aim+.083*duck)-.176*hop)
      if(onGround){
        const p=[a.p[0]-c*ankle.x+sn*ankle.z,a.p[1]-sn*ankle.x-c*ankle.z]
        const rise=space.ground(p,a.y)-a.y
        if(Math.abs(rise)<.32)ankle.y+=clamp(rise,-.09,.25)
      }
      const blend=limp?1:smooth(Math.max(duck,raise,move,power,this.stalk)*2)
      if(blend<1)ankle.lerp(joint.setFromMatrixPosition(boot.matrixWorld),1-blend)
      knee.set(s*(.19+.15*duck)-.19*side*move,-.24,.67)
      rotation.setFromAxisAngle(up,s*(.081+.12*duck)-.23*side*move).multiply(bind)
      if(blend<1)rotation.slerp(tilt.setFromRotationMatrix(boot.matrixWorld),1-blend)
      reach(upper,lower,boot,ankle,knee)
      boot.quaternion.setFromRotationMatrix(lower.matrixWorld).invert().multiply(rotation).normalize()
      if(toe)toe.quaternion.slerp(localToe,blend)
    }
  }

  prop(rig,e,time){
    const pose=rig.field
    const [left,right]=rig.driver.arms
    if(e.missing&arms){
      // The support hand becomes the trigger hand after right-arm loss.
      // Resolve its real palm, rather than leaving a rifle on an absent
      // wrist or mirroring the weapon and its receiver.
      const main=e.missing&rightArm?left:right
      const contact=pose.right
      const support=main===left?1-smooth((time-(e.transferAt??-Infinity)-.049)/.32):0
      const sweep=Math.sin(support*Math.PI)
      pose.rotation.multiply(tilt.setFromEuler(angle.set(.058*(1-pose.raise)+.26*sweep,
        .18*sweep,main.side*(.125+.38*sweep)*(1-support))))
      pose.position.x+=(-main.side*Math.abs(pose.position.x)-pose.position.x)*(1-support)
      pose.position.y-=.112*sweep
      if(support)contact.socket.fromArray(weaponFit(e.gun).support).multiplyScalar(support)
      else contact.socket.setScalar(0)
      contact.prepare(main,pose.rotation,angle.set(-.087,.194*main.side,.078*main.side),1)
      contact.constrain(pose.position)
      contact.solve(main,pose.position,rig.root,1)
      pose.position.copy(main.palm).applyMatrix4(main.hand.matrixWorld).sub(contact.socket)
    }else if(this.hand===1&&this.power){
      // A struck support hand breaks away, then finds the fore-end again.
      const {upper,wrist,hand,goal}=left,f=this.power
      goal.setFromMatrixPosition(hand.matrixWorld)
      goal.x+=.29*f+.14*this.x;goal.y-=.21*f;goal.z+=.16*this.z
      reach(upper,wrist,hand,goal,joint.set(.48,-.26,.018),f)
    }
  }

  brace(rig,e){
    const w=this.sink
    rig.root.updateMatrixWorld(true)
    for(const {upper,wrist,hand,side,goal} of rig.driver.arms){
      if(e.missing&(side>0?rightArm:leftArm))continue
      goal.set(-side*.325,.146,-.188)
      goal.lerp(e.braceFrom?.[side]??joint.setFromMatrixPosition(hand.matrixWorld),1-w)
      reach(upper,wrist,hand,goal,joint.set(-side*.47,-.2,.16),w)
    }
  }
}
