import {Quaternion,Vector3} from 'three'
import {steps} from './ground-motion.js'
import {soleProfile,matchTread} from './treads.js'
import {inWell,stairHeight} from './stairs.js'
import {stepUnder} from './space.js'
import {roofAt} from './vehicle-surface.js'
import {clamp,decay,turn,TAU} from './geo.js'

const point=b=>new Vector3().setFromMatrixPosition(b.matrixWorld)
const rotation=b=>new Quaternion().setFromRotationMatrix(b.matrixWorld)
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
function setRotation(bone,q){
  bone.quaternion.copy(rotation(bone.parent).invert().multiply(q)).normalize()
  bone.updateMatrixWorld(true)
}
function pointBone(bone,from,to){
  const q=new Quaternion().setFromUnitVectors(from.normalize(),to.normalize())
  setRotation(bone,q.multiply(rotation(bone)))
}
function solve(leg,spread=0,basis){
  const {upper,lower,boot,target}=leg
  const h=point(upper),k=point(lower),a=point(boot)
  const footOrientation=rotation(boot)
  if(leg.tread)footOrientation.slerp(leg.tread.rotation,leg.tread.weight)
  if(leg.twist)footOrientation.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),leg.twist))
  const x=k.distanceTo(h),y=a.distanceTo(k)
  const axis=target.clone().sub(h),d=clamp(axis.length(),Math.abs(x-y)+.0002,x+y-.00015)
  axis.normalize()
  // Retain the authored knee plane while changing reach. Clamp extension so
  // an ankle can never flip the knee through the line from hip to sole.
  const original=a.clone().sub(h).normalize()
  const knee=k.clone().sub(h)
  const bend=knee.clone().addScaledVector(original,-original.dot(knee))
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
  const goal=axis.clone().multiplyScalar(projected).addScaledVector(bend,Math.sqrt(Math.max(0,x*x-projected*projected)))
  pointBone(upper,knee,goal)
  const joint=point(lower)
  pointBone(lower,point(boot).sub(joint),axis.multiplyScalar(d).add(h).sub(joint))
  setRotation(boot,footOrientation)
}

const up=new Vector3(0,1,0)
const flatAxis=new Vector3(1,0,0)

// A cycle is centred on mid-stance. During support the ankle moves back
// exactly one metre per metre travelled. Swing adds one smooth stride, so
// neither position nor velocity jumps at wrap. Separate the passing knees
// and point the toes slightly outward when crossing the line of travel.
function fitStride(g,actor,leg,target,rotations,phase,ground,platform){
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
  const weight=load*(cross+run*jog*planted)
  const kick=load*run*jog*(1-sprint)
  // Ease out the exaggerated heel kick of the source jog while keeping
  // the moving knee and the faster sprint's natural flight phase.
  target.y-=kick*Math.max(0,target.y-ground-.436)*.59
  if(weight<.0001)return
  const {root}=actor,{bottom,toe,localToe,bind}=leg.profile
  const s=Math.sin(yaw),c=Math.cos(yaw),t=phase<0?1+phase:phase
  const stance=plant+(lowBack.stance+(lowSide.stance-lowBack.stance)*blend-plant)*crouch-.049*Math.abs(across)
  const swing=clamp((t-stance)/(1-2*stance))
  const arc=Math.sin(Math.PI*swing)**2
  const travel=stride*(smooth(swing)-t)
  const u=travel+(clamp(travel,-.309,.339)-travel)*run
  const width=.101+.039*crouch+.193*Math.abs(across)-.047*crouch*Math.abs(across)
  const x=sign*(width+arc*.019)+across*u
  const z=ahead*u-.033+.041*arc
  const dx=c*x+s*z,dz=s*x-c*z
  if(!g.room){
    const foot=[g.p[0]+dx,g.p[1]+dz]
    ground=platform?g.space.ground(foot,g.y):g.space.height(foot)
  }
  const rise=(peak+(lowBack.lift+(lowSide.lift-lowBack.lift)*blend-peak)*crouch+.027*jog)*arc
  // A tilted heel extends below the rest-pose ankle during a release.
  // Give the sole room to roll through the blend. On a grade include the
  // actual high end of the boot, not just the sample below the ankle.
  if(!g.room&&!platform&&Math.abs(ground-g.y)>.006){
    const px=g.p[0]+dx,pz=g.p[1]+dz
    ground=Math.max(ground,g.space.height([px+s*.17,pz-c*.17]),g.space.height([px-s*.09,pz+c*.09]))
  }
  const tx=root.position.x+dx,tz=root.position.z+dz
  target.x+=(tx-target.x)*weight
  target.z+=(tz-target.z)*weight
  target.y+=(ground+bottom+.005+rise+.093*(1-weight)-target.y)*weight
  const toeOut=sign*(.054+.142*side)+.051*across
  const rotation=new Quaternion().setFromAxisAngle(up,Math.PI-yaw-toeOut)
    .multiply(new Quaternion().setFromAxisAngle(flatAxis,arc*(.068+.243*(1-2*swing))*ahead)).multiply(bind)
  leg.tread={rotation,weight,forward:new Vector3(s+sign*.21*c*side,0,-c+sign*.21*s*side)}
  if(toe){
    rotations.push([toe,toe.quaternion.clone()])
    toe.quaternion.slerp(localToe,weight)
  }
  leg.shadow.x+=(tx+s*.052-leg.shadow.x)*weight
  leg.shadow.z+=(tz-c*.052-leg.shadow.z)*weight
  leg.shadow.y+=(ground-leg.shadow.y)*weight
  leg.shadow.opacity+=(1-arc-leg.shadow.opacity)*weight
}

