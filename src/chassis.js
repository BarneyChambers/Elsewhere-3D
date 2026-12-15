import {add,normal,clamp,facing,dist,decay,turn,mix} from './geo.js'
import {vehicleFit} from './vehicle-surface.js'
import {moveCar,looseStep} from './car-impact.js'
import {roadSamples} from './road-grip.js'
import {contactLoads,rollWheels} from './tyres.js'
import {roadDirt} from './road-dirt.js'
import {electrics} from './vehicle-electrics.js'
import {linked} from './caravan.js'
import {towLoad,advanceTow} from './tow.js'
import {weight} from './items.js'

import {cars} from './car-models.js'
export {cars}
const gearRatio=[0,.23,.408,.589,.741,.881,1.05]
const approach=(a,b,n)=>a+clamp(b-a,-n,n)
export const roadSpeed=v=>Math.hypot(v.v||0,v.lateral||0)

function powertrain(g,v,tune,gas,brake,cap,dt){
  const speed=Math.abs(v.v),before=v.gear||0
  let gear=before
  if(!v.fuel||!v.hp)gear=0
  else if(v.v<-.22||gas<0&&!brake)gear=-1
  else if(!gas&&speed<.14)gear=0
  else{
    gear=Math.max(1,gear)
    while(gear<6&&speed>cap*gearRatio[gear]*.964)gear++
    while(gear>1&&speed<cap*gearRatio[gear-1]*.79)gear--
  }
  if(before!==gear&&before>0&&gear>0){
    v.shift=.114
    g.sound('shift',v.p,.66)
  }
  v.gear=gear
  v.shift=Math.max(0,(v.shift||0)-dt)
  v.load=decay(v.load||0,!brake&&gear?Math.abs(gas):0,12,dt)
  const revs=gear===0?0:gear<0?speed/10:speed/(cap*gearRatio[gear])
  v.rpm=decay(v.rpm||0,v.hp&&v.fuel?clamp(858+revs*5540+v.load*518+(v.skid||0)*846,863,6710):0,14,dt)
  if(!gear||brake||!gas)return 0
  if(gas<0)return -5.91*clamp((9.82-speed)/3.08)
  const torque=mix(tune.launch,tune.power,clamp((speed-4.65)/6.2))
  return torque*(1-.241*clamp(speed/cap))*(v.shift>0?.42:1)*clamp((cap-speed)/4.28,0,1)
}

