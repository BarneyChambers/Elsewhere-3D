import {rideStep} from './cycles/riding.js'
import {isBike} from './cycles/catalogue.js'
import {add,normal,clamp,facing,dist,decay,turn,mix} from './geo.js'
import {runningGear} from './vehicle-surface.js'
import {moveCar,looseStep} from './car-impact.js'
import {beginDrive,captureStep} from './crash/record.js'
import {rollStep,poseRoll} from './rollover.js'
import {roadSamples} from './road-grip.js'
import {swingMirror} from './pendant.js'
import {rollFlat} from './tyre-condition.js'
import {contactLoads,rollWheels} from './tyres.js'
import {roadDirt} from './road-dirt.js'
import {electrics} from './vehicle-electrics.js'
import {linked} from './caravan.js'
import {towLoad,advanceTow} from './tow.js'
import {cargoWeight} from './items.js'

import {handling} from './tuning.js'
export {cars} from './car-models.js'
import {powertrain} from './gearbox.js'
import {driveControls} from './drive-input.js'
import {spendPetrol} from './petrol.js'
const approach=(a,b,n)=>a+clamp(b-a,-n,n)
export const roadSpeed=v=>Math.hypot(v.v||0,v.lateral||0)
// The dashboard and the actions share these limits, including lateral slides.
export const withinBootSpeed=v=>roadSpeed(v)<=.35
export const withinExitSpeed=v=>roadSpeed(v)<=(isBike(v)?.71:1.48)

