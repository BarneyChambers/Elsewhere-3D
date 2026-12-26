import {Vector3 as V,Quaternion as Q,Euler,Matrix4} from 'three'
import {clamp,mix} from './geo.js'
import {seatBeat,stoolSeat} from './seating.js'
import {reach} from './grip.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const pulse=x=>Math.sin(Math.PI*clamp(x))**2
const arc=x=>pulse(x)**.52
const goal=new V(),forward=new V(),right=new V()
const angles=new Euler(),rotation=new Q()
const bind=new Matrix4(),fits=new WeakMap()

// A boot refit, a heavier build or a pack changes three different
// contact points. Measure in bind space once for each worn geometry.
export function seatFit(actor){
  const skin=actor.clothes
  if(!skin)return
  const {geometry,skeleton:sk}=skin
  const saved=fits.get(geometry)
  if(saved)return saved
  const {position:p,skinIndex:id}=geometry.attributes
  const point=i=>new V().setFromMatrixPosition(bind.copy(sk.boneInverses[i]).invert())
  const legs=actor.feet.legs.map(leg=>{
    const boot=sk.bones.indexOf(leg.boot),upper=sk.bones.indexOf(leg.upper)
    return {boot,toe:sk.bones.indexOf(leg.profile.toe),upper,hip:point(upper),
      knee:point(sk.bones.indexOf(leg.lower)),ankle:point(boot),floor:Infinity,thigh:.066}
  })
  let back=0
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),bone=id.getX(i)
    const k=legs[x>0?0:1]
    if(bone===k.boot||bone===k.toe)k.floor=Math.min(k.floor,y)
    else if(bone===k.upper){
      const f=(y-k.hip.y)/(k.knee.y-k.hip.y)
      if(f>.49&&f<.76)k.thigh=Math.max(k.thigh,z-mix(k.hip.z,k.knee.z,f))
    }else if(y>.79&&y<1.52&&Math.abs(x)<.217)back=Math.max(back,-z)
  }
  const sole=(k,i)=>{
    const base=actor.feet.legs[i].profile.bottom
    return clamp(k.ankle.y-k.floor,base-.019,base+.021)
  }
  const fit={sole:legs.map(sole),thigh:legs.map(k=>Math.min(.134,k.thigh)),
    pack:clamp((back-.23)/.149),padding:clamp((legs[0].thigh+legs[1].thigh-.194)*.42,-.012,.026)}
  fits.set(geometry,fit)
  return fit
}

// Stage the steps in the chair frame, independent of the clip's root
// travel. Only move a supporting boot once it has cleared the floor.
export function seatFoot(g,actor,leg){
  const s=g.seat,t=seatBeat(s),enter=s.phase==='enter'
  const weight=enter?smooth(t/.126):smooth((t+.095)/.104)
  const side=leg.offset?1:-1,lead=s.across<0?-1:1,tucked=s.depth<0
  const high=stoolSeat(s,g.y)
  const d=s.seat.depth*.5
  const {root}=actor,{profile,stride,target,rest}=leg
  forward.set(0,0,1).applyQuaternion(root.quaternion)
  right.set(-1,0,0).applyQuaternion(root.quaternion)
  // Finish the approach on the actual last pair of footprints. Travel
  // in the seat frame through render-origin changes and repeated draws.
  const start=actor.time-t
  if(enter&&(stride.start==null||Math.abs(start-stride.start)>.176||t<stride.last)){
    stride.start=start
    const dx=target.x-root.position.x,dz=target.z-root.position.z
    stride.x=clamp(dx*right.x+dz*right.z,-.283,.283)
    stride.z=clamp(dx*forward.x+dz*forward.z,-.232,.302)
  }
  stride.last=enter?t:Infinity
  let x=s.across+(enter?stride.x:rest?-rest.x:side*.132)
  let z=s.depth+(enter?stride.z:rest?.z??profile.ankleZ),lift
  const pub=high&&!tucked&&g.room?.finish?.shire==='pub'
  const spread=high?(tucked||pub?.087:.109):tucked?.119:.173
  const end=high?(tucked||pub?.184:.154):d+(side===lead?.175:actor.name==='hiker'?.291:.231)
  const rail=high?tucked?.233:pub?.214:.247:0
  if(tucked){
    // Plant beside the back while the inside boot swings around the
    // corner beneath the worktop. Bring the other foot in last.
    if(side===lead){
      const first=(t-.013)/.237,last=(t-.411)/.254
      const a=smooth((first-.121)/.758),b=smooth((last-.116)/.768)
      x=mix(mix(x,lead*.56,a),side*spread,b)
      z=mix(mix(z,-.244,a),end,b)
      lift=.105*arc(first)+.098*arc(last)+rail*b
    }else{
      const step=(t-.147)/.381
      const a=smooth((step-.118)/.764)
      x=mix(x,side*spread,a)+lead*.442*pulse((step-.106)/.788)
      z=mix(z,end,a)
      lift=.093*arc(step)+rail*smooth((step-.51)/.42)
    }
  }else{
    const step=(t-(side===lead?.107:.345))/.303
    const f=smooth((step-.193)/.614)
    x=mix(x,side*spread,f)
    z=mix(z,end,f)
    lift=.092*pulse(step)+rail*f
  }
  goal.copy(root.position).addScaledVector(forward,z-s.depth).addScaledVector(right,x-s.across)
  const {probe,shadow}=leg
  probe[0]=g.p[0]+(goal.x-root.position.x)
  probe[1]=g.p[1]+(goal.z-root.position.z)
  const ground=g.room?.y??clamp(g.space.ground(probe,g.y),g.y-.155,g.y+.155)
  const fit=seatFit(actor)
  goal.y=ground+(fit?.sole[side>0?1:0]??profile.bottom)+.002+lift
  target.y=mix(target.y,goal.y,weight)
  const hold=enter?1:smooth((t+.1)/.045)
  target.x=mix(target.x,goal.x,hold)
  target.z=mix(target.z,goal.z,hold)
  const tread=leg.tread=leg.stride
  tread.weight=weight
  tread.rotation.copy(root.quaternion).multiply(rotation.setFromEuler(angles.set(0,-side*.115,0))).multiply(profile.bind)
  tread.forward.copy(forward).addScaledVector(right,side*(high?.237:.103))
  if(profile.toe)profile.toe.quaternion.slerp(profile.localToe,weight)
  shadow.x=target.x;shadow.z=target.z
  shadow.y=ground
  shadow.opacity=mix(shadow.opacity,1-smooth(lift/.138),weight)
}

