import {Vector3,Quaternion,Matrix4} from 'three'
import {reach} from './grip.js'
import {landmarks} from './portraits.js'

// A visor made by the right hand. The target is calibrated from each
// rig's actual eye line in its bind pose, so the hand follows a head turn.
export class ShelterEyes{
  constructor(actor){
    const {eyes}=landmarks[actor.name]
    const sk=actor.mesh.skeleton
    const bind=sk.boneInverses[sk.bones.indexOf(actor.head)]
    this.brow=new Vector3(eyes[0]*.001-.014,eyes[1]*.001+.076,eyes[2]*.001+.112).applyMatrix4(bind)
    const along=new Vector3(.951,.189,-.071).normalize()
    const inward=new Vector3().crossVectors(new Vector3(0,.823,.567),along).normalize()
    const normal=new Vector3().crossVectors(along,inward)
    const shape=new Matrix4().makeBasis(along,inward,normal)
    this.rotation=new Quaternion().setFromRotationMatrix(bind)
      .multiply(new Quaternion().setFromRotationMatrix(shape)).multiply(actor.driver.arms[1].offset)
  }
  fit(actor,w){
    const {head,root}=actor
    const {hand,upper,wrist,palm}=actor.driver.arms[1]
    const target=this.brow.clone().applyMatrix4(head.matrixWorld)
    const aim=head.getWorldQuaternion(new Quaternion()).multiply(this.rotation)
    const rotation=hand.getWorldQuaternion(new Quaternion()).slerp(aim,w)
    target.sub(palm.clone().applyQuaternion(rotation)).lerp(hand.getWorldPosition(new Vector3()),1-w)
    // While raising the hand, arc outside the ribcage and clear of the face.
    const arc=Math.sin(Math.PI*w)
    target.add(new Vector3(-.196*arc,0,.218*arc).applyQuaternion(root.quaternion))
    const hint=new Vector3(-.347,-.228,.094).applyQuaternion(root.quaternion)
    reach(upper,wrist,hand,target,hint,w)
    hand.quaternion.copy(wrist.getWorldQuaternion(new Quaternion()).invert().multiply(rotation)).normalize()
    hand.updateMatrixWorld(true)
    actor.bend.y+=(.063-actor.bend.y)*w
  }
}