// Continuous slip response. Peak force flattens, then drops under a
// sliding wheel. The handbrake removes rear grip independently of steering.
function tyre(angle,limit,k){
  const slip=angle*k
  return -limit*slip/Math.sqrt(1+slip*slip)*(1-.139*clamp(Math.abs(angle)-.205))
}
function planar(g,v,tune,road,kg,cargo,controls,dt,tow){
  const speed=roadSpeed(v),long=Math.abs(v.v),rolling=clamp(speed/2.3)
  const {steer,gas,lock,slow}=controls
  const rearLock=lock?clamp((speed-2)/5.9):0
  const brake=gas*v.v<-.079||lock&&(!steer||!gas||speed<5.2)
  v.brake=brake||lock
  v.handbrake=lock
  const damper=clamp(1-(kg-tune.kg)/4600,.85,1)
  const power=.568+.432*clamp(v.hp/64)
  const cap=tune.max*(.737+.263*power)*damper
  const engine=powertrain(g,v,tune,gas,brake||slow&&long>7,cap,dt)*power*tune.kg/kg
  const grounded=contactLoads(v,road)
  const front=v.frontLoad,grip=tune.grip*road.grip
  const available=grip*14.45*damper
  let brakeForce=0
  // Feed in the pedal rapidly but progressively. At road speed the
  // service brakes share the tyre contact budget with lateral cornering.
  v.pedal=brake&&!lock?decay(v.pedal||0,1,27,dt):0
  if(brake||lock||slow&&speed>7){
    const pedal=v.pedal*mix(13.86,9.52,clamp((long-4)/8))
    brakeForce=lock?mix(18.6,5.92,rearLock*clamp((speed-10)/6)):brake?pedal:6.71
    if(lock&&steer)brakeForce*=mix(1,.55,clamp((speed-8)/6))
    brakeForce*=grip*(tow?1-.763*tow.mass/kg:1)
  }
  const slope=-9.81*Math.sin(road.pitch)*(.15+.85*rolling)
  const sideSlope=9.81*Math.sin(road.bank)*rolling
  const traction=clamp((front*tune.drive+(1-front)*(1-tune.drive))*2.54,.72,1.19)
  const pulling=clamp(engine,-available,available*traction)
  const drag=(.416+(.00125+.00026*(tune.kg/1300))*speed**2+speed*.019)*road.drag+
    (gas||brake||lock?0:1.11)+(v.hp?0:3.68)+(tow?.061+speed**2*.000425:0)
  const raw=grounded?pulling+slope:0
  const forward=approach(v.v+raw*dt,0,(grounded?brakeForce+drag:.16)*dt)
  const ax=(forward-v.v)/dt
  const fit=vehicleFit[v.model%4],[rear,nose]=fit.axle,span=nose-rear
  const wanted=clamp(tune.front-cargo/kg*.47-(ax*(ax<0?.86:.63)+9.81*Math.sin(road.pitch))*tune.cg/(9.81*span),.241,.815)
  v.frontLoad=decay(front,wanted,10.7,dt)
  v.accel=decay(v.accel||0,ax,12,dt)
  const rate=steer&&Math.sign(steer)===Math.sign(v.steer)?8.64:13.6
  v.steer=decay(v.steer,steer,rate,dt)
  const maxAngle=clamp(Math.atan(span*13.7/(speed**2+43))+.044,.062,.546)
  const angle=v.steer*maxAngle*(1+rearLock*.38)
  v.wheelAngle=angle
  const sn=Math.sin(angle),cs=Math.cos(angle)
  const vFront=v.lateral+v.spin*nose,vRear=v.lateral+v.spin*rear
  const frontSlip=Math.atan2(vFront*cs-v.v*sn,Math.max(4.35,Math.abs(v.v*cs+vFront*sn)))
  const rearSlip=Math.atan2(vRear,Math.max(4.35,long))
  const circle=1-.251*v.pedal**2*clamp(long/9)
  const total=grounded?(16.41-Math.min(3.78,speed*.206))*tune.grip*damper*circle:0
  const pull=clamp(Math.abs(pulling)/Math.max(available,1))
  const frontForce=tyre(frontSlip,total*front*road.frontGrip*(1-.19*pull*tune.drive),9.36)*cs
  const rearForce=tyre(rearSlip,total*(1-front)*road.rearGrip*(1-.21*pull*(1-tune.drive))*(1-rearLock*.909),11.64)
  const lat=frontForce+rearForce
  // More braking force on one side turns the body toward that side.
  // A dragging shoulder pulls the opposite way. Keep the self-aligning
  // moment at the steering rack so a split surface remains recoverable.
  const braking=Math.sign(v.v)*brakeForce
  const gripYaw=road.splitGrip/Math.max(.32,road.grip)*(braking*.427-pulling*pull*.135)
  const dragYaw=road.splitDrag*drag/Math.max(1,road.drag)*Math.sign(v.v)*.122
  const scrub=rolling*(fit.z-.11)*(gripYaw+dragYaw)
  // Compression on the drawbar under braking pushes the tail outward.
  // Under power, tension straightens the two bodies. Scales with payload.
  const tug=tow?clamp(ax+Math.sign(v.v)*drag,-8,8)*tow.mass/kg*Math.sin(tow.t.bend||0):0
  const turnTorque=(nose*frontForce+rear*rearForce+scrub+tug*1.74)/tune.inertia
  // A small restoring moment keeps released keyboard steering stable.
  const yawDamp=mix(1.54,.574,rearLock)+clamp(speed/34)*.44
  const correcting=clamp((Math.abs(v.lateral)-1)/5)*clamp(speed/5)*(1-rearLock)
  const counter=correcting*clamp(v.lateral/Math.max(4,long),-1,1)*4.9
  v.spin=clamp((v.spin+(turnTorque+counter)*dt)*Math.exp(-yawDamp*dt),-2.79,2.79)
  if(!steer&&grounded&&speed<3)v.spin*=Math.exp(-14*dt)
  if(grounded&&speed<.32&&!(gas&&!brake))v.spin=0
  // A tyre can support the crown of a paved road without continuously
  // sliding downhill. Spend part of the remaining contact force on that
  // static load, releasing it as the axle slips or the handbrake locks.
  const reserve=clamp(1-Math.max(Math.abs(frontSlip),Math.abs(rearSlip))*7)*(1-rearLock)
  const downhill=approach(sideSlope,0,grip*reserve*1.06)
  const coast=(lat-tug+(grounded?downhill:0))*dt
  const lateral=approach(v.lateral+coast,0,grounded?dt*(.11*road.drag+brakeForce*.29):0)
  v.corner=decay(v.corner||0,lat,11,dt)
  const loadShift=clamp(v.corner*(tune.cg+(v.rack?.044:0))/17,-.441,.441)
  v.sideLoad=clamp(.5-loadShift+Math.sin(road.bank)*tune.cg*.433,.045,.955)
  const rollingSlip=clamp((Math.max(Math.abs(frontSlip),Math.abs(rearSlip))-.083)*2.9)
  const sliding=clamp(Math.abs(v.lateral)/7)
  const spinSlip=clamp((Math.abs(engine)-Math.abs(pulling))/6)
  const skid=grounded?clamp(Math.max(rollingSlip,sliding,spinSlip,rearLock,brake&&long>12?.58:0))*rolling:0
  v.slip=decay(v.slip||0,skid,skid>v.slip?15:6,dt)
  v.skid=skid
  const yaw=v.yaw+v.spin*dt,u=facing(yaw)
  const p=add(add(v.p,v.u,forward*dt),normal(v.u),lateral*dt)
  // Project the *world* velocity into the new frame. Rotating the velocity
  // with the body would erase all side-slip, including a handbrake slide.
  const sin=Math.sin(v.spin*dt),cos=Math.cos(v.spin*dt)
  v.v=forward*cos+lateral*sin
  v.lateral=lateral*cos-forward*sin
  const old=v.p
  const last=tow&&{p:old,u:v.u,y:v.y,yaw:v.yaw}
  if(moveCar(g,v,u,p,tune)){
    v.yaw=yaw
    if(tow)advanceTow(g,v,tow,last,dt)
  }else if(tow)tow.t.v=tow.t.lateral=tow.t.angleRate=0
  const metres=dist(v.p,old)
  const rotation=metres*(v.v<0?-1:1)
  rollWheels(v,fit,rotation,lock,grounded?Math.sign(engine)*spinSlip:0,tune.drive,dt)
  v.travel=(v.travel||0)+rotation
  if(v.hp&&v.fuel)v.fuel=Math.max(0,v.fuel-metres*(.00364+.00248*v.load+.00094*road.drag+.0015*kg/tune.kg)-.003*dt)
  return metres
}

