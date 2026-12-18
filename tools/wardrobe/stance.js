import {Matrix4,Vector3,Quaternion,Euler} from 'three'

// A standing inspection pose. Keep the idle clip's breathing, but plant
// both boots on the floor and relax the hands. Retarget in world space
// from the inverse binds so shorter and longer rigs keep their own reach.
export function fittingStance(sk,frame){
  // Heavy hips and work pouches need room beside the wrist. A planted
  // foot can take a wider stance without stretching either shin.
  const {hip:width=1,fat=0,strong=0,utility=false,lead=1}=frame??{}
  const stance=.072*(width-1)+.025*strong
  const spread=.257+.19*(width-1)+.118*fat+.07*strong+(utility?.115:0)
  const index=new Map(sk.bones.map((b,i)=>[b.name,i]))
  const rest=sk.boneInverses.map(a=>new Vector3().setFromMatrixPosition(a.clone().invert()))
  const pos=name=>rest[index.get(name)]
  const matrix=new Matrix4()
  const now=(from,to)=>pos(to).clone().applyMatrix4(matrix.fromArray(sk.boneMatrices,16*index.get(from)))
  const place=(name,at,q)=>{
    const offset=pos(name).clone().applyQuaternion(q).negate().add(at)
    matrix.makeRotationFromQuaternion(q).setPosition(offset)
    matrix.toArray(sk.boneMatrices,16*index.get(name))
  }
  const point=(name,child,start,end)=>{
    const a=pos(child).clone().sub(pos(name)),d=end.clone().sub(start)
    const length=a.length()
    place(name,start,new Quaternion().setFromUnitVectors(a.normalize(),d.normalize()))
    return d.multiplyScalar(length).add(start)
  }
  return ()=>{
    for(const sign of [-1,1]){
      const s=sign>0?'Left':'Right'
      const hip=s+'UpLeg',knee=s+'Leg',foot=s+'Foot',toe=s+'ToeBase'
      const start=now('Hips',hip),ankle=pos(foot).clone()
      const side=sign*lead
      ankle.z+=side*.064
      ankle.x=sign*((side>0?.122:.163)+stance)
      // Solve the leg in the plane through the hip, ankle and pole.
      const length=pos(hip).distanceTo(pos(knee)),shin=pos(knee).distanceTo(pos(foot))
      const delta=ankle.clone().sub(start),d=delta.length()
      const axis=delta.normalize(),along=(length*length-shin*shin+d*d)/(2*d)
      const pole=new Vector3(sign*.12,0,1)
      pole.addScaledVector(axis,-pole.dot(axis)).normalize()
      const joint=start.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,length*length-along*along)))
      const bend=point(hip,knee,start,joint)
      point(knee,foot,bend,ankle)
      const yaw=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),sign*.17-.072*lead)
      place(foot,ankle,yaw)
      place(toe,now(foot,toe),yaw)
      const arm=s+'Arm',fore=s+'ForeArm',hand=s+'Hand'
      const socket=now(s+'Shoulder',arm)
      const elbow=point(arm,fore,socket,socket.clone().add(new Vector3((spread+.037*side)*sign,-1,-.165+.09*side)))
      const wrist=point(fore,hand,elbow,elbow.clone().add(new Vector3((.086+.035*fat-.054*side)*sign,-1,.262+.086*side)))
      place(hand,wrist,new Quaternion().setFromEuler(new Euler(-.143,-.27*sign,-(.35+.046*side)*sign,'YXZ')))
    }
  }
}
