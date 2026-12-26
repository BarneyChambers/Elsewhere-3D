import {Vector3 as V,Quaternion} from 'three'
import {disabled,crawling} from './injury.js'
import {lowPosture} from './injured-motion.js'
import {fitContacts,fittedSupport,groundGrade,packContact} from './ragdoll-support.js'
import {clamp,hash} from './geo.js'
import {barrier,closingPanel,kerbFloor,nearbyKerbs,propertyFlight,recoveryStep,rollPanel,treadFloor} from './ragdoll-surfaces.js'
import {inWell,stairHeight} from './stairs.js'

// A compact position-based dynamics skeleton in world metres. All four
// crowd rigs share these joints. The last point of each arm is the palm.
export const parts=['Hips','Spine','Head',
  'LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase',
  'RightUpLeg','RightLeg','RightFoot','RightToeBase',
  'LeftArm','LeftForeArm','LeftHand','LeftPalm',
  'RightArm','RightForeArm','RightHand','RightPalm']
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

function connect(body,pose){
  body.activeJoints=disabled.reduce((count,bit)=>count+(!(bit&body.missing)?1:0),0)
  const links=[]
  const edge=(a,b,k=1,min=0,max=0)=>{
    if((disabled[a]|disabled[b])&body.missing)return
    const d=pose[a].distanceTo(pose[b])*body.scale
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
function constrain(points,links,mask,flexStep=Infinity){
  // Restrict knee flexion in the moving pelvis frame. A pure chain of
  // distance links permits a knee to fold through the back of the leg.
  across.subVectors(points[3],points[7]).normalize()
  front.subVectors(points[1],points[0]).cross(across).normalize().negate()
  for(const i of [3,7]){
    if(disabled[i+1]&mask)continue
    const hip=points[i],knee=points[i+1],ankle=points[i+2]
    const back=point.subVectors(knee,hip).dot(front)
    if(back<-.214)knee.addScaledVector(front,Math.min(flexStep,-.214-back)*.52)
    along.subVectors(ankle,hip)
    // A folded leg can point almost along the belt. The knee plane
    // loses its direction there and can flip between two solver passes.
    // Fade the pole near that line and limit how far it can steer each
    // substep without relaxing the measured bone lengths.
    bend.crossVectors(along,across)
    bend.multiplyScalar(1/Math.sqrt(Math.max(bend.lengthSq(),along.lengthSq()*.29,.000001)))
    const flex=point.subVectors(knee,hip).dot(bend)
    if(flex<-.022){
      const d=Math.min(flexStep,-.022-flex)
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
// Spend the extra passes only on a contact that visibly stretches a link.
function stretched(points,links){
  for(let i=0;i<links.length;i++){
    const {a,b,min,max}=links[i]
    if(min!==max)continue
    const d=points[a].distanceToSquared(points[b])
    if(d>(max+.048)**2||d<(min-.048)**2)return true
  }
  return false
}
export function attachRagdoll(z,body){
  // Ownership is local. Saves explicitly project just the motion record.
  Object.defineProperty(z,'ragdoll',{value:body,writable:true,configurable:true})
}
export class Ragdoll{
  constructor(z,floor,source,car,hit){
    this.source=source
    const resume=hit.resume
    this.stance=resume?.stance||source?.points
    const pose=this.stance||neutral(z.model)
    this.origin=new V(z.p[0],floor,z.p[1])
    this.scale=z.scale
    this.rotation=new Quaternion().setFromAxisAngle(up,Math.PI-z.yaw)
    this.inverse=this.rotation.clone().invert()
    this.joints=resume?.joints||pose.map(p=>p.clone().multiplyScalar(z.scale).applyQuaternion(this.rotation).add(this.origin))
    this.previous=this.joints.map(p=>p.clone())
    fitContacts(this,z)
    this.missing=z.missing||0
    this.links=connect(this,pose)
    this.seed=hash(z.id)>>>0
    this.ground=new Float64Array(parts.length)
    this.walls=[];this.sample=[0,0]
    this.age=this.elapsed=this.quiet=this.rev=0
    this.carId=car?.id
    this.sleeping=false
    this.speed=hit.speed
    this.side=hit.side
    this.movingFor=1.19+Math.min(1.14,this.speed*.104)
    if(resume){
      this.velocity=resume.velocity||parts.map(()=>new V())
      return
    }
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
    // On a corner the panel normal turns continuously towards the side.
    // A grazing contact can drag a limb but cannot launch the whole body
    // along the road at a fixed fraction of motorway speed.
    const panel=car.approach&&hit.t<=car.cut?car.approach:car
    const direction=panel.front.clone().multiplyScalar(hit.nx).addScaledVector(panel.side,hit.nz)
    const square=hit.nx*hit.nx
    const spin=(this.seed%503)/503
    const lateral=hit.side*(.094+.349*hit.lateral+.056*spin)*hit.speed
    const lift=Math.min(4.19,.302*hit.speed+.458)*(.57+.43*square)
    const drag=clamp(panel.v*.355,-.66*hit.speed,.66*hit.speed)
    this.velocity=this.joints.map((p,i)=>{
      const h=clamp((p.y-floor-.26)/1.28)
      const v=direction.clone().multiplyScalar(hit.speed*(1.039-.681*h))
      v.y+=lift*(1.08-.245*h)
      v.addScaledVector(panel.side,lateral*(.69+.48*h)*square)
      v.addScaledVector(panel.front,drag*(1-square))
      const s=i===3||i===4||i===5||i===6||i>=11&&i<=14?1:-1
      if(i>=3)v.addScaledVector(direction,s*(.28+.54*spin))
      return v
    })
    // An animated leg can already reach past the bumper at first contact.
    // Resolve that overlap before integrating, so it adds no launch energy.
    for(let k=0;k<5;k++){
      constrain(this.joints,this.links,this.missing)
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
    this.release()
    return true
  }
  release(){
    this.sleeping=false;this.quiet=0;this.age=0
    this.movingFor=1.19+Math.min(1.14,this.speed*.104)
  }
  environment(g,z,car,dt){
    const walls=this.walls
    walls.length=0
    const reach=1.94+Math.max(0,dt-.034)*22
    const s=this.indoor&&g.space.room(z.p,this.origin.y)?.stairs
    this.stairs=s&&inWell(s,z.p,reach)?s:this.indoor&&propertyFlight(g.space,z.p,this.origin.y)
    this.tops=false
    groundGrade(this,g.space,z.p)
    nearbyKerbs(this,g.space,z.p,reach)
    g.space.each(z.p,reach,s=>{
      if(car&&s.entity===car.id)return
      const d=reach+s.r
      if(z.p[0]+d<Math.min(s.a[0],s.b[0])||z.p[0]-d>Math.max(s.a[0],s.b[0])||
         z.p[1]+d<Math.min(s.a[1],s.b[1])||z.p[1]-d>Math.max(s.a[1],s.b[1]))return
      if(s.shape)this.tops=true
      walls.push(s)
    })
    if(!this.tops&&g.space.tops?.size)this.tops=g.space.topAt(z.p,this.joints[0].y+.05,0)>-Infinity
  }
  floor(space,p,r=0,before=p){
    this.sample[0]=p.x;this.sample[1]=p.z
    if(!space.get(this.sample))return this.origin.y
    if(this.stairs&&inWell(this.stairs,this.sample,r?r+.019:0)){
      // Joints rest on the drawn treads, the actor origin follows the
      // flight. An overhead return cannot lift a hand out of the lower bay.
      const y=stairHeight(this.stairs,this.sample,this.origin.y,!!r)
      if(y>this.origin.y+1.06&&y>p.y)return this.origin.y
      return r?treadFloor(this.stairs,this.sample,p,before,r,y,this.origin.y):y
    }
    const y=this.indoor?space.ground(this.sample,this.origin.y):space.height(this.sample)
    if(this.tops&&p.y-r<y+1.5){
      const top=space.topAt(this.sample,Math.max(p.y,before.y)+.05,r?0:this.radii[0])
      if(top>y&&top-y<=1.36){
        if(!r)this.raised=true
        return top
      }
    }
    return r&&this.kerbs?.length&&p.y-r<y+.28?kerbFloor(this.kerbs,p,r,y):y
  }
  supportAt(space,i,dt){
    const p=this.joints[i],before=this.previous[i],r=this.support[i]
    const y=this.floor(space,p,r,before)+r
    if(i>1||!this.pack||y<=before.y+dt*3.85)return y
    // Compress the harness when a turning case catches a step. Keep
    // the torso itself clear even on a fast climb over the edge.
    return Math.max(before.y+dt*3.85,this.floor(space,p,this.radii[i],before)+this.radii[i])
  }
  step(g,z,car,dt,reduced,impact=0){
    if(z.hp<=0)this.gettingUp=null
    if((z.missing||0)!==this.missing){
      this.missing=z.missing||0
      // Losing a limb during a tumble must not fix a stretched pose as
      // the new rest length of the remaining joints.
      this.links=connect(this,this.stance||neutral(z.model))
    }
    this.environment(g,z,car,dt)
    if(!this.age&&!this.rev&&this.walls.length){
      // A captured stride may already straddle a rail. Start all limbs on
      // the actor's side before any correction can become launch energy.
      for(let i=0;i<this.joints.length;i++){
        if(disabled[i]&this.missing)continue
        const p=this.joints[i]
        point.set(this.origin.x,p.y,this.origin.z)
        for(const wall of this.walls)barrier(p,point,this.radii[i],wall)
      }
    }
    const rapid=this.speed>8&&this.age<1.36
    const rate=this.walls.length?(reduced?82:120):reduced?(rapid?60:30):82
    const steps=Math.min(8,Math.ceil(dt*rate))
    const h=dt/steps
    const iterations=reduced&&!this.walls.length?3:5
    this.slideOff=0
    if(z.hp>0&&car&&car.speed<=.13&&!this.gettingUp&&this.age>this.movingFor&&this.joints[0].y-this.origin.y>.483){
      const side=point.subVectors(this.joints[0],car.origin).dot(car.side)
      this.slideOff=Math.abs(side)>.12?Math.sign(side):this.side
    }
    let resting=false,contact=false
    for(let j=0;j<steps;j++){
      this.age+=h
      const fraction=impact+(1-impact)*(j+1)/steps
      const state=this.integrate(g.space,car,h,fraction,iterations)
      resting=state.resting;contact=state.contact
    }
    this.rev++
    const hips=this.joints[0]
    z.p[0]=hips.x;z.p[1]=hips.z
    const raised=this.raised
    this.raised=false
    this.origin.set(hips.x,this.floor(g.space,hips),hips.z)
    if(this.indoor||this.raised)z.floorY=this.origin.y
    else if(raised)delete z.floorY
    const blocked=contact&&(car.speed>.13||z.hp>0&&hips.y-this.origin.y>.483)
    this.quiet=resting&&!blocked?this.quiet+dt:0
    if(z.hp<=0){
      this.sleeping=this.quiet>.22||this.age>4.2&&resting&&!blocked
      z.fall=this.sleeping||z.dropped?1:clamp(this.age/2.08,0,.99)
      if(this.sleeping){
        for(const v of this.velocity)v.set(0,0,0)
        this.walls.length=0
        this.kerbs=null
        this.stairs=null
      }
    }else if(this.gettingUp){
      this.recovered=this.age-this.gettingUp.at>.991
      if(this.recovered&&this.gettingUp.shift&&(this.raised||g.space.water(z.p,this.origin.y)||
        g.space.solid(z.p,this.origin.y,.31,1.58))){
        this.gettingUp=null;this.recovered=false;this.movingFor=this.age+.27
      }
    }else if(this.age>this.movingFor&&!blocked&&(hips.y-this.origin.y<.59||this.quiet>.2)){
      // A steady brace on a planter, or on a pack spanning two steps,
      // can leave the hips above a normal prone pose indefinitely.
      // A prone actor fits closer to a parked tyre than a standing capsule.
      // Ease out to a clear foothold, never stand up inside the door panel.
      const step=recoveryStep(g.space,z.p,this.origin.y,this.raised)
      if(!step){this.movingFor=this.age+.31;return}
      const {foot,floor,shift}=step
      const base=new V(foot[0],floor,foot[1])
      let pose=g.horde.contacts.palette?.capture(z,true).points||neutral(z.model)
      if(crawling(z))pose=lowPosture(pose,0,.28)
      const target=pose.map(p=>p.clone().multiplyScalar(z.scale).applyQuaternion(this.rotation).add(base))
      const forward=new V(0,0,1).applyQuaternion(this.rotation)
      this.gettingUp={at:this.age+(shift?.39:0),target,forward,shift,start:this.joints.map(p=>p.clone())}
    }
  }
  integrate(space,car,dt,fraction,iterations){
    const {joints,velocity,previous,ground,radii,walls,gettingUp}=this
    const drag=Math.exp(-dt*.384),friction=Math.exp(-dt*14.3)
    const assist=gettingUp?1-Math.exp(-dt*12.6):0,brake=gettingUp?Math.exp(-dt*19.2):1
    const pack=fittedSupport(this)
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
      if(gettingUp)v.multiplyScalar(brake)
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
        if(gettingUp.shift){
          const [x,z,height]=gettingUp.shift
          const slide=smooth((age+.39-(hand?.063:leg?0:.03))/.54)
          point.x+=x*(slide-rise)
          point.z+=z*(slide-rise)
          point.y+=Math.sin(Math.PI*slide)*(hand?.04:.112)-height*(smooth((age+.09)/.42)-rise)
        }
        point.addScaledVector(gettingUp.forward,brace*(hand?.357:leg?-.059:i===0?-.104:.201))
        if(hand)point.y-=brace*.352
        if(foot)point.y-=brace*.105
        p.lerp(point,assist)
      }
      ground[i]=this.supportAt(space,i,dt)
    }
    const press=car&&walls.length&&closingPanel(walls,car,fraction)
    let contact=false,pinched=false,passes=iterations
    for(let k=0;k<passes;k++){
      constrain(joints,this.links,this.missing,dt*3.86/iterations)
      for(let i=0;i<joints.length;i++){
        if(disabled[i]&this.missing)continue
        const p=joints[i],r=radii[i]
        if(this.stairs||k===passes-1)ground[i]=this.supportAt(space,i,dt)
        p.y=Math.max(ground[i],p.y)
        if(i<2&&this.pack&&(walls.length||car)&&packContact(this,i,front,car,fraction,dt,iterations))contact=true
        if(press)rollPanel(p,this.shell[i],press,ground[i])
        const panel=car&&car.project(p,this.shell[i],fraction)
        if(panel)contact=true
        for(let j=0;j<walls.length;j++){
          const hit=barrier(p,previous[i],r,walls[j])
          if(hit===2)ground[i]=Math.max(ground[i],p.y)
          else if(hit&&car&&car.project(point.copy(p),r,fraction)){
            // As the gap closes, roll a trapped limb over the panel.
            // The static wall always wins the horizontal projection.
            pinched=true;contact=true
            passes=Math.max(passes,iterations+4)
            // Resolve the normal component vertically against a sloping
            // windscreen when the wall prevents horizontal displacement.
            point.sub(p)
            const lift=point.y>.00001?point.lengthSq()/point.y:0
            const limit=k<iterations||k===passes-1?.028:.008
            p.y+=Math.min(limit,Math.max(lift,car.clearance(p.x,p.y,p.z,this.shell[i],fraction)))
          }
        }
        if(k===passes-1)p.y=Math.max(p.y,ground[i])
      }
      if(k===passes-1&&passes<iterations+(contact?18:8)&&stretched(joints,this.links))passes+=2
    }
    if(contact&&this.gettingUp&&car.speed>.346){
      this.gettingUp=null
      this.movingFor=this.age+.57
    }
    // Resolving a pinch can displace a whole leg in one frame. Bound
    // launch velocity independently of the solver's projection count.
    const rise=pinched||press?Math.min(5.54,2.41+.157*this.speed):
      contact&&car.speed>.13?Math.min(7.26,3.02+.219*this.speed):Infinity
    let energy=0,feet=0,kinetic=0,loaded=0
    for(let i=0;i<joints.length;i++){
      if(disabled[i]&this.missing)continue
      const p=joints[i],v=velocity[i],before=v.y
      v.subVectors(p,previous[i]).multiplyScalar(1/dt)
      if(v.y>rise)v.y=rise
      if(p.y-ground[i]<.004||contact&&car.speed<=.13&&car.project(p,this.shell[i]+.006,fraction,false)){
        v.x*=friction;v.z*=friction
        v.y=before< -2.34?-before*.138:Math.max(0,v.y)
        feet++
        if(i<2&&pack>.12)loaded++
      }
      if(contact&&this.age>.24&&car){
        point.copy(p).sub(car.origin)
        // Once the vehicle has stopped a living actor can push off
        // the hood. Never start the standing pose through a panel.
        if(Math.abs(point.dot(car.side))<car.width+.26){
          if(this.slideOff){
            const start=v.lengthSq()
            v.addScaledVector(car.side,dt*this.slideOff*(i>=11||i===1?12:8))
            predicted+=Math.max(0,v.lengthSq()-start)/mass[i]
          }else v.addScaledVector(car.side,dt*this.side*(this.age<1.46?5.17:2.1))
        }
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
    // A case supporting both hips and chest has a broad contact patch
    // even when its depth holds the shoulder joints off the surface.
    const braced=feet+(loaded===2?1:0)
    return {resting:braced>=Math.ceil(this.activeJoints/4)&&energy/this.activeJoints<.117,contact}
  }
}
