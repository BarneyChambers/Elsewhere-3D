import {clamp} from './geo.js'
import {carSpec} from './range.js'

const quarter=Math.PI*.5
const circle=4*quarter
const angleOf=q=>Math.round(q/quarter)*quarter

// Contact envelope in the plane across the car. The profile goes from
// tyre to sill to shoulder to roof. Store the corner resisting gravity and
// the projected width for the next wall sweep. +angle tips to the right.
function support(tune,r,a){
  const c=Math.cos(a),s=Math.sin(a),w=tune.halfWidth,h=tune.roof
  let height=-Infinity,slope=0,width=0,top=0
  function point(z,y){
    y-=r.cg
    const lift=Math.abs(s)*z-c*y
    top=Math.max(top,Math.abs(s)*z+c*y)
    width=Math.max(width,Math.abs(c)*z+Math.abs(s*y))
    if(lift>height){height=lift;slope=(s<0?-1:1)*c*z+s*y}
  }
  point(w-.065,0)
  point(w,.22)
  point(w,.64*h)
  point(.84*w,h*.955)
  point(.65*w,h+.022)
  if(r.rack)point(.53*w,h+.16)
  r.height=height+top
  r.width=Math.max(.72,width)
  r.rise=height-c*r.cg
  r.offset=-r.cg*s
  return slope
}

// The impact solver has already transferred the linear and yaw impulse.
// Only the sideways component at the contact height can trip this car.
// A sliding wheel caught at a low wall is much worse than rubbing a door.
export function trip(g,v,tune,c,close,impulse){
  if(v.tumble||v.id!==g.driving||v.tow||v.airborne||close<9||Math.abs(c.nz)<.71)return
  const hit=Math.abs(c.nz)*Math.min(impulse,close)
  const cg=tune.cg+(v.rack?.049:0),half=tune.halfWidth-.065
  const inertia=(4*tune.halfWidth**2+tune.roof**2)/12
  const pivot=inertia+half*half+cg*cg
  const low=c.height<1.06
  const arm=low?cg*.91:c.other?cg*.59:tune.roof*.181
  const sign=(low?-1:1)*Math.sign(c.nz)

  const rate=clamp(hit*arm/pivot+sign*(v.rollRate||0)*.15,0,7.35)
  const lift=Math.hypot(cg,half)-cg
  if(rate*rate*pivot<2*9.81*lift*1.34)return
  const r=v.tumble={cg,inertia,rack:!!v.rack,angle:0,rate:sign*rate,age:0}
  support(tune,r,0)
  v.modified=true
  v.brake=v.handbrake=false
  v.burnout=v.burnAxles=0
  v.rpm=v.load=v.gear=v.slip=v.skid=v.thump=0
  v.headlights=v.highBeam=false
  v.shift=v.steer=v.wheelAngle=v.pitchRate=v.rollRate=v.heaveSpeed=0
  delete v.throwAge;delete v.nextGear;delete v.throwDir
  g.board=null
  if(g.partner?.ride){g.partner.board=null;g.partner.approach=null}
  return true
}

export function restoreRoll(v){
  const r=v.tumble
  if(r==null)return
  const tune=carSpec(v)
  if(v.tow||r.age<0||![r.angle,r.rate,r.age].every(Number.isFinite)||Math.abs(r.angle)>4*circle||Math.abs(r.rate)>10||
      r.recover!=null&&(r.recover<0||r.recover>9||!Number.isFinite(r.recover)||!Number.isFinite(r.from)||Math.abs(r.from)>circle)){
    delete v.tumble
    delete v.bank;delete v.ride
    return
  }
  if(r.recover!=null)r.rest=false
  r.rack=!!v.rack;r.cg=tune.cg+(v.rack?.049:0)
  r.inertia=(4*tune.halfWidth**2+tune.roof**2)/12
  support(tune,r,r.angle)
}

// Park, leave the region or enter flight even if a flip was under way.
// Only the three resting orientations other than wheels-down need storage.
export function settleRoll(v){
  const r=v.tumble
  if(!r)return
  const a=angleOf(r.angle)%circle
  delete v.ride;delete v.bank;delete v.pitch
  if(Math.abs(a)<.1){delete v.tumble;return}
  r.rate=0;r.angle=a>Math.PI?a-circle:a< -Math.PI?a+circle:a
  r.rest=true
  delete r.recover;delete r.from
  support(carSpec(v),r,r.angle)
}

