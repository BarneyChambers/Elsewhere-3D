import {Quaternion,Vector3} from 'three'
import {boatRider} from '../boats/rig.js'
import {cabins} from '../cabin.js'
import {coachPlan} from '../coach/plan.js'
import {isBike} from '../cycles/catalogue.js'
import {driverOffset} from '../driver.js'
import {cushion,palmDown,seatLow} from './seat-fit.js'
import {cycleTarget} from './cycle-fit.js'

const xAxis=new Vector3(1,0,0),scratch=new Vector3(),axis=new Vector3(),pole=new Vector3()
const goal=new Vector3(),turn=new Quaternion(),inverse=new Quaternion()
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const cache=new WeakMap()

// Retain only extreme points of the worn head surface. The hat, hair
// and body are all fitted before the first driver sample.
function crown(avatar){
  const joint=avatar.pose.at.head,id=avatar.pose.nodes.indexOf(joint)
  const points=[],normals=[],best=[]
  for(const x of [-.5,0,.5])for(const z of [-1,-.45,0,.45,1]){
    normals.push(new Vector3(x,1,z))
    points.push(new Vector3())
    best.push(-Infinity)
  }
  for(const m of [avatar.body,...avatar.outfit.group.children]){
    if(!['HM08 cloth','HM08 hair'].includes(m.name)&&m!==avatar.body)continue
    const g=m.geometry,{position,skinIndex}=g.attributes
    for(const i of new Set(g.index.array.subarray(0,g.drawRange.count))){
      if(skinIndex.getX(i)!==id)continue
      scratch.fromBufferAttribute(position,i).sub(joint.bind)
      for(let j=0;j<normals.length;j++){
        const distance=scratch.dot(normals[j])
        if(distance>best[j]){best[j]=distance;points[j].copy(scratch)}
      }
    }
  }
  return points
}

function socket(pose,i){
  const side=i?'r':'l',hand=pose.limbs[i].hand
  const middle=pose.at['middle_01_'+side].bind
  axis.subVectors(pose.at['index_01_'+side].bind,pose.at['pinky_01_'+side].bind)
  if(i)axis.negate()
  const delta=new Vector3().subVectors(middle,hand.bind)
  return delta.addScaledVector(scratch.crossVectors(axis,delta).normalize(),delta.length()*.213)
}

function fit(avatar){
  const old=cache.get(avatar)
  if(old?.version===avatar.fitRevision)return old
  const surface=cushion(avatar)
  const result={...surface,tucked:false,vehicle:drive,crown:crown(avatar),offset:new Vector3(),
    grip:[new Vector3(),new Vector3()],socket:[socket(avatar.pose,0),socket(avatar.pose,1)]}
  const {at,height}=avatar.pose
  const rise=Math.max(...result.crown.map(v=>v.y))+at.head.bind.y-at.pelvis.bind.y
  // Measure once in bind space. Using the animated head here would
  // change a driver's size while braking or looking over a shoulder.
  result.seatedSpan=.97*rise+.034*height
  cache.set(avatar,result)
  return result
}

