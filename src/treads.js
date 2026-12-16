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
export function stairGait(g,prior){
  if(g.air||g.seat||g.evading||g.driving||g.swimming||g.support||g.vault)return
  const well=g.room?.stairs
  if(well){
    const [x,z]=local(well,g.p)
    if(x>=-.499&&x<=well.run+.592&&Math.abs(z)<=well.half)return gait(g,well,x,z,prior)
  }
  // A straight, single flight can border a room on either side. Use
  // height as well as the footprint so the floor above stays untouched.
  const surfaces=g.space.get(g.p)?.surfaces
  if(!surfaces)return
  for(const {flight:s} of surfaces){
    if(!s||g.y<s.y-.33||g.y>s.y+s.rise+.33)continue
    const [x,z]=local(s,g.p)
    if(x<-.499||x>s.run+.592||Math.abs(z)>s.half)continue
    if(Math.abs(g.y-s.y-clamp(x/s.run)*s.rise)<.36)return gait(g,s,x,z,prior)
  }
}
function gait(g,s,x,z,prior){
  const cos=dot(s.u,facing(g.yaw)),dir=cos>=0?1:-1
  const amount=smooth((Math.abs(cos)-.29)/.547)*smooth((x+.499)/.499)*smooth((s.run+.592-x)/.592)
  if(!amount)return
  const width=s.run/s.steps
  // A running step clears more risers. Keep that set of landing centres
  // through the flight so a momentary speed change cannot swap the feet.
  const same=prior?.s===s&&prior.dir===dir&&prior.amount>.37&&g.speed>.15
  const stride=same?prior.stride:g.speed>3.63?3:g.speed>1.76?2:1
  const t=(x/width-.5)/stride
  const travel=s.indoor==null?dir*Math.sign(z||1):dir
  return {s,x,z,amount,width,t,stride,dir,travel,angle:heading(s.u)+(dir===1?0:Math.PI)}
}
export function matchTread(g,actor,leg,gait,target){
  const {s,x,z,amount:w,width,t,stride,dir,travel,angle}=gait
  const {heel,front,bottom,bind,toe,localToe}=leg.profile
  const side=leg.offset===0?-1:1
  const stance=stride===1?.5:stride===2?.347:.233
  const land=Math.floor((t-leg.offset*2+stance)*.5)*2+leg.offset*2
  const swing=clamp((t-land-stance)/(2-2*stance))
  const start=land*stride,end=start+2*stride
  const rise=s.indoor!=null||z>0
  const along=i=>(i+.5)*width
  const height=i=>s.indoor!=null?s.y+s.rise*clamp((i+1)/s.steps):stairHeight(s,onStair(s,along(i),z),g.y,true)
  const h1=height(start),h2=height(end)
  const rest=Math.round(t*stride)
  // Centre the longer edge at the uphill riser and overhang the downhill
  // edge by a few centimetres on the two larger boots.
  const offset=(rise?1:-1)*(width*.5-(travel>0?front+.016:heel+.048))
  const moving=smooth(actor.move/.73)
  const advance=smooth((swing-.1)/.8)
  const dx=mix(along(rest),mix(along(start),along(end),advance),moving)-x+offset
  const dz=dir*side*.121
  const arc=Math.sin(Math.PI*swing)
  const delay=stride===1?.497:stride===2?.34:.31
  const plant=rise?smooth((swing+.024)/(1.024-delay)):smooth((swing-delay)/(1.024-delay))
  const lift=.149+(stride===3?.058:0)
  const ground=mix(height(rest),mix(h1,h2,plant)+Math.pow(arc,.82)*lift,moving)
  const pose=new Vector3(actor.root.position.x+dx*s.u[0]+dz*s.v[0],ground+bottom+.009,
    actor.root.position.z+dx*s.u[1]+dz*s.v[1])
  target.lerp(pose,w)
  const rotation=new Quaternion().setFromAxisAngle(up,Math.PI-angle)
  leg.tread={weight:w,rotation:rotation.multiply(bind),forward:new Vector3(dir*s.u[0],0,dir*s.u[1])}
  if(toe)toe.quaternion.slerp(localToe,w)
  if(w>.32){
    const touch=arc<.05&&actor.move>.43&&g.speed>.115
    if(touch&&!leg.onTread&&g.time-actor.feet.lastStep>Math.min(.151,stride*width*.54/g.speed)){
      actor.feet.lastStep=g.time
      g.footfall(onStair(s,x+dx,z+dz),side,s.indoor!==false?'floor':'step')
    }
    leg.onTread=touch
    leg.shadow={x:pose.x,y:ground,z:pose.z,opacity:1-arc*moving}
  }
}

