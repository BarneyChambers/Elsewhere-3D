import {Quaternion,Vector3} from 'three'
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
function sole(mesh,left){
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
function solve(leg){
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

export class Footing{
  constructor(root,mesh){
    this.mesh=mesh
    this.root=root
    this.hips=root.getObjectByName('Hips')
    this.legs=['Left','Right'].map((side,i)=>({
      upper:root.getObjectByName(side+'UpLeg'),lower:root.getObjectByName(side+'Leg'),
      boot:root.getObjectByName(side+'Foot'),indices:sole(mesh,!i),
      anchor:null,offset:i*.5,blend:0
    }))
    for(const leg of this.legs)leg.profile=soleProfile(leg,mesh)
    this.reset()
  }
  reset(){
    this.sink=0;this.lastStep=-1;this.pivot=null;this.lastTurn=null
    for(const leg of this.legs){leg.anchor=null;leg.blend=0;leg.standing=leg.onTread=false;leg.shadow=null;leg.plantedYaw=null;leg.twist=0;leg.lift=0}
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
    const stable=!g.seat&&actor.move<.16&&g.speed<.18&&!actor.motion&&!g.attack&&!g.stagger&&actor.land<.04
    const yaw=g.yaw
    if(!stable)this.pivot=this.lastTurn=null
    let which=-1,largest=.286
    for(let i=0;i<2;i++){
      const leg=this.legs[i]
      if(!stable||leg.plantedYaw===null)leg.plantedYaw=yaw
      const delta=turn(leg.plantedYaw,yaw)
      const demand=Math.abs(delta)+(this.lastTurn===1-i?.112:0)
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
      step.leg.plantedYaw=step.from+turn(step.from,yaw)*smooth(step.t)
      if(step.t===1)this.pivot=null
    }
    for(const leg of this.legs){
      const error=turn(leg.plantedYaw,yaw)
      leg.plantedYaw=yaw-clamp(error,-.81,.81)
      leg.twist=decay(leg.twist,stable?yaw-leg.plantedYaw:0,stable?29:17,dt)
      const lifting=step?.leg===leg?Math.sin(step.t*Math.PI)*.079:0
      leg.lift=decay(leg.lift,lifting,51,dt)
    }
  }
  // On a windscreen the highest point under a boot can be the toe
  // rather than the heel. Correct each leg independently, including the
  // last part of a mantle while the other boot is still over the edge.
  deckLift(g,leg,deck,vertex){
    const {root,mesh}=this
    let lift=-Infinity
    for(const j of leg.indices){
      mesh.applyBoneTransform(j,vertex.fromBufferAttribute(mesh.geometry.attributes.position,j)).applyMatrix4(mesh.matrixWorld)
      const p=[g.p[0]+vertex.x-root.position.x,g.p[1]+vertex.z-root.position.z]
      const loc=roofAt(g.space,deck,p)
      if(Math.abs(loc.x)>2.114||Math.abs(loc.z)>.816)continue
      lift=Math.max(lift,loc.y-vertex.y)
    }
    return lift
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
    this.plantTurn(g,actor,dt)
    const {mesh,root,hips}=this
    root.updateMatrixWorld(true)
    const ox=g.p[0]-root.position.x,oz=g.p[1]-root.position.z
    const vertex=new Vector3()
    const stair=g.room?.stairs&&inWell(g.room.stairs,g.p,.931)?g.room.stairs:null
    const doorstep=stair||g.room?.level?null:g.space.stepAt(g.p,.83)
    const sample=i=>mesh.applyBoneTransform(i,vertex.fromBufferAttribute(mesh.geometry.attributes.position,i)).applyMatrix4(mesh.matrixWorld)
    const rotations=[]
    this.previous={rotations,y:hips.position.y}
    let sink=0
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
      const foot=[ox+a.x,oz+a.z]
      const deck=g.support&&g.space.decks.get(g.support)
      const ground=deck?clamp(floor+this.deckLift(g,leg,deck,vertex),g.y-.22,g.y+.31):
        stair?Math.max(g.y-.277,floor+stepCorrection):Math.max(floor+stepCorrection,g.room?g.room.y:g.space.height(foot))
      const gap=floor-g.y
      const phase=Math.abs((actor.phase/TAU+leg.offset+.5)%1-.5)
      const width=.12-.063*actor.sprint-.041*(actor.goLeft+actor.goRight)
      const support=1-smooth((phase-width)/.14)
      const idle=1-actor.move
      const planted=idle+(1-idle)*support
      const follow=Math.max(g.seat?.weight||0,(1-smooth((gap-.028)/.098))*planted)
      const contact=gap<.056&&planted>.82&&g.speed>.33&&actor.move>.55&&!actor.motion
      leg.shadow={x:a.x,y:ground,z:a.z,opacity:Math.max(g.seat?.weight||0,1-smooth(gap/.21))}
      if(!actor.treads&&contact&&!leg.standing&&g.time-this.lastStep>.158){
        this.lastStep=g.time
        g.footfall([ox+a.x,oz+a.z],leg.offset?1:-1)
      }
      leg.standing=contact
      if(contact&&!leg.anchor){
        leg.anchor={x:a.x+ox,z:a.z+oz,index:pick}
      }
      leg.blend=decay(leg.blend,contact?1:0,contact?47:24,dt)
      const target=leg.target=point(leg.boot)
      if(Math.abs(leg.twist)>.0001){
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
      if(actor.treads){
        const toe=leg.profile.toe
        if(toe)rotations.push([toe,toe.quaternion.clone()])
        matchTread(g,actor,leg,actor.treads,target)
      }
      actor.fight.sole(leg,actor,target)
      const h=point(leg.upper),k=point(leg.lower)
      const stretch=h.distanceTo(k)+k.distanceTo(point(leg.boot))-.001
      const extent=stretch*stretch-(h.x-target.x)**2-(h.z-target.z)**2
      sink=Math.max(sink,h.y-target.y-Math.sqrt(Math.max(0,extent)))
      for(const b of [leg.upper,leg.lower,leg.boot])rotations.push([b,b.quaternion.clone()])
    }
    this.sink=decay(this.sink,Math.min(stair?.15:.077,sink),sink>this.sink?31:13,dt)
    hips.position.y-=this.sink
    hips.updateMatrixWorld(true)
    for(const leg of this.legs)solve(leg)
  }
}

