import {Quaternion,Vector3} from 'three'
import {coasting,steps} from './ground-motion.js'
import {fitStride,plantStride,strideFrame,stridePelvis} from './stride-path.js'
import {soleProfile,matchTread,strikeTread} from './treads.js'
import {seatFoot} from './seat-contact.js'
import {inWell,local as stairLocal,stairHeight} from './stairs.js'
import {stepUnder} from './space.js'
import {roofAt} from './vehicle-surface.js'
import {clamp,decay,turn,TAU} from './geo.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))

// Find the support points of each boot from its own skinned vertices. These
// stay valid when the toe bends and work with differently proportioned rigs.
export function sole(mesh,left){
  const a=mesh.geometry.attributes.position
  const indices=new Set(),candidates=[]
  for(let i=0;i<a.count;i++)if(a.getY(i)<.053&&(a.getX(i)>0)===left)candidates.push(i)
  for(const slope of [.3,1.3])for(let i=0;i<8;i++){
    const x=Math.cos(i*TAU/8)*slope,z=Math.sin(i*TAU/8)*slope
    let best=Infinity,pick
    for(const j of candidates){
      const height=a.getY(j)+a.getX(j)*x+a.getZ(j)*z
      if(height<best){best=height;pick=j}
    }
    if(pick!==undefined)indices.add(pick)
  }
  return [...indices]
}
// Each leg is solved synchronously. Only the targets and saved channel
// values have to survive past a solve, so reuse the geometric workspace.
const hip=new Vector3(),knee=new Vector3(),ankle=new Vector3()
const axis=new Vector3(),bend=new Vector3(),goal=new Vector3()
const aim=new Quaternion(),joint=new Quaternion(),footOrientation=new Quaternion()
function setRotation(bone,q){
  bone.quaternion.setFromRotationMatrix(bone.parent.matrixWorld).invert().multiply(q).normalize()
  bone.updateMatrixWorld(true)
}
function pointBone(bone,from,to){
  aim.setFromUnitVectors(from.normalize(),to.normalize())
  setRotation(bone,aim.multiply(joint.setFromRotationMatrix(bone.matrixWorld)))
}
function measure(leg){
  hip.setFromMatrixPosition(leg.upper.matrixWorld)
  knee.setFromMatrixPosition(leg.lower.matrixWorld)
  ankle.setFromMatrixPosition(leg.boot.matrixWorld)
}
function solve(leg,spread=0,basis,maxTurn=0){
  const {upper,lower,boot,target}=leg
  measure(leg)
  footOrientation.setFromRotationMatrix(boot.matrixWorld)
  if(leg.flat)footOrientation.slerp(leg.level,leg.flat)
  if(leg.tread)footOrientation.slerp(leg.tread.rotation,leg.tread.weight)
  const twist=leg.twist+leg.lockTwist
  if(twist)footOrientation.premultiply(leg.tilt.setFromAxisAngle(up,twist))
  if(leg.resume){
    footOrientation.slerp(leg.startOrientation,leg.resume)
    leg.profile.toe?.quaternion.slerp(leg.startToe,leg.resume)
  }
  if(maxTurn){
    // On a reversing launch the first heel kick and the change of
    // bearing coincide. Share their angular travel across the swing.
    leg.solved.rotateTowards(footOrientation,maxTurn)
    footOrientation.copy(leg.solved)
  }else leg.solved.copy(footOrientation)
  if(leg.profile.toe)leg.solvedToe.copy(leg.profile.toe.quaternion)
  if(leg.graded)footOrientation.premultiply(leg.tilt.setFromUnitVectors(up,leg.normal))
  const x=knee.distanceTo(hip),y=ankle.distanceTo(knee)
  axis.subVectors(target,hip)
  const d=clamp(axis.length(),Math.abs(x-y)+.0002,x+y-.00015)
  axis.normalize()
  // Retain the authored knee plane while changing reach. Clamp extension so
  // an ankle can never flip the knee through the line from hip to sole.
  ankle.sub(hip).normalize()
  knee.sub(hip)
  bend.copy(knee).addScaledVector(ankle,-ankle.dot(knee))
  if(spread){
    // Bias the knee plane outwards in the survivor's frame, leaving
    // both ankles at their measured world-space contact points.
    const reach=leg.offset?-spread:spread
    bend.x+=basis[0]*reach
    bend.z+=basis[2]*reach
  }
  if(leg.tread&&leg.tread!==leg.stride)
    bend.normalize().lerp(leg.tread.forward,leg.tread.weight*.91)
  else if(leg.guide>.001)
    bend.normalize().lerp(leg.stride.forward,leg.guide*.91)
  if(bend.lengthSq()<.000001)return
  bend.addScaledVector(axis,-axis.dot(bend)).normalize()
  const projected=(d*d+x*x-y*y)/(2*d)
  goal.copy(axis).multiplyScalar(projected).addScaledVector(bend,Math.sqrt(Math.max(0,x*x-projected*projected)))
  pointBone(upper,knee,goal)
  knee.setFromMatrixPosition(lower.matrixWorld)
  pointBone(lower,ankle.setFromMatrixPosition(boot.matrixWorld).sub(knee),axis.multiplyScalar(d).add(hip).sub(knee))
  setRotation(boot,footOrientation)
}

const up=new Vector3(0,1,0),across=new Vector3(1,0,0)

// A crouching clip rolls one boot right up onto its toe. With the ankle
// planted that roll would sweep the ball of the foot backwards. Keep the
// toe-out of the standing boot, fading into the stride as the knees open.
function levelSole(actor,leg,weight){
  const {bind,bottom,toe,localToe}=leg.profile
  leg.flat=weight
  leg.level.setFromAxisAngle(up,Math.PI-actor.poseYaw-leg.toeOut).multiply(bind)
  if(toe)toe.quaternion.slerp(localToe,weight)
  leg.soleHeight+=weight*(bottom-leg.soleHeight)
}

function setToeOut(leg,yaw){
  joint.setFromRotationMatrix(leg.boot.matrixWorld).multiply(aim.copy(leg.profile.bind).invert())
  axis.set(0,0,1).applyQuaternion(joint)
  leg.toeOut=clamp(turn(yaw,Math.atan2(axis.x,-axis.z)),-.36,.36)
}

