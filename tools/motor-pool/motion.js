import * as T from 'three'
import {joint} from '../../src/coach/mesh.js'
import {footPoint} from '../../src/cycles/rig.js'

// One transform per mechanical part, shared by its paint, glass and trim.
// The front wheel rolls inside the steering fork, so two clips can be
// played independently or together without fighting over a quaternion.
export function mountPart(parts,root,mesh,part){
  const {name,kind,pivot,rotation}=part
  let node=parts.get(name)
  if(!node){
    node=new T.Group()
    node.name=name
    node.position.copy(pivot)
    node.quaternion.copy(rotation)
    node.userData.joint=kind
    parts.set(name,node)
    root.add(node)
  }
  node.add(mesh)
}

const spin=new T.Vector3(0,0,1),vertical=new T.Vector3(0,1,0)
const turn=(axis,angle)=>new T.Quaternion().setFromAxisAngle(axis,angle)
const tau=2*Math.PI

// Some utility bikes have a significantly smaller front wheel. Choose the
// shortest close integer ratio for a seamless loop on both tyres.
function revolutions(p){
  let front=1,rear=1,best=Infinity
  for(let n=2;n<=16;n++){
    const f=Math.round(n*p.rr/p.fr),error=Math.abs(f*p.fr/(n*p.rr)-1)
    if(error<best){front=f;rear=n;best=error}
    if(best<.009)break
  }
  return {front,rear}
}

export function bikeClips(root,parts,p,state){
  const fork=parts.get('Fork'),wheel=parts.get('Front wheel')
  const axis=new T.Vector3(p.motion[0],p.motion[1],0)
  wheel.position.sub(fork.position)
  wheel.quaternion.premultiply(fork.quaternion.clone().invert())
  fork.add(wheel)
  const {front,rear}=revolutions(p),cranks=Math.round(rear/2)
  const duration=p.pedal?cranks*.8:rear*.186
  const ride=[],steer=[]
  const track=(node,path,n,seconds,at)=>{
    const times=[],values=[]
    for(let i=0;i<=n;i++){
      times.push(i*seconds/n)
      values.push(...at(i/n))
    }
    const Type=path==='quaternion'?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack
    return new Type(node.uuid+'.'+path,times,values)
  }
  for(const node of parts.values()){
    const kind=node.userData.joint
    if(kind===joint.fork||kind===joint.tiller){
      const axle=kind===joint.fork?axis:vertical
      steer.push(track(node,'quaternion',40,3,t=>turn(axle,-.392*Math.sin(tau*t)).toArray()))
    }
    if([joint.front,joint.rear,joint.sidecar,joint.crank].includes(kind)){
      const turns=kind===joint.front?front:kind===joint.crank?cranks:rear
      const start=node.quaternion.clone()
      ride.push(track(node,'quaternion',turns*8,duration,t=>start.clone().multiply(turn(spin,-turns*t*tau)).toArray()))
    }
    if(kind===joint.pedal){
      const side=Math.sign(node.position.z)
      ride.push(track(node,'position',cranks*48,duration,t=>footPoint(p,side,state[23]+cranks*t*tau)))
    }
    if(kind===joint.stand){
      // Stow the stand alongside its pivot while riding.
      ride.push(track(node,'quaternion',1,duration,()=>turn(spin,-1.08).toArray()))
    }
  }
  Object.assign(root.userData,{gearCount:p.gears,frontRadius:p.fr,rearRadius:p.rr,steerAxis:axis.toArray(),
    distancePerLoop:rear*tau*p.rr,...p.pedal?{crankLength:p.crankLength}:{}})
  return [new T.AnimationClip('Ride',duration,ride),new T.AnimationClip('Steer',3,steer)]
}
