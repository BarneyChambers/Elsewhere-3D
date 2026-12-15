import {Vector3 as V,Quaternion} from 'three'
import {disabled,crawling} from './injury.js'
import {lowPosture} from './injured-motion.js'
import {clamp,hash} from './geo.js'

// A compact position-based dynamics skeleton in world metres. All four
// crowd rigs share these joints. The last point of each arm is the palm.
export const parts=['Hips','Spine','Head',
  'LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase',
  'RightUpLeg','RightLeg','RightFoot','RightToeBase',
  'LeftArm','LeftForeArm','LeftHand','LeftPalm',
  'RightArm','RightForeArm','RightHand','RightPalm']
const radius=[.19,.193,.16,.151,.124,.136,.079,.151,.124,.136,.079,
  .136,.083,.07,.055,.136,.083,.07,.055]
const mass=[.42,.37,.87,.62,.86,1,1.31,.62,.86,1,1.31,.49,1.06,1.33,1.59,.49,1.06,1.33,1.59]
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const up=new V(0,1,0)
const point=new V()
const across=new V(),along=new V(),bend=new V(),front=new V()

// Fallback for the simulation before the first render, and headless play.
// In the browser the solver normally seeds from the exact sampled pose.
export function neutral(model){
  const scale=model%4===2?.9:1
  const pose=[new V(0,.891,-.098),new V(0,1.247,-.04),new V(0,1.463,.085)]
  for(const s of [1,-1])pose.push(new V(s*.106,.802,-.098),new V(s*.135,.468,.113),
    new V(s*.159,.142,-.052),new V(s*.181,.063,.078))
  for(const s of [1,-1])pose.push(new V(s*.188,1.252,-.055),new V(s*.298,1.037,.043),
    new V(s*.334,.847,.212),new V(s*.341,.748,.297))
  return pose.map(v=>v.multiplyScalar(scale))
}

