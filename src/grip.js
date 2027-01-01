import {gripOffset} from './food-props.js'
import {Vector3 as V,Quaternion as Q,Euler,Matrix4,BufferAttribute} from 'three'
import {clamp} from './geo.js'

// Offsets in the individual model's rest geometry. Move a real point on
// the animated hand, and match the container rim to the moving mouth.
const sockets={
  hiker:{along:[.282,-.926,.285],grip:[.105,.027,.055],mouth:[-.003,.044,.163]},
  'female-mechanic':{along:[.367,-.922,.093],grip:[.091,.004,.053],mouth:[-.004,.044,.154]},
  fisherman:{along:[.269,-.947,.168],grip:[.106,.019,.057],mouth:[.003,.048,.127]}
}
export function palmSocket(name,side){
  const {along,grip:[h,t,r]}=sockets[name]
  const a=new V(...along).normalize()
  a.x*=-side
  const c=new V().crossVectors(a,new V(0,0,1)).normalize()
  const b=new V().crossVectors(c,a)
  const palm=a.clone().multiplyScalar(h).addScaledVector(b,t).addScaledVector(c,-side*r)
  return {a,b,c,palm}
}
const world=b=>new V().setFromMatrixPosition(b.matrixWorld)
const rotation=b=>new Q().setFromRotationMatrix(b.matrixWorld)
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
// These small rigs have no distal finger bones. Store the longitudinal
// coordinate from the knuckles and signed palm depth at each finger vertex.
// The vertex shader bends around an arc instead of shrinking the fingertips
// on a straight line from the resting pose to the closed pose.
export function fingerArcs(mesh,name){
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes
  const sk=mesh.skeleton
  const axis=new V(...sockets[name].along).normalize()
  const short=name==='female-mechanic'
  const values=new Float32Array(position.count*4)
  for(const side of [1,-1]){
    const bone=sk.bones.findIndex(b=>b.name===(side>0?'LeftHand':'RightHand'))
    const wrist=new V().setFromMatrixPosition(sk.boneInverses[bone].clone().invert())
    const a=axis.clone();a.x*=side
    const c=new V().crossVectors(a,new V(0,0,1)).normalize().multiplyScalar(side)
    const b=new V().crossVectors(c,a).multiplyScalar(side)
    const length=(short?.091:.111)+(side===-1?-.012:0)
    const center=(name==='fisherman'?-.021:-.008)+(side===-1?.009:0)
    const p=new V()
    for(let i=0;i<position.count;i++){
      if(skinIndex.getX(i)!==bone)continue
      p.fromBufferAttribute(position,i).sub(wrist)
      const v=p.dot(b)
      const u=p.dot(a)-length+Math.max(0,-v)*.25
      if(u<=0)continue
      const thumb=smooth((v-(short?.021:.023))/.064)
      const z=clamp(p.dot(c)-center,-.033,.029)
      const amount=smooth((skinWeight.getX(i)-.61)/.35)*(1-.59*thumb)
      const curvature=(short?31.6:24.7)*(1-clamp(v*2,-.115,.21))
      values.set([u,z,amount*curvature,side],4*i)
    }
  }
  mesh.geometry.setAttribute('fingerArc',new BufferAttribute(values,4))
  return axis
}
function swing(bone,from,to){
  const rotation=new Q().setFromUnitVectors(from.normalize(),to.normalize())
  const parent=new Q().setFromRotationMatrix(bone.parent.matrixWorld)
  bone.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent)).normalize()
  bone.updateMatrixWorld(true)
}

