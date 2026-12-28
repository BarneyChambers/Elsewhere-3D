import {Quaternion,Vector3} from 'three'
import {footPoint,gripPoint} from '../cycles/rig.js'
import {bootHeights} from '../cycles/limbs.js'
import {carRotation} from '../driver.js'
import {sample,seatLow} from './seat-fit.js'

const inv=new Quaternion(),frame=new Quaternion(),rotate=new Quaternion()
const offset=new Vector3(),origin=new Vector3(),goal=new Vector3(),pole=new Vector3()
const xAxis=new Vector3(1,0,0)
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const cache=new WeakMap()

function prepare(surface,avatar,hands){
  const {pose,body,outfit}=avatar
  const meshes=[body,outfit.group.getObjectByName('HM08 cloth')]
  const shoes=surface.batches.map((batch,j)=>{
    const {index,drawRange}=meshes[j].geometry
    const ids=[[],[]]
    for(const id of new Set(index.array.subarray(0,drawRange.count))){
      if(batch.position.getY(id)>pose.minY+.077*pose.height)continue
      ids[batch.position.getX(id)>0?0:1].push(id)
    }
    return {ids,batch}
  })
  const seat={...surface,vehicle:ride,solveHands:hands,hands:false,boat:false,sidecar:false,hold:1,
    shoes,saddle:new Vector3(),pedals:[new Vector3(),new Vector3()],ground:[new Vector3(),new Vector3()]}
  cache.set(surface,seat)
  return seat
}

// The steered grip is already anchored in the floating world. Recover the
// cycle frame from that point, including yaw and bank during the mount.
export function cycleTarget(surface,avatar,actor,g,v,plan,hands){
  const weight=g.board?clamp((g.board.seated-.55)/.45,0,1):1
  if(!(weight>0))return
  const seat=cache.get(surface)??prepare(surface,avatar,hands)
  seat.weight=weight*weight*(3-2*weight)
  seat.plan=plan
  seat.bootHeight=bootHeights[actor.name]
  seat.down=plan.sidecar?0:1-clamp((Math.abs(v.v||0)-.18)/1.11,0,1)
  seat.down=seat.down*seat.down*(3-2*seat.down)
  seat.pushing=!!v.pushing
  seat.lift=plan.pedal&&v.pedalling&&!g.board
  inv.copy(actor.root.quaternion).invert()
  frame.setFromEuler(carRotation(v)).premultiply(inv)
  for(let i=0;i<2;i++)seat.grip[i].subVectors(actor.driver.arms[i].goal,actor.root.position).applyQuaternion(inv)
  origin.fromArray(gripPoint(plan,-1,v.wheelAngle||0)).applyQuaternion(frame)
  origin.subVectors(seat.grip[0],origin)
  seat.road=origin.y
  seat.saddle.set(plan.seatX,plan.seat,0).applyQuaternion(frame).add(origin)
  for(let i=0;i<2;i++){
    const pedal=seat.pedals[i].fromArray(footPoint(plan,i?1:-1,v.crank||0))
    pedal.y+=plan.pedal?.015:.02
    pedal.applyQuaternion(frame).add(origin)
  }
  return seat
}

function saddleLow(pose,seat){
  const {plan,saddle}=seat
  let bottom=Infinity
  for(const batch of seat.batches)for(const id of batch.selected){
    // The thighs straddle the saddle and descend below its flanks.
    if(pose.nodes[batch.skinIndex.getX(id)]!==pose.at.pelvis)continue
    const p=sample(pose,batch,id)
    const z=p.z-saddle.z,x=Math.abs(p.x-saddle.x)
    if(z<-.117||z>.103)continue
    const width=plan.pedal?clamp(.064-z*.32,.023,.09):clamp(.117-z*.25,.068,.148)
    if(x>width)continue
    const level=plan.pedal?.002-z*.064:.01+z*.08
    bottom=Math.min(bottom,p.y-level)
  }
  return Number.isFinite(bottom)?bottom:seatLow(seat,pose)
}

