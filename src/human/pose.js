import {gripPoint,closeFingers} from './grasp.js'
import {fitHandles,handlePole,wrapHandle} from './handle.js'
import {settle,seatPalms} from './seat-fit.js'
import {plantFeet} from './terrain.js'
import {Bone,Group,Quaternion,Skeleton,Vector3} from 'three'

// Names in the motion bank and in the MPFB game rig. Only the animator's
// evaluated pose crosses this boundary. Never let two mixers write a bone.
const mapping={pelvis:'Hips',spine_01:'Spine02',spine_02:'Spine01',spine_03:'Spine',neck_01:'neck',head:'Head'}
const segments={clavicle:'Shoulder',upperarm:'Arm',lowerarm:'ForeArm',hand:'Hand',
  thigh:'UpLeg',calf:'Leg',foot:'Foot',ball:'ToeBase'}
for(const [side,prefix] of [['l','Left'],['r','Right']]){
  for(const [bone,source] of Object.entries(segments))mapping[bone+'_'+side]=prefix+source
}
const soleCandidates=[new Uint16Array(13380),new Uint16Array(13380)]
const up=new Vector3(0,1,0),xAxis=new Vector3(1,0,0)
const a=new Vector3(),b=new Vector3(),c=new Vector3(),d=new Vector3(),q=new Quaternion()
function centre(out,positions,ids){
  out.set(0,0,0)
  for(const i of ids){
    out.x+=positions[3*i]
    out.y+=positions[3*i+1]
    out.z+=positions[3*i+2]
  }
  return out.multiplyScalar(1/ids.length)
}
function forward(node){
  node.point.copy(node.offset).applyQuaternion(node.parent.rotation).add(node.parent.point)
}
// Analytic two-link solve. Project the sampled elbow onto the pole plane.
// Targets outside the reachable sphere stop at full extension without scale.
function reach(arm,fore,hand,target,pole){
  const l=fore.offset.length(),r=hand.offset.length()
  if(l<.001||r<.001)return
  a.subVectors(target,arm.point)
  const distance=a.length()
  if(distance<.0001)return
  a.divideScalar(distance)
  const end=Math.max(Math.abs(l-r)+.00001,Math.min(l+r-.00001,distance))
  const along=(end*end+l*l-r*r)/(2*end)
  b.subVectors(fore.point,arm.point).normalize()
  c.copy(pole??b).addScaledVector(a,-(pole??b).dot(a))
  if(c.lengthSq()<1e-7)c.crossVectors(a,Math.abs(a.x)<.9?xAxis:up)
  c.setLength(Math.sqrt(Math.max(0,l*l-along*along))).addScaledVector(a,along)
  d.copy(a).multiplyScalar(end).sub(c).normalize()
  arm.rotation.premultiply(q.setFromUnitVectors(b,c.normalize()))
  forward(fore)
  b.copy(hand.offset).applyQuaternion(fore.rotation).normalize()
  fore.rotation.premultiply(q.setFromUnitVectors(b,d))
  forward(hand)
}