function initialise(v,road,tune){
  v.v||=0;v.lateral||=0;v.spin||=0;v.steer||=0
  v.frontLoad??=tune.front
  v.pitch??=road.pitch;v.bank??=road.bank
  v.pitchRate||=0;v.rollRate||=0
  v.springY??=road.ground;v.heaveSpeed||=0;v.lastGround??=road.ground
  if(Math.abs(v.springY-road.ground)>6.2){
    v.lastGround=v.springY=road.ground
    v.heaveSpeed=0;v.airborne=false
  }
  v.flex||=[0,0,0,0]
}

function suspensionStep(g,v,tune,fit,road,kg,cargo,dt){
  const shift=clamp((kg-tune.kg)/700),frequency=tune.spring*(1-shift*.19)
  const offset=road.ground-v.springY-.039*shift
  const vy=clamp((road.ground-v.lastGround)/dt,-26,26)
  v.lastGround=road.ground
  const spring=frequency*frequency,damping=1.27*frequency
  const relaxed=offset<-.191
  const kick=vy-v.heaveSpeed
  if(!relaxed&&v.airborne&&kick>2.39&&g.time>=(g.thumpAt||0)){
    g.sound('suspension',v.p,clamp(kick*.118,.26,1))
    g.thumpAt=g.time+.38
    v.thump=clamp(kick*.087)
  }
  v.airborne=relaxed
  v.thump=decay(v.thump||0,0,6,dt)
  // Wheels can extend off a crest. The chassis follows a ballistic path
  // until the springs meet the downslope. Compression has a firm stop.
  const force=relaxed?-13.94:clamp(offset*spring+damping*kick,-15.5,83)
  v.heaveSpeed=clamp(v.heaveSpeed+force*dt,-35,24)
  v.springY+=v.heaveSpeed*dt
  if(v.springY<road.ground-.153){
    v.springY=road.ground-.153;v.heaveSpeed=Math.max(v.heaveSpeed,vy*.76)
  }
  const targetPitch=relaxed?v.pitch-.023:road.pitch+clamp(v.accel*.00848*tune.cg+(.06*cargo/kg),-.094,.081)
  const targetRoll=relaxed?v.bank:road.bank-clamp(v.corner*.0131*(tune.cg+(v.rack?.044:0)),-.162,.162)
  v.pitchRate+=((targetPitch-v.pitch)*spring-damping*v.pitchRate)*dt
  v.rollRate+=((targetRoll-v.bank)*spring*.94-damping*v.rollRate)*dt
  v.pitch=clamp(v.pitch+v.pitchRate*dt,-.69,.69)
  v.bank=clamp(v.bank+v.rollRate*dt,-.51,.51)
  v.ride=v.springY-v.y
  v.heave=clamp(v.springY-road.ground,-.153,.78)
  for(let i=0;i<4;i++){
    const x=fit.axle[i>>1],z=(fit.z-.11)*(i%2?1:-1)
    const delta=road.height[i]-.013-v.springY-x*Math.sin(v.pitch)+z*Math.sin(v.bank)*Math.cos(v.pitch)
    v.flex[i]=clamp(delta,-.167,.113)
  }
}