// In a staggered low stance the trailing shin travels past the instep.
// Roll up on the ball of that shoe while keeping its toe level and still.
function heelRise(actor,leg,target){
  const {toe,localToe,bind}=leg.profile
  const angle=Math.max(.46*smooth((actor.crouch-.127)/.853)*actor.fieldPose.blend*smooth(leg.roll),.461*leg.rock)
  if(!angle||!toe)return
  const hinge=axis.copy(toe.position).applyQuaternion(bind)
  const a=Math.sin(angle),b=1-Math.cos(angle)
  // A hard pivot rolls from the hinge onto the toe pad. The heel and
  // ball rise in succession while the leading edge remains loaded.
  const through=.232*leg.rock,lever=.149-hinge.z,sole=-leg.profile.bottom-hinge.y
  const s=Math.sin(through),c=1-Math.cos(through)
  const rock=-hinge.y*a+hinge.z*b-sole*s+lever*c
  const yaw=leg.plantedYaw+leg.toeOut
  const dx=rock*Math.sin(yaw),dz=-rock*Math.cos(yaw)
  target.x+=dx;target.z+=dz
  target.y+=hinge.z*a+hinge.y*b+lever*s+sole*c
  leg.shadow.x+=dx;leg.shadow.z+=dz
  leg.level.setFromAxisAngle(up,Math.PI-actor.poseYaw-leg.toeOut)
    .multiply(joint.setFromAxisAngle(across,angle)).multiply(bind)
  toe.quaternion.copy(localToe).multiply(joint.setFromAxisAngle(leg.stride.hinge,through-angle))
}

// A shot can overtake the turning stance. The upper body meets the ray
// immediately as the support rolls onto the loaded edge of the toe pad.
function swivel(leg,angle,roll){
  const edge=-.031*Math.sign(angle)
  const dx=-Math.sin(leg.toeOut)*roll+Math.cos(leg.toeOut)*edge
  const dz=Math.cos(leg.toeOut)*roll+Math.sin(leg.toeOut)*edge
  const x=leg.stance.x+leg.offsetX+dx,z=leg.stance.z+leg.offsetZ+dz
  const c=Math.cos(angle),s=Math.sin(angle)
  const a=c*x+s*z-dx,b=c*z-s*x-dz
  // Bound how far a loaded ankle can trail the turning pelvis.
  const u=Math.cos(leg.twist),v=Math.sin(leg.twist),side=leg.offset?-1:1
  const across=side*clamp((u*a+v*b)*side,-.094,.341)
  const along=clamp(u*b-v*a,-.41,.356)
  leg.offsetX=across*u-along*v-leg.stance.x
  leg.offsetZ=across*v+along*u-leg.stance.z
}

// A short start and a stop use the same two contacts in reverse. The
// supporting knee carries the weight while the other boot opens or closes
// the stance. Keep positions in world metres through camera origin shifts.
function transferFoot(step,leg,target,ox,oz,actor){
  const supporting=step.bearing===leg
  const delay=step.brake?.177:.242,length=step.brake?.207:.303
  const t=step.stop?clamp((step.age-(supporting?delay:0))/length):
    supporting?clamp((step.distance-.174)/.16):clamp(Math.max(step.age/.252,step.distance/.16))
  if(t>=1&&!step.stop)return
  const {shadow,profile}=leg
  const x=leg.startX-ox-target.x,z=leg.startZ-oz-target.z
  if(x*x+z*z>1)return
  const amount=1-smooth((t-.158)/.684)
  const arc=Math.sin(Math.PI*t)**2
  const floor=shadow.y+profile.bottom+.005
  let dx=x*amount,dz=z*amount
  // A short tap can pick a support that was still airborne at the
  // interrupt. Let it settle before the distance clock starts its push.
  const descend=1-smooth(supporting?step.age/.062:t)
  let lift=Math.max(arc*.074,descend*leg.startLift,Math.max(0,target.y-floor)*(1-amount))
  if(step.stop){
    // Keep the incoming foot's actual pitch and toe flexion while it
    // descends. Re-sampling an unweighted jog here can turn the boot
    // through a right angle on the first frame of braking.
    const {x,z}=leg.finish,s=Math.sin(actor.poseYaw),c=Math.cos(actor.poseYaw)
    dx+=(actor.root.position.x-c*x+s*z-target.x)*(1-amount)
    dz+=(actor.root.position.z-s*x-c*z-target.z)*(1-amount)
    const turn=smooth(step.age/(supporting?.096:.168))
    // Turn the sole into the guard during its own airborne arc, not
    // while its partner is stepping and this boot is carrying the load.
    const relax=step.brake?0:smooth((t-.197)/.594)
    const flat=1-relax
    leg.flat=flat+leg.flat*relax
    leg.soleHeight+=(profile.bottom-leg.soleHeight)*flat
    leg.tread=null
    joint.setFromAxisAngle(up,Math.PI-actor.poseYaw-leg.finishYaw).multiply(profile.bind)
    joint.slerp(leg.startOrientation,1-turn)
    leg.level.slerp(joint,flat/(leg.flat||1))
    if(profile.toe)profile.toe.quaternion.slerp(joint.slerpQuaternions(leg.startToe,profile.localToe,turn),flat)
    const height=step.brake?.034+.057*smooth(step.brake.scale/.32):.074
    lift=Math.max(arc*height,leg.startLift*(1-turn))
  }
  target.x+=dx;target.z+=dz
  shadow.x+=dx;shadow.z+=dz
  target.y=floor+lift
  shadow.opacity=1-clamp(lift/.125)
}

// The input can reverse in one frame. Keep the trailing ankle moving
// through the change of direction and let the bent knee lift it clear.
function catchUp(g,actor,leg,target,ox,oz,dt,cut,recover=0){
  if(!Number.isFinite(leg.lastX)||!dt)return
  const dx=leg.lastX-target.x-ox,dz=leg.lastZ-target.z-oz,dy=recover?leg.lastY-target.y:0
  const d=Math.hypot(dx,dy,dz)
  const limit=dt*(4.13+2.12*cut+(.96+.67*actor.sprint)*g.speed)
  if(d>1.13||!recover&&d<=limit)return
  const w=d<=limit?0:1-limit/d
  target.x+=w*dx;target.z+=w*dz
  leg.shadow.x+=w*dx;leg.shadow.z+=w*dz
  if(recover){
    const passing=smooth((Math.hypot(dx,dz)/dt-.91)/2.9)*smooth(recover/.06)
    const floor=leg.shadow.y+Math.max(leg.soleHeight,leg.profile.bottom)
    target.y=Math.max(target.y+w*dy,floor+passing*.051)
    leg.shadow.opacity*=1-clamp((target.y-leg.shadow.y-leg.profile.bottom)/.118)
    return
  }
  const lift=actor.balance.takeoff||leg.locked&&!leg.release?0:.064*(1-cut)*smooth((d-limit)/.123)
  target.y=Math.max(target.y,leg.shadow.y+leg.profile.bottom+lift)
  leg.shadow.opacity*=1-lift/.113
}

