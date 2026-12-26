import {Matrix4,Quaternion,Vector3 as V} from 'three'
import {clamp,TAU} from './geo.js'
import {gait,gaitSlot,strideFrames} from './infected-motion.js'
import {stairGait,treadGoal} from './treads.js'

// One existing live row per visible climber, shared by every render pass.
// A body in flight takes precedence. Six 24-bone rows cost 9 KiB.
// Running attacks have a separate allowance so they cannot displace
// an actor already bearing weight on a stair.
const limit=6
const up=new V(0,1,0),zero=new V()
const root=new Quaternion(),inverse=new Quaternion(),q=new Quaternion(),swing=new Quaternion()
const hip=new V(),knee=new V(),ankle=new V(),goal=new V(),bend=new V()
const axis=new V(),pole=new V(),from=new V(),to=new V(),delta=new V()
const source=new Matrix4(),matrix=new Matrix4()

function boot(geometry,rig,first){
  const {position:p,rigJoints:j}=geometry.attributes
  const foot=rig.lookup[first+2],bind=rig.joints[foot].bind
  const tread=[]
  let heel=0,front=0,bottom=0
  for(let i=0;i<p.count;i++){
    if(j.getX(i)!==foot||p.getY(i)>.053)continue
    if(p.getY(i)<.016)tread.push(p.getX(i)-bind.x,p.getY(i)-bind.y,p.getZ(i)-bind.z)
    heel=Math.max(heel,bind.z-p.getZ(i))
    front=Math.max(front,p.getZ(i)-bind.z)
    bottom=Math.max(bottom,bind.y-p.getY(i))
  }
  return {heel,front,bottom,tread:new Float32Array(tread)}
}
function leg(offset){
  return {offset,profile:{bind:new Quaternion()},stride:{rotation:new Quaternion(),forward:new V()},
    position:new V(),orientation:new Quaternion()}
}
function anchor(frame,rig,j,out){
  return out.copy(rig.joints[j].bind).applyMatrix4(source.fromArray(frame,j*16))
}
function rotate(frame,j,start,end,rotation){
  delta.copy(start).applyQuaternion(rotation).negate().add(end)
  matrix.makeRotationFromQuaternion(rotation).setPosition(delta)
  source.fromArray(frame,j*16).premultiply(matrix).toArray(frame,j*16)
}

// Keep the measured lengths of both animated segments. If the rear
// boot is beyond reach, lift it towards the knee instead of stretching.
function solve(slot,leg,rig,index,body,step,scale){
  const {frame,weight}=slot
  const a=rig.lookup[index],b=rig.lookup[index+1],c=rig.lookup[index+2],d=rig.lookup[index+3]
  anchor(frame,rig,a,hip);anchor(frame,rig,b,knee);anchor(frame,rig,c,ankle)
  if(step){
    const target=leg.position.copy(ankle).applyQuaternion(root).multiplyScalar(scale)
    target.y+=body.y
    treadGoal(body,leg,step,target,zero,body.y+hip.y*scale)
    target.y-=body.y
    target.multiplyScalar(1/scale).applyQuaternion(inverse)
    leg.orientation.multiplyQuaternions(inverse,leg.stride.rotation)
  }
  const u=hip.distanceTo(knee),v=knee.distanceTo(ankle)
  const mix=weight*weight*(3-2*weight)
  goal.lerpVectors(ankle,leg.position,mix)
  axis.subVectors(goal,hip)
  const reach=u+v-.001
  const below=Math.sqrt(Math.max(.001,reach*reach-axis.x*axis.x-axis.z*axis.z))
  if(axis.y< -below)axis.y=-below
  const length=clamp(axis.length(),Math.abs(u-v)+.002,reach)
  axis.normalize();goal.copy(hip).addScaledVector(axis,length)
  const along=(u*u-v*v+length*length)/(2*length)
  pole.subVectors(knee,hip).addScaledVector(axis,-pole.dot(axis)).normalize()
  to.copy(leg.stride.forward).applyQuaternion(inverse)
  to.x+=index===3?.14:-.14
  to.addScaledVector(axis,-to.dot(axis)).normalize()
  pole.lerp(to,mix*.89).normalize()
  bend.copy(hip).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,u*u-along*along)))
  swing.setFromUnitVectors(from.subVectors(knee,hip).normalize(),to.subVectors(bend,hip).normalize())
  rotate(frame,a,hip,hip,swing)
  swing.setFromUnitVectors(from.subVectors(ankle,knee).normalize(),to.subVectors(goal,bend).normalize())
  rotate(frame,b,knee,bend,swing)
  // The original toe roll returns as the weight leaves the staircase.
  for(let i=0;i<2;i++){
    const j=i?d:c
    anchor(frame,rig,j,from)
    q.setFromRotationMatrix(source).normalize().invert()
    swing.identity().slerp(q.premultiply(leg.orientation),mix)
    to.subVectors(rig.joints[j].bind,rig.joints[c].bind).applyQuaternion(leg.orientation)
    to.lerpVectors(delta.subVectors(from,ankle),to,mix).add(goal)
    rotate(frame,j,from,to,swing)
  }
}

function release(slot){
  slot.track.steps=null
  slot.track=slot.gait=null
}

function channels(live,swipe){
  return Array.from({length:limit},()=>({frame:new Float32Array(live.stride),swipe,
    rev:0,legs:[leg(0),leg(.5)]}))
}