// The actor root already carries the suspension, banking and world origin.
// Work relative to the source hips so large map coordinates cancel exactly.
export function vehicleTarget(avatar,actor,g){
  if(!avatar.soles||(!g.driving&&!g.board&&!g.helm))return
  const boat=g.helm,vehicle=boat||g.vehicles[g.driving||g.board.id]
  if(!vehicle)return
  const cycle=!boat&&isBike(vehicle)?coachPlan(vehicle):null
  if(cycle&&!(cycle.sidecar&&g.passenger))
    return cycleTarget(fit(avatar),avatar,actor,g,vehicle,cycle,hands)
  const weight=g.board?clamp((g.board.seated-.45)/.55,0,1):1
  if(!(weight>0))return
  const index=g.helmSeat??0,rig=boat&&boatRider(boat.plan,index,boat.steer)
  if(boat&&!rig)return
  const seat=fit(avatar)
  seat.weight=weight*weight*(3-2*weight)
  seat.hands=boat?index>0:!!g.passenger&&!cycle
  seat.hold=g.board?.hold??1
  seat.boat=!!boat
  seat.sidecar=!!cycle
  seat.tiller=!!boat?.plan?.tiller
  seat.offset.set(0,0,0)
  seat.roof=Infinity
  if(cycle){
    // The passenger is supported by the tub rather than the saddle.
    seat.level=.5855-.679
    seat.deck=.317-.679
    seat.recess=0
    seat.grip[0].set(.266,-.025,.165)
    seat.grip[1].set(-.266,-.025,.165)
  }else if(boat){
    const plan=boat.plan
    seat.level=plan.layout==='bench'?-.105:-.09
    seat.deck=rig.leftFoot[1]-rig.p[1]
    seat.grip[0].fromArray(rig.leftHand)
    seat.grip[1].fromArray(rig.rightHand)
    for(const grip of seat.grip)grip.set(rig.p[0]-grip.x,grip.y-rig.p[1],rig.p[2]-grip.z)
    if(plan.layout==='house'||plan.layout==='forward'&&plan.key!=='day'||
      plan.layout==='race'&&plan.details.includes('canopy'))
      seat.roof=plan.roof-rig.p[1]-.044
  }else{
    const p=coachPlan(vehicle),k=vehicle.model||0,c=cabins[k]
    const [forward,height]=driverOffset(actor.name)
    seat.offset.set(0,-height,-forward)
    seat.level=-.089
    seat.deck=(k<2?.118:k<4?.412:Math.max(.079,c.hip[1]-.367))+.003-c.hip[1]
    const generated=Number.isInteger(vehicle.variant)||vehicle.military
    if(generated&&!p.bus&&!p.brass&&!['buggy','formula'].includes(p.form))
      seat.deck=Math.max(seat.deck,Math.max(p.floor+.031,p.hip[1]-.286)+.0385-p.hip[1])
    const dash=(generated?p.sill-p.hip[1]:c.sill-c.hip[1])-.337
    seat.recess=clamp((.315-(dash-seat.deck))*.5,0,.045)
    if(!generated)seat.roof=c.top-c.hip[1]
    else if(!p.open&&p.key!=='targa'&&!p.brass)seat.roof=p.top-p.hip[1]
    inverse.copy(actor.root.quaternion).invert()
    for(let i=0;i<2;i++)seat.grip[i].subVectors(actor.driver.arms[i].goal,actor.root.position).applyQuaternion(inverse)
  }
  return seat
}

function top(seat,head){
  let highest=-Infinity
  for(const v of seat.crown)highest=Math.max(highest,scratch.copy(v).applyQuaternion(head.rotation).y)
  return highest+head.point.y
}

function shoulder({arm,fore,hand},goal,forward){
  const joint=arm.parent,length=fore.offset.length()+hand.offset.length()
  for(let k=0;k<4;k++){
    const gap=arm.point.distanceTo(goal)-length+.005
    if(gap<.001)break
    axis.subVectors(arm.point,joint.point).normalize()
    scratch.subVectors(goal,joint.point).normalize()
    turn.setFromUnitVectors(axis,scratch)
    joint.rotation.slerp(turn.multiply(joint.rotation),Math.min(.55,gap*12))
    forward(arm)
    forward(fore)
    forward(hand)
  }
}

function hands(pose,seat,reach,forward,scale){
  const {root,limbs}=pose
  for(let i=0;i<2;i++){
    const limb=limbs[i],{arm,fore,hand,thigh,calf}=limb
    if(seat.hands){
      const slope=Math.atan2(thigh.point.y-calf.point.y,calf.point.z-thigh.point.z)
      palmDown(hand,i,seat,clamp(slope,-.5,.6))
      goal.copy(thigh.point).lerp(calf.point,.63)
      goal.y+=pose.height*.085
      goal.z-=pose.height*.041
    }else{
      goal.copy(seat.grip[i])
      if(seat.boat||seat.sidecar)goal.add(pose.at.pelvis.sourcePoint)
      goal.sub(root.position).divideScalar(scale)
      goal.sub(scratch.copy(seat.socket[i]).applyQuaternion(hand.rotation))
    }
    if(seat.weight<1||seat.hold<1){
      scratch.copy(hand.sourcePoint).sub(root.position).divideScalar(scale)
      goal.lerp(scratch,1-seat.weight*(seat.hands?1:seat.hold))
    }
    shoulder(limb,goal,forward)
    if(seat.hands)pole.set(i?-.115:.115,-.25,-.29)
    reach(arm,fore,hand,goal,seat.hands?pole:undefined)
  }
}

