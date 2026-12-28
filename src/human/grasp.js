import {Quaternion,Vector3} from 'three'
import {weaponFit} from '../weapon-design.js'

const axis=new Vector3(),q=new Quaternion(),move=new Vector3(),relative=new Vector3()
const smooth=v=>v*v*(3-2*v)

// Calibration is in the prop's moving local frame. Leave the authored
// reload, pocket, action stroke and exchange poses free to release a hand.
export function graspFrame(actor,g){
  const f=actor.fieldPose
  if(!f?.show||!g.equip?.gun||actor.blade||f.blend<.01)return
  const frame=actor.fittedGrasp??={basis:new Quaternion(),origin:new Vector3()}
  q.copy(actor.root.quaternion).invert()
  frame.origin.copy(f.position).sub(actor.root.position).applyQuaternion(q)
  frame.basis.multiplyQuaternions(q,f.rotation)
  frame.fit=weaponFit(g.equip.gun,g.gunOptics?.[g.equip.gun])
  const r=f.cycle
  let release=Math.max(r.turn,r.travel,r.work,r.clasp,r.lower)
  if(frame.fit.action==='bolt')release=Math.max(release,Math.min(1,f.mechanics.cycle*3.2))
  frame.weight=smooth(Math.max(0,Math.min(1,f.blend*(1-release))))
  return frame
}

// A fixed wrist socket shifts a large palm through the stock and leaves a
// small hand suspended. Use the middle knuckle to align the grip instead.
export function gripPoint(d,pose,hand,frame){
  if(!frame?.weight)return
  const {fit,basis,origin,weight}=frame,left=hand===pose.at.hand_l
  const knuckle=left?pose.at.middle_01_l:pose.at.middle_01_r
  if(left){
    if(fit.sidearm)move.set(.045,-.036,.014)
    else move.set(-.001,-.038,fit.support[2]+.016)
  }else if(fit.traditional)move.set(-.054,-.018,-.009)
  else move.set(-.049,-.023,-.004)
  move.applyQuaternion(basis).add(origin)
  relative.subVectors(knuckle.bind,hand.bind).applyQuaternion(hand.rotation)
  move.sub(relative).sub(hand.sourcePoint).clampLength(0,.046)
  d.addScaledVector(move,weight)
}

export function closeThumb(node,frame){
  if(!frame?.weight||!node.name.startsWith('thumb_01'))return
  const {basis,fit,weight}=frame
  const left=node.name.endsWith('_l')
  axis.set(1,0,0).applyQuaternion(basis)
  const angle=left?(fit.sidearm?.78:.58):1.22
  node.rotation.premultiply(q.setFromAxisAngle(axis,weight*angle))
  if(left&&!fit.sidearm){
    axis.set(0,0,1).applyQuaternion(basis)
    node.rotation.premultiply(q.setFromAxisAngle(axis,weight*.39))
  }
}