function tread(seat,pose,i){
  const f=seat.pedals[i]
  let y=Infinity
  for(const {ids,batch} of seat.shoes)for(const id of ids[i]){
    const p=sample(pose,batch,id)
    if(Math.abs(p.z-f.z)<.045&&Math.abs(p.x-f.x)<.049)y=Math.min(y,p.y)
  }
  return y
}

// A rider taking the weight on the road first rises onto the toe. If the
// leg is still too short, slide toward the planted boot and off the saddle.
function balance(pose,seat,soles,forward){
  const w=seat.weight*(seat.pushing?1:seat.down)
  if(!w)return
  for(let i=0;i<(seat.pushing?2:1);i++){
    const {thigh,calf,foot,toe}=pose.limbs[i]
    const length=calf.offset.length()+foot.offset.length()-.004
    const contact=seat.ground[i].copy(foot.sourcePoint)
    contact.y=seat.pushing?Math.max(seat.road,contact.y-seat.bootHeight+.008):seat.road
    if(seat.standing)contact.z+=.213
    const depth=foot.point.y-soles.heights[i]
    const rise=thigh.point.y+pose.root.position.y-contact.y-length-depth
    const pitch=clamp((rise+.021)*1.52/soles.edges[i].front,0,.93)*w
    rotate.setFromAxisAngle(xAxis,pitch)
    foot.rotation.premultiply(rotate)
    toe.rotation.premultiply(rotate)
    forward(toe)
  }
  soles.scan()
  const {thigh,calf,foot}=pose.limbs[0],road=seat.ground[0]
  const depth=foot.point.y-soles.heights[0]
  const length=calf.offset.length()+foot.offset.length()-.006
  const available=road.y+depth+length-thigh.point.y
  const slip=clamp((pose.root.position.y-available+.014)/.08,0,1)*w
  if(!seat.standing&&slip){
    const x=(seat.plan.pedal?.16:.215)*slip
    for(const j of pose.mapped)j.point.x+=x
  }
  const distance=Math.sqrt(Math.max(.01,length*length-(thigh.point.x-road.x)**2-(thigh.point.z-road.z)**2))
  pose.root.position.y+=w*Math.min(0,road.y+depth+distance-thigh.point.y-pose.root.position.y)
}

function leg(pose,seat,soles,i,reach,forward){
  const {thigh,calf,foot,toe}=pose.limbs[i]
  const {plan,weight:w}=seat,f=seat.pedals[i],height=pose.root.position.y
  const depth=foot.point.y-soles.heights[i],side=i?-1:1
  const down=seat.pushing?1:i?0:seat.down
  const length=calf.offset.length()+foot.offset.length()-.003
  const need=Math.hypot(thigh.point.x-f.x,thigh.point.y+height-f.y-depth,
    thigh.point.z-f.z+soles.edges[i].front*.53)-length
  const pitch=plan.pedal?clamp(.14+need*8,seat.standing?.32:0,.91)*(1-down):0
  rotate.setFromAxisAngle(xAxis,pitch*w)
  foot.rotation.premultiply(rotate)
  toe.rotation.premultiply(rotate)
  offset.set(toe.offset.x,-depth,soles.edges[i].front*(.53+pitch*.36)).applyQuaternion(rotate)
  goal.subVectors(f,offset)
  goal.y-=height
  if(down){
    offset.copy(seat.ground[i])
    offset.y+=depth-height
    goal.lerp(offset,down)
  }
  goal.lerp(foot.point,1-w)
  pole.set(side*(plan.pedal?.232:.276),.1,1)
  if(w<1)pole.lerp(offset.subVectors(calf.point,thigh.point).normalize(),1-w)
  reach(thigh,calf,foot,goal,pole)
  forward(toe)
}

