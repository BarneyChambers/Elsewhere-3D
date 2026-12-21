import {Quaternion,Vector3} from 'three'
import {steps} from './ground-motion.js'
import {soleProfile,matchTread} from './treads.js'
import {inWell,stairHeight} from './stairs.js'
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
function solve(leg,spread=0,basis){
  const {upper,lower,boot,target}=leg
  measure(leg)
  footOrientation.setFromRotationMatrix(boot.matrixWorld)
  if(leg.tread)footOrientation.slerp(leg.tread.rotation,leg.tread.weight)
  const twist=leg.twist+leg.lockTwist
  if(twist)footOrientation.premultiply(leg.tilt.setFromAxisAngle(up,twist))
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
  if(leg.tread){
    bend.normalize().lerp(leg.tread.forward,leg.tread.weight*.91)
  }
  if(bend.lengthSq()<.000001)return
  bend.addScaledVector(axis,-axis.dot(bend)).normalize()
  const projected=(d*d+x*x-y*y)/(2*d)
  goal.copy(axis).multiplyScalar(projected).addScaledVector(bend,Math.sqrt(Math.max(0,x*x-projected*projected)))
  pointBone(upper,knee,goal)
  knee.setFromMatrixPosition(lower.matrixWorld)
  pointBone(lower,ankle.setFromMatrixPosition(boot.matrixWorld).sub(knee),axis.multiplyScalar(d).add(hip).sub(knee))
  setRotation(boot,footOrientation)
}

const up=new Vector3(0,1,0)
const flatAxis=new Vector3(1,0,0)

// A cycle is centred on mid-stance. During support the ankle moves back
// exactly one metre per metre travelled. Swing adds one smooth stride, so
// neither position nor velocity jumps at wrap. Separate the passing knees
// and point the toes slightly outward when crossing the line of travel.
function fitStride(g,actor,leg,target,phase,ground,platform,cut){
  const {goRight,goLeft,back,crouch,jog,sprint,move,stride,poseYaw:yaw}=actor
  const side=goRight+goLeft
  const across=(goRight-goLeft)/Math.sqrt(Math.max(side,.0001))
  const ahead=(1-side-2*back)/Math.sqrt(Math.max(1-side,.0001))
  const blend=side/Math.max(.001,side+back)
  const {side:high,back:reverse,lowSide,lowBack}=steps
  const plant=reverse.stance+(high.stance-reverse.stance)*blend
  const peak=reverse.lift+(high.lift-reverse.lift)*blend
  const sign=leg.offset?1:-1
  const cross=smooth((side+back+crouch)/.41)
  const load=smooth((move-.21)/.61)*smooth((actor.balance.launch-.185)/.486)
  const run=1-cross
  const planted=smooth((.226-.072*sprint-Math.abs(phase))/.096)
  const weight=Math.max(cut,load*(cross+run*jog*planted))
  const kick=load*run*jog*(1-sprint)
  // Ease out the exaggerated heel kick of the source jog while keeping
  // the moving knee and the faster sprint's natural flight phase.
  target.y-=kick*Math.max(0,target.y-ground-.436)*.59
  if(weight<.0001)return
  const {root}=actor,{bottom,toe,localToe,bind}=leg.profile
  const s=Math.sin(yaw),c=Math.cos(yaw),t=phase<0?1+phase:phase
  const stance=plant+(lowBack.stance+(lowSide.stance-lowBack.stance)*blend-plant)*crouch-.049*Math.abs(across)
  const swing=clamp((t-stance)/(1-2*stance))
  const sweep=Math.sin(Math.PI*swing),arc=sweep*sweep
  const travel=stride*(smooth(swing)-t)
  const u=travel+(clamp(travel,-.309,.339)-travel)*run
  // A sidestep opens the stance, then brings the trailing leg under
  // the body. Stagger the boots slightly and keep the passing ankle on
  // its own side of the pelvis, even as direction reverses.
  const lateral=Math.abs(across)
  const width=.101+.039*crouch+(.147-.045*crouch)*lateral
  const x=sign*clamp(width+arc*.019+sign*across*u,high.halfWidth,.442)
  const z=ahead*u-.033+.041*arc-sign*.053*lateral
  let dx=c*x+s*z,dz=s*x-c*z
  if(cut){
    dx+=cut*(actor.balance.cutX-g.p[0]-dx)
    dz+=cut*(actor.balance.cutZ-g.p[1]-dz)
  }
  if(platform){
    const foot=leg.probe
    foot[0]=g.p[0]+dx;foot[1]=g.p[1]+dz
    ground=g.space.ground(foot,g.y)
  }
  // Pick the passing boot up a little earlier on the shorter side step.
  const lift=arc+.24*lateral*(sweep-arc)
  const rise=(peak+(lowBack.lift+(lowSide.lift-lowBack.lift)*blend-peak)*crouch+.027*jog)*lift
  // Give a tilted heel room to roll through the blend.
  const tx=root.position.x+dx,tz=root.position.z+dz
  target.x+=(tx-target.x)*weight
  target.z+=(tz-target.z)*weight
  target.y+=(ground+bottom+.005+rise*(1-cut)+.093*(1-weight)-target.y)*weight
  const toeOut=sign*(.054+.142*side)+.051*across
  const tread=leg.tread=leg.stride
  tread.rotation.setFromAxisAngle(up,Math.PI-yaw-toeOut)
    .multiply(leg.tilt.setFromAxisAngle(flatAxis,arc*(.068+.243*(1-2*swing))*ahead)).multiply(bind)
  tread.forward.set(s+sign*.21*c*side,0,-c+sign*.21*s*side)
  tread.weight=weight
  if(toe)toe.quaternion.slerp(localToe,weight)
  leg.shadow.x+=(tx+s*.052-leg.shadow.x)*weight
  leg.shadow.z+=(tz-c*.052-leg.shadow.z)*weight
  leg.shadow.y+=(ground-leg.shadow.y)*weight
  leg.shadow.opacity+=(1-arc-leg.shadow.opacity)*weight
}