// Sample just the two boot transforms at the travelled stride phase.
// The planted arm and chest keep the exact contact pose. Reach down
// from those hips to the sampled boots with the same two-bone solver
// used on stairs. No extra clip bank or shader branch is needed.
function runningStep(live,slot,z,model,phase,boots){
  const rig=live.rigs[model],data=live.texture.image.data
  const key=((phase/TAU)%1+1)%1*strideFrames
  const offset=(model*live.rows+slot.start+Math.floor(key))*live.stride
  const t=key%1
  root.identity();inverse.identity()
  for(let i=0;i<2;i++){
    const index=3+i*4,j=rig.lookup[index+2],leg=slot.legs[i]
    const a=offset+j*16,b=a+live.stride
    for(let k=0;k<16;k++)matrix.elements[k]=data[a+k]+(data[b+k]-data[a+k])*t
    leg.position.copy(rig.joints[j].bind).applyMatrix4(matrix)
    leg.orientation.setFromRotationMatrix(matrix).normalize()
    // Straightening a loaded boot also straightens the baked toe roll.
    // Lift only when the actual sole would otherwise cut into the road.
    const axes=matrix.makeRotationFromQuaternion(leg.orientation).elements
    const sole=boots[i].tread
    let min=0
    for(let k=0;k<sole.length;k+=3)min=Math.min(min,
      sole[k]*axes[1]+sole[k+1]*axes[5]+sole[k+2]*axes[9])
    leg.position.y=Math.max(leg.position.y,.003-min)
    leg.stride.forward.set(0,0,1)
    solve(slot,leg,rig,index,null,null,z.scale)
  }
}

export class InfectedSteps{
  constructor(live,bands){
    this.live=live
    this.profiles=live.rigs.map((rig,i)=>[3,7].map(j=>boot(bands[i*3].geometry,rig,j)))
    this.slots=channels(live,false)
    this.running=channels(live,true)
    this.owners=[...this.slots,...this.running]
    this.body={p:[0,0]}
  }
  write(g,z,track,model,y,visible,fresh){
    let slot=track.steps
    if(!visible||track.lod===2||z.ragdoll)return -1
    const intact=!track.lod&&z.hp>0&&!z.missing&&!z.support&&!z.vault&&!z.descent&&!z.ingress
    const eligible=intact&&z.floorY!==undefined&&!z.metro
    const moving=intact&&z.attack>0&&z.stagger<=.02&&
      (z.swingSpeed||z.speed>.44&&track.foot?.speed>.44)
    if(!slot&&!eligible&&!moving)return -1
    const live=this.live,now=g.time
    if(slot&&slot.time===now){
      slot.seen=true
      return live.writeFrozen(slot.frame,slot.rev)
    }
    const body=this.body,s=track.foot
    body.p[0]=z.p[0]+(s?.ox||0);body.p[1]=z.p[1]+(s?.oz||0)
    body.y=y+(s?.oy||0);body.yaw=z.yaw+(s?.angle||0)
    body.speed=z.speed;body.time=now;body.space=g.space
    body.room=eligible&&g.space.room(z.p,y)
    const stairs=body.room?.stairs&&stairGait(body,slot?.gait)
    if(slot?.swipe&&(!moving||stairs)){release(slot);slot=null}
    if(moving&&!stairs&&(!slot||slot.swipe)){
      if(!slot){
        slot=this.running.find(a=>!a.track)
        if(!slot)return -1
        slot.track=track;track.steps=slot
        const clip=gait(z.swingSpeed||z.speed,track.gait)||1
        slot.start=gaitSlot(track.style,clip)*(strideFrames+1)
      }
      slot.weight=clamp(z.attack/.26)*clamp((1-z.attack)/.13)
      slot.time=now;slot.seen=true
      live.freeze(z,slot.frame)
      runningStep(live,slot,z,model,z.blendPose?.stride??z.phase,this.profiles[model])
      return live.writeFrozen(slot.frame,++slot.rev)
    }
    if(!slot){
      if(!stairs)return -1
      slot=this.slots.find(a=>!a.track)
      if(!slot)return -1
      slot.track=track;track.steps=slot
      slot.time=now;slot.weight=fresh?stairs.amount:0
      for(let i=0;i<2;i++){
        const leg=slot.legs[i],profile=leg.profile,shoe=this.profiles[model][i]
        profile.heel=shoe.heel*z.scale
        profile.front=shoe.front*z.scale
        profile.bottom=shoe.bottom*z.scale
        leg.laneAt=undefined
      }
    }
    // Existing owners keep their slot through the exit. Sudden ranking
    // changes ease back to the same baked phase before the next admission.
    const amount=stairs?.amount||0,dt=clamp(now-slot.time,0,.16)
    slot.weight+=clamp(amount-slot.weight,-dt*8,dt*8)
    if(!amount&&!slot.weight){release(slot);return -1}
    slot.time=now;slot.seen=true;slot.gait=stairs
    live.freeze(z,slot.frame)
    if(stairs)stairs.amount=1
    root.setFromAxisAngle(up,Math.PI-body.yaw)
    inverse.copy(root).invert()
    for(let i=0;i<2;i++)solve(slot,slot.legs[i],live.rigs[model],3+i*4,body,stairs,z.scale)
    if(stairs)stairs.amount=amount
    return live.writeFrozen(slot.frame,++slot.rev)
  }
  finish(){
    this.body.room=this.body.space=null
    for(const slot of this.owners)if(slot.track){
      if(!slot.seen)release(slot)
      slot.seen=false
    }
  }
}
