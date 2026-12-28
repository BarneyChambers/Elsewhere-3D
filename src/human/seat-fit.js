import {Matrix4,Quaternion,Vector3} from 'three'
import {stoolSeat} from '../seating.js'

const scratch=new Vector3(),p=new Vector3(),goal=new Vector3(),rest=new Vector3()
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const frame=new Matrix4(),across=new Vector3(),up=new Vector3(),forward=new Vector3()
function palmRest(pose,hand,i){
  const side=i?'r':'l',point=name=>pose.at[name+'_01_'+side].bind
  forward.subVectors(point('middle'),hand.bind).normalize()
  across.subVectors(point('pinky'),point('index')).multiplyScalar(i?-1:1)
  up.crossVectors(forward,across).normalize()
  across.crossVectors(up,forward)
  return new Quaternion().setFromRotationMatrix(frame.makeBasis(across,up,forward)).invert()
}
export function palmDown(hand,i,seat,slope){
  forward.set(i?.17:-.17,-Math.sin(slope),Math.cos(slope)).normalize()
  across.set(forward.z,0,-forward.x).normalize()
  up.crossVectors(forward,across)
  q.setFromRotationMatrix(frame.makeBasis(across,up,forward)).multiply(seat.palms[i])
  hand.rotation.slerp(q,seat.weight)
}
const surface=new WeakMap(),q=new Quaternion(),axis=new Vector3(),next=new Vector3()

// If the leg cannot reach the tread, support the thigh on the cushion.
// Swing the ankle toward the tread without forcing the knee through it.
function limitKnee(thigh,calf,foot,seat){
  const bound=thigh.point.y-(seat.high?.103:.045)
  if(calf.point.y>=bound)return
  axis.subVectors(calf.point,thigh.point)
  const y=axis.y+seat.weight*(bound-calf.point.y)
  const forward=Math.sqrt(Math.max(0,axis.lengthSq()-axis.x*axis.x-y*y))
  next.set(axis.x,y,forward)
  thigh.rotation.premultiply(q.setFromUnitVectors(axis.normalize(),next.normalize()))
  calf.point.copy(calf.offset).applyQuaternion(thigh.rotation).add(thigh.point)
  axis.copy(foot.offset).applyQuaternion(calf.rotation).normalize()
  next.subVectors(goal,calf.point).normalize()
  calf.rotation.premultiply(q.setFromUnitVectors(axis,next))
  foot.point.copy(foot.offset).applyQuaternion(calf.rotation).add(calf.point)
}

// Only a seated actor needs these probes. Read drawn cloth and exposed skin
// together. Store vertex IDs, since clothing can move while the pose is held.
export function cushion(avatar){
  const old=surface.get(avatar)
  if(old?.version===avatar.fitRevision)return old
  const {pose}=avatar,batches=[],pelvis=pose.at.pelvis.bind,scale=pose.height/1.74
  for(const m of [avatar.body,avatar.outfit.group.getObjectByName('HM08 cloth')]){
    const g=m.geometry,{position,skinWeight,skinIndex}=g.attributes
    const selected=[],thigh=[],hands=[[],[]]
    const used=new Set(g.index.array.subarray(0,g.drawRange.count))
    for(const i of used){
      const name=pose.nodes[skinIndex.array[4*i]].name
      if(/^(hand|index|thumb|middle|ring|pinky)/.test(name))hands[name.endsWith('_l')?0:1].push(i)
      if(/^(thigh|calf)/.test(name))thigh.push(i)
      if(!/^(pelvis|thigh_)/.test(name))continue
      if(Math.abs(position.getX(i)-pelvis.x)>.25||Math.abs(position.getY(i)-pelvis.y)>.35*scale)continue
      selected.push(i)
    }
    batches.push({position,skinWeight,skinIndex,selected,thigh,hands,scale:skinWeight.normalized?1/65535:1})
  }
  const result={version:avatar.fitRevision,edge:.15,batches,feet:[0,0],palms:pose.limbs.map(({hand},i)=>palmRest(pose,hand,i))}
  surface.set(avatar,result)
  return result
}

// Shared scratch point. Read it before sampling another vertex.
export function sample(pose,{position,skinWeight,skinIndex,scale},i){
  rest.fromBufferAttribute(position,i)
  p.set(0,0,0)
  for(let k=i*4;k<i*4+4;k++){
    const w=skinWeight.array[k]
    if(!w)continue
    const j=pose.nodes[skinIndex.array[k]]
    scratch.subVectors(rest,j.bind).applyQuaternion(j.rotation).add(j.point)
    p.addScaledVector(scratch,w*scale)
  }
  return p
}