export class AdaptiveSkeleton{
  constructor(rig,reference){
    this.root=new Group()
    this.root.name='HM08'
    this.nodes=[]
    this.at={}
    this.reference=reference
    for(const {name,parent,head,tail} of rig.joints){
      const bone=new Bone(),ancestor=this.nodes[parent]
      bone.name='hm_'+name
      ;(ancestor?.bone??this.root).add(bone)
      const src=reference.getBoneByName(mapping[name])
      const rest=src?reference.boneInverses[reference.bones.indexOf(src)].clone().invert():null
      const joint={bone,name,parent:ancestor,head,tail,src,bind:new Vector3(),tip:new Vector3(),
        offset:new Vector3(),point:new Vector3(),rotation:new Quaternion(),adjust:new Quaternion(),
        sampled:new Quaternion(),sourcePoint:new Vector3(),
        origin:src?new Vector3().setFromMatrixPosition(rest):null,
        basis:src?new Quaternion().setFromRotationMatrix(rest):null}
      this.at[name]=joint
      this.nodes.push(joint)
    }
    if(!this.at.pelvis.src)throw Error('Missing motion reference')
    this.skeleton=new Skeleton(this.nodes.map(n=>n.bone))
    this.limbs=['l','r'].map(s=>({
      arm:this.at['upperarm_'+s],fore:this.at['lowerarm_'+s],hand:this.at['hand_'+s],
      thigh:this.at['thigh_'+s],calf:this.at['calf_'+s],foot:this.at['foot_'+s],toe:this.at['ball_'+s]
    }))
    this.propOffset=new Vector3()
    this.supports=[]
    this.fingers=this.nodes.filter(n=>!n.src&&n.parent)
    this.mapped=this.nodes.filter(n=>n.src)
  }
  fit(positions){
    if(positions.length!==19158*3)throw Error('Expected complete HM08 positions')
    this.positions=positions
    this.minY=Infinity
    let top=-Infinity
    for(let i=1;i<13380*3;i+=3){
      this.minY=Math.min(this.minY,positions[i])
      top=Math.max(top,positions[i])
    }
    this.height=top-this.minY
    for(const j of this.nodes){
      centre(j.bind,positions,j.head)
      centre(j.tip,positions,j.tail)
      j.offset.copy(j.bind)
      if(j.parent)j.offset.sub(j.parent.bind)
      j.point.copy(j.bind)
      j.rotation.identity()
      j.bone.quaternion.identity()
      j.bone.position.copy(j.offset)
      // Inverse binds belong to the avatar's local space, independent of
      // its current position in a room or rotation on the preview stand.
      this.skeleton.boneInverses[this.nodes.indexOf(j)].makeTranslation(-j.bind.x,-j.bind.y,-j.bind.z)
      if(!j.src)continue
      j.adjust.copy(j.basis).invert()
      if(/^(clavicle|upperarm|lowerarm|hand|calf|thigh)_/.test(j.name)){
        a.subVectors(j.tip,j.bind).normalize()
        b.copy(up).applyQuaternion(j.basis).normalize()
        if(a.lengthSq()>.9)j.adjust.multiply(q.setFromUnitVectors(a,b))
      }
    }
    // Sole support samples from the deformed feet. Retain the extrema for
    // multiple heel, toe and rolling angles instead of scanning a mesh per tick.
    this.supports.length=0
    const picked=new Set()
    // Collect each side once. Sweeping all body points for every pitch
    // and roll pair dominated refits of otherwise small facial patches.
    const [left,right]=soleCandidates
    let nLeft=0,nRight=0
    const near=this.minY+this.height*.04
    for(let i=0;i<13380*3;i+=3){
      if(positions[i+1]>near)continue
      if(positions[i]>=0)left[nLeft++]=i
      if(positions[i]<=0)right[nRight++]=i
    }
    for(const leg of this.limbs){
      const positive=leg.foot.bind.x>=0
      const candidates=positive?left:right,count=positive?nLeft:nRight
      for(const pitch of [-2,-.45,0,.35,1.5])for(const roll of [-.4,0,.4]){
        let low=Infinity,at=-1
        for(let k=0;k<count;k++){
          const i=candidates[k]
          const y=positions[i+1]+pitch*positions[i+2]+roll*positions[i]
          if(y<low){low=y;at=i}
        }
        if(at<0||picked.has(at))continue
        picked.add(at)
        const joint=positions[at+2]>leg.toe.bind.z?leg.toe:leg.foot
        this.supports.push({joint,offset:new Vector3().fromArray(positions,at).sub(joint.bind)})
      }
    }
    this.root.position.set(0,-this.minY,0)
    this.scale=(this.at.pelvis.bind.y-this.minY)/this.at.pelvis.origin.y
    return this
  }
  floor(){
    let low=Infinity
    for(const {offset,joint} of this.supports){
      low=Math.min(low,joint.point.y+a.copy(offset).applyQuaternion(joint.rotation).y)
    }
    return low+this.root.position.y
  }
  // Translate the held object as one rigid unit. First match the shoulder
  // line, then project the same shift into the reach spheres of both wrists.
  // The sight line, trigger mechanism and simulation all stay on the source.
  carry(){
    const shift=this.propOffset
    for(const {arm} of this.limbs)shift.add(arm.point).sub(arm.sourcePoint)
    shift.multiplyScalar(.5).add(this.root.position)
    for(let k=0;k<5;k++){
      let moved=false
      for(const {arm,fore,hand} of this.limbs){
        a.copy(hand.sourcePoint).add(shift).sub(this.root.position).sub(arm.point)
        const r=fore.offset.length()+hand.offset.length()-.006
        const length=a.length()
        if(length<=r)continue
        shift.addScaledVector(a,r/length-1)
        moved=true
      }
      if(!moved)break
    }
  }
  follow({ground=true,soles,terrain,seat,grasp,grip=false,carry=false,curl=.1,rightCurl=curl,posture=.5,clearance=0,neutral=false}={}){
    const pelvis=this.at.pelvis
    this.root.scale.setScalar(1)
    this.root.position.y=-this.minY+clearance
    for(const j of this.mapped){
      if(j===pelvis){
        j.sampled.copy(j.src.quaternion)
        j.sourcePoint.copy(j.src.position)
        j.point.copy(j.bind)
        if(!neutral)j.point.addScaledVector(a.subVectors(j.sourcePoint,j.origin),this.scale)
      }else{
        j.sampled.multiplyQuaternions(j.parent.sampled,j.src.quaternion)
        j.sourcePoint.copy(j.src.position).applyQuaternion(j.parent.sampled).add(j.parent.sourcePoint)
        forward(j)
      }
      if(neutral)j.rotation.identity()
      else{
        j.rotation.multiplyQuaternions(j.sampled,j.adjust)
        if(posture!==.5&&/^(spine_0[23]|clavicle|neck|upperarm|lowerarm|hand)/.test(j.name))
          j.rotation.premultiply(q.setFromAxisAngle(xAxis,(posture-.5)*.34))
      }
    }
    if(!neutral&&ground&&terrain&&soles)plantFeet(this,terrain,soles,reach)
    else if(!neutral&&ground){
      let air=Infinity
      for(const {foot,toe} of this.limbs)
        air=Math.min(air,foot.sourcePoint.y-foot.origin.y,toe.sourcePoint.y-toe.origin.y)
      // Retain actual toe-off and raised treads, suppress millimetre noise.
      const lift=air<.012?0:air
      const low=soles?.scan()
      if(Number.isFinite(low))this.root.position.y=lift-low
      else this.root.position.y+=lift+clearance-this.floor()
    }
    // A crouching crowd rig bends a short upper chest. HM08 has a longer
    // chest and shorter lower spine. Aim the chest at the sampled neck
    // position to preserve the head contact without stretching any bones.
    if(!neutral&&this.reference.headTarget){
      const chest=this.at.spine_03,neck=this.at.neck_01
      a.copy(neck.offset).applyQuaternion(chest.rotation)
      b.copy(this.at.head.offset).applyQuaternion(neck.rotation)
      c.copy(this.reference.headTarget).sub(this.root.position).sub(b).sub(chest.point)
      if(c.lengthSq()>.0001){
        chest.rotation.premultiply(q.setFromUnitVectors(a.normalize(),c.normalize()))
        for(const j of this.mapped)if(j!==pelvis)forward(j)
      }
    }
    const vehicle=!neutral&&seat?.vehicle
    if(vehicle)vehicle(this,seat,soles,reach,forward)
    else if(!neutral&&seat)settle(this,seat,soles,reach)
    this.propOffset.set(0,0,0)
    const tool=!neutral&&grip&&!vehicle&&grasp?.tool
    if(tool)fitHandles(this,grasp)
    if(!neutral&&carry&&!vehicle)this.carry()
    if(!neutral&&grip&&!vehicle)for(const {arm,fore,hand} of this.limbs){
      d.copy(hand.sourcePoint).add(this.propOffset)
      gripPoint(d,this,hand,grasp)
      d.y-=this.root.position.y
      reach(arm,fore,hand,d,tool?handlePole(this,grasp,arm,fore,hand,d):undefined)
    }
    for(const j of this.fingers){
      j.rotation.copy(j.parent.rotation)
      if(tool&&wrapHandle(j,grasp))continue
      if(!neutral&&(curl||rightCurl)){
        // Bend around the local palm width, towards the inside of each hand.
        const left=j.name.endsWith('_l'),index=this.at[left?'index_01_l':'index_01_r']
        const little=this.at[left?'pinky_01_l':'pinky_01_r']
        a.subVectors(index.bind,little.bind).normalize()
        j.rotation.multiply(q.setFromAxisAngle(a,(left?-curl:rightCurl)*(j.name.startsWith('thumb')?.18:1.1)))
      }
      if(!neutral&&grasp)closeFingers(j,grasp)
    }
    if(!neutral&&seat?.hands&&(!grip||vehicle)){
      for(const j of this.fingers)forward(j)
      seatPalms(seat,this,reach)
    }
    for(const j of this.nodes){
      if(!j.parent)continue
      if(j===pelvis)j.bone.position.subVectors(j.point,j.parent.point)
      j.bone.quaternion.copy(j.parent.rotation).invert().multiply(j.rotation).normalize()
    }
    return this
  }
  dispose(){
    this.root.removeFromParent()
    this.skeleton.dispose()
  }
}
