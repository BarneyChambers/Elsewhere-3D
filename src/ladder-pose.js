import {Vector3 as V,Quaternion as Q,Euler,Matrix4} from 'three'
import {clamp,mix,turn as yawDelta} from './geo.js'

const rung=.31,half=.31,cap=.365
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const pulse=x=>Math.sin(Math.PI*clamp(x))**2
const center=new V(),forward=new V(),right=new V(),goal=new V(),hint=new V()
const ahead=new V(),sideways=new V()
const anchor=new V(),current=new V()
const body=new Q(),facing=new Q(),rotation=new Q(),turn=new Q()
const angles=new Euler(0,0,0,'YXZ')
const base=new V(),joint=new V(),axis=new V(),plane=new V(),lever=new V(),tangent=new V()
const arc=new Q(),parent=new Q()
const bind=new Matrix4(),fits=new WeakMap()
const toeOut=.063,cos=Math.cos(toeOut),sin=Math.sin(toeOut)
const shelf=[1,-1].map(sign=>new Q().setFromEuler(new Euler(sign*Math.PI/2,sign<0?.68-Math.PI:-.68,-sign*.157,'ZYX')))
// Rail centres measured in the hand frame, from the wrist to the contact
// patch of the fitted palm. The thumb lies along the upright on approach.
const grips={
  hiker:{up:.12,over:.14,thumb:.023,depth:.089,pad:.078,curl:.52},
  'female-mechanic':{up:.094,over:.096,thumb:.008,depth:.089,pad:.082,curl:.51},
  fisherman:{up:.115,over:.124,thumb:.023,depth:.082,pad:.073,curl:.52}
}

// Taking the ladder from an oblique stroke can reverse the swimmer.
// Spend the approach on that turn, finishing before either foot bears
// weight. Evaluate the remaining fraction so paused poses stay still.
export function ladderYaw(v,from,dt){
  if(v.progress>=.155)return v.heading
  const start=smooth((v.progress-dt/v.duration)/.155)
  const change=(smooth(v.progress/.155)-start)/Math.max(1e-9,1-start)
  return from+yawDelta(from,v.heading)*change
}