// Pin the fitted ankle, after all directional layers have been mixed.
// Lock both position and heading in world space until the heel comes
// up. On a hard cut the body can outrun this support before toe-off.
function plantStride(g,actor,leg,target,phase,ox,oz,dt){
  const {jog,sprint,crouch,goRight,goLeft,back}=actor
  const short=smooth((goLeft+goRight+back+crouch)/.41)
  const run=(1-short)*jog
  const start=.217-.083*short-run*(.097+.05*sprint)
  const end=.176-.05*short-run*(.063+.048*sprint)
  const release=.129-.059*run
  if(phase< -start||phase>end+release){
    leg.locked=false
    return
  }
  const x=target.x+ox,z=target.z+oz
  if(!leg.locked){
    if(phase>end||target.y-leg.shadow.y>leg.profile.bottom+.062)return
    leg.locked=true;leg.release=0
    leg.plantX=x;leg.plantZ=z;leg.plantYaw=actor.poseYaw
  }
  const dx=leg.plantX-x,dz=leg.plantZ-z
  const d=Math.hypot(dx,dz),turnBy=turn(leg.plantYaw,actor.poseYaw)
  const reach=Math.hypot(leg.plantX-g.p[0],leg.plantZ-g.p[1])
  // A world relocation can never be part of the same stance.
  if(reach>.89){leg.locked=false;return}
  if(leg.release||phase<end&&(reach>.457||d>.414||Math.abs(turnBy)>1.73))leg.release=Math.min(1,leg.release+dt/.144)
  const hold=1-smooth(Math.max((phase-end)/release,leg.release))
  const lift=.076*Math.sin(leg.release*Math.PI)**2
  target.y+=lift;leg.shadow.opacity*=1-lift/.107
  target.x+=dx*hold;target.z+=dz*hold
  leg.shadow.x+=dx*hold;leg.shadow.z+=dz*hold
  leg.lockTwist=clamp(turnBy,-.68,.68)*hold
}

// The input can reverse in one frame. Keep the trailing ankle moving
// through the change of direction and let the bent knee lift it clear.
function catchUp(g,actor,leg,target,ox,oz,dt,cut){
  if(!Number.isFinite(leg.lastX)||!dt)return
  const dx=leg.lastX-target.x-ox,dz=leg.lastZ-target.z-oz
  const d=Math.hypot(dx,dz)
  const limit=dt*(4.13+2.12*cut+(.96+.67*actor.sprint)*g.speed)
  if(d<=limit||d>1.13)return
  const w=1-limit/d
  target.x+=w*dx;target.z+=w*dz
  leg.shadow.x+=w*dx;leg.shadow.z+=w*dz
  const lift=.064*(1-cut)*smooth((d-limit)/.123)
  target.y=Math.max(target.y,leg.shadow.y+leg.profile.bottom+lift)
  leg.shadow.opacity*=1-lift/.113
}

