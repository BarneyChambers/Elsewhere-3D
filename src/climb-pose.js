import {Matrix4,Quaternion,Vector3} from 'three'
import {reach} from './grip.js'
import {clamp} from './geo.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))

// Lock the hands to a real point on the obstacle as the climb clip pulls
// the torso over it. The world camera rebases, the grip stays on the ledge.
export function braceLedge(actor,g){
  const v=g.vault,f=v.progress
  if(!v.ledge||f<.017||f>.49)return
  const facing=new Vector3(v.u[0],0,v.u[1]),side=new Vector3(-v.u[1],0,v.u[0])
  const {root}=actor
  const contact=new Vector3(root.position.x+v.ledge[0]-g.p[0],v.top+.022,root.position.z+v.ledge[1]-g.p[1])
  // Both hands reach up for a tall ledge. Lead with one on a lower rail,
  // releasing it as the opposite leg swings through.
  const high=smooth((v.high-.82)/.86)
  const at=smooth((f-.051)/.133)*smooth((.451-f)/.205)
  actor.lowerBack.rotateX((.45-.24*high+(actor.name==='female-mechanic'?.17:0))*at)
  actor.chest.rotateX((.251-.219*high+(actor.name==='female-mechanic'?.153:0))*at)
  actor.head.rotateX(-.179*at)
  root.updateMatrixWorld(true)
  for(const arm of actor.driver.arms){
    const {hand,wrist,upper}=arm
    const first=arm.side>0,delay=first?0:.036
    const weight=smooth((f-.017-delay)/.122)*smooth(((first?.37:.46)-f)/.146)*(first?1:.68+.32*high)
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
