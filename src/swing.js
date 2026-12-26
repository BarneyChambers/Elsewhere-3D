import {Vector3,Matrix4,Quaternion} from 'three'
import {clamp,decay} from './geo.js'

const v=()=>new Vector3()
const pos=(out,bone)=>out.setFromMatrixPosition(bone.matrixWorld)

// Collect points on the outside of the fingers, palm and thumb. Only these
// points, not the whole skin, participate in the arm clearance calculation.
function hull(mesh,hand){
  const {position,skinIndex,skinWeight,fingerArc}=mesh.geometry.attributes
  const id=mesh.skeleton.bones.indexOf(hand)
  const points=new Map()
  for(let i=0;i<position.count;i++){
    if(skinIndex.getX(i)!==id||skinWeight.getX(i)<.75)continue
    const p=v().fromBufferAttribute(position,i)
    const key=p.toArray().map(a=>Math.round(a*24)).join()
    if(!points.has(key)||fingerArc.getX(i)>fingerArc.getX(points.get(key).index)){
      points.set(key,{index:i,p,u:fingerArc.getX(i),z:fingerArc.getY(i),k:fingerArc.getZ(i)})
    }
  }
  return {points:[...points.values()],rest:mesh.skeleton.boneInverses[id]}
}
export class ArmSwing{
  constructor(actor,axis){
    this.arms=['Left','Right'].map((side,i)=>{
      const s=i?-1:1
      const get=name=>actor.root.getObjectByName(side+name),hand=get('Hand')
      const a=axis.clone();a.x*=s
      return {...hull(actor.mesh,hand),upper:get('Arm'),hand,thigh:get('UpLeg'),knee:get('Leg'),
        a,c:v().crossVectors(a,new Vector3(0,0,1)).normalize().multiplyScalar(s),
        range:0,slack:0,s}
    })
    this.radius=actor.name==='fisherman'?.155:actor.name==='hiker'?.131:.138
    this.waist=actor.name==='fisherman'?.284:actor.name==='hiker'?.244:.258
    this.body=v();this.front=v()
    this.skin=new Matrix4()
    this.q=new Quaternion()
    this.sample=v();this.offset=v();this.guide=v();this.leg=v()
    this.from=v();this.to=v();this.pivot=v();this.side=v();this.hip=v()
  }
  reset(){for(const arm of this.arms)arm.range=arm.slack=0}
  fit(actor,weight,dt){
    const {skin,sample,hip,leg,guide,offset,pivot,from,to,side,q}=this
    if(weight<.001){this.reset();return}
    pos(this.body,actor.hips)
    this.front.set(0,0,1).applyQuaternion(actor.root.quaternion)
    const relaxed=actor.view.player===actor&&!actor.motion&&!actor.fieldPose.show&&
      actor.relaxed>.5&&actor.balance.shield<.5&&actor.clothes?
      (actor.relaxed*2-1)**2*(1-2*actor.balance.shield):0
    for(const arm of this.arms){
      side.set(arm.s,0,0).applyQuaternion(actor.root.quaternion)
      pos(hip,arm.thigh)
      pos(leg,arm.knee).sub(hip)
      const inv=1/leg.lengthSq()
      const strength=arm.s>0?actor.bend.x:actor.bend.y
      skin.multiplyMatrices(arm.hand.matrixWorld,arm.rest)
      let push=0
      for(const {p,u,z,k} of arm.points){
        sample.copy(p)
        const curve=strength*k
        if(curve>.001){
          const r=1/curve-z
          sample.addScaledVector(arm.a,Math.sin(curve*u)*r-u)
          sample.addScaledVector(arm.c,(1-Math.cos(curve*u))*r)
        }
        sample.applyMatrix4(skin)
        offset.subVectors(sample,this.body)
        const out=offset.dot(side)
        if(out>0&&out<this.waist){
          const forward=(offset.dot(this.front)-.044)*1.38
          const rise=Math.max(0,Math.abs(offset.y+.014)-.093)*1.59
          const room=this.waist**2-forward**2-rise**2
          if(room>0)push=Math.max(push,Math.sqrt(room)-out)
        }
        offset.subVectors(sample,hip)
        const t=clamp(leg.dot(offset)*inv,0,.89)
        guide.copy(offset).addScaledVector(leg,-t)
        const rad=this.radius-.023*t
        const sideways=guide.dot(side)
        if(sideways>rad||sideways<-.059)continue
        const remain=rad*rad-guide.lengthSq()+sideways*sideways
        if(remain>0)push=Math.max(push,Math.sqrt(remain)-sideways)
      }
      // Spread the correction across a few frames. Preserve reach and the
      // elbow bend, including the inertial follow-through at toe-off.
      push=clamp(push,0,.165)
      arm.range=decay(arm.range,push,push>arm.range?42:19,dt)
      const allowance=actor.name==='fisherman'?.32:.6
      let amount=Math.max(push*.97,arm.range)*weight*(1-allowance*actor.relaxed)
      const rest=relaxed*(arm.s>0?1-actor.balance.repose:1)
      const slack=rest>0?actor.restingArm.slack(actor,arm,skin)*rest:0
      // Give the shoulder time to gather when the fists come up. The
      // guard already moves the wrists forward and away from the belt.
      const gather=actor.fight.guard>0&&actor.brace>actor.fight.guard
      arm.slack=decay(arm.slack,slack*weight,slack>arm.slack?9:gather?12:31,dt)
      amount-=arm.slack
      if(Math.abs(amount)<.0002)continue
      pos(pivot,arm.upper)
      pos(from,arm.hand).sub(pivot)
      to.copy(from).addScaledVector(side,amount)
      q.setFromRotationMatrix(arm.upper.parent.matrixWorld).invert()
      from.applyQuaternion(q).normalize();to.applyQuaternion(q).normalize()
      arm.upper.quaternion.premultiply(q.setFromUnitVectors(from,to)).normalize()
      arm.upper.updateMatrixWorld(true)
    }
  }
}

