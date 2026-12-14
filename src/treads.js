import {Vector3,Quaternion} from 'three'
import {local,onStair,stairHeight} from './stairs.js'
import {clamp,dot,facing,heading,mix} from './geo.js'

const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const up=new Vector3(0,1,0)
export function soleProfile(leg,mesh){
  const {skeleton:sk,geometry:{attributes:{position:p}}}=mesh
  const inv=bone=>sk.boneInverses[sk.bones.indexOf(bone)]
  const axis=inv(leg.boot).clone().invert()
  const ankle=new Vector3().setFromMatrixPosition(axis)
  const toe=leg.boot.children.find(c=>c.name.includes('Toe'))
  const localToe=toe?new Quaternion().setFromRotationMatrix(inv(leg.boot).clone().multiply(inv(toe).clone().invert())):null
  let heel=0,front=0,bottom=0
  for(let i=0;i<p.count;i++){
    if(p.getY(i)>.116||p.getX(i)*ankle.x<0)continue
    heel=Math.max(heel,ankle.z-p.getZ(i));front=Math.max(front,p.getZ(i)-ankle.z)
    bottom=Math.max(bottom,ankle.y-p.getY(i))
  }
  return {heel,front,bottom,bind:new Quaternion().setFromRotationMatrix(axis),toe,localToe}
}
// Phase lock the prefab walk to alternate step centres. Give the lead boot
// a head start on the vertical rise and delay its drop when descending.
export function stairGait(g){
  const s=g.room?.stairs
  if(!s||g.air||g.seat||g.evading)return
  const [x,z]=local(s,g.p)
  if(x<-.499||x>s.run+.592||Math.abs(z)>s.half)return
  const cos=dot(s.u,facing(g.yaw)),dir=cos>=0?1:-1
  const amount=smooth((Math.abs(cos)-.29)/.547)*smooth((x+.499)/.499)*smooth((s.run+.592-x)/.592)
  if(!amount)return
  const width=s.run/s.steps
  const t=x/width-.5
  const travel=dir*Math.sign(z||1)
  return {s,x,z,amount,width,t,dir,travel,angle:heading(s.u)+(dir===1?0:Math.PI)}
}
export function matchTread(g,actor,leg,gait,target){
  const {s,x,z,amount:w,width,t,dir,travel,angle}=gait
  const {heel,front,bottom,bind,toe,localToe}=leg.profile
  const side=leg.offset===0?-1:1
  const start=Math.floor((t-leg.offset*2+.5)/2)*2+leg.offset*2
  const swing=clamp(t-start-.5)
  const rise=z>0
  const along=i=>(i+.5)*width
  const height=i=>stairHeight(s,onStair(s,along(i),z),g.y,true)
  const h1=height(start),h2=height(start+2)
  const rest=Math.round(t)
  // Centre the longer edge at the uphill riser and overhang the downhill
  // edge by a few centimetres on the two larger boots.
  const offset=(rise?1:-1)*(width*.5-(travel>0?front+.016:heel+.048))
  const moving=smooth(actor.move/.73)
  const advance=smooth((swing-.1)/.8)
  const dx=mix(along(rest),mix(along(start),along(start+2),advance),moving)-x+offset
  const dz=dir*side*.121
  const arc=Math.sin(Math.PI*swing)
  const plant=smooth((swing-(rise?-.024:.497))/.527)
  const ground=mix(height(rest),mix(h1,h2,plant)+Math.pow(arc,.82)*.149,moving)
  const pose=new Vector3(actor.root.position.x+dx*s.u[0]+dz*s.v[0],ground+bottom+.009,
    actor.root.position.z+dx*s.u[1]+dz*s.v[1])
  target.lerp(pose,w)
  const rotation=new Quaternion().setFromAxisAngle(up,Math.PI-angle)
  leg.tread={weight:w,rotation:rotation.multiply(bind),forward:new Vector3(dir*s.u[0],0,dir*s.u[1])}
  if(toe)toe.quaternion.slerp(localToe,w)
  if(w>.32){
    const touch=arc<.05&&actor.move>.43&&g.speed>.115
    if(touch&&!leg.onTread&&g.time-actor.feet.lastStep>.151){
      actor.feet.lastStep=g.time
      g.footfall(onStair(s,x+dx,z+dz),side)
    }
    leg.onTread=touch
    leg.shadow={x:pose.x,y:ground,z:pose.z,opacity:1-arc*moving}
  }
}

