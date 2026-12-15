import {Matrix4,Quaternion,Vector3} from 'three'
import {reach} from './grip.js'
import {clamp} from './geo.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))

const world=bone=>new Vector3().setFromMatrixPosition(bone.matrixWorld)

// A waist-height rail is too low for the same grip as the roof of a van.
// Lower the centre of mass and reach forward by the missing shoulder
// distance. The elbow still has to obey the rig's actual segment lengths.
function loadArm(actor,g,contact,facing,side,high){
  const v=g.vault,f=v.progress
  const force=smooth((f-.032)/.093)*smooth((.308-f)/.113)
  if(!force)return
  const {upper,wrist,hand,offset,palm}=actor.driver.arms[1]
  const shoulder=world(upper),elbow=world(wrist)
  const span=shoulder.distanceTo(elbow)+elbow.distanceTo(world(hand))
  const orient=new Matrix4().makeBasis(facing,side.clone().negate(),new Vector3(0,1,0))
  const aim=new Quaternion().setFromRotationMatrix(orient).multiply(offset)
  const to=contact.clone().addScaledVector(side,.203).sub(palm.clone().applyQuaternion(aim)).sub(shoulder)
  const missing=to.length()-span+.009
  if(missing<=0)return
  const scale=Math.min(missing,.329-.216*high)*force/to.length()
  const shift=facing.clone().multiplyScalar(clamp(to.dot(facing)*scale,0,v.kind==='mantle'&&v.high<1.1?.047:.154))
  shift.y=clamp(to.y*scale,-.287,.046)
  actor.hips.position.add(shift.applyQuaternion(actor.root.quaternion.clone().invert()))
  actor.hips.updateMatrixWorld(true)
  actor.feet.pushOff(g)
}

// Lock the hands to a real point on the obstacle as the climb clip pulls
// the torso over it. The world camera rebases, the grip stays on the ledge.
export function braceLedge(actor,g){
  const v=g.vault,f=v.progress
  if(!v.ledge||f<.017)return
  if(!v.support){
    // Roll the trailing knee across a rail. Unwind as both boots come
    // back under the pelvis and get ready to absorb the landing.
    const pass=smooth((f-.235)/.174)*smooth((.715-f)/.21)
    if(pass){
      actor.hips.position.y-=pass*.106
      actor.hips.rotateY(pass*.167)
      actor.hips.rotateZ(-pass*.068)
      actor.lowerBack.rotateY(-pass*.212)
      actor.chest.rotateZ(pass*.066)
    }
    if(f>.855){actor.root.updateMatrixWorld(true);actor.feet.pushOff(g)}
  }
  if(f>.49)return
  const facing=new Vector3(v.u[0],0,v.u[1]),side=new Vector3(-v.u[1],0,v.u[0])
  const {root}=actor
  const contact=new Vector3(root.position.x+v.ledge[0]-g.p[0],v.top+.022,root.position.z+v.ledge[1]-g.p[1])
  if(v.kind!=='mantle'){
    const center=(v.ledge[0]-v.start[0])*v.u[0]+(v.ledge[1]-v.start[1])*v.u[1]
    contact.addScaledVector(facing,-clamp((center-v.front)*.55-.027,0,.196))
  }
  // Both hands reach up for a tall ledge. Lead with one on a lower rail,
  // releasing it as the opposite leg swings through.
  const high=smooth((v.high-.82)/.86)
  const at=smooth((f-.037)/.102)*smooth((.451-f)/.205)
  actor.lowerBack.rotateX((.594-.384*high+(actor.name==='female-mechanic'?.17:0))*at)
  actor.chest.rotateX((.251-.219*high+(actor.name==='female-mechanic'?.153:0))*at)
  actor.head.rotateX(-.179*at)
  root.updateMatrixWorld(true)
  loadArm(actor,g,contact,facing,side,high)
  for(const arm of actor.driver.arms){
    const {hand,wrist,upper}=arm
    const first=arm.side>0,delay=first?0:.036
    const weight=smooth((f-.017-delay)/.097)*smooth(((first?.37:.46)-f)/.146)*(first?1:.68+.32*high)
    if(weight<.0001)continue
    const inward=side.clone().multiplyScalar(-arm.side)
    const normal=new Vector3().crossVectors(facing,inward)
    const basis=new Matrix4().makeBasis(facing,inward,normal)
    const rotation=new Quaternion().setFromRotationMatrix(basis).multiply(arm.offset)
    const orientation=hand.getWorldQuaternion(new Quaternion()).slerp(rotation,weight)
    const goal=contact.clone().addScaledVector(inward,-.203)
    goal.sub(arm.palm.clone().applyQuaternion(orientation))
    goal.lerp(hand.getWorldPosition(new Vector3()),1-weight)
    const hint=inward.multiplyScalar(-.29).addScaledVector(facing,-.31)
    hint.y=-.13
    reach(upper,wrist,hand,goal,hint,weight)
    hand.quaternion.copy(wrist.getWorldQuaternion(new Quaternion()).invert().multiply(orientation)).normalize()
    hand.updateMatrixWorld(true)
  }
}