const shoulder=new V(),knee=new V(),hint=new V(),anchor=new V()
const pose=new Q(),current=new Q()
// Fingers forward, thumb towards the midline, palm facing down. The
// driver sockets convert the palm frame to the individual wrist bind.
const down=[-1,1].map(side=>new Q().setFromRotationMatrix(new Matrix4().makeBasis(
  new V(0,0,1),new V(side,0,0),new V(0,side,0))))

export function seatHands(g,actor){
  if(actor.motion||g.attack||g.stagger||g.interaction||g.talking||g.down)return
  const {seat:s}=g,t=seatBeat(s),tucked=s.depth<0
  const {root}=actor,fit=seatFit(actor)
  const pad=actor.name==='female-mechanic'?.057:actor.name==='fisherman'?.055:.058
  const high=stoolSeat(s,g.y),desk=s.seat.depth>.46
  forward.set(0,0,1).applyQuaternion(root.quaternion)
  right.set(-1,0,0).applyQuaternion(root.quaternion)
  for(let i=0;i<2;i++){
    const {side,upper,wrist,hand,offset}=actor.driver.arms[i]
    const weight=smooth((t-(tucked?.063:.16)-i*.03)/(tucked?.201:.249))
    if(weight<=0)continue
    const leg=actor.feet.legs[i]
    shoulder.setFromMatrixPosition(upper.matrixWorld)
    let tilt,yaw=.297
    const inside=tucked&&side!==(s.across<0?-1:1)
    const lift=inside?pulse((t-.088)/.407):0
    if(tucked){
      // The writing surface remains fixed while the body moves around
      // the chair. Clear the front edge, then settle the palms on top.
      const support=smooth((t-.338)/.302)
      const level=high?.957:desk?.786:.805
      anchor.copy(root.position).addScaledVector(right,.189*side-s.across).addScaledVector(forward,(high?.444:.407)-s.depth)
      anchor.y=g.y+level+pad+.001
      goal.copy(shoulder).addScaledVector(right,(.037-.118*lift)*side).addScaledVector(forward,.243)
      goal.y-=.319-.26*lift
      goal.lerp(anchor,support)
      goal.y+=.109*pulse((t-.30)/.353)
      tilt=.044+.263*(1-support)
      yaw=.27
    }else{
      const press=pulse((t-.223)/.423)
      knee.setFromMatrixPosition(leg.lower.matrixWorld)
      goal.setFromMatrixPosition(leg.upper.matrixWorld)
      // Support the palm along the thigh normal. A high stool can
      // leave the thigh much steeper than a low armchair does.
      const slope=clamp(Math.atan2(goal.y-knee.y,anchor.subVectors(knee,goal).dot(forward)),0,.87)
      const radius=(fit?.thigh[i]??.096)+pad-(actor.name==='female-mechanic'?0:i?.009:.005)
      const u=Math.sin(slope)
      tilt=slope+.089
      const along=high?.774:.721-.064*i
      goal.lerp(knee,along+.048*press-.407*u).addScaledVector(right,side*(high?.019:.014))
      goal.addScaledVector(forward,u*radius)
      goal.y+=radius*Math.cos(slope)+.023*press
    }
    pose.setFromEuler(angles.set(tilt,side*yaw,0,'YXZ')).premultiply(root.quaternion).multiply(down[i])
    goal.sub(anchor.set(.088,0,0).applyQuaternion(pose))
    goal.lerp(anchor.setFromMatrixPosition(hand.matrixWorld),1-weight)
    pose.multiply(offset).slerp(current.setFromRotationMatrix(hand.matrixWorld),1-weight)
    hint.copy(right).multiplyScalar(side*(.131-.27*lift)).addScaledVector(forward,-.358)
    hint.y=-.044+.069*lift
    reach(upper,wrist,hand,goal,hint,weight)
    hand.quaternion.setFromRotationMatrix(wrist.matrixWorld).invert().multiply(pose).normalize()
    hand.updateMatrixWorld(true)
    const curl=tucked?.053:.115
    if(i)actor.bend.y=mix(actor.bend.y,curl,weight)
    else actor.bend.x=mix(actor.bend.x,curl,weight)
  }
}
