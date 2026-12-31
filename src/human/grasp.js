import {Quaternion,Vector3} from 'three'
import {weaponFit} from '../weapon-design.js'

const axis=new Vector3(),q=new Quaternion(),move=new Vector3(),relative=new Vector3()
const smooth=v=>v*v*(3-2*v)

// Calibration is in the prop's moving local frame. Leave the authored
// reload, pocket, action stroke and exchange poses free to release a hand.
export function graspFrame(actor,g){
  const f=actor.blade?actor.fight.weapon:actor.fieldPose
  if(actor.blade?f.style.family==='fist':!f?.show||!g.equip?.gun||f.blend<.01)return
  const frame=actor.fittedGrasp??={basis:new Quaternion(),origin:new Vector3()}
  q.copy(actor.root.quaternion).invert()
  frame.origin.copy(f.position).sub(actor.root.position).applyQuaternion(q)
  frame.basis.multiplyQuaternions(q,f.rotation)
  frame.tool=actor.blade?f.style:null
  if(frame.tool){
    frame.right=1-smooth(actor.weaponHands.remaining||0)
    return frame
  }
  frame.fit=weaponFit(g.equip.gun,g.gunOptics?.[g.equip.gun])
  const r=f.cycle
  let release=Math.max(r.turn,r.travel,r.work,r.clasp,r.lower)
  if(frame.fit.action==='bolt')release=Math.max(release,Math.min(1,f.mechanics.cycle*3.2))
  frame.weight=smooth(Math.max(0,Math.min(1,f.blend*(1-release))))
  // Only the support hand travels to the magazine on a sidearm.
  frame.right=frame.fit.sidearm?smooth(Math.min(1,f.blend)):frame.weight
  return frame
}

// A fixed wrist socket shifts a large palm through the stock and leaves a
// small hand suspended. Use the middle knuckle to align the grip instead.
export function gripPoint(d,pose,hand,frame){
  if(!frame||frame.tool)return
  const {fit,basis,origin}=frame,left=hand===pose.at.hand_l
  const weight=left?frame.weight:frame.right
  if(!weight)return
  const knuckle=left?pose.at.middle_01_l:pose.at.middle_01_r
  if(left){
    if(fit.sidearm)move.set(.042,-.036,.016)
    else move.set(-.001,-.038,fit.support[2]+.016)
  }else if(fit.sidearm)move.set(-.043,-.023,-.002)
  else if(fit.traditional)move.set(-.054,-.018,-.009)
  else move.set(-.049,-.023,-.004)
  move.applyQuaternion(basis).add(origin)
  relative.subVectors(knuckle.bind,hand.bind).applyQuaternion(hand.rotation)
  move.sub(relative).sub(hand.sourcePoint).clampLength(0,.046)
  d.addScaledVector(move,weight)
}

// The supporting hand wraps over the outside of the shooting hand.
// Set each proximal bend relative to the prop, leaving the two distal
// joints free to follow the authored curl. A released hand follows its
// animation unchanged. Angles are in radians around the handle axis.
const wrap={
  thumb_01_l:.61,index_01_l:1.36,middle_01_l:.64,ring_01_l:.53,pinky_01_l:.4,
  thumb_01_r:-.68,index_01_r:-1.17,middle_01_r:-.43,ring_01_r:-.36,pinky_01_r:-.42
}
export function closeFingers(node,frame){
  if(!frame||frame.tool||!node.name.includes('_01_'))return
  const {basis,fit}=frame,left=node.name.endsWith('_l')
  const weight=left?frame.weight:frame.right
  if(!weight)return
  if(node.name.startsWith('thumb_01')){
    axis.set(1,0,0).applyQuaternion(basis)
    const angle=left?(fit.sidearm?.78:.58):1.22
    node.rotation.premultiply(q.setFromAxisAngle(axis,weight*angle))
    if(left&&!fit.sidearm){
      axis.set(0,0,1).applyQuaternion(basis)
      node.rotation.premultiply(q.setFromAxisAngle(axis,weight*.39))
    }
  }
  const angle=fit.sidearm&&wrap[node.name]
  if(angle){
    axis.set(0,1,0).applyQuaternion(basis)
    node.rotation.premultiply(q.setFromAxisAngle(axis,weight*angle))
  }
}