// Project the elbow onto the circle where the two limb segments meet.
// A straight, closed hand adds the wrist-to-knuckle span to the second
// segment. Other grip shapes target the wrist directly.
export function reach(upper,elbow,hand,goal,hint,amount=1,extension=0){
  const s=world(upper),e=world(elbow),p=world(hand)
  const a=e.distanceTo(s),b=p.distanceTo(e)+extension
  const axis=goal.clone().sub(s)
  const d=clamp(axis.length(),Math.abs(a-b)+.002,a+b-.002)
  axis.normalize()
  const along=(a*a-b*b+d*d)/(2*d)
  const elbowPlane=e.clone().sub(s).lerp(hint,.59*amount)
  elbowPlane.addScaledVector(axis,-elbowPlane.dot(axis)).normalize()
  if(elbowPlane.lengthSq()<.01)return
  const bend=axis.clone().multiplyScalar(along).addScaledVector(elbowPlane,Math.sqrt(Math.max(0,a*a-along*along)))
  swing(upper,e.clone().sub(s),bend)
  const joint=world(elbow)
  swing(elbow,world(hand).sub(joint),s.addScaledVector(axis,d).sub(joint))
}
// These rigs have a single rigid hand joint. Compute a second grip pose
// in rest space, rolling the four fingers about the local cylinder. The
// thumb opposes them. No CPU skinning or buffer uploads during play.
function gripShapes(mesh,hand,offset,along,grip){
  const {position,skinIndex,skinWeight,normal}=mesh.geometry.attributes
  const a=new V(...along).normalize(),c=new V().crossVectors(a,new V(0,0,1)).normalize()
  const b=new V().crossVectors(c,a)
  const [h,t,r]=grip
  const palm=a.clone().multiplyScalar(h).addScaledVector(b,t).addScaledVector(c,r)
  const shape=new Float32Array(position.count*3),change=new Float32Array(position.count*3)
  for(let i=0;i<position.count;i++){
    if(skinIndex.getX(i)!==hand)continue
    const s=new V().fromBufferAttribute(position,i).sub(offset)
    const u=s.dot(a)-h,v=s.dot(b)-t,z=s.dot(c)
    const weight=smooth((skinWeight.getX(i)-.46)/.5)*smooth((u+.084)/.064)
    const finger=Math.max(smooth((.071-v)/.031),smooth((u+.018)/.045))
    const turn=clamp(u/.057,0,2.55)*finger
    const radius=Math.max(.043,r-z-Math.max(r-z-.078,0)*smooth(u/.048))
    const moved=new V()
    if(u>0&&finger>.001){
      moved.addScaledVector(a,(radius*Math.sin(turn)-u)*finger)
      moved.addScaledVector(c,(r-radius*Math.cos(turn)-z)*finger)
    }else if(u>-.044){
      const edge=Math.sqrt(Math.max(0,.043*.043-u*u))
      moved.addScaledVector(c,Math.min(0,r-z-edge)*finger)
    }
    moved.multiplyScalar(weight).toArray(shape,i*3)
    const n=new V().fromBufferAttribute(normal,i)
    n.clone().applyAxisAngle(b,-turn).sub(n).multiplyScalar(weight).toArray(change,i*3)
  }
  mesh.geometry.setAttribute('gripDelta',new BufferAttribute(shape,3))
  mesh.geometry.setAttribute('gripNormal',new BufferAttribute(change,3))
  const from=new Matrix4().makeBasis(a,b,c)
  const to=new Matrix4().makeBasis(new V(0,0,1),new V(0,1,0),new V(-1,0,0))
  return {palm,facing:new Q().setFromRotationMatrix(to.multiply(from.invert()))}
}
export class Grip{
  constructor(actor){
    const sk=actor.mesh.skeleton
    const bind=bone=>sk.boneInverses[sk.bones.indexOf(bone)]
    const point=(bone,p)=>new V(...p).applyMatrix4(new Matrix4().extractRotation(bind(bone)))
    const {along,grip,mouth}=sockets[actor.name]
    const wrist=new V().setFromMatrixPosition(bind(actor.hand).clone().invert())
    const hand=gripShapes(actor.mesh,sk.bones.indexOf(actor.hand),wrist,along,grip)
    this.palm=point(actor.hand,hand.palm.toArray())
    this.facing=hand.facing
    this.lip=point(actor.head,mouth)
    this.bone=actor.root.getObjectByName('LeftArm')
    this.handRest=new Q().setFromRotationMatrix(bind(actor.hand)).invert()
    this.weight=actor.gripWeight
    this.position=new V();this.rotation=new Q()
    this.enabled=false
  }
  touch(actor,g){
    const {hand,root,elbow}=actor
    const {target,weight:w,door}=g.interaction
    root.updateMatrixWorld(true)
    const goal=new V(target.p[0]-g.p[0],target.y-g.y,target.p[1]-g.p[1]).add(root.position)
    const torso=rotation(root)
    const down=clamp((g.y+1.14-target.y)*1.03,-.25,.89)
    const desired=torso.clone().multiply(new Q().setFromEuler(
      new Euler(down,0,Math.PI*.5,'XYZ'))).multiply(this.facing).multiply(this.handRest)
    const aim=goal.clone().sub(this.palm.clone().applyQuaternion(desired))
    const wrist=world(hand).lerp(aim,w)
    const q=rotation(hand).slerp(desired,w)
    reach(this.bone,elbow,hand,wrist,new V(.16,-.32,-.018).applyQuaternion(torso),w)
    hand.quaternion.copy(rotation(elbow).invert().multiply(q)).normalize()
    hand.updateMatrixWorld(true)
    this.weight.value=door?w*.85:w*.32
    this.touchPosition=this.palm.clone().applyQuaternion(rotation(hand)).add(world(hand))
    this.touchDistance=this.touchPosition.distanceTo(goal)
  }
  carry(actor,item){
    this.update(actor,{item},0,null,true)
  }
  update(actor,gesture,f,socket,carried=false){
    const {root,head,hand,elbow}=actor
    root.updateMatrixWorld(true)
    this.enabled=true;this.item=gesture.item
    const drink=gesture.drink
    const tilt=smooth((f-.14)/.267)*smooth((.86-f)/.19)
    const contact=smooth((f-.099)/.288)*smooth((.875-f)/.208)
    const face=rotation(head)
    const lip=(socket?.lip||this.lip).clone().applyQuaternion(face).add(world(head))
    const torso=rotation(root)
    const angle=drink?-(1.762+.084*Math.cos(f*32))*tilt:-.55*tilt
    this.rotation.copy(torso).multiply(new Q().setFromAxisAngle(new V(1,0,0),angle))
    const offset=gripOffset(gesture.item)
    const center=lip.clone().addScaledVector(new V(0,1,0).applyQuaternion(this.rotation),-offset)
    const original=rotation(hand)
    const desired=this.rotation.clone()
    if(socket)desired.multiply(socket.facing)
    else desired.multiply(this.facing).multiply(this.handRest)
    // Blend from a real grip near the hip into the mouth target. A
    // drawn bottle stays full size between sips, including on a turn.
    const waiting=carried||gesture.drawn
    if(waiting){
      const rest=new V(-.032,-.373,.306).applyQuaternion(torso).add(world(this.bone))
      center.lerp(rest,1-contact)
    }
    const hold=carried?1:waiting?smooth((1-f)/.209):smooth(f/.209)*smooth((1-f)/.209)
    this.weight.value=hold
    const palm=socket?.palm||this.palm
    const grip=waiting?hold:contact
    const target=world(hand).lerp(center.sub(palm.clone().applyQuaternion(desired)),grip)
    reach(this.bone,elbow,hand,target,new V(.19,-.31,.079).applyQuaternion(torso),grip)
    original.slerp(desired,this.weight.value)
    hand.quaternion.copy(rotation(elbow).invert().multiply(original)).normalize()
    hand.updateMatrixWorld(true)
    this.position.copy(palm).applyQuaternion(rotation(hand)).add(world(hand))
    this.scale=carried?1:waiting?smooth((1-f)/.146):smooth(f/.129)*smooth((1-f)/.146)
    this.contact=contact
    this.lipPosition=lip
  }
}