// Fixed upper bound on contact travel at both 30 and 144 Hz. No frame
// accumulator, random forces or third-party physics scene to serialise.
export function driveStep(g,input,dt){
  const v=g.vehicles[g.driving],tune=cars[v.model%4],fit=vehicleFit[v.model%4]
  const forwardYaw=v.yaw
  const controls={gas:+!!input.w-+!!input.s,steer:+!!input.d-+!!input.a,lock:!!input.jump,slow:!!input.slow}
  const t=linked(g,v),tow=t&&towLoad(g,t)
  const tongue=tow?tow.mass*.115:0
  const cargo=weight(g.cache['boot/'+v.id]||{})+tongue
  const kg=tune.kg+g.load+cargo+(g.partner?.ride?74:0)+(v.rack?24:0)
  const rollingMass=kg+(tow?tow.mass-tongue:0)
  let road=roadSamples(g,v,fit),metres=0
  initialise(v,road,tune)
  const n=Math.max(1,Math.ceil(dt*120)),step=dt/n
  for(let i=0;i<n;i++){
    const travel=planar(g,v,tune,road,rollingMass,cargo,controls,step,tow)
    roadDirt(g,v,road,travel,step)
    metres+=travel
    if(g.rolling.size){g.space.reposition(v);looseStep(g,step)}
    road=roadSamples(g,v,fit)
    suspensionStep(g,v,tune,fit,road,kg,cargo,step)
  }
  contactLoads(v,road)
  electrics(g,v,dt)
  v.surface=road.surface;v.grip=road.grip;v.rough=road.rough
  g.p=v.p.slice();g.y=v.y;g.yaw=v.yaw
  g.stats.driven+=metres;v.metres=(v.metres||0)+metres
  g.train('drive',.23*metres)
  g.speed=roadSpeed(v)
  g.velocity=[v.u[0]*v.v-v.u[1]*v.lateral,v.u[1]*v.v+v.u[0]*v.lateral]
  g.volume=v.hp&&v.fuel?42+Math.min(60,g.speed*1.69)+v.slip*16:Math.min(74,g.speed*2)
  if(g.cockpit){
    const yaw=clamp(turn(forwardYaw,g.camYaw),-1.65,1.65)
    const hold=input.looking?1:Math.exp(-7.74*dt)
    g.camYaw=v.yaw+hold*yaw
    g.pitch=.147+hold*(clamp(g.pitch,-.42,.873)-.147)
  }else if(!input.looking){
    const lead=clamp(Math.atan2(v.lateral,Math.max(4,Math.abs(v.v))),-.645,.645)
    const to=v.yaw+lead*.49+v.spin*.094
    g.camYaw+=turn(g.camYaw,to)*(1-Math.exp(-(3.19+Math.min(2.44,g.speed*.089))*dt))
  }
  g.space.reposition(v)
}