// Use the same plane for the rail grips and treads. Subtract horizontal
// coordinates in Elsewhere metres before adding the renderer's offset.
function at(out,x,y,z){
  out.copy(center).addScaledVector(forward,z).addScaledVector(right,x)
  out.y+=y
  return out
}
function clock(t){
  // A constant pace between the short gather and the last push.
  const f=clamp(t),a=.19
  return (f<a?f*f/(2*a):f>1-a?1-a-(1-f)*(1-f)/(2*a):f-a*.5)/(1-a)
}
function direct(bone,from,to){
  arc.setFromUnitVectors(from.normalize(),to.normalize())
  parent.setFromRotationMatrix(bone.parent.matrixWorld).invert()
  bone.quaternion.setFromRotationMatrix(bone.matrixWorld).premultiply(arc).premultiply(parent).normalize()
  bone.updateMatrixWorld(true)
}
function plant(upper,lower,end,weight,foot=0){
  goal.lerp(current.setFromMatrixPosition(end.matrixWorld),1-weight)
  rotation.slerp(turn.setFromRotationMatrix(end.matrixWorld),1-weight)
  base.setFromMatrixPosition(upper.matrixWorld)
  joint.setFromMatrixPosition(lower.matrixWorld)
  const a=joint.distanceTo(base),b=current.distanceTo(joint)
  axis.subVectors(goal,base)
  const d=clamp(axis.length(),Math.abs(a-b)+.001,a+b-.0002)
  axis.normalize()
  // A high boot passes close under its hip. Turn the knee plane with
  // the thigh, keeping both knees between the uprights on the way up.
  if(foot)hint.crossVectors(sideways,axis).addScaledVector(sideways,.102*foot)
  lever.subVectors(joint,base)
  plane.copy(lever).lerp(hint,weight)
  // Keep the elbow behind the wrist through the middle of a turn,
  // even as the reaching arm passes through a near-straight line.
  if(!foot&&weight<1)plane.addScaledVector(tangent.crossVectors(axis,sideways),.75*weight*(1-weight))
  plane.addScaledVector(axis,-plane.dot(axis))
  if(plane.lengthSq()<1e-8)return
  const along=(a*a-b*b+d*d)/(2*d)
  plane.setLength(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along)
  direct(upper,lever,plane)
  joint.setFromMatrixPosition(lower.matrixWorld)
  direct(lower,current.setFromMatrixPosition(end.matrixWorld).sub(joint),base.addScaledVector(axis,d).sub(joint))
  end.quaternion.setFromRotationMatrix(lower.matrixWorld).invert().multiply(rotation).normalize()
  end.updateMatrixWorld(true)
}
// A tread supports the toe box rather than the heel. Find the lowest
// fitted sole vertex over the narrow bar once for each change of shoes.
function rungSeat(skin,leg,side){
  if(!skin)return null
  const {geometry,skeleton}=skin
  let pair=fits.get(geometry)
  if(!pair)fits.set(geometry,pair=[])
  const k=side>0?1:0
  if(pair[k]!=null)return pair[k]
  const boot=skeleton.bones.indexOf(leg.boot),toe=skeleton.bones.indexOf(leg.profile.toe)
  const ankle=base.setFromMatrixPosition(bind.copy(skeleton.boneInverses[boot]).invert())
  const {position:p,skinIndex:id}=geometry.attributes
  let depth=Math.min(leg.profile.front-.012,.192)
  const zero=ankle.y+.022-leg.profile.bottom
  let low=Infinity
  for(let pass=0;pass<2;pass++){
    let near=Infinity
    for(let i=0;i<p.count;i++){
      if(p.getY(i)>zero-.004||id.getX(i)!==boot&&id.getX(i)!==toe)continue
      const z=(p.getZ(i)-ankle.z)*cos+side*(p.getX(i)-ankle.x)*sin
      if(Math.abs(z-depth)<=.0355)low=Math.min(low,p.getY(i))
      if(Math.abs(z-depth)<Math.abs(near-depth))near=z
    }
    // Bare toes can end short of the rung and a skate blade can extend
    // past it. Move just enough to find a bearing surface and refit once.
    if(pass||low!==Infinity||Math.abs(near-depth)>=.105)break
    depth=clamp(near+clamp(depth-near,-.027,.027),.108,.199)
  }
  return pair[k]={depth,rise:low===Infinity?.024:clamp(zero-low,.004,.034)}
}
function foot(skin,leg,side,f,level,weight,land){
  if(weight<.0001)return
  const {profile,upper,lower,boot}=leg
  // The bearing foot stays on a rung until the other one has set down.
  // Draw the toe back out of the gap before crossing the next rung.
  const cycle=Math.max(2,(.811-level)/rung)
  const from=Math.ceil(cycle),step=from-cycle
  const lead=(from%2?-1:1)===side
  const p=lead?step:0
  const lift=smooth((p-.09)/.79)
  const tread=lead?from:from-1
  let height=-tread*rung+2*rung*lift
  const fit=rungSeat(skin,leg,side)
  const sole=fit?.depth??Math.min(profile.front-.012,.192)
  let seat=fit?.rise??.024
  const withdraw=smooth(p/.22)*smooth((1-p)/.25)
  let z=-sole-withdraw*.132-.099*smooth(f/.094)*smooth((.172-f)/.047)
  // Below the lowest rung the swimmer kicks free. Keep the same lift
  // clock as the first real step instead of snapping to the rail end.
  const water=tread>10?1:tread>8?1-lift:0
  z=mix(z,-.314,water)
  height=mix(height,level-.75,water)
  let x=.127
  let pitch=.16*pulse(p)
  if(f>.606){
    // Lead boot clears the masonry first. The trailing foot tucks
    // through the opening before taking the longer step onto the path.
    const first=side>0
    const t=clamp(first?(f-.606)/.188:(f-.67)/.261)
    const over=smooth((t-.372)/.628)
    height=-(first?2:1)*rung*(1-smooth((t-.072)/.464))+.103*pulse((t-.237)/.763)
    seat=mix(seat,.024,smooth(t/.235))
    height+=.011*over
    const pull=smooth(t/.205)*smooth((.684-t)/.328)
    const finish=first?smooth((f-.842)/.145):0
    height+=.092*pulse(finish)
    const target=land+profile.ankleZ
    z=mix(mix(-sole,first?.432:target,over)-.125*pull,target,finish)
    x=mix(.127,.113,over)
    pitch=.157*pulse(t)
  }
  at(goal,x*side,height+profile.bottom+seat,z)
  rotation.copy(facing).multiply(turn.setFromEuler(angles.set(pitch,-side*toeOut,0))).multiply(profile.bind)
  if(profile.toe)profile.toe.quaternion.slerp(profile.localToe,weight)
  plant(upper,lower,boot,weight,side)
}
function grasp(arm,grip,f,level,last,weight){
  const {side,upper,wrist,hand,offset}=arm
  const engage=smooth((f-(side>0?.007:.046))/.126)
  const pull=smooth(((side>0?.898:.864)-f)/.109)
  const hold=engage*pull*weight
  if(hold<.0001)return 0
  const cycle=Math.max(0,(cap+.047-level-.38)/.272)
  const from=Math.ceil(cycle)
  const lift=(from%2?1:-1)===side
  const t=lift?smooth((from-cycle-.068)/.836):0
  // On deeper banks the final pull and the press are the same reach.
  // Keep the right hand on its previous support until the left locks.
  const skip=side>0&&from<=1?smooth((last-.366)/.076):0
  const step=lift?mix(from,Math.max(0,from-2),t):Math.max(0,from-1)
  const height=Math.max(-.171-center.y,cap-.272*mix(step,1,skip))
  // Roll each palm onto the top return. Push down on it until the lead
  // boot reaches the cap, then lift the knuckles clear of the upright.
  const rise=Math.max(.432,last)
  const press=side>0?smooth((f-rise)/(.563-rise)):smooth((f-.563)/.104)
  const away=smooth((f-(side>0?.728:.708))/.144)
  const corner=pulse(press),release=pulse(t)*(1-press)*(1-skip)
  const over=press*(1+(1-press)*.86*skip)
  at(goal,side*(half+.021*release-.076*away),
    mix(height,.43,over)+.074*corner+.254*away,
    .128*press-.071*release-.135*corner+.419*away)
  turn.setFromEuler(angles.set(0,-Math.PI/2-side*.729,0)).slerp(shelf[side>0?1:0],press)
  rotation.copy(facing).multiply(turn)
  anchor.set(mix(grip.up,grip.over,press),grip.thumb,-side*mix(grip.depth,grip.pad,press))
  goal.sub(anchor.applyQuaternion(rotation))
  rotation.multiply(offset)
  hint.copy(ahead).multiplyScalar(-.307-.223*press+.189*corner).addScaledVector(sideways,side*(.216+.083*corner))
  hint.y=-.504+(.594+.095*smooth((f-.55)/.081))*press-.178*corner
  plant(upper,wrist,hand,hold)
  return hold*(grip.curl-.198*release-.171*corner-.25*away)
}