// Continuous slip response. Peak force flattens, then drops under a
// sliding wheel. The handbrake removes rear grip independently of steering.
function tyre(angle,limit,k){
  const slip=angle*k
  return -limit*slip/Math.sqrt(1+slip*slip)*(1-.139*clamp(Math.abs(angle)-.205))
}
function planar(g,v,tune,road,kg,cargo,controls,dt,tow,fit){
  const speed=roadSpeed(v),long=Math.abs(v.v),rolling=clamp(speed/2.3)
  const {steer,gas,lock,opposed,slow}=controls
  const rearLock=lock?clamp((speed-2)/5.9):0
  const brake=opposed||gas&&Math.sign(gas)*v.v<-.079||lock&&(!steer||!gas||speed<5.2)
  v.brake=brake||lock
  v.handbrake=lock
  const damper=clamp(1-(kg-tune.kg)/4600,.85,1)
  const power=.568+.432*clamp(v.hp/64)
  const limit=Math.min(v.chains?21.1:Infinity,tune.max*(.737+.263*power)*damper)
  // Loss of pressure progressively limits the tyre itself. A longer
  // sixth gear must not let the fastest cars cruise with a flat.
  const cap=v.flats?mix(limit,Math.min(limit*.55,25),Math.max(...v.flats)):limit
  // Both pedals hold the car on the service brake. A tap of the
  // handbrake at speed still releases the rear for a sliding turn.
  const grounded=contactLoads(v,road)
  const burn=grounded&&v.hp>0&&v.fuel>0&&gas>0&&(lock||opposed)&&speed<2.8
  v.burnout=burn?decay(v.burnout||0,gas,5.9,dt):0
  v.burnAxles=burn?(tune.drive<.34?1:tune.drive>.66?2:3):0
  const engine=powertrain(g,v,tune,gas,brake||slow&&long>7,cap,dt)*power*tune.kg/kg
  const front=v.frontLoad,grip=tune.grip*road.grip
  const available=grip*14.45*damper
  let brakeForce=0
  // Feed in the pedal rapidly but progressively. At road speed the
  // service brakes share the tyre contact budget with lateral cornering.
  v.pedal=brake&&!lock?decay(v.pedal||0,Math.abs(gas),27,dt):0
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
  // Cap low-gear mechanical losses as the transmission runs up the box.
  // At speed, air resistance depends on frontal area per loaded kg.
  // Leave extra tyre drag from ruts, loose ground and punctures intact.
  // A closed throttle retains compression braking up to 90 km/h.
  // Blend it out with pedal travel so a light lift still slows the car.
  const rollingSpeed=Math.min(speed,mix(25,18,Math.abs(gas)))
  const resistance=.00125+.00026*(tune.kg/1300)
  const aero=.6*.26*2*tune.halfWidth*tune.roof/kg
  const drag=.416+rollingSpeed*.019+rollingSpeed**2*resistance+
    (speed**2-rollingSpeed**2)*aero+(road.drag-1)*(.416+resistance*speed**2+speed*.019)+
    (gas||brake||lock?0:1.11)+(v.hp?0:3.68)+(tow?.061+speed**2*.000425:0)
  const raw=grounded?pulling+slope:0
  const forward=approach(v.v+raw*dt,0,(grounded?brakeForce+drag:.16)*dt)
  const ax=(forward-v.v)/dt
  const [rear,nose]=fit.axle,span=nose-rear
  const staticFront=tune.front-cargo/kg*.47
  const wanted=clamp(staticFront-(ax*(ax<0?.86:.63)+9.81*Math.sin(road.pitch))*tune.cg/(9.81*span),.241,.815)
  v.frontLoad=decay(front,wanted,10.7,dt)
  v.accel=decay(v.accel||0,ax,12,dt)
  const rack=tune.rack??1,rotationBias=tune.rotation??0
  const rate=(steer&&Math.sign(steer)===Math.sign(v.steer)?8.64:13.6)*rack
  v.steer=decay(v.steer,steer,rate,dt)
  // Extra rack travel fades out before open-road speeds. Use total
  // ground speed in both directions, including a sideways slide.
  const parking=clamp(1-speed/15)
  const extra=parking*parking*(3-2*parking)
  // Ease a held key into a gentler bend as speed rises. Allow for
  // tyre deflection and leave deliberate handbrake turns unrestricted.
  const pace=clamp((speed-22)/6)
  const highway=pace*pace*(3-2*pace)*(1-rearLock)
  const lockAngle=clamp(Math.atan(span*13.7/(speed**2+43))+.044,.062,.546)+.235*extra
  const bend=Math.atan(span*11/(speed**2+43))+.026
  const maxAngle=mix(lockAngle,bend,highway)
  const angle=v.steer*Math.min(.844,maxAngle*(1+rearLock*.38)*mix(rack,1,clamp(speed/56)*.83))
  v.wheelAngle=angle
  const sn=Math.sin(angle),cs=Math.cos(angle)
  const vFront=v.lateral+v.spin*nose,vRear=v.lateral+v.spin*rear
  const frontSlip=Math.atan2(vFront*cs-v.v*sn,Math.max(4.35,Math.abs(v.v*cs+vFront*sn)))
  const rearSlip=Math.atan2(vRear,Math.max(4.35,long))
  const circle=1-.251*v.pedal**2*clamp(long/9)
  const total=grounded?(16.41-Math.min(3.78,speed*.206))*tune.grip*damper*circle:0
  const pull=clamp(Math.abs(pulling)/Math.max(available,1))
  // Moving lateral load transfer towards the rear releases the tail.
  // Under power the effect is strongest on rear-driven cars. Fade it in
  // with steering demand so the car keeps its straight-line grip.
  const balance=rotationBias*clamp(rolling*(Math.abs(angle)*4.3+Math.abs(rearSlip)*1.4))
  const frontForce=tyre(frontSlip,total*front*road.frontGrip*(1-.19*pull*tune.drive)*(1+.048*balance),9.36)*cs
  const rearForce=tyre(rearSlip,total*(1-front)*road.rearGrip*(1-.21*pull*(1-tune.drive))*
    (1-rearLock*.909)*(1-balance*(.153+.091*pull*(1-tune.drive))),11.64*(1-balance*.138))
  const lat=frontForce+rearForce
  // More braking force on one side turns the body toward that side.
  // A dragging shoulder pulls the opposite way. Keep the self-aligning
  // moment at the steering rack so a split surface remains recoverable.
  const braking=Math.sign(v.v)*brakeForce
  const gripYaw=road.splitGrip/Math.max(.32,road.grip)*(braking*.38-pulling*pull*.135)
  const dragYaw=road.splitDrag*drag/Math.max(1,road.drag)*Math.sign(v.v)*.122
  const scrub=rolling*(fit.z-.11)*(gripYaw+dragYaw)
  // Compression on the drawbar under braking pushes the tail outward.
  // Under power, tension straightens the two bodies. Scales with payload.
  const tug=tow?clamp(ax+Math.sign(v.v)*drag,-8,8)*tow.mass/kg*Math.sin(tow.t.bend||0):0
  // Front-heavy cars can keep rotating after the driver straightens
  // the wheel. Shift the yaw pivot towards the loaded front axle,
  // including weight transfer on a lift or stop. Delay that support
  // on drift setups and release it under handbrake.
  const settle=clamp((long-9-9*Math.max(0,rotationBias))/10)*(1-rearLock)
  const centre=Math.max(0,rear+span*(staticFront+.95*Math.max(0,front-staticFront)))*settle
  // A full-length coach has a much larger yaw inertia than the short
  // donor with the same engine. Service vehicles are already calibrated.
  const inertia=tune.inertia*(v.military?1:fit.yawScale??1)
  const turnTorque=((nose-centre)*frontForce+(rear-centre)*rearForce+scrub+tug*1.74)/inertia
  // A small restoring moment keeps released keyboard steering stable.
  const yawDamp=(mix(1.54,.574,rearLock)+clamp(speed/34)*.44)*(1-.184*rotationBias)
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
  // At high speed a small tyre slip angle can have appreciable lateral
  // velocity. Report a slide by its angle above the low-speed threshold.
  const sliding=clamp(Math.abs(v.lateral)/Math.max(7,long*.29))
  const spinSlip=clamp((Math.abs(engine)-Math.abs(pulling))/6)
  const skid=grounded?Math.max(v.burnout,clamp(Math.max(rollingSlip,sliding,spinSlip,rearLock,brake&&long>12?.58:0))*rolling):0
  v.slip=decay(v.slip||0,skid,skid>v.slip?15:6,dt)
  v.skid=skid
  const yaw=v.yaw+v.spin*dt,u=facing(yaw)
  const p=add(add(v.p,v.u,forward*dt),normal(v.u),lateral*dt)
  // Project the *world* velocity into the new frame. Rotating the velocity
  // with the body would erase all side-slip, including a handbrake slide.
  const sin=Math.sin(v.spin*dt),cos=Math.cos(v.spin*dt)
  v.v=forward*cos+lateral*sin
  v.lateral=lateral*cos-forward*sin
  const old=v.p,axis=v.u
  const last=tow&&{p:old,u:v.u,y:v.y,yaw:v.yaw}
  if(moveCar(g,v,u,p,tune)){
    v.yaw=yaw
    if(tow)advanceTow(g,v,tow,last,dt)
  }else if(tow)tow.t.v=tow.t.lateral=tow.t.angleRate=0
  const metres=dist(v.p,old)
  const rotation=metres*(v.v<0?-1:1)
  // A broadside slide moves the odometer, but the undriven tread rolls
  // only along its own steering direction. Use the accepted displacement.
  const dx=v.p[0]-old[0],dz=v.p[1]-old[1]
  rollWheels(v,fit,dx*axis[0]+dz*axis[1],lock,grounded?Math.sign(engine)*spinSlip:0,tune.drive,dt,dz*axis[0]-dx*axis[1])
  v.travel=(v.travel||0)+rotation
  spendPetrol(v,metres,dt,road.drag,kg,ax-slope)
  return metres
}

