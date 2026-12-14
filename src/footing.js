import {Quaternion,Vector3} from 'three'
import {clamp,decay,TAU} from './geo.js'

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
  const x=k.distanceTo(h),y=a.distanceTo(k)
  const axis=target.clone().sub(h),d=clamp(axis.length(),Math.abs(x-y)+.0002,x+y-.00015)
  axis.normalize()
  // Retain the authored knee plane while changing reach. Clamp extension so
  // an ankle can never flip the knee through the line from hip to sole.
  const original=a.clone().sub(h).normalize()
  const knee=k.clone().sub(h)
  const bend=knee.clone().addScaledVector(original,-original.dot(knee))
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
    this.reset()
  }
  reset(){
    this.sink=0;this.lastStep=-1
    for(const leg of this.legs){leg.anchor=null;leg.blend=0;leg.standing=false;leg.shadow=null}
  }
  restore(){
    // AnimationMixer may skip rewriting a channel that did not change.
    if(!this.previous)return
    this.hips.position.y=this.previous.y
    for(const [bone,q] of this.previous.rotations)bone.quaternion.copy(q)
    this.previous=null
  }
  step(g,actor,dt){
    if(g.driving||g.swimming||g.air||g.vault||g.evading||g.dead||actor.swim>.03){
      this.reset()
      return
    }
    const {mesh,root,hips}=this
    root.updateMatrixWorld(true)
    const ox=g.p[0]-root.position.x,oz=g.p[1]-root.position.z
    const vertex=new Vector3()
    const sample=i=>mesh.applyBoneTransform(i,vertex.fromBufferAttribute(mesh.geometry.attributes.position,i)).applyMatrix4(mesh.matrixWorld)
    const rotations=[]
    this.previous={rotations,y:hips.position.y}
    let sink=0
    for(const leg of this.legs){
      let floor=Infinity,pick
      for(const index of leg.indices){
        const y=sample(index).y
        if(y<floor){floor=y;pick=index}
      }
      if(pick===undefined)return
      const a=sample(pick).clone()
      const ground=g.room?g.room.y:g.space.height([ox+a.x,oz+a.z])
      const gap=floor-g.y
      const phase=Math.abs((actor.phase/TAU+leg.offset+.5)%1-.5)
      const width=.12-.063*actor.sprint-.041*(actor.goLeft+actor.goRight)
      const support=1-smooth((phase-width)/.14)
      const idle=1-actor.move
      const planted=idle+(1-idle)*support
      const follow=(1-smooth((gap-.028)/.098))*planted
      const contact=gap<.056&&planted>.82&&g.speed>.33&&actor.move>.55&&!actor.motion
      leg.shadow={x:a.x,y:ground,z:a.z,opacity:1-smooth(gap/.21)}
      if(contact&&!leg.standing&&g.time-this.lastStep>.158){
        this.lastStep=g.time
        g.footfall([ox+a.x,oz+a.z])
      }
      leg.standing=contact
      if(contact&&!leg.anchor){
        leg.anchor={x:a.x+ox,z:a.z+oz,index:pick}
      }
      leg.blend=decay(leg.blend,contact?1:0,contact?47:24,dt)
      const target=leg.target=point(leg.boot)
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
      target.y+=clamp(correction*(correction>0?1:follow),-.108,.122)
      const h=point(leg.upper),k=point(leg.lower)
      const stretch=h.distanceTo(k)+k.distanceTo(point(leg.boot))-.001
      const extent=stretch*stretch-(h.x-target.x)**2-(h.z-target.z)**2
      sink=Math.max(sink,h.y-target.y-Math.sqrt(Math.max(0,extent)))
      for(const b of [leg.upper,leg.lower,leg.boot])rotations.push([b,b.quaternion.clone()])
    }
    this.sink=decay(this.sink,Math.min(.077,sink),sink>this.sink?31:13,dt)
    hips.position.y-=this.sink
    hips.updateMatrixWorld(true)
    for(const leg of this.legs)solve(leg)
  }
}