export function climbLadder(actor,g){
  const v=g.vault,f=v.progress
  if(f<=0||f>=1||!v.ledge||!v.u)return
  const {hips,root,head,lowerBack,chest}=actor
  center.set(root.position.x+(v.ledge[0]-g.p[0]),v.top,root.position.z+(v.ledge[1]-g.p[1]))
  forward.set(v.u[0],0,v.u[1])
  right.set(-v.u[1],0,v.u[0])
  // Turn the wrists, toes and joint guides with the body. Interpolating
  // directly from a backwards swimmer to a fixed grip can flip the hand.
  facing.copy(root.quaternion)
  ahead.set(0,0,1).applyQuaternion(facing)
  sideways.set(-1,0,0).applyQuaternion(facing)
  const aligned=clamp((ahead.dot(forward)+1)*.5)
  const load=smooth(f/.176),settle=smooth((1-f)/.091),weight=load*settle
  // Finish loading the last rung before lifting over the lip. Rising
  // earlier straightens the shorter legs and pulls the trailing toe
  // off the bar before the boot starts to withdraw at .606.
  const crest=smooth((f-.601)/.273)
  const across=smooth((f-.643)/.317)
  const entry=Math.min(.144,.781-.208*smooth((-.271-v.y)/.59)-v.high)
  const level=mix(entry,.222,clock((f-.117)/.504))+.633*crest
  const lateral=Math.sin((.811-level)*Math.PI/rung)*.027*(actor.view.settings?.motion===false?.22:1)
  const land=(v.land[0]-v.ledge[0])*v.u[0]+(v.land[1]-v.ledge[1])*v.u[1]
  at(goal,lateral,level,mix(-.453,land,across))
  goal.sub(root.position).applyQuaternion(body.copy(root.quaternion).invert())
  hips.position.lerp(goal,weight)
  const lean=(.324+.342*pulse((f-.427)/.468))*weight
  hips.rotateX(lean*.44);lowerBack.rotateX(lean*.56)
  chest.rotateY(lateral*2.3*weight)
  head.rotateX(-lean*.93-(.121-.302*crest)*weight)
  root.updateMatrixWorld(true)
  const feet=smooth((f-.017)/.152)*smooth((1-f)/.056)*aligned
  for(const leg of actor.feet.legs)foot(actor.clothes,leg,leg.offset?1:-1,f,level,feet,land)
  const last=.117+.504*(.095+.81*clamp((-.25-entry)/(.222-entry)))
  for(const arm of actor.driver.arms){
    const hold=grasp(arm,grips[actor.name],f,level,last,settle*aligned)
    if(arm.side<0)actor.bend.x=Math.max(actor.bend.x,hold)
    else actor.bend.y=Math.max(actor.bend.y,hold)
  }
}