// A reversal can carry the hips past the planted boot. Keep the passing
// ankle outside that world contact until the support rolls off its toe.
function passOutside(actor,left,right,swing){
  if(!swing&&left.locked===right.locked&&actor.balance.corner<.08)return
  const c=Math.cos(actor.poseYaw),s=Math.sin(actor.poseYaw)
  const span=c*(right.target.x-left.target.x)+s*(right.target.z-left.target.z)
  const gap=2*steps.side.halfWidth+.02-span
  if(gap<=0)return
  const a=left.target.y-left.shadow.y-left.profile.bottom
  const b=right.target.y-right.shadow.y-right.profile.bottom
  const leg=swing||(left.locked===right.locked||Math.abs(a-b)>.042?(a>b?left:right):left.locked?right:left)
  // Ease into the same stance limit as the unplanted stride.
  const shift=(leg.offset?1:-1)*(gap<.04?gap*gap/.08:gap-.02)
  leg.target.x+=c*shift;leg.target.z+=s*shift
  leg.shadow.x+=c*shift;leg.shadow.z+=s*shift
  if(swing){
    leg.offsetX-=Math.cos(leg.twist)*shift
    leg.offsetZ-=Math.sin(leg.twist)*shift
  }
}

// Fit the ground plane at the final ankle, after any plant has moved
// it away from the clip sample. The toe, heel and outside edge pick up
// the slope in each direction. Leave the authored heel roll on top.
function matchGrade(g,actor,leg,target,ox,oz,soleHeight){
  const {probe,shadow,normal,profile,tread}=leg
  const blend=smooth((profile.bottom+.24+shadow.y-target.y)/.124)
  if(!blend)return
  const x=ox+target.x,z=oz+target.z
  const yaw=actor.poseYaw-leg.lockTwist-leg.twist
  const c=Math.cos(yaw),s=Math.sin(yaw),side=leg.offset?.103:-.103
  probe[0]=x;probe[1]=z
  const base=g.space.height(probe)
  probe[0]=x+.17*s;probe[1]=z-.17*c
  const toe=g.space.height(probe)
  probe[0]=x-.09*s;probe[1]=z+.09*c
  const heel=g.space.height(probe)
  probe[0]=x+side*c;probe[1]=z+side*s
  const across=clamp((g.space.height(probe)-base)/side,-.32,.32)
  // The original heel sample can be level with the root even when
  // the corrected ankle lies across a slope. Only skip a level plane.
  if(!across&&base===toe&&base===heel&&base===shadow.y)return
  const along=clamp((toe-heel)/.26,-.4,.4)
  // Straddling the seam between triangles may put the ankle higher
  // than the line between the ends. Keep the whole sole above both.
  const floor=clamp(Math.max(base,toe-.17*along,heel+.09*along),g.y-.18,g.y+.19)
  normal.set(-blend*(s*along+c*across),1,blend*(c*along-s*across))
  const length=normal.length()
  normal.multiplyScalar(1/length)
  leg.graded=true
  const bottom=tread?soleHeight+(profile.bottom-soleHeight)*tread.weight:soleHeight
  target.y+=blend*(floor-shadow.y)
  target.y=Math.max(target.y,floor+bottom*length+.004)
  shadow.y=floor
}

// Follow the planted boots with the pelvis while the spine and hands
// keep their current aim. Rotate the crouched hip offset too.
function turnHips(g,actor){
  const {hips,treads:{angle,pivot,amount}}=actor
  const ahead=clamp(turn(pivot?.mid??angle,actor.poseYaw),-.92,.92)*amount
  aim.copy(hips.quaternion)
  joint.setFromAxisAngle(up,ahead)
  hips.position.applyQuaternion(joint)
  hips.quaternion.premultiply(joint)
  actor.lowerBack.quaternion.premultiply(joint.copy(hips.quaternion).invert().multiply(aim))
  if(pivot){
    const split=smooth(Math.min(pivot.beat,4-pivot.beat)/(.579+.41*smooth(g.speed/1.25)))
    hips.position.y+=actor.crouch*.183*split
  }
}