export function recoverVehicle(g,v){
  const r=v?.tumble
  if(!r||!g.canReachCar(v))return false
  if(!r.rest||Math.hypot(v.v||0,v.lateral||0)>.12){
    g.message('Wait for the vehicle to stop')
    return false
  }
  if(!g.driving){
    if(g.rolling.size>=8){g.message('Wait for nearby traffic to settle');return false}
    v.rolling=true;g.rolling.set(v.id,v)
    g.gesture={name:'Fixing_Kneeling',length:1.34}
  }
  r.recover=0;r.from=r.angle;r.rest=false
  v.modified=true
  g.sound('craft',v.p)
  g.message('Righting '+carSpec(v).name,1.27)
  return true
}

export function poseRoll(v,bank,pitch,ground){
  const r=v.tumble
  v.bank=bank+r.angle
  v.pitch=pitch
  v.ride=ground-v.y+r.rise
  v.springY=ground
  v.lastGround=ground
  v.airborne=false
  v.heave=0
  if(v.flex)v.flex.fill(0)
}

function land(g,v,tune,r){
  const speed=Math.abs(r.rate),roof=Math.cos(r.angle)<-.55
  const face=angleOf(r.angle)
  if(speed<1.12||r.lastFace===face||r.age<(r.next||0))return
  r.lastFace=face;r.next=r.age+.19
  const power=clamp(speed/5,.19,1)
  if(g.driving===v.id){
    const z=Math.sign(Math.sin(r.angle))*tune.halfWidth
    const face=z<0?3:1
    const dents=v.dents??=[0,0,0,0]
    dents[face]=clamp(dents[face]+power*(roof?.19:.34))
    g.damageCar(power*(roof?11:7))
    const side=[-v.u[1],v.u[0]]
    g.carImpact={id:v.id,time:g.time,speed:power*10,intensity:power*.71,x:0,z,out:side,
      p:[v.p[0]+side[0]*z,v.p[1]+side[1]*z],y:v.y+.33}
  }
  g.sound(roof?'crash':'suspension',v.p,.41+.54*power,v.y)
  g.horde.hear(v.p,34+61*power,1.19,false,v.y,null,v.id)
}

// At 120 Hz, vary rotational energy with the changing centre height.
// Every time the pivot jumps to a new face the collision loses energy.
// A slow tip rocks back, a fast one can cross the roof and land upright.
export function rollStep(g,v,tune,dt){
  const r=v.tumble
  if(r.rest)return
  r.age+=dt
  if(r.recover!=null){
    r.recover+=dt
    const f=clamp(r.recover/(.91+.266*Math.abs(r.from)))
    r.angle=r.from*(1-f*f*(3-2*f))
    support(tune,r,r.angle)
    if(f<1)return
    delete v.tumble
    v.rollRate=-Math.sign(r.from)*.86;v.heaveSpeed=-1.26
    g.sound('suspension',v.p,.79,v.y)
    g.horde.hear(v.p,24,.68,false,v.y,null,v.id)
    g.message(v.hp?'Back on the wheels':'Disabled · open the boot to repair',2.44)
    g.navVersion++
    return
  }
  const prev=r.angle
  const slope=support(tune,r,prev||Math.sign(r.rate)*1e-7)
  const gravity=9.81*slope/(r.inertia+slope*slope)
  r.rate=(r.rate-gravity*dt)*Math.exp(-.438*dt)
  r.angle+=r.rate*dt
  const face=angleOf(r.angle)
  if(prev!==face&&(r.angle-face)*(prev-face)<=0){
    land(g,v,tune,r)
    r.rate*=.54
    if(Math.abs(r.rate)<1.04||r.age>4.2)r.angle=face
  }
  if(r.angle===face||r.age>5||Math.abs(r.angle-face)<.022&&Math.abs(r.rate)<.45){
    if(Math.abs(face%circle)<.1){
      delete v.tumble
      v.rollRate=clamp(r.rate,-1.28,1.28);v.heaveSpeed=-.86
      return
    }
    settleRoll(v)
    if(v.id===g.driving)g.message('Overturned · Right the vehicle or climb out once stopped',4.81)
  }else support(tune,r,r.angle)
}