function initialise(v,road,tune){
  v.v||=0;v.lateral||=0;v.spin||=0;v.steer||=0
  v.frontLoad??=tune.front
  v.pitch??=road.ridePitch;v.bank??=road.rideBank
  v.pitchRate||=0;v.rollRate||=0
  v.springY??=road.rideGround;v.heaveSpeed||=0;v.lastGround??=road.rideGround
  if(Math.abs(v.springY-road.rideGround)>6.2){
    v.lastGround=v.springY=road.rideGround
    v.heaveSpeed=0;v.airborne=false
  }
  v.flex||=[0,0,0,0]
}

function suspensionStep(g,v,tune,fit,road,kg,cargo,dt){
  const shift=clamp((kg-tune.kg)/700),frequency=tune.spring*(1-shift*.19)
  const offset=road.rideGround-v.springY-.039*shift
  const vy=clamp((road.rideGround-v.lastGround)/dt,-26,26)
  v.lastGround=road.rideGround
  const spring=frequency*frequency,damping=1.27*frequency*(tune.damping??1)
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
  if(v.springY<road.rideGround-.153){
    v.springY=road.rideGround-.153;v.heaveSpeed=Math.max(v.heaveSpeed,vy*.76)
  }
  const targetPitch=relaxed?v.pitch-.023:road.ridePitch+clamp((v.accel*.00848*tune.cg+(.06*cargo/kg))/(tune.stiffness??1),-.094,.081)
  const targetRoll=relaxed?v.bank:road.rideBank-clamp(v.corner*.0131*(tune.cg+(v.rack?.044:0))/(tune.stiffness??1),-.162,.162)
  v.pitchRate+=((targetPitch-v.pitch)*spring-damping*v.pitchRate)*dt
  v.rollRate+=((targetRoll-v.bank)*spring*.94-damping*v.rollRate)*dt
  v.pitch=clamp(v.pitch+v.pitchRate*dt,-.69,.69)
  v.bank=clamp(v.bank+v.rollRate*dt,-.51,.51)
  v.ride=v.springY-v.y
  v.heave=clamp(v.springY-road.rideGround,-.153,.78)
  for(let i=0;i<4;i++){
    const x=fit.axle[i>>1],z=fit.single&&i>=2?0:(fit.z-.11)*(i%2?1:-1)
    const delta=road.height[i]-.013-v.springY-x*Math.sin(v.pitch)+z*Math.sin(v.bank)*Math.cos(v.pitch)
    v.flex[i]=clamp(delta,-.167,.113)
  }
}