// A short-lived height field under the hands. Rasterize the worn trousers
// or bare knees once per pose, then seat the lowest part of each curved hand.
const ridge=new Float32Array(48*48)
export function seatPalms(seat,pose,reach){
  const mid=pose.at.pelvis.point
  let worst=0
  if(!seat.tucked){
    ridge.fill(-Infinity)
    for(const b of seat.batches)for(const id of b.thigh){
      sample(pose,b,id)
      const x=Math.floor(24+40*(p.x-mid.x)),z=Math.floor(6+40*(p.z-mid.z))
      if(x<1||x>=47||z<1||z>=47)continue
      const slot=x+48*z
      for(let dz=-48;dz<=48;dz+=48)for(let i=slot+dz-1;i<=slot+dz+1;i++)
        ridge[i]=Math.max(ridge[i],p.y)
    }
  }
  for(let i=0;i<2;i++){
    const {arm,fore,hand}=pose.limbs[i]
    let lift=-Infinity
    for(const batch of seat.batches)for(const id of batch.hands[i]){
      sample(pose,batch,id)
      let level=seat.level-pose.root.position.y
      if(!seat.tucked){
        const x=Math.floor(24+40*(p.x-mid.x)),z=Math.floor(6+40*(p.z-mid.z))
        if(x<0||x>=48||z<0||z>=48)continue
        level=ridge[x+48*z]
      }
      lift=Math.max(lift,level+.003-p.y)
    }
    if(!Number.isFinite(lift))continue
    goal.copy(hand.point)
    const offset=seat.weight*clamp(lift,-.11,.17)
    goal.y+=offset
    worst=Math.max(worst,Math.abs(offset))
    reach(arm,fore,hand,goal)
  }
  return worst
}

export function seatLow(seat,pose){
  let low=Infinity
  const mid=pose.at.pelvis.point
  for(const batch of seat.batches){
    for(const i of batch.selected){
      sample(pose,batch,i)
      if(Math.abs(p.z-mid.z)<seat.edge&&Math.abs(p.x-mid.x)<seat.edge*1.2)low=Math.min(low,p.y)
    }
  }
  return low
}

export function seatTarget(avatar,actor,g){
  const s=g.seat
  if(!s?.weight||!avatar.soles||!Number.isFinite(s.seat?.y)||!Number.isFinite(g.y))return
  const seat=cushion(avatar)
  seat.weight=clamp(s.weight,0,1)
  seat.y=s.seat.y-g.y
  seat.high=stoolSeat(s,g.y)
  seat.tucked=s.depth<0
  seat.level=seat.high?.957:s.seat.depth>.46?.786:.805
  seat.hands=!actor.motion&&!g.attack&&!g.stagger&&!g.interaction&&!g.talking&&!g.down
  for(let i=0;i<2;i++){
    const foot=actor.feet?.legs?.[i]
    seat.feet[i]=foot?.shadow?foot.target.y-foot.profile.bottom-g.y:0
  }
  return seat
}

// Chair coordinates and floor heights are world measurements. Changing
// stature must never multiply the distance travelled into the seat.
export function settle(pose,seat,soles,reach){
  const {limbs,root}=pose,pelvis=pose.at.pelvis,w=seat.weight
  const dx=w*(pelvis.sourcePoint.x-pelvis.point.x),dz=w*(pelvis.sourcePoint.z-pelvis.point.z)
  for(const j of pose.mapped){
    j.point.x+=dx
    j.point.z+=dz
  }
  const original=root.position.y
  for(let k=0;k<2;k++){
    const low=seatLow(seat,pose)
    if(!Number.isFinite(low))return
    root.position.y=original+w*(seat.y+.002-low-original)
    soles.scan()
    for(let i=0;i<2;i++){
      const {thigh,calf,foot,toe}=limbs[i]
      const target=seat.feet[i]-root.position.y-soles.heights[i]
      if(!Number.isFinite(target))continue
      goal.copy(foot.point)
      if(!k){
        goal.x+=w*(foot.sourcePoint.x-goal.x)
        goal.z+=w*(foot.sourcePoint.z-goal.z)
      }
      goal.y+=target*(k?w*w:w)
      reach(thigh,calf,foot,goal)
      limitKnee(thigh,calf,foot,seat)
      toe.point.copy(toe.offset).applyQuaternion(foot.rotation).add(foot.point)
    }
  }
  const bottom=seatLow(seat,pose)
  if(Number.isFinite(bottom))root.position.y=original+w*(seat.y+.002-bottom-original)
  if(!seat.hands)return
  const scale=pose.height/1.74
  for(let i=0;i<2;i++){
    const {thigh,calf,arm,fore,hand}=limbs[i]
    if(seat.tucked){
      goal.copy(hand.sourcePoint)
      goal.y=seat.level+.046*scale-root.position.y
      palmDown(hand,i,seat,0)
    }else{
      const slope=clamp(Math.atan2(thigh.point.y-calf.point.y,calf.point.z-thigh.point.z),0,.87)
      const u=Math.sin(slope)
      const radius=scale*.14
      palmDown(hand,i,seat,slope)
      goal.copy(thigh.point).lerp(calf.point,(seat.high?.774:.721-.064*i)-.407*u)
      goal.z+=u*radius-.078*scale
      goal.y+=radius*Math.cos(slope)
    }
    goal.lerp(hand.point,1-w)
    reach(arm,fore,hand,goal)
  }
}