function refine(pose,seat,soles,i,reach,forward){
  const {thigh,calf,foot,toe}=pose.limbs[i]
  const down=seat.pushing?1:i?0:seat.down
  const floor=down>.01?soles.heights[i]:tread(seat,pose,i)
  if(!Number.isFinite(floor))return
  const f=down>.01?seat.ground[i]:seat.pedals[i]
  if(down>.01&&down<.99&&floor+pose.root.position.y>=f.y+.002)return
  goal.copy(foot.point)
  goal.y+=seat.weight*(f.y+.002-pose.root.position.y-floor)
  pole.set((i?-1:1)*(seat.plan.pedal?.232:.276),.1,1)
  if(seat.weight<1)pole.lerp(offset.subVectors(calf.point,thigh.point).normalize(),1-seat.weight)
  reach(thigh,calf,foot,goal,pole)
  forward(toe)
}

function shiftChest(pose,forward){
  for(const name of ['spine_01','spine_02','spine_03'])pose.at[name].rotation.premultiply(rotate)
  for(const j of pose.mapped)if(j!==pose.at.pelvis)forward(j)
}

// Reach the outside grip with the shoulder girdle first. On raised bars
// this requires moving up and across, not simply tucking further forward.
function lean(pose,seat,forward){
  const waist=pose.at.spine_01.point
  for(let k=0;k<3;k++){
    let moved=false
    for(let i=0;i<2;i++){
      const {arm,fore,hand}=pose.limbs[i]
      goal.copy(seat.grip[i]).sub(pose.root.position).sub(offset.copy(seat.socket[i]).applyQuaternion(hand.rotation))
      const collar=arm.parent.point
      const length=arm.offset.length()+fore.offset.length()+hand.offset.length()
      const gap=collar.distanceTo(goal)-length+.018
      if(gap<=.001)continue
      offset.subVectors(collar,waist).normalize()
      pole.subVectors(goal,waist).normalize()
      frame.setFromUnitVectors(offset,pole)
      rotate.identity().slerp(frame,Math.min(.45,gap*5)*seat.weight)
      shiftChest(pose,forward)
      moved=true
    }
    if(!moved)break
  }
}

function ride(pose,seat,soles,reach,forward){
  const {root,at}=pose,hips=at.pelvis,w=seat.weight
  const {plan,saddle}=seat
  const {calf,foot,thigh}=pose.limbs[0]
  const length=calf.offset.length()+foot.offset.length()
  // A fixed frame can put bottom dead centre beyond a short leg even
  // at toe extension. Stand over the crank in front of that saddle.
  seat.standing=plan.pedal&&plan.seat-plan.crank[1]+plan.crankLength>length+.069
  if(seat.standing){
    rotate.setFromAxisAngle(xAxis,-.275*w)
    shiftChest(pose,forward)
  }
  const original=root.position.y,deltaX=w*(hips.sourcePoint.x-hips.point.x)
  const desired=seat.standing?saddle.z+.267:hips.sourcePoint.z
  const deltaZ=w*(desired-hips.point.z)
  for(const j of pose.mapped){
    j.point.x+=deltaX
    j.point.z+=deltaZ
  }
  const lift=seat.lift?Math.max(0,hips.sourcePoint.y-seat.saddle.y-.093):0
  soles.scan()
  const surface=saddle.y+.002+lift
  if(seat.standing){
    const across=thigh.point.z-saddle.z-(plan.crank[0]-plan.seatX)+.061
    const rise=Math.sqrt(Math.max(.01,(length-plan.crankLength-.012)**2-across*across))
    const y=saddle.y-plan.seat+plan.crank[1]+.015+rise+foot.point.y-soles.heights[0]+.045
    root.position.y=original+w*(y-thigh.point.y-original)
  }else root.position.y=original+w*(surface-saddleLow(pose,seat)-original)
  balance(pose,seat,soles,forward)
  lean(pose,seat,forward)
  for(let i=0;i<2;i++)leg(pose,seat,soles,i,reach,forward)
  if(!seat.standing&&!seat.pushing&&!seat.down)root.position.y=original+w*(surface-saddleLow(pose,seat)-original)
  if(seat.pushing||seat.down)soles.scan()
  for(let i=0;i<2;i++)refine(pose,seat,soles,i,reach,forward)
  seat.solveHands(pose,seat,reach,forward,1)
}