// Once the wheels come off, dissipate momentum against the bodywork.
// Keep sweeping the footprint, including the projecting roof corners.
function slideBody(g,v,tune,road,dt){
  const speed=roadSpeed(v),old=v.p
  if(v.tumble.rest&&speed===0&&!v.spin)return 0
  const drag=(6.16+2.76*road.grip)*(1-.22*clamp(g.wet||0))
  const scale=speed>.02?Math.max(0,1-drag*dt/speed):0
  v.spin=Math.sign(v.spin)*Math.max(0,Math.abs(v.spin)*Math.exp(-1.84*dt)-dt*.86)
  const fwd=v.v*scale,lat=v.lateral*scale
  const a=dt*v.spin,yaw=v.yaw+a,u=facing(yaw)
  v.v=fwd*Math.cos(a)+lat*Math.sin(a)
  v.lateral=lat*Math.cos(a)-fwd*Math.sin(a)
  v.accel=v.corner=0
  v.thump=0
  rollStep(g,v,tune,dt)
  const p=add(add(old,v.u,fwd*dt),normal(v.u),lat*dt)
  if(moveCar(g,v,u,p,tune))v.yaw=yaw
  if(!v.tumble){
    v.bank=road.rideBank
    v.pitch=road.ridePitch
    v.springY=v.lastGround=road.rideGround
    v.ride=v.springY-v.y
  }
  return dist(v.p,old)
}

// Fixed upper bound on contact travel at both 30 and 144 Hz. No frame
// accumulator, random forces or third-party physics scene to serialise.
export function driveStep(g,input,dt){
  if(isBike(g.vehicles[g.driving]))return rideStep(g,input,dt)
  const v=g.vehicles[g.driving],tune=handling(v),fit=runningGear(v)
  const forwardYaw=v.yaw,start=v.p,axis=v.u,base=v.y+(v.ride||0)
  const controls=driveControls(input)
  const t=linked(g,v),tow=t&&towLoad(g,t)
  const tongue=tow?tow.mass*.115:0
  const cargo=cargoWeight(g,'boot/'+v.id)+tongue
  const kg=tune.kg+g.load+cargo+(g.partner?.ride?74:0)+(v.rack?24:0)
  const rollingMass=kg+(tow?tow.mass-tongue:0)
  let road=roadSamples(g,v,fit,tune.roughGrip),metres=0
  initialise(v,road,tune)
  // Keep footprint sweeps below half a metre even with taller gearing.
  const n=Math.max(1,Math.ceil(dt*clamp(roadSpeed(v)*2.1,120,240))),step=dt/n
  const recording=beginDrive(g,v,dt,step)
  const impact=g.carImpact,contacts=g.horde?.contacts
  for(let i=0;i<n;i++){
    const incoming=v.v,across=v.lateral
    const travel=v.tumble?slideBody(g,v,tune,road,step):planar(g,v,tune,road,rollingMass,cargo,controls,step,tow,fit)
    // A rebound can reverse the velocity before the actor sweeps run.
    // Preserve the accepted approach to the first hard contact this tick.
    if(g.carImpact!==impact&&!v.tumble&&contacts&&contacts.rebound?.time!==g.time){
      contacts.rebound={time:g.time,cut:(i+1)/n,
        from:{id:v.id,p:start,u:axis,y:base,yaw:forwardYaw},
        at:{p:v.p,u:v.u,y:v.y,yaw:v.yaw,v:incoming,lateral:across,ride:v.ride,bank:v.bank,pitch:v.pitch}}
    }
    if(v.flats&&!v.tumble)rollFlat(g,v,travel,step,fit)
    if(!v.tumble&&v.supported)roadDirt(g,v,road,travel,step)
    metres+=travel
    if(g.rolling.size){g.space.reposition(v);looseStep(g,step)}
    road=roadSamples(g,v,fit,tune.roughGrip)
    if(v.tumble)poseRoll(v,road.bank,road.pitch,road.ground)
    else suspensionStep(g,v,tune,fit,road,kg,cargo,step)
    if(v.charm)swingMirror(v,step)
    if(recording)captureStep(recording,g,v)
  }
  if(v.tumble)v.supported?.fill(0)
  else contactLoads(v,road)
  electrics(g,v,dt)
  v.surface=road.surface;v.roadLabel=road.label||null;v.grip=road.grip;v.rough=road.rough
  g.p=v.p.slice();g.y=v.y;g.yaw=v.yaw
  g.stats.driven+=metres;v.metres=(v.metres||0)+metres
  g.train('drive',.23*metres)
  g.speed=roadSpeed(v)
  v.peakSpeed=Math.max(v.peakSpeed||0,g.speed)
  g.velocity=[v.u[0]*v.v-v.u[1]*v.lateral,v.u[1]*v.v+v.u[0]*v.lateral]
  g.volume=!v.tumble&&v.hp&&v.fuel?42+Math.min(60,g.speed*1.69)+v.slip*16:Math.min(74,g.speed*2)
  if(g.cockpit&&!v.tumble){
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