export class Footing{
  constructor(root,mesh){
    this.mesh=mesh
    this.root=root
    this.hips=root.getObjectByName('Hips')
    this.legs=['Left','Right'].map((side,i)=>({
      upper:root.getObjectByName(side+'UpLeg'),lower:root.getObjectByName(side+'Leg'),
      boot:root.getObjectByName(side+'Foot'),indices:sole(mesh,!i),
      anchor:null,offset:i*steps.contact.otherFoot,blend:0
    }))
    for(const leg of this.legs)leg.profile=soleProfile(leg,mesh)
    this.adjustment={length:.265}
    this.reset()
  }
  reset(){
    this.sink=0;this.lastStep=-1;this.pivot=null;this.lastTurn=null;this.transfer=0
    for(const leg of this.legs){
      leg.anchor=leg.stance=leg.shadow=leg.plantedYaw=null
      leg.lastX=leg.lastZ=undefined;leg.height=Infinity
      leg.blend=leg.twist=leg.lift=0;leg.standing=leg.onTread=false
    }
  }
  restore(){
    // AnimationMixer may skip rewriting a channel that did not change.
    if(!this.previous)return
    this.hips.position.y=this.previous.y
    for(const [bone,q] of this.previous.rotations)bone.quaternion.copy(q)
    this.previous=null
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
        leg.tread=null;leg.target=point(leg.boot)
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
      leg.target=point(leg.boot)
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
    const {mesh,root,hips}=this
    root.updateMatrixWorld(true)
    const ox=g.p[0]-root.position.x,oz=g.p[1]-root.position.z
    const vertex=new Vector3()
    const stair=g.room?.stairs&&inWell(g.room.stairs,g.p,.931)?g.room.stairs:null
    const doorstep=stair||g.room?.level?null:g.space.stepAt(g.p,.83)
    const platform=!g.room&&(g.space.get(g.p)?.surfaces?.length||g.space.metro?.(g.p,g.y))
    const sample=i=>mesh.applyBoneTransform(i,vertex.fromBufferAttribute(mesh.geometry.attributes.position,i)).applyMatrix4(mesh.matrixWorld)
    const rotations=[]
    this.previous={rotations,y:hips.position.y}
    // Let a low step open the hips above the raised knee. The original
    // boot markers and both legs' remaining reach bound any upward motion.
    const crouch=actor.crouch>.001&&actor.land<.02&&!g.seat&&!actor.treads&&!g.interaction&&!g.down&&!actor.motion?
      actor.crouch:0
    const rise=crouch*clamp(.612+.092*actor.move-hips.position.y,0,.122)
    let sink=-Infinity
    for(const leg of this.legs){
      leg.tread=null
      if(!actor.treads)leg.onTread=false
      let floor=Infinity,pick,stepCorrection=-Infinity
      for(const index of leg.indices){
        const pointOnBoot=sample(index),y=pointOnBoot.y
        if(stair){
          const base=stairHeight(stair,[ox+pointOnBoot.x,oz+pointOnBoot.z],g.y,true)
          if(Math.abs(base-g.y)<.513)stepCorrection=Math.max(stepCorrection,base-y)
        }
        if(doorstep&&stepUnder(doorstep,ox+pointOnBoot.x,oz+pointOnBoot.z)){
          stepCorrection=Math.max(stepCorrection,doorstep.y+.01-y)
        }
        if(y<floor){floor=y;pick=index}
      }
      if(pick===undefined)return
      const a=sample(pick).clone()
      const target=leg.target=point(leg.boot)
      leg.shadow={x:a.x,y:0,z:a.z,opacity:0}
      if(stationary)this.stance(actor,leg,target)
      const foot=[ox+leg.shadow.x,oz+leg.shadow.z]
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
      leg.standing=contact
      if(contact&&!leg.anchor){
        leg.anchor={x:a.x+ox,z:a.z+oz,index:pick}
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
      if(leg.anchor){
        const pivot=sample(leg.anchor.index)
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
      if(!stair&&!doorstep&&!actor.treads&&!g.seat&&!g.support&&!g.down&&!g.melee?.active&&!g.stagger&&!g.attack&&
        !g.interaction&&!actor.motion&&!actor.balance.brake&&actor.land<.02){
        fitStride(g,actor,leg,target,rotations,local,ground,platform)
      }
      if(actor.treads){
        const toe=leg.profile.toe
        if(toe)rotations.push([toe,toe.quaternion.clone()])
        matchTread(g,actor,leg,actor.treads,target)
      }
      actor.fight.sole(leg,actor,target)
      if(hit&&!actor.treads&&g.time-this.lastStep>.15){
        this.lastStep=g.time
        g.footfall([ox+leg.shadow.x,oz+leg.shadow.z],leg.offset?1:-1)
      }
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
      leg.height=Math.max(0,gap)+lift
      leg.lastX=target.x+ox;leg.lastZ=target.z+oz
      leg.shadow.opacity*=1-clamp(lift/.126)
      const h=point(leg.upper),k=point(leg.lower)
      const stretch=h.distanceTo(k)+k.distanceTo(point(leg.boot))-.001
      const extent=stretch*stretch-(h.x-target.x)**2-(h.z-target.z)**2
      sink=Math.max(sink,h.y-target.y-Math.sqrt(Math.max(0,extent)))
      for(const b of [leg.upper,leg.lower,leg.boot])rotations.push([b,b.quaternion.clone()])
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

