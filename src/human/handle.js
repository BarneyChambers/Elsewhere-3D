import {Matrix4,Quaternion,Vector3} from 'three'

const x=new Vector3(),y=new Vector3(),z=new Vector3()
const line=new Vector3(),to=new Vector3(),p=new Vector3(),index=new Vector3()
const m=new Matrix4(),q=new Quaternion(),bind=new Quaternion()
const across=new Vector3(1,0,0),up=new Vector3(0,1,0),along=new Vector3(0,0,1)

function socket(){
  return {axis:new Quaternion(),inverse:new Quaternion(),centre:new Vector3(),offset:new Vector3()}
}

// The mesh datum is the dominant hand, +Z toward the business end.
// Spades and the tonfa use a crossbar. The powered saws have a side rail.
function handle(frame,left){
  const {basis,origin,tool:{n,grip,family}}=frame
  const slot=left?'support':'main'
  const s=frame[slot]??=socket()
  const {axis,centre}=s
  axis.copy(basis)
  let radius=n===125?.02:n===136?.021:n===141?.013:n===144&&left?.013:n<=115?.014:.017
  if(left){
    const saw=family==='saw'
    centre.set(0,saw?.126:0,grip*.001)
    if(saw){
      radius=.015
      axis.multiply(q.setFromAxisAngle(up,-Math.PI/2))
    }
  }else{
    centre.set(0,0,0)
    if(n>=137&&n<=139||n===133){
      if(n===133)centre.set(0,.072,.033)
      axis.multiply(q.setFromAxisAngle(across,-Math.PI/2))
    }
  }
  centre.applyQuaternion(basis).add(origin)
  s.radius=radius
  return s
}

// Calibrate the palm against the index and little knuckles in bind space.
// This makes finger spacing and wrist reach follow the survivor's actual
// hand measurements, independent of the scan providing the motion.
function fit(pose,frame,left,long=false){
  const side=left?'l':'r',sign=left?-1:1
  const hand=pose.at['hand_'+side],first=pose.at['index_01_'+side],last=pose.at['pinky_01_'+side]
  const {axis,centre,radius,inverse,offset}=handle(frame,left)
  index.copy(first.bind).lerp(last.bind,.5)
  z.subVectors(first.bind,last.bind).normalize()
  y.subVectors(pose.at['middle_01_'+side].bind,hand.bind)
  x.crossVectors(y,z).normalize()
  y.crossVectors(z,x)
  bind.setFromRotationMatrix(m.makeBasis(x,y,z)).invert()
  // A power grip runs diagonally across the palm. Keep the wrist on
  // the same side of the shaft as the reference forearm.
  line.subVectors(hand.bind,index).applyQuaternion(bind)
  const pad=radius+.015
  to.subVectors(hand.parent.sourcePoint,centre).applyQuaternion(inverse.copy(axis).invert())
  const pitch=Math.max(-.48,Math.min(long?.9:.59,Math.atan2(-to.z-.009,Math.hypot(to.x,to.y))+.12))
  q.setFromAxisAngle(across,pitch)
  line.applyQuaternion(q).add(p.set(sign*pad,.014,long?0:-.009))
  if(frame.tool.family!=='saw'||!left)to.subVectors(hand.sourcePoint,centre).applyQuaternion(inverse)
  const roll=Math.atan2(to.y,to.x)-Math.atan2(line.y,line.x)
  axis.multiply(inverse.setFromAxisAngle(along,roll))
  inverse.copy(axis).invert()
  hand.rotation.slerp(q.premultiply(axis).multiply(bind),frame.right)
  to.copy(line).applyQuaternion(axis).add(centre)
  hand.sourcePoint.lerp(to,frame.right)
  offset.subVectors(centre,hand.sourcePoint)
}

export function fitHandles(pose,frame){
  const {n,grip,family}=frame.tool
  // The lower hand of a long shaft can lie more diagonally across
  // the palm than the hand on a crossbar, side rail or short grip.
  const long=grip&&family!=='saw'&&n!==150&&(n<137||n>139)
  fit(pose,frame,false,long)
  frame.main.long=long
  if(grip&&n!==150)fit(pose,frame,true)
}

// A tall arm folds further for the same grip. Guide its elbow opposite
// the palm in the bend plane, retaining enough of the sampled direction
// to keep the elbow from flipping as the shaft swings across the body.
export function handlePole(pose,frame,arm,fore,hand,target){
  if(!frame.main.long||hand!==pose.at.hand_r)return
  const axis=z.subVectors(target,arm.point).normalize()
  const pole=x.subVectors(fore.point,arm.point).normalize()
  const span=y.copy(pole).addScaledVector(axis,-pole.dot(axis)).length()
  const palm=line.copy(pose.at.middle_01_r.offset).applyQuaternion(hand.rotation).normalize()
  return pole.addScaledVector(palm,-.95*span*frame.right)
}

// Aim each bone tangentially around the grip, using its current distance
// to the cylinder. Oppose the thumb from behind the shaft. Bind lengths
// never change, even on a small hand around a thick handle.
export function wrapHandle(node,frame){
  const left=node.name.endsWith('_l')
  if(left&&(!frame.tool.grip||frame.tool.n===150))return false
  const {axis,inverse,offset,radius}=left?frame.support:frame.main
  const sign=left?-1:1
  const parent=node.parent
  if(parent.name.startsWith('hand_'))node.point.copy(offset).negate()
  else node.point.copy(parent.point)
  node.point.add(line.copy(node.offset).applyQuaternion(parent.rotation))
  p.copy(node.point).applyQuaternion(inverse)
  if(node.name.startsWith('thumb')){
    if(node.name.startsWith('thumb_01'))to.set(sign*.005,-radius-.024,.027)
    else if(node.name.startsWith('thumb_02'))to.set(-sign*(radius+.008),-radius-.006,.034)
    else to.set(-sign*(radius+.014),.008,.019)
    to.sub(p).normalize()
  }else{
    const distance=Math.hypot(p.x,p.y)
    const tangent=Math.acos(Math.min(1,(radius+.010)/Math.max(.001,distance)))
    const a=Math.atan2(p.y,sign*p.x)+Math.PI/2+tangent
    to.set(sign*Math.cos(a),Math.sin(a),0)
  }
  line.subVectors(node.tip,node.bind).normalize().applyQuaternion(parent.rotation)
  q.setFromUnitVectors(line,to.applyQuaternion(axis))
  node.rotation.premultiply(bind.identity().slerp(q,frame.right))
  return true
}