export class Footing{
  constructor(root,mesh,rest){
    this.mesh=mesh
    this.root=root
    this.hips=root.getObjectByName('Hips')
    this.legs=['Left','Right'].map((side,i)=>({
      upper:root.getObjectByName(side+'UpLeg'),lower:root.getObjectByName(side+'Leg'),
      boot:root.getObjectByName(side+'Foot'),indices:sole(mesh,!i),
      anchor:null,rest:rest[i],offset:i*steps.contact.otherFoot,blend:0,soleHeight:0,
      target:new Vector3(),probe:[0,0],tilt:new Quaternion(),level:new Quaternion(),normal:new Vector3(),
      solved:new Quaternion(),solvedToe:new Quaternion(),startOrientation:new Quaternion(),startToe:new Quaternion(),
      contactShadow:{x:0,y:0,z:0,opacity:0}
    }))
    this.rotations=[]
    this.vertex=new Vector3()
    for(const leg of this.legs){
      leg.profile=soleProfile(leg,mesh)
      leg.stride=strideFrame(mesh,leg)
      for(const bone of [leg.upper,leg.lower,leg.boot,leg.profile.toe]){
        if(bone)this.rotations.push({bone,saved:new Quaternion()})
      }
    }
    this.height=Math.min(...this.legs.map(l=>l.stride.height))
    this.adjustment={length:.265}
    this.reset()
  }
  reset(){
    this.sink=0;this.lastStep=-1;this.pivot=null;this.lastTurn=this.facing=null;this.transfer=this.spread=0
    this.waiting=null
    this.change=this.pace=null;this.recover=0
    for(const leg of this.legs){
      leg.anchor=leg.stance=leg.shadow=leg.plantedYaw=null
      leg.lastX=leg.lastY=leg.lastZ=leg.laneAt=undefined;leg.height=Infinity;leg.clearance=0
      leg.locked=leg.graded=false;leg.lockTwist=0
      leg.stride.yaw=undefined
      leg.resume=leg.guide=leg.flat=0;leg.toeOut=leg.offset?.15:-.15
      leg.blend=leg.twist=leg.lift=leg.roll=leg.rock=leg.offsetX=leg.offsetZ=0;leg.standing=leg.onTread=false
    }
  }
  restore(){
    // AnimationMixer may skip rewriting a channel that did not change.
    if(this.previous===undefined)return
    this.hips.position.y=this.previous
    for(const {bone,saved} of this.rotations)bone.quaternion.copy(saved)
    this.previous=undefined
  }
  transition(g,actor,dt,free,stationary){
    if(!free||actor.balance.release.weight||this.pivot){
      this.change=this.pace=null;this.recover=0
      return
    }
    const last=this.pace,brake=actor.balance.brake
    this.pace=g.speed
    if(last===null)return
    const short=g.crouch?actor.crouch>.91:g.focus
    this.recover=Math.max(0,this.recover-dt)
    if(this.change&&(this.change.brake?this.change.brake!==brake||g.speed>last+.02:!short)){
      // A tap can interrupt the catch step well before the passing foot
      // reaches the floor. Limit its return to the moving pose in 3D.
      if(!this.change.brake||this.change.age<.34){
        this.recover=.21
        for(const leg of this.legs){
          leg.startOrientation.copy(leg.solved)
          leg.startToe.copy(leg.solvedToe)
        }
      }else if(stationary){
        // The loaded tool clip has a different stance width and toe-out.
        // Leave each ankle where its final braking step actually landed.
        for(const leg of this.legs){
          leg.stance={...leg.finish}
          leg.toeOut=leg.finishYaw
        }
      }
      this.change=null
    }
    // Match stride() in pace.js. A reversal decelerates faster than
    // releasing the controls. Keep the gait and markers through that cut.
    const stop=(brake?.age===0||short&&last>.24&&actor.move>.14&&!this.change?.stop)&&
      coasting(last,g.speed,dt)
    const start=short&&!stationary&&g.speed>.097&&
      (last<.097&&actor.move<.43||this.change?.stop&&g.speed>last+.045)
    if(start||stop){
      // A new transfer has its own measured start. An interrupted older
      // one must not release its three-axis clamp halfway through this step.
      this.recover=0
      const [left,right]=this.legs
      // Repeated taps can restart before the catch step completes.
      // Transfer weight to the arriving boot instead of stretching the
      // same supporting leg farther behind on each short press.
      const arriving=start&&this.change?.stop&&this.change.age>.166
      const pick=brake?brake.lead===left:stop?left.clearance<=right.clearance:
        arriving?this.change.bearing===right:Math.cos(actor.phase)>=0
      this.change={stop,brake,bearing:pick?left:right,age:0,distance:0}
      for(const leg of this.legs){
        leg.startX=leg.lastX;leg.startZ=leg.lastZ
        leg.startOrientation.copy(leg.solved)
        leg.startToe.copy(leg.solvedToe)
        if(stop){
          const sign=leg.offset?-1:1
          leg.finishYaw=leg.toeOut
          leg.finish=brake?leg.rest:
            {x:sign*(.164+.018*actor.crouch)-.016,z:leg.stride.line+sign*(.087+.083*actor.crouch)-.011}
        }
        leg.startLift=clamp(leg.target.y-leg.shadow.y-leg.profile.bottom-.005,0,.78)
      }
    }
    const step=this.change
    if(!step)return
    step.age=step.brake?brake.age:step.age+dt
    step.distance+=actor.balance.travel/actor.stride
    if(step.stop?step.age>.545:step.distance>.334||step.age>.82)this.change=null
  }
  // With feet relatively still the upper body can turn first. Let one
  // foot at a time catch up instead of spinning both soles on the ground.
  plantTurn(g,actor,dt){
    const planted=!actor.balance.brake&&!g.seat&&!g.down&&!actor.treads&&!g.melee?.active&&!g.attack&&!g.stagger&&
      !actor.motion&&!g.interaction&&actor.move<.091&&g.speed<.097
    const stable=planted&&actor.land<.04
    const yaw=actor.poseYaw
    if(!stable)this.pivot=this.lastTurn=null
    // Match the length of a turn step to the yaw still to come. On a
    // fast reversal, place the free boot part way into the turn before
    // the supporting knee reaches its limit.
    const ahead=turn(yaw,g.yaw+actor.balance.offsetYaw)
    const rate=dt&&this.facing!==null?turn(this.facing,yaw)/dt:0
    this.facing=stable?yaw:null
    const snap=stable&&Math.abs(rate)>9.3&&Math.abs(rate*dt)>.328
    if(snap)this.pivot=null
    const hurry=smooth(Math.max(Math.abs(ahead)/.72,(Math.abs(rate)-1.32)/4.1))
    this.turning=hurry>.23
    let which=-1,largest=.286-.237*hurry
    for(let i=0;i<2;i++){
      const leg=this.legs[i]
      if(!stable||leg.plantedYaw===null)leg.plantedYaw=yaw
      const delta=turn(leg.plantedYaw,yaw)
      const lead=(delta>0)===(i===1)
      const out=snap&&leg.stance?(i?-1:1)*(leg.stance.x*Math.cos(delta)+leg.stance.z*Math.sin(delta)):0
      const demand=Math.abs(delta)+(this.lastTurn===1-i?.112:lead?.024:0)+(snap?leg.lift*43-out*3:0)
      if(demand>largest){which=i;largest=demand}
    }
    if(stable&&!this.pivot&&which>=0){
      const leg=this.legs[which]
      const from=leg.plantedYaw
      this.pivot={leg,from,snap,length:snap?.091:clamp(.2-.053*largest-.073*hurry,.109,.197),t:snap?.157:0,
        x0:leg.offsetX,z0:leg.offsetZ,x:leg.lastX-g.p[0],z:leg.lastZ-g.p[1]}
      this.lastTurn=which
    }
    const step=this.pivot
    this.snapStep=step?.snap?step.leg:null
    if(step){
      if(step===this.adjustment&&this.turning)step.length=.112
      if(!step.snap&&actor.balance.sightTurn>.904)step.length=Math.min(.079,step.length)
      step.t=Math.min(1,step.t+dt/step.length)
      // Anticipate the remaining hip rotation while the foot is clear.
      // Waiting to chase a moving target bunches the turn at touchdown.
      const progress=clamp((step.t-steps.pivot.plant)/(steps.pivot.land-steps.pivot.plant))
      const ease=step===this.adjustment?0:.58*hurry
      const swing=smooth(progress)*(1-ease)+progress*ease
      const follow=clamp(rate*step.length*(1-step.t),-.65,.65)*hurry
      const lead=step===this.adjustment?0:clamp(ahead,-.34,step.snap?.21:.34)+follow
      // Once the toe is descending, commit to that landing. Otherwise
      // a low frame rate advances the bearing after contact.
      if(step.t>.684)step.landing??=yaw+lead
      step.leg.plantedYaw=step.from+turn(step.from,step.landing??yaw+lead)*swing
      step.leg.offsetX=step.x0*(1-swing)
      step.leg.offsetZ=step.z0*(1-swing)
      if(step===this.adjustment){
        step.leg.stance.x=step.startX+(step.x-step.startX)*swing
        step.leg.stance.z=step.startZ+(step.z-step.startZ)*swing
      }
      if(step.t===1||hurry>.91&&step.t>.873&&step!==this.adjustment)this.pivot=null
    }
    const lift=step===this.adjustment?.63:1
    const pressure=step?lift*Math.sin(step.t*Math.PI)*(step.leg.offset?1:-1):0
    this.spread=stable?decay(this.spread,this.snapStep?.104:0,this.snapStep?57:21,dt):0
    this.transfer=decay(this.transfer,pressure,41,dt)
    if(stable){
      const bias=this.transfer*.058
      actor.hips.position.x+=bias
      actor.hips.position.y-=Math.abs(bias)*.378
      actor.chest.rotateZ(bias*.863)
      actor.head.rotateZ(-bias*.42)
    }
    for(const leg of this.legs){
      if(!planted){leg.stance=null;leg.offsetX=leg.offsetZ=0}
      const error=turn(leg.plantedYaw,yaw)
      const lead=actor.balance.sightTurn
      const limit=.81+.248*hurry-.18*smooth((lead-.843)/.34)-.12*smooth((-lead-1.84)/.36)
      leg.plantedYaw=yaw-clamp(error,-limit,limit)
      leg.twist=stable?yaw-leg.plantedYaw:decay(leg.twist,0,21,dt)
      if(leg.stance&&step&&this.spread>.01&&step.leg!==leg&&Math.abs(error)>limit-.147){
        if(Math.abs(error)>limit)swivel(leg,error-leg.twist,.149)
        leg.rock=smooth((Math.abs(error)-limit+.147)/.147)
      }else leg.rock=decay(leg.rock,0,22,dt)
      const rush=step&&step!==this.adjustment?hurry:0
      const arc=step?.leg===leg?Math.sin(Math.PI*clamp((step.t-.083+.083*rush)/(.84+.16*rush))):0
      const lifting=arc*(arc+.43*rush*(1-arc))*.092*lift
      leg.lift=decay(leg.lift,lifting,51+66*rush,dt)
    }
    return planted
  }
  adjust(leg,x,z,length){
    const step=this.pivot=this.adjustment
    step.leg=leg;step.from=leg.plantedYaw;step.t=0;step.length=length
    step.landing=null;step.x0=leg.offsetX;step.z0=leg.offsetZ
    step.startX=leg.stance.x;step.startZ=leg.stance.z;step.x=x;step.z=z
  }
  // Store relaxed ankle positions in the local frame of each planted
  // boot. Hip motion and a GPU origin rebase must not drag either sole.
  stance(actor,leg,target){
    const yaw=actor.poseYaw,p=this.root.position
    const dx=target.x-p.x,dz=target.z-p.z
    // A landing or a crouched stop can plant the boots well before the
    // standing clip takes over. Check that plant once after settling and
    // let the usual turn step bring one boot in at a time, without sliding.
    if(!leg.stance||leg.stance.check&&actor.balance.idle>.9&&actor.relaxed>.95&&!this.pivot){
      const c=Math.cos(yaw),s=Math.sin(yaw)
      const x=-c*dx-s*dz-actor.balance.shiftX-this.transfer*.058,z=s*dx-c*dz-actor.balance.shiftZ
      if(!leg.stance){
        const rest=actor.relaxed>.53&&actor.move<.02&&!actor.land&&actor.crouch<.015
        const stance=this.change?.stop?leg.finish:rest?leg.rest:{x,z}
        leg.stance={...stance,check:actor.land>0||actor.crouch>.2}
        if(actor.crouch<.015)setToeOut(leg,yaw)
      }else{
        const {x:startX,z:startZ}=leg.stance
        leg.stance.check=false
        if(Math.hypot(leg.rest.x-startX,leg.rest.z-startZ)>.062)this.adjust(leg,leg.rest.x,leg.rest.z,.265)
      }
    }
    // Step the trailing foot clear first, then load the leading knee.
    // Leave this base under the weapon through a reload or a tap of
    // the aim control. Walking or stowing the prop releases the stance.
    if(!this.pivot&&!this.turning&&!this.change&&!actor.land&&actor.fieldPose.show&&
       Math.max(actor.fieldPose.raise,actor.crouch*actor.fieldPose.blend)>.139&&
       Math.abs(actor.balance.turnSpeed)<1.7){
      const front=!leg.offset
      const x=front?.147:-.205,z=leg.stride.line+(front?.153:-.165)
      const rear=this.legs[1]
      if((!front||rear.stance?.braced)&&Math.hypot(x-leg.stance.x,z-leg.stance.z)>.031){
        this.adjust(leg,x,z,.198)
        leg.stance.check=true
      }
      leg.stance.braced=true
    }
    const c=Math.cos(leg.plantedYaw),s=Math.sin(leg.plantedYaw)
    const x=leg.stance.x+leg.offsetX,z=leg.stance.z+leg.offsetZ
    let moveX=-c*x+s*z-dx,moveZ=-s*x-c*z-dz
    const step=this.pivot
    if(step?.snap&&step.leg===leg&&Number.isFinite(step.x)){
      const w=1-smooth((step.t-.152)/.682)
      moveX+=w*(step.x-dx-moveX)
      moveZ+=w*(step.z-dz-moveZ)
    }
    // A deep crouch puts the rear boot up to 27 cm behind standing.
    // Keep the original plant through either direction of the crossfade.
    const w=leg.stance.braced||actor.fieldPose.show?1:Math.min(1,(.287+.183*Math.abs(leg.twist))/(Math.hypot(moveX,moveZ)||1))
    target.x+=moveX*w;target.z+=moveZ*w
    leg.shadow.x+=moveX*w;leg.shadow.z+=moveZ*w
  }
  // On a windscreen the highest point under a boot can be the toe
  // rather than the heel. Correct each leg independently, including the
  // last part of a mantle while the other boot is still over the edge.
  deckLift(g,leg,deck,vertex,target){
    const {root,mesh}=this
    const ankle=leg.boot.matrixWorld.elements
    const c=Math.cos(leg.twist),s=Math.sin(leg.twist)
    let lift=-Infinity
    for(const j of leg.indices){
      mesh.applyBoneTransform(j,vertex.fromBufferAttribute(mesh.geometry.attributes.position,j)).applyMatrix4(mesh.matrixWorld)
      // Predict where this point of the sole will be after the ankle is
      // planted. A small horizontal shift can be a large height change
      // on the sloped glass between the bonnet and the roof.
      const x=vertex.x-ankle[12],z=vertex.z-ankle[14]
      const p=target?[g.p[0]+target.x-root.position.x+x*c+z*s,g.p[1]+target.z-root.position.z+z*c-x*s]:
        [g.p[0]+vertex.x-root.position.x,g.p[1]+vertex.z-root.position.z]
      const loc=roofAt(g.space,deck,p)
      if(Math.abs(loc.x)>2.114||Math.abs(loc.z)>.816)continue
      lift=Math.max(lift,loc.y-vertex.y)
    }
    return lift
  }
  pushOff(g){
    const {root,mesh}=this,v=new Vector3(),src=mesh.geometry.attributes.position
    const deck=g.vault.support&&g.space.decks.get(g.vault.support)
    for(const leg of this.legs){
      let lift=0,back=0
      for(const i of leg.indices){
        mesh.applyBoneTransform(i,v.fromBufferAttribute(src,i)).applyMatrix4(mesh.matrixWorld)
        const p=[g.p[0]+v.x-root.position.x,g.p[1]+v.z-root.position.z]
        const ground=g.support?g.vault.y:g.space.height(p)
        lift=Math.max(lift,ground+.004-v.y)
        if(deck&&v.y<g.vault.top){
          const loc=roofAt(g.space,deck,p)
          if(Math.abs(loc.x)<2.225&&Math.abs(loc.z)<.919&&loc.y>v.y){
            // Tuck the boot just behind a sloped bonnet before it rises
            // clear, rather than swinging the toes through the metal.
            const {u,ledge}=g.vault
            const along=(p[0]-ledge[0])*u[0]+(p[1]-ledge[1])*u[1]
            back=Math.max(back,Math.min(.153,along+.136))
          }
        }
      }
      if(lift>.001||back>.001){
        leg.tread=null;leg.target.setFromMatrixPosition(leg.boot.matrixWorld)
        leg.target.y+=lift
        leg.target.x-=g.vault.u[0]*back;leg.target.z-=g.vault.u[1]*back
        solve(leg)
      }
    }
  }
  plantLanding(g){
    const deck=g.space.decks.get(g.vault.support)
    if(!deck)return
    this.root.updateMatrixWorld(true)
    const vertex=new Vector3()
    for(const leg of this.legs){
      const lift=this.deckLift(g,leg,deck,vertex)
      if(lift<.001)continue
      leg.tread=null
      leg.target.setFromMatrixPosition(leg.boot.matrixWorld)
      leg.target.y+=Math.min(.34,lift+.007)
      solve(leg)
    }
  }
  // During the last fraction of a moving jump, extend the lead boot
  // towards its landing position and tuck the other one into recovery.
  // Use root-relative altitude until contact, with no shadow or footfall.
  approach(g,actor){
    const reach=actor.balance.approach
    if(!reach)return
    const weight=reach*smooth((actor.move-.12)/.37)
    const brace=reach*smooth((.21-actor.move)/.12)
    if(!weight&&!brace)return
    this.root.updateMatrixWorld(true)
    const phase=actor.balance.touchPhase(actor)
    const ground=g.room||g.support?-Infinity:g.space.height(g.p)
    const ox=g.p[0]-this.root.position.x,oz=g.p[1]-this.root.position.z
    for(const leg of this.legs){
      const target=leg.target.setFromMatrixPosition(leg.boot.matrixWorld)
      leg.tread=null;leg.shadow=leg.contactShadow
      fitStride(g,actor,leg,target,(phase+leg.offset+.5)%1-.5,g.y,false,0,weight)
      // A two-foot landing needs a flat base before contact. Otherwise
      // the trailing sole swings through the floor as the knees load.
      if(brace){
        setToeOut(leg,actor.poseYaw)
        leg.soleHeight=leg.profile.bottom
        levelSole(actor,leg,brace)
        target.y+=brace*(g.y+leg.profile.bottom+.005-target.y)
      }
      if(leg.tread||brace){
        leg.guide=leg.tread?.weight||0
        if(g.y-ground<.24){
          // Account for the rise under a reaching toe without moving the
          // airborne root or planting the heel early on a descent.
          leg.shadow.y=ground
          matchGrade(g,actor,leg,target,ox,oz,leg.profile.bottom)
        }
        solve(leg)
        // The uphill heel can already be loaded on the last airborne
        // frame. Hand the same world contact to the next stride.
        if(leg.tread&&!leg.offset&&g.y-ground<.24&&target.y-leg.profile.bottom-leg.shadow.y<.028){
          measure(leg)
          leg.lastX=ankle.x+ox;leg.lastZ=ankle.z+oz
          leg.stride.yaw=actor.poseYaw+leg.stride.toeOut
        }
      }
      leg.shadow=null
    }
  }
  step(g,actor,dt){
    if(g.driving||g.swimming||g.air||g.vault||g.evading||g.dead||actor.swim>.03){
      this.reset()
      if(g.vault?.support&&g.vault.progress>.435&&!g.dead)this.plantLanding(g)
      else if(g.air&&!g.dead&&!g.vault&&!g.swimming&&!g.evading)this.approach(g,actor)
      return
    }
    const stationary=this.plantTurn(g,actor,dt)
    const stair=g.room?.stairs&&inWell(g.room.stairs,g.p,.931)?g.room.stairs:null
    const doorstep=stair||g.room?.level?null:g.space.stepAt(g.p,.83)
    // A landing can extend well beyond the last tread. Continue the
    // ground stride on the flat, then blend that same stride into the
    // flight. Falling back to the raw clip here skips half a foot swing.
    const level=stair&&!actor.treads&&(!inWell(stair,g.p)||
      !stair.winders&&stair.kind!=='wind'&&stairLocal(stair,g.p)[0]>stair.run)
    const available=!doorstep&&!g.seat&&!g.support&&!g.down&&!g.melee?.active&&!g.stagger&&!g.attack&&
      !g.interaction&&!actor.motion
    const walking=available&&(!stair||level)&&!actor.treads
    const edge=available&&actor.treads&&actor.treads.approach<1
    const landing=level||edge?stair?stairHeight(stair,g.p,g.y,true):g.y:null
    this.transition(g,actor,dt,walking,stationary)
    const free=walking&&!this.change?.brake
    if(walking&&!stationary||edge)stridePelvis(actor,this.height,edge?1-actor.treads.amount:1)
    const {mesh,root,hips}=this
    if(actor.treads&&(!actor.treads.moving||actor.treads.pivot))turnHips(g,actor)
    root.updateMatrixWorld(true)
    const ox=g.p[0]-root.position.x,oz=g.p[1]-root.position.z
    const vertex=this.vertex
    const platform=!g.room&&(g.space.get(g.p)?.surfaces?.length||g.space.metro?.(g.p,g.y))
    const source=mesh.geometry.attributes.position
    this.previous=hips.position.y
    for(const {bone,saved} of this.rotations)saved.copy(bone.quaternion)
    // Let a low step open the hips above the raised knee. The original
    // boot markers and both legs' remaining reach bound any upward motion.
    const crouch=actor.crouch>.001&&actor.land<.02&&!g.seat&&!actor.treads&&!g.interaction&&!g.down&&!actor.motion?
      actor.crouch:0
    const rise=crouch*clamp(.612+.092*actor.move-hips.position.y,0,.122)
    // At full stride the authored ankle, sole and shadow are completely
    // replaced. Skip CPU skinning of that invisible contact hull. Keep
    // measuring it on stairs, at launch, and throughout any crossfade.
    const strideOnly=free&&!stationary&&!platform&&!g.room&&!actor.land&&!this.change&&!this.recover&&
      actor.move>.82&&actor.balance.launch>steps.push.end
    const delayed=walking&&g.speed>.33&&g.time<this.until?this.waiting:null
    let sink=-Infinity,strike=delayed
    this.waiting=null
    for(const leg of this.legs){
      leg.tread=null;leg.flat=0
      const {brake,takeoff,launch}=actor.balance
      leg.resume=this.change?this.change.stop?0:1-smooth(this.change.age/.142):
        smooth((this.recover-.042)/.168)
      if(takeoff&&!this.change&&Number.isFinite(takeoff.x)){
        // A side start rotates the pelvis before the push. Keep the
        // supporting foot's bearing until its heel starts to unload.
        if(!takeoff.age){
          leg.startOrientation.copy(leg.solved)
          leg.startToe.copy(leg.solvedToe)
        }
        const hold=leg===takeoff.lead?.05:.012
        leg.resume=1-smooth(Math.max((takeoff.age-hold)/.153,(launch-.074)/.45))
      }
      const shadow=leg.shadow=leg.contactShadow
      leg.roll=leg.offset&&stationary&&leg.stance?.braced?clamp(leg.roll+dt*5.47):0
      if(!actor.treads)leg.onTread=false
      const target=leg.target.setFromMatrixPosition(leg.boot.matrixWorld)
      let floor=Infinity,pick,stepCorrection=-Infinity
      if(strideOnly){
        floor=target.y-leg.profile.bottom
        shadow.x=target.x;shadow.z=target.z
      }else for(const index of leg.indices){
        const pointOnBoot=mesh.applyBoneTransform(index,vertex.fromBufferAttribute(source,index)).applyMatrix4(mesh.matrixWorld)
        const y=pointOnBoot.y
        if(stair){
          const base=stairHeight(stair,[ox+pointOnBoot.x,oz+pointOnBoot.z],g.y,true)
          if(Math.abs(base-g.y)<.513)stepCorrection=Math.max(stepCorrection,base-y)
        }
        if(doorstep&&stepUnder(doorstep,ox+pointOnBoot.x,oz+pointOnBoot.z)){
          stepCorrection=Math.max(stepCorrection,doorstep.y+.01-y)
        }
        if(y<floor){floor=y;pick=index;shadow.x=pointOnBoot.x;shadow.z=pointOnBoot.z}
      }
      if(!strideOnly&&pick===undefined)return
      leg.soleHeight=target.y-floor
      // The guard offsets the hips. Apply its heel compensation before
      // planting or the offset will orbit the pelvis on a focused turn.
      if(stationary){
        actor.fight.sole(leg,actor,target)
        this.stance(actor,leg,target)
      }
      const foot=leg.probe
      foot[0]=ox+leg.shadow.x;foot[1]=oz+leg.shadow.z
      const deck=g.support&&g.space.decks.get(g.support)
      const ground=strideOnly?g.y:deck?clamp(floor+this.deckLift(g,leg,deck,vertex,target),g.y-.22,g.y+.31):
        landing!==null?landing:stair?Math.max(g.y-.277,floor+stepCorrection):Math.max(floor+stepCorrection,g.room?g.room.y:platform?g.space.ground(foot,g.y):g.space.height(foot))
      const gap=floor-g.y
      const local=(actor.phase/TAU+leg.offset+.5)%1-.5
      const phase=Math.abs(local)
      const width=.12-.063*actor.sprint-.041*(actor.goLeft+actor.goRight)
      const support=1-smooth((phase-width)/.14)
      const idle=1-actor.move
      const planted=idle+(1-idle)*support
      const follow=Math.max(g.seat?.weight||0,(1-smooth((gap-.028)/.098))*planted)
      const arc=free&&actor.balance.brake?0:actor.balance.stepLift(leg)
      const contact=gap<.056&&arc<.019&&planted>.82&&g.speed>.33&&actor.move>.55&&!actor.motion
      leg.shadow.y=ground
      leg.shadow.opacity=Math.max(g.seat?.weight||0,1-smooth(gap/.21))
      // A slow frame may cross the whole contact window. Test the swept
      // phase once, then emit effects from the solved foot position below.
      const marker=(local+steps.contact.lead-steps.contact.sprintDelay*actor.sprint+1)%1
      const audible=actor.move>.52||g.crouch&&actor.speed>.38
      const hit=marker<actor.balance.advance&&g.speed>.33&&audible&&!actor.motion
      if(hit&&!strike&&!actor.treads&&g.time-this.lastStep>.15)strike=leg
      leg.standing=contact
      if(!free&&contact&&!leg.anchor){
        leg.anchor={x:shadow.x+ox,z:shadow.z+oz,index:pick}
      }
      leg.blend=decay(leg.blend,contact?1:0,contact?47:24,dt)
      if(!stationary&&Math.abs(leg.twist)>.0001){
        const dx=target.x-root.position.x,dz=target.z-root.position.z
        const c=Math.cos(leg.twist),s=Math.sin(leg.twist)
        const x=dx*(c-1)+dz*s,z=dz*(c-1)-dx*s
        target.x+=x;target.z+=z
        leg.shadow.x+=x;leg.shadow.z+=z
      }
      target.y+=leg.lift
      leg.shadow.opacity*=1-clamp(leg.lift/.146)
      if(free)leg.anchor=null
      if(leg.anchor){
        const i=leg.anchor.index
        const pivot=mesh.applyBoneTransform(i,vertex.fromBufferAttribute(source,i)).applyMatrix4(mesh.matrixWorld)
        const dx=leg.anchor.x-pivot.x-ox,dz=leg.anchor.z-pivot.z-oz
        const d=Math.hypot(dx,dz)
        // Gradually release for toe-off and abrupt changes in direction.
        const w=leg.blend*Math.min(1,.117/(d||1))
        target.x+=dx*w;target.z+=dz*w
        if(d>.117){
          const amount=(d-.117)/d
          leg.anchor.x-=dx*amount;leg.anchor.z-=dz*amount
        }
        if(!contact&&leg.blend<.07)leg.anchor=null
      }
      const correction=ground+.004-floor
      target.y+=clamp(correction*(correction>0?1:follow),g.seat?-.228:stair?-.227:-.108,stair?.364:deck?.318:.122)
      const {cutAge,cutFoot}=actor.balance
      const {land,hold,release}=steps.cut
      const cut=free&&leg===cutFoot?smooth(cutAge/land)*smooth((release-cutAge)/(release-hold)):0
      if(free){
        const rest=stationary?Math.max(smooth(Math.max(actor.relaxed,actor.fieldPose.blend)/.53),smooth(actor.land/.128)):0
        if(rest||actor.crouch&&actor.move<.81){
          const level=Math.max(rest,.94*smooth(actor.crouch/.092)*smooth((.81-actor.move)/.68))
          levelSole(actor,leg,level)
          target.y+=level*(ground+leg.profile.bottom+.005+leg.lift-target.y)
          if(leg.rock>.001||leg.roll&&actor.fieldPose.blend)heelRise(actor,leg,target)
        }
        fitStride(g,actor,leg,target,local,ground,platform,cut)
      }
      if(edge){
        fitStride(g,actor,leg,target,local,landing,false,0)
        if(leg.tread?.weight>.94)plantStride(g,actor,leg,target,local,ox,oz,dt)
      }
      if(actor.treads)matchTread(g,actor,leg,actor.treads,target)
      if(!stationary)actor.fight.sole(leg,actor,target)
      const twist=leg.lockTwist
      leg.lockTwist=0
      const held=leg.locked
      const pivoting=cut&&!(cutAge>hold&&cut<.11)
      if(free&&!stationary&&!pivoting&&!takeoff&&leg.tread?.weight>(held?.79:.94))
        plantStride(g,actor,leg,target,local,ox,oz,dt)
      else if(!edge)leg.locked=false
      if(!leg.locked&&free&&Math.abs(twist)>.001)leg.lockTwist=decay(twist,0,24,dt)
      if(leg.tread===leg.stride&&!pivoting){
        const yaw=actor.poseYaw+leg.stride.toeOut
        const last=leg.stride.yaw
        if(Number.isFinite(last)&&actor.balance.corner>.043){
          const angle=turn(last,yaw-leg.lockTwist)
          leg.lockTwist+=angle-clamp(angle,-dt*16.2,dt*16.2)
        }
        leg.stride.yaw=yaw-leg.lockTwist
      }else leg.stride.yaw=undefined
      if(this.change)transferFoot(this.change,leg,target,ox,oz,actor)
      if(free&&!stationary&&!this.recover&&!this.change?.stop&&takeoff?.lead!==leg){
        const x=target.x,z=target.z
        catchUp(g,actor,leg,target,ox,oz,dt,cut)
        // Record a contact only after the ankle has reached it. A reversal
        // can leave the raw stride target far beyond one frame of travel.
        if(!held&&leg.locked){
          leg.plantX+=target.x-x
          leg.plantZ+=target.z-z
        }else if(cut>.94&&cutAge<land+dt){
          actor.balance.cutX+=target.x-x
          actor.balance.cutZ+=target.z-z
        }
      }
      const press=free?takeoff:brake||takeoff
      if(free&&takeoff&&takeoff.lead!==leg&&Number.isFinite(takeoff.passX)&&launch<.162){
        // The unloaded ankle must leave the floor before it follows the
        // pelvis away from a side-biased idle.
        const hold=1-smooth((launch-.019)/.143)
        const dx=(takeoff.passX-ox-target.x)*hold,dz=(takeoff.passZ-oz-target.z)*hold
        target.x+=dx;target.z+=dz
        shadow.x+=dx;shadow.z+=dz
      }
      if(!this.change&&press?.lead===leg&&Number.isFinite(press.x)){
        const x=press.x-ox-target.x,z=press.z-oz-target.z
        const markers=brake?steps.brake:steps.push
        // At a sprint the first push covers more ground. Finish loading
        // the toe before the ankle starts following the passing knee.
        const roll=free&&takeoff?smooth((g.speed-1.49)/.91):0
        const leave=markers.hold+roll*(g.sprint?.167:.046)*(1-actor.balance.corner)
        const release=((brake?brake.age:launch)-leave)/(markers.release-leave)
        const hold=(1-smooth(release))*Math.min(1,.387/(Math.hypot(x,z)||1))
        target.x+=x*hold;target.z+=z*hold
        leg.shadow.x+=x*hold;leg.shadow.z+=z*hold
        if(roll){
          const push=.053*roll*smooth((launch-leave+.036)/.093)*smooth((markers.release-launch)/.092)
          target.y+=push
          shadow.opacity*=1-push/.123
          if(release>0)catchUp(g,actor,leg,target,ox,oz,dt,cut)
        }
      }
      // The solved swing already supplies part of the first arc. Count it
      // once, including while blending from a wide tool stance.
      const lifted=free&&launch<steps.push.end?target.y-shadow.y-leg.profile.bottom:gap
      const lift=this.change?0:Math.max(0,arc-Math.max(0,lifted))
      target.y+=lift
      if(free&&cutAge<release){
        const clearance=leg===cutFoot?Math.sqrt(4*cut*(1-cut)):smooth(cutAge/land)*smooth((release-cutAge)/land)
        target.y+=.06*clearance
        leg.shadow.opacity*=1-clearance
      }
      leg.height=strideOnly?Math.max(0,target.y-shadow.y-leg.profile.bottom):Math.max(0,gap)+lift
      leg.shadow.opacity*=1-clamp(lift/.126)
      if(this.recover)catchUp(g,actor,leg,target,ox,oz,dt,cut,this.recover)
    }
    if(free&&!stationary&&!this.change?.stop)passOutside(actor,this.legs[0],this.legs[1])
    if(stationary&&this.snapStep)passOutside(actor,this.legs[0],this.legs[1],this.snapStep)
    for(let i=0;i<2;i++){
      const leg=this.legs[i]
      const {target,soleHeight}=leg
      leg.graded=false
      const guide=leg.tread===leg.stride?leg.tread.weight:0
      // Change the knee plane more slowly in a deep crouch. With the
      // thigh nearly horizontal a small input change travels much farther.
      const rate=guide>leg.guide?48-36*crouch:13
      leg.guide=walking||actor.treads?decay(leg.guide,guide,rate,dt):0
      const seated=g.seat&&g.seat.phase!=='approach'
      if(seated){
        seatFoot(g,actor,leg)
        leg.guide=leg.tread.weight
      }
      if((walking||seated)&&!g.room&&!platform)matchGrade(g,actor,leg,target,ox,oz,soleHeight)
      leg.clearance=free?target.y-leg.shadow.y-(leg.tread?leg.profile.bottom:soleHeight):0
      if(leg===strike){
        // A turning foot may be part-way through a catch step at its
        // nominal marker. Place its footprint and sound on touchdown.
        if(free&&leg.clearance>.018){
          if(!delayed)this.until=g.time+.138
          this.waiting=leg
        }else{
          this.lastStep=g.time
          const point=level?target:leg.shadow
          g.footfall([ox+point.x,oz+point.z],leg.offset?1:-1)
        }
      }
      leg.lastX=target.x+ox;leg.lastY=target.y;leg.lastZ=target.z+oz
      measure(leg)
      // Reserve a little flexion before high-speed heel strike. Solving
      // right at full extension sends the shin through a velocity spike.
      const reserve=walking&&leg.tread===leg.stride?leg.tread.weight*(.006+.009*actor.jog+.005*actor.sprint):0
      const stretch=hip.distanceTo(knee)+knee.distanceTo(ankle)-.001-reserve
      const extent=stretch*stretch-(hip.x-target.x)**2-(hip.z-target.z)**2
      sink=Math.max(sink,hip.y-target.y-Math.sqrt(Math.max(0,extent)))
    }
    const onSteps=stair||actor.treads
    const split=actor.treads?.pivot||actor.treads?.first?.late
    const target=clamp(sink,-rise,split?.223:onSteps?.15:.077)
    this.sink=decay(this.sink,target,target<0?38:target>this.sink?31:13,dt)
    // Smooth changes of stance, but never overextend a planted leg.
    if(this.sink<0)this.sink=Math.max(this.sink,Math.min(0,sink))
    hips.position.y-=this.sink
    hips.updateMatrixWorld(true)
    const launch=walking&&actor.balance.launch<steps.push.end&&actor.balance.corner>.12
    for(const leg of this.legs){
      solve(leg,(walking?.069:.223)*crouch+this.spread,root.matrixWorld.elements,launch&&leg.clearance>.04?dt*21:0)
      if(actor.treads)strikeTread(g,actor,leg)
    }
  }
}