// A reversal can carry the hips past the planted boot. Keep the passing
// ankle outside that world contact until the support rolls off its toe.
function passOutside(actor,left,right){
  if(left.locked===right.locked)return
  const c=Math.cos(actor.poseYaw),s=Math.sin(actor.poseYaw)
  const span=c*(right.target.x-left.target.x)+s*(right.target.z-left.target.z)
  const gap=2*steps.side.halfWidth+.02-span
  if(gap<=0)return
  const leg=left.locked?right:left
  // Ease into the same stance limit as the unplanted stride.
  const shift=(leg.offset?1:-1)*(gap<.04?gap*gap/.08:gap-.02)
  leg.target.x+=c*shift;leg.target.z+=s*shift
  leg.shadow.x+=c*shift;leg.shadow.z+=s*shift
}

// Fit the ground plane at the final ankle, after any plant has moved
// it away from the clip sample. The toe, heel and outside edge pick up
// the slope in each direction. Leave the authored heel roll on top.
function matchGrade(g,actor,leg,target,ox,oz,soleHeight){
  const {probe,shadow,normal,profile,tread}=leg
  const blend=smooth((profile.bottom+.24+shadow.y-target.y)/.124)
  if(!blend||Math.abs(shadow.y-g.y)<.00001)return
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

export class Footing{
  constructor(root,mesh){
    this.mesh=mesh
    this.root=root
    this.hips=root.getObjectByName('Hips')
    this.legs=['Left','Right'].map((side,i)=>({
      upper:root.getObjectByName(side+'UpLeg'),lower:root.getObjectByName(side+'Leg'),
      boot:root.getObjectByName(side+'Foot'),indices:sole(mesh,!i),
      anchor:null,offset:i*steps.contact.otherFoot,blend:0,soleHeight:0,
      target:new Vector3(),probe:[0,0],tilt:new Quaternion(),normal:new Vector3(),
      contactShadow:{x:0,y:0,z:0,opacity:0},
      stride:{rotation:new Quaternion(),forward:new Vector3(),weight:0}
    }))
    this.rotations=[]
    this.vertex=new Vector3()
    for(const leg of this.legs){
      leg.profile=soleProfile(leg,mesh)
      for(const bone of [leg.upper,leg.lower,leg.boot,leg.profile.toe]){
        if(bone)this.rotations.push({bone,saved:new Quaternion()})
      }
    }
    this.adjustment={length:.265}
    this.reset()
  }
  reset(){
    this.sink=0;this.lastStep=-1;this.pivot=null;this.lastTurn=null;this.transfer=0
    for(const leg of this.legs){
      leg.anchor=leg.stance=leg.shadow=leg.plantedYaw=null
      leg.lastX=leg.lastZ=undefined;leg.height=Infinity;leg.clearance=0
      leg.locked=leg.graded=false;leg.lockTwist=0
      leg.blend=leg.twist=leg.lift=0;leg.standing=leg.onTread=false
    }
  }
  restore(){
    // AnimationMixer may skip rewriting a channel that did not change.
    if(this.previous===undefined)return
    this.hips.position.y=this.previous
    for(const {bone,saved} of this.rotations)bone.quaternion.copy(saved)
    this.previous=undefined
  }
  // With feet relatively still the upper body can turn first. Let one
  // foot at a time catch up instead of spinning both soles on the ground.
  plantTurn(g,actor,dt){
    const planted=!actor.balance.brake&&!g.seat&&!g.down&&!actor.treads&&!g.melee?.active&&!g.attack&&!g.stagger&&
      !actor.motion&&!g.interaction&&actor.move<.091&&g.speed<.097
    const stable=planted&&actor.land<.04
    const yaw=actor.poseYaw
    if(!stable)this.pivot=this.lastTurn=null
    let which=-1,largest=.286
    for(let i=0;i<2;i++){
      const leg=this.legs[i]
      if(!stable||leg.plantedYaw===null)leg.plantedYaw=yaw
      const delta=turn(leg.plantedYaw,yaw)
      const lead=(delta>0)===(i===1)
      const demand=Math.abs(delta)+(this.lastTurn===1-i?.112:lead?.024:0)
      if(demand>largest){which=i;largest=demand}
    }
    if(stable&&!this.pivot&&which>=0){
      const leg=this.legs[which]
      this.pivot={leg,from:leg.plantedYaw,length:clamp(.2-.053*largest,.118,.197),t:0}
      this.lastTurn=which
    }
    const step=this.pivot
    if(step){
      step.t=Math.min(1,step.t+dt/step.length)
      const swing=smooth((step.t-steps.pivot.plant)/(steps.pivot.land-steps.pivot.plant))
      step.leg.plantedYaw=step.from+turn(step.from,yaw)*swing
      if(step===this.adjustment){
        step.leg.stance.x=step.startX+(step.x-step.startX)*swing
        step.leg.stance.z=step.startZ+(step.z-step.startZ)*swing
      }
      if(step.t===1)this.pivot=null
    }
    const lift=step===this.adjustment?.55:1
    const pressure=step?lift*Math.sin(step.t*Math.PI)*(step.leg.offset?1:-1):0
    this.transfer=decay(this.transfer,pressure,41,dt)
    if(stable){
      const bias=this.transfer*.058
      actor.hips.position.x+=bias
      actor.hips.position.y-=Math.abs(bias)*.378
      actor.chest.rotateZ(bias*.863)
      actor.head.rotateZ(-bias*.42)
    }
    for(const leg of this.legs){
      if(!planted)leg.stance=null
      const error=turn(leg.plantedYaw,yaw)
      leg.plantedYaw=yaw-clamp(error,-.81,.81)
      leg.twist=stable?yaw-leg.plantedYaw:decay(leg.twist,0,21,dt)
      const lifting=step?.leg===leg?Math.sin(Math.PI*clamp((step.t-.083)/.84))**2*.092*lift:0
      leg.lift=decay(leg.lift,lifting,51,dt)
    }
    return planted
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
      if(!leg.stance)leg.stance={x,z,check:actor.land>0||actor.crouch>.2}
      else{
        const {x:startX,z:startZ}=leg.stance
        leg.stance.check=false
        if(Math.hypot(x-startX,z-startZ)>.078){
          const step=this.pivot=this.adjustment
          step.leg=leg;step.from=leg.plantedYaw;step.t=0
          step.startX=startX;step.startZ=startZ;step.x=x;step.z=z
        }
      }
    }
    const c=Math.cos(leg.plantedYaw),s=Math.sin(leg.plantedYaw)
    const {x,z}=leg.stance
    const moveX=-c*x+s*z-dx,moveZ=-s*x-c*z-dz
    // A deep crouch puts the rear boot up to 27 cm behind standing.
    // Keep the original plant through either direction of the crossfade.
    const w=Math.min(1,(.287+.183*Math.abs(leg.twist))/(Math.hypot(moveX,moveZ)||1))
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
  step(g,actor,dt){
    if(g.driving||g.swimming||g.air||g.vault||g.evading||g.dead||actor.swim>.03){
      this.reset()
      if(g.vault?.support&&g.vault.progress>.435&&!g.dead)this.plantLanding(g)
      return
    }
    const stationary=this.plantTurn(g,actor,dt)
    const stair=g.room?.stairs&&inWell(g.room.stairs,g.p,.931)?g.room.stairs:null
    const doorstep=stair||g.room?.level?null:g.space.stepAt(g.p,.83)
    const free=!stair&&!doorstep&&!actor.treads&&!g.seat&&!g.support&&!g.down&&!g.melee?.active&&!g.stagger&&!g.attack&&
      !g.interaction&&!actor.motion&&!actor.balance.brake&&actor.land<.02
    if(free&&!stationary){
      const side=(actor.goLeft+actor.goRight)*actor.move*(1-.41*actor.crouch)
      if(side>.001){
        // Move the pelvis towards each support before midstance, letting
        // the shoulders counterbalance while the head stays level.
        const shift=.054*side*Math.cos(actor.phase+.34)
        actor.hips.position.x+=shift
        actor.hips.position.y-=side*.041+.017*Math.abs(shift/.054)
        actor.lowerBack.rotateZ(shift)
        actor.head.rotateZ(-shift*.77)
      }
    }
    const {mesh,root,hips}=this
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
    let sink=-Infinity,strike
    for(const leg of this.legs){
      leg.tread=null
      const shadow=leg.shadow=leg.contactShadow
      if(!actor.treads)leg.onTread=false
      let floor=Infinity,pick,stepCorrection=-Infinity
      for(const index of leg.indices){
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
      if(pick===undefined)return
      const target=leg.target.setFromMatrixPosition(leg.boot.matrixWorld)
      leg.soleHeight=target.y-floor
      if(stationary)this.stance(actor,leg,target)
      const foot=leg.probe
      foot[0]=ox+leg.shadow.x;foot[1]=oz+leg.shadow.z
      const deck=g.support&&g.space.decks.get(g.support)
      const ground=deck?clamp(floor+this.deckLift(g,leg,deck,vertex,target),g.y-.22,g.y+.31):
        stair?Math.max(g.y-.277,floor+stepCorrection):Math.max(floor+stepCorrection,g.room?g.room.y:platform?g.space.ground(foot,g.y):g.space.height(foot))
      const gap=floor-g.y
      const local=(actor.phase/TAU+leg.offset+.5)%1-.5
      const phase=Math.abs(local)
      const width=.12-.063*actor.sprint-.041*(actor.goLeft+actor.goRight)
      const support=1-smooth((phase-width)/.14)
      const idle=1-actor.move
      const planted=idle+(1-idle)*support
      const follow=Math.max(g.seat?.weight||0,(1-smooth((gap-.028)/.098))*planted)
      const arc=actor.balance.stepLift(leg)
      const contact=gap<.056&&arc<.019&&planted>.82&&g.speed>.33&&actor.move>.55&&!actor.motion
      leg.shadow.y=ground
      leg.shadow.opacity=Math.max(g.seat?.weight||0,1-smooth(gap/.21))
      // A slow frame may cross the whole contact window. Test the swept
      // phase once, then emit effects from the solved foot position below.
      const marker=(local+steps.contact.lead-steps.contact.sprintDelay*actor.sprint+1)%1
      const hit=marker<actor.balance.advance&&g.speed>.33&&actor.move>.52&&!actor.motion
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
      if(free)fitStride(g,actor,leg,target,local,ground,platform,cut)
      if(actor.treads)matchTread(g,actor,leg,actor.treads,target)
      actor.fight.sole(leg,actor,target)
      leg.lockTwist=0
      if(free&&!stationary&&!cut&&!actor.balance.takeoff&&actor.move>.64)
        plantStride(g,actor,leg,target,local,ox,oz,dt)
      else leg.locked=false
      if(free&&!stationary&&leg!==actor.balance.takeoff?.lead)catchUp(g,actor,leg,target,ox,oz,dt,cut)
      const {brake,takeoff,launch}=actor.balance
      const press=brake||takeoff
      if(press?.lead===leg&&Number.isFinite(press.x)){
        const x=press.x-ox-target.x,z=press.z-oz-target.z
        const markers=brake?steps.brake:steps.push
        const release=((brake?brake.age:launch)-markers.hold)/(markers.release-markers.hold)
        const hold=(1-smooth(release))*Math.min(1,.387/(Math.hypot(x,z)||1))
        target.x+=x*hold;target.z+=z*hold
        leg.shadow.x+=x*hold;leg.shadow.z+=z*hold
      }
      const lift=Math.max(0,arc-Math.max(0,gap))
      target.y+=lift
      if(free&&cutAge<release){
        const clearance=leg===cutFoot?4*cut*(1-cut):smooth(cutAge/land)*smooth((release-cutAge)/land)
        target.y+=.06*clearance
        leg.shadow.opacity*=1-clearance
      }
      leg.height=Math.max(0,gap)+lift
      leg.shadow.opacity*=1-clamp(lift/.126)
    }
    if(free&&!stationary&&actor.goLeft+actor.goRight>.41)passOutside(actor,this.legs[0],this.legs[1])
    for(let i=0;i<2;i++){
      const leg=this.legs[i]
      const {target,soleHeight}=leg
      leg.graded=false
      if(free&&!g.room&&!platform)matchGrade(g,actor,leg,target,ox,oz,soleHeight)
      if(leg===strike){
        this.lastStep=g.time
        g.footfall([ox+leg.shadow.x,oz+leg.shadow.z],leg.offset?1:-1)
      }
      leg.clearance=free?target.y-leg.shadow.y-(leg.tread?leg.profile.bottom:soleHeight):0
      leg.lastX=target.x+ox;leg.lastZ=target.z+oz
      measure(leg)
      const stretch=hip.distanceTo(knee)+knee.distanceTo(ankle)-.001
      const extent=stretch*stretch-(hip.x-target.x)**2-(hip.z-target.z)**2
      sink=Math.max(sink,hip.y-target.y-Math.sqrt(Math.max(0,extent)))
    }
    const onSteps=stair||actor.treads
    const target=clamp(sink,-rise,onSteps?.15:.077)
    this.sink=decay(this.sink,target,target<0?38:target>this.sink?31:13,dt)
    // Smooth changes of stance, but never overextend a planted leg.
    if(this.sink<0)this.sink=Math.max(this.sink,Math.min(0,sink))
    hips.position.y-=this.sink
    hips.updateMatrixWorld(true)
    for(const leg of this.legs)solve(leg,.223*crouch,root.matrixWorld.elements)
  }
}