function connect(body){
  body.activeJoints=disabled.reduce((count,bit)=>count+(!(bit&body.missing)?1:0),0)
  const links=[]
  const edge=(a,b,k=1,min=0,max=0)=>{
    if((disabled[a]|disabled[b])&body.missing)return
    const d=body.joints[a].distanceTo(body.joints[b])
    links.push({a,b,k:k/(mass[a]+mass[b]),min:min||d,max:max||d})
  }
  const clearance=(a,b,d)=>edge(a,b,.83,d*body.scale,Infinity)
  // Cross braces keep the pelvis and collar from collapsing into a line.
  edge(0,1);edge(3,7);edge(0,3);edge(0,7)
  edge(1,11);edge(1,15);edge(11,15)
  edge(3,11,.76);edge(7,15,.76);edge(3,15,.66);edge(7,11,.66)
  edge(0,11,.49);edge(0,15,.49)
  edge(1,2);edge(2,11,.51);edge(2,15,.51)
  clearance(0,2,.466)
  for(const side of [0,4]){
    const hip=3+side,arm=11+side
    for(const base of [hip,arm]){
      edge(base,base+1);edge(base+1,base+2);edge(base+2,base+3)
      // Limit the elbow and knee fold, and retain the toe/hand angle.
      clearance(base,base+2,base===hip?.271:.191)
      edge(base+1,base+3,.73)
    }
    clearance(arm+1,1,.183);clearance(arm+2,0,.228);clearance(arm+3,1,.228)
    clearance(arm+2,2,.195);clearance(hip+1,1,.301)
    clearance(hip+2,1,.418);clearance(hip+2,2,.476);clearance(hip+3,2,.46)
  }
  clearance(4,8,.154);clearance(5,9,.119);clearance(13,17,.095)
  return links
}
function constrain(points,links,mask){
  // Restrict knee flexion in the moving pelvis frame. A pure chain of
  // distance links permits a knee to fold through the back of the leg.
  across.subVectors(points[3],points[7]).normalize()
  front.subVectors(points[1],points[0]).cross(across).normalize().negate()
  for(const i of [3,7]){
    if(disabled[i+1]&mask)continue
    const hip=points[i],knee=points[i+1],ankle=points[i+2]
    const back=point.subVectors(knee,hip).dot(front)
    if(back<-.214)knee.addScaledVector(front,(-.214-back)*.52)
    along.subVectors(ankle,hip)
    bend.crossVectors(along,across).normalize()
    const flex=point.subVectors(knee,hip).dot(bend)
    if(flex<-.022){
      const d=-.022-flex
      knee.addScaledVector(bend,d*.57)
      hip.addScaledVector(bend,-d*.127)
      ankle.addScaledVector(bend,-d*.303)
    }
  }
  for(let i=0;i<links.length;i++){
    const link=links[i],a=points[link.a],b=points[link.b]
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
    const d=Math.sqrt(dx*dx+dy*dy+dz*dz)
    if(d<.000001||d>=link.min&&d<=link.max)continue
    const f=link.k*(1-(d<link.min?link.min:link.max)/d)
    const u=f*mass[link.a],v=f*mass[link.b]
    a.x+=dx*u;a.y+=dy*u;a.z+=dz*u
    b.x-=dx*v;b.y-=dy*v;b.z-=dz*v
  }
}
function wall(p,r,s){
  if(p.y+r<s.y||p.y-r>s.y+s.h)return
  const ux=s.b[0]-s.a[0],uz=s.b[1]-s.a[1],x=p.x-s.a[0],z=p.z-s.a[1]
  const t=clamp((x*ux+z*uz)/(ux*ux+uz*uz||1))
  const dx=x-ux*t,dz=z-uz*t,d=dx*dx+dz*dz
  const limit=s.r+r
  if(d>limit*limit||d<.0000001)return
  const push=limit/Math.sqrt(d)-1
  p.x+=dx*push;p.z+=dz*push
}
export class Ragdoll{
  constructor(z,floor,source,car,hit){
    this.source=source
    this.origin=new V(z.p[0],floor,z.p[1])
    this.scale=z.scale
    this.rotation=new Quaternion().setFromAxisAngle(up,Math.PI-z.yaw)
    this.inverse=this.rotation.clone().invert()
    this.joints=(source?.points||neutral(z.model)).map(p=>p.clone().multiplyScalar(z.scale).applyQuaternion(this.rotation).add(this.origin))
    this.previous=this.joints.map(p=>p.clone())
    this.radii=radius.map(r=>r*z.scale)
    if(z.model%4===3)this.radii[2]=.176*z.scale
    // Outerwear extends farther forward and backward than the leg joints.
    // Give the moving shell clearance without floating above the pavement.
    this.shell=this.radii.map((r,i)=>r+(i===0||i===1||i===3||i===7?.052:.013))
    this.missing=z.missing||0
    this.links=connect(this)
    this.seed=hash(z.id)>>>0
    this.ground=new Float64Array(parts.length)
    this.walls=[];this.sample=[0,0]
    this.age=this.elapsed=this.quiet=this.rev=0
    this.carId=car?.id
    this.sleeping=false
    this.speed=hit.speed
    this.side=hit.side
    this.movingFor=1.19+Math.min(1.14,this.speed*.104)
    if(hit.wave){
      // Radial impacts move the torso first and tumble each rig about a
      // different axis. No moving car shell participates in this impulse.
      const [x,z]=hit.wave,spin=hit.side*(.66+(this.seed%43)/43)
      this.velocity=this.joints.map((p,i)=>{
        const rise=clamp((p.y-floor-.09)/1.38),k=hit.speed*(.39+rise*.73)
        const curl=spin*(rise-.28)*1.5
        return new V(x*k+z*curl,1.11+hit.speed*.39+Math.sin(i*4.16)*.62,z*k-x*curl)
      })
      return
    }
    // The lower body receives the first impulse. Arms, head and shoulders
    // lag and rotate over the contact rather than translating as one mesh.
    const direction=(hit.front?car.front:car.side).clone().multiplyScalar(hit.sign)
    const spin=(this.seed%503)/503
    const lateral=hit.side*(.094+.349*hit.lateral+.056*spin)*hit.speed
    const lift=Math.min(4.19,.302*hit.speed+.458)*(hit.front?1:.57)
    this.velocity=this.joints.map((p,i)=>{
      const h=clamp((p.y-floor-.26)/1.28)
      const v=direction.clone().multiplyScalar(hit.speed*(1.039-.681*h))
      v.y+=lift*(1.08-.245*h)
      if(hit.front)v.addScaledVector(car.side,lateral*(.69+.48*h))
      else v.addScaledVector(car.front,car.v*.355)
      const s=i===3||i===4||i===5||i===6||i>=11&&i<=14?1:-1
      if(i>=3)v.addScaledVector(direction,s*(.28+.54*spin))
      return v
    })
    // An animated leg can already reach past the bumper at first contact.
    // Resolve that overlap before integrating, so it adds no launch energy.
    for(let k=0;k<5;k++){
      constrain(this.joints,this.links)
      for(let i=0;i<this.joints.length;i++){
        const p=this.joints[i],r=this.radii[i]
        p.y=Math.max(floor+r,p.y)
        car.project(p,this.shell[i],hit.t)
      }
    }
  }
  wake(car){
    if(!car.speed)return false
    if(!this.joints.some((p,i)=>!(disabled[i]&this.missing)&&car.project(p,this.radii[i],1,false)))return false
    this.sleeping=false;this.quiet=0;this.age=0
    return true
  }
  environment(g,z,car){
    const walls=this.walls
    walls.length=0
    g.space.each(z.p,1.94,s=>{
      if(car&&s.entity===car.id)return
      const d=1.94+s.r
      if(z.p[0]+d<Math.min(s.a[0],s.b[0])||z.p[0]-d>Math.max(s.a[0],s.b[0])||
         z.p[1]+d<Math.min(s.a[1],s.b[1])||z.p[1]-d>Math.max(s.a[1],s.b[1]))return
      walls.push(s)
    })
  }
  floor(space,p){
    this.sample[0]=p.x;this.sample[1]=p.z
    if(!space.get(this.sample))return this.origin.y
    return this.indoor?space.ground(this.sample,this.origin.y):space.height(this.sample)
  }
  step(g,z,car,dt,reduced){
    if((z.missing||0)!==this.missing){
      this.missing=z.missing||0
      this.links=connect(this)
    }
    this.environment(g,z,car)
    const steps=Math.min(6,Math.ceil(dt/(reduced?.034:1/82)))
    const h=dt/steps
    let resting=false,contact=false
    for(let j=0;j<steps;j++){
      this.age+=h
      const state=this.integrate(g.space,car,h,(j+1)/steps,reduced?3:5)
      resting=state.resting;contact=state.contact
    }
    this.rev++
    const hips=this.joints[0]
    z.p[0]=hips.x;z.p[1]=hips.z
    this.origin.set(hips.x,this.floor(g.space,hips),hips.z)
    if(this.indoor)z.floorY=this.origin.y
    const blocked=contact&&(car.speed>.13||z.hp>0&&hips.y-this.origin.y>.483)
    this.quiet=resting&&!blocked?this.quiet+dt:0
    if(z.hp<=0){
      this.gettingUp=null
      this.sleeping=this.quiet>.22||this.age>4.2&&resting&&!blocked
      z.fall=this.sleeping||z.dropped?1:clamp(this.age/2.08,0,.99)
      if(this.sleeping)for(const v of this.velocity)v.set(0,0,0)
    }else if(this.gettingUp){
      this.recovered=this.age-this.gettingUp.at>.991
    }else if(this.age>this.movingFor&&!blocked&&hips.y-this.origin.y<.59){
      // A prone actor fits closer to a parked tyre than a standing capsule.
      // Ease out to a clear foothold, never stand up inside the door panel.
      const foot=g.space.move(z.p,[0,0],this.origin.y,.372,1.58)
      if(g.space.solid(foot,this.origin.y,.313,1.58)||g.space.water(foot)||
        Math.abs(g.space.ground(foot,this.origin.y)-this.origin.y)>.319)return
      const base=new V(foot[0],g.space.ground(foot,this.origin.y),foot[1])
      let pose=g.horde.contacts.palette?.capture(z,true).points||neutral(z.model)
      if(crawling(z))pose=lowPosture(pose,0,.28)
      const target=pose.map(p=>p.clone().multiplyScalar(z.scale).applyQuaternion(this.rotation).add(base))
      const forward=new V(0,0,1).applyQuaternion(this.rotation)
      this.gettingUp={at:this.age,target,forward,start:this.joints.map(p=>p.clone())}
    }
  }
  integrate(space,car,dt,fraction,iterations){
    const {joints,velocity,previous,ground,radii,walls,gettingUp}=this
    const drag=Math.exp(-dt*.384)
    let predicted=0
    for(let i=0;i<joints.length;i++){
      const p=joints[i],v=velocity[i]
      if(disabled[i]&this.missing){
        // Detached chains have no mass, friction or collision response.
        // Leave the hip and shoulder anchors for skinning the remaining torso.
        const root=i===2?1:i<7?3:i<11?7:i<15?11:15
        p.copy(joints[root]);v.set(0,0,0)
        continue
      }
      previous[i].copy(p)
      v.y-=9.81*dt
      if(gettingUp)v.multiplyScalar(Math.exp(-dt*19.2))
      v.multiplyScalar(drag)
      predicted+=v.lengthSq()/mass[i]
      p.addScaledVector(v,dt)
      if(gettingUp){
        // Brace on the palms and bring the feet beneath the pelvis before
        // raising the shoulders. Keep the same limb and ground constraints.
        const age=this.age-gettingUp.at
        const leg=i>=3&&i<11,foot=leg&&(i-3)%4>1,hand=i>=11&&(i-11)%4>1
        const delay=i===0?.184:foot?.014:leg?.118:hand?.163:0
        const rise=smooth((age-delay)/((foot?.604:.821)-delay))
        const brace=Math.sin(Math.PI*rise)
        point.lerpVectors(gettingUp.start[i],gettingUp.target[i],rise)
        point.addScaledVector(gettingUp.forward,brace*(hand?.357:leg?-.059:i===0?-.104:.201))
        if(hand)point.y-=brace*.352
        if(foot)point.y-=brace*.105
        p.lerp(point,1-Math.exp(-dt*12.6))
      }
      ground[i]=this.floor(space,p)+radii[i]
    }
    let contact=false
    for(let k=0;k<iterations;k++){
      constrain(joints,this.links,this.missing)
      for(let i=0;i<joints.length;i++){
        if(disabled[i]&this.missing)continue
        const p=joints[i]
        if(k===iterations-1)ground[i]=this.floor(space,p)+radii[i]
        p.y=Math.max(ground[i],p.y)
        for(let j=0;j<walls.length;j++)wall(p,radii[i],walls[j])
        if(car&&car.project(p,this.shell[i],fraction))contact=true
      }
    }
    if(contact&&this.gettingUp&&car.speed>.346)this.gettingUp=null
    let energy=0,feet=0,kinetic=0
    for(let i=0;i<joints.length;i++){
      if(disabled[i]&this.missing)continue
      const p=joints[i],v=velocity[i],before=v.y
      v.subVectors(p,previous[i]).multiplyScalar(1/dt)
      if(p.y-ground[i]<.004||contact&&car.speed<=.13&&car.project(p,this.shell[i]+.006,fraction,false)){
        const friction=Math.exp(-dt*14.3)
        v.x*=friction;v.z*=friction
        v.y=before< -2.34?-before*.138:Math.max(0,v.y)
        feet++
      }
      if(contact&&this.age>.24&&car){
        point.copy(p).sub(car.origin)
        if(Math.abs(point.dot(car.side))<car.width+.26)v.addScaledVector(car.side,this.side*dt*(this.age<1.46?5.17:2.1))
      }
      if(v.lengthSq()>22**2)v.setLength(22)
      energy+=v.lengthSq()
      kinetic+=v.lengthSq()/mass[i]
    }
    // Positional corrections can be large when a folded knee changes
    // reference plane. They cannot inject energy into a free tumble.
    // Keep the impulse from moving vehicles and assisted recovery intact.
    if(!gettingUp&&!(contact&&car.speed>.13)&&kinetic>.0001){
      const damping=Math.exp(-dt*.93*Math.min(7,feet))
      const ratio=Math.min(1,predicted/kinetic)*damping
      if(ratio<1){
        const k=Math.sqrt(ratio)
        for(const v of velocity)v.multiplyScalar(k)
        energy*=ratio
      }
    }
    // A torso with no legs cannot put five points of contact on the floor.
    // Only count joints that still carry weight.
    return {resting:feet>=Math.ceil(this.activeJoints/4)&&energy/this.activeJoints<.117,contact}
  }
}