function legs(pose,seat,soles,reach,forward,scale){
  const {root,limbs}=pose,hip=pose.at.pelvis.sourcePoint
  const floor=(hip.y+seat.offset.y+seat.deck+.004-root.position.y)/scale
  soles.scan()
  for(let i=0;i<2;i++){
    const {thigh,calf,foot,toe}=limbs[i]
    const w=seat.weight
    goal.copy(foot.point)
    goal.x+=w*(foot.sourcePoint.x/scale-goal.x)
    // Keep long shins behind the dashboard while preserving the
    // relative brake and clutch travel authored by the driving rig.
    const tuck=seat.boat?0:seat.recess+Math.max(0,pose.height*scale-1.78)*.142
    goal.z+=w*((foot.sourcePoint.z-tuck)/scale-goal.z)
    goal.y+=w*(floor-soles.heights[i])
    // A short passenger's shin cannot span every footwell. Pull the
    // heel in before allowing an unreachable deck to drag the thigh
    // through the seat. A very high cushion leaves the foot suspended.
    const minimum=clamp(.12-(pose.height-1.3)*.24,.015,.047)/scale
    const shin=foot.offset.length(),upper=calf.offset.length()
    goal.y+=w*Math.max(0,thigh.point.y+minimum-shin+.004-goal.y)
    const rise=thigh.point.y+minimum-goal.y
    const run=Math.sqrt(Math.max(.001,upper*upper-minimum*minimum-.002))+
      Math.sqrt(Math.max(.001,shin*shin-rise*rise-.002))
    goal.z+=w*Math.min(0,thigh.point.z+run-goal.z)
    const l=calf.offset.length()+foot.offset.length()-.005
    const d=Math.sqrt(Math.max(.01,l*l-(goal.y-thigh.point.y)**2-(goal.x-thigh.point.x)**2))
    goal.z=Math.min(goal.z,thigh.point.z+d)
    pole.set(i?-.153:.153,.8,.4)
    if(w<1)pole.lerp(scratch.subVectors(calf.point,thigh.point).normalize(),1-w)
    reach(thigh,calf,foot,goal,pole)
    forward(toe)
  }
}

function drive(pose,seat,soles,reach,forward){
  const {root,at}=pose,hip=at.pelvis
  const original=root.position.y,w=seat.weight
  const surface=hip.sourcePoint.y+seat.offset.y+seat.level+.002
  // A small forward bend lowers the head and brings the shoulders
  // closer to the controls without translating the seated pelvis.
  let low=seatLow(seat,pose)
  if(!Number.isFinite(low))return
  const room=seat.roof-seat.level-.014
  const excess=top(seat,at.head)-low-room
  const bend=seat.hands?-.099:clamp(excess*3,0,.198)
  if(bend){
    at.spine_03.rotation.premultiply(turn.setFromAxisAngle(xAxis,w*bend))
    for(const j of pose.mapped)if(j!==hip)forward(j)
  }
  const scale=pose.height>1.85&&room<seat.seatedSpan-.01?1+w*(clamp(room/seat.seatedSpan,.76,1)-1):1
  root.scale.setScalar(scale)
  const slide=clamp((1.75-pose.height)*.107,-.062,.084)
  const dx=w*(hip.sourcePoint.x/scale-hip.point.x)
  const dz=w*((hip.sourcePoint.z+seat.offset.z+slide)/scale-hip.point.z)
  for(const j of pose.mapped){
    j.point.x+=dx
    j.point.z+=dz
  }
  for(let k=0;k<2;k++){
    root.position.y=original+w*(surface-low*scale-original)
    legs(pose,seat,soles,reach,forward,scale)
    low=seatLow(seat,pose)
  }
  root.position.y=original+w*(surface-low*scale-original)
  hands(pose,seat,reach,forward,scale)
}
