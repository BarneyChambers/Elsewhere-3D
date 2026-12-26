import {Space} from '../space.js'
import {GRID,SIZE,tileKey,facing,line} from '../geo.js'
import {driveStep} from '../chassis.js'
import {coachPlan,commissioned,footprint} from '../coach/plan.js'
import {buildOrder,orderVehicle} from '../coach/catalogue.js'
import {isBike,cycleIndex} from '../cycles/catalogue.js'
import {settleBike} from '../cycles/contact.js'
import {carSpec} from '../range.js'
import {crashes,followThrough,recordingLimit} from './record.js'

export const bodies=['sedan','estate','dually','overland','hypercar','panel','trike','hatch']
export const strips=['Dry asphalt','Wet asphalt','Packed snow','Gravel','Dirt']
export const speeds=[20,40,60,80,100,120,-20,-40]
export const angles=[0,30,60,90,135,180,-45,-90]
export const offsets=[0,-.54,.54,'left','right']
export function positionName(m){
  if(typeof m==='string')return m==='left'?'Graze left':'Graze right'
  return m===0?'Centre':m<0?'54 cm left':'54 cm right'
}
export const slopes=[
  ['Level',0,0],['Up 10%',.1,0],['Down 10%',-.1,0],['Up 16%',.16,0],['Down 16%',-.16,0],
  ['Falls left 8%',0,.08],['Falls right 8%',0,-.08]
]
export const standardTrial={car:'estate',bike:'superbike',speed:80,angle:0,offset:0,road:0,grade:0}
const noop=()=>{}

export function testVehicle(model,p,yaw){
  // The design code in the ID includes the selected body and fittings.
  // Use new parts. No live fuel, tools, wear or cargo can enter the strip.
  const v=typeof model==='string'?orderVehicle(buildOrder('Impact strip',model),'strip'):
    {id:model.id,source:model.source,scheme:model.scheme,variant:model.variant,operator:model.operator,
      model:model.model,finish:model.finish,livery:model.livery,military:model.military,fleet:model.fleet}
  return {...v,p,u:facing(yaw),yaw,y:0,v:0,hp:100,fuel:100}
}
export const stripFinish=road=>road===3?'gravel':road===4?'dirt':'asphalt'
export function course(roadSurface,rise,bank,sign,wide=false){
  const space=new Space()
  // The whole pad has the requested surface. A side impact can carry a
  // bike far outside a normal street, especially with a wet crossfall.
  const f={...line('strip',[[0,-SIZE*4],[0,SIZE*4]],{highway:'primary',width:SIZE*4}),roadSurface}
  const side=wide?1:0
  for(let col=-side;col<=side;col++)for(let segment=-side;segment<=3;segment++){
    const i=-segment*sign
    const heights=new Float32Array((GRID+1)**2)
    if(rise||bank)for(let r=0;r<=GRID;r++)for(let k=0;k<=GRID;k++){
      const x=SIZE*(col+k/GRID-.5),z=SIZE*(i+r/GRID-.5)
      heights[r*(GRID+1)+k]=x*bank-z*rise*sign
    }
    space.add({key:tileKey(col,i),origin:[col*SIZE,i*SIZE],heights,features:[f],rooms:[],solids:[],doors:[],wrecks:[]})
  }
  return space
}
export function testWorld(a,b,space,wet,snow){
  a.y=space.height(a.p);b.y=space.height(b.p)
  const g={space,mode:'explore',testStrip:true,town:'Test strip',driving:a.id,p:a.p.slice(),y:a.y,camYaw:0,yaw:0,clock:720,
    time:0,load:0,day:1,stats:{driven:0},wet,packSnow:snow,
    vehicles:{[a.id]:a,[b.id]:b},cache:{},caravans:{},fallingBikes:new Set(),rolling:new Map(),
    horde:{hear:noop},sound:noop,train:noop,message:noop,
    damageCar(n){a.hp=Math.max(0,a.hp-n*(carSpec(a).damageScale??1))}}
  settleBike(space,b,coachPlan(b))
  space.setDynamic([a,b].map(v=>({...v,vehicle:v,...footprint(v)})))
  return g
}
export function validTrial(a,preview){
  return (bodies.includes(a.car)||a.car==='current'&&preview&&!isBike(preview))&&
    (cycleIndex.has(a.bike)||a.bike==='current'&&isBike(preview))&&
    speeds.includes(a.speed)&&angles.includes(a.angle)&&offsets.includes(a.offset)&&
    Number.isInteger(a.road)&&!!strips[a.road]&&Number.isInteger(a.grade)&&!!slopes[a.grade]
}

// Measure ten centimetres in from the actual outer edge. A crosswise
// bike presents its full length. On an outfit the chair can be the
// closest point even though the wheel track is well outside the car.
function position(a,b,offset){
  if(typeof offset==='number')return offset
  const half=commissioned(a)?footprint(a).d*.5-.066:carSpec(a).halfWidth
  const {w,d,offset:chair=0}=footprint(b)
  const reach=.5*(w*Math.abs(b.u[0])+d*Math.abs(b.u[1]))
  return (offset==='left'?-1:1)*(half+reach-.1)+b.u[1]*chair
}

// The same drive and loose-body solvers as the street, on an isolated
// straight. Approach at a governed speed, then coast without braking.
export function runTrial(setup=standardTrial,preview){
  if(!validTrial(setup,preview))return
  const {car,bike,angle,offset,speed,road,grade}=setup
  const [,rise,bank]=slopes[grade]
  const space=course(stripFinish(road),rise,bank,Math.sign(speed))
  const pace=speed/3.6,lead=4+Math.abs(pace)*.7
  const a=testVehicle(car==='current'?preview:car,[0,Math.sign(pace)*lead],0)
  const b=testVehicle(bike==='current'?preview:bike,[0,0],angle*Math.PI/180)
  b.p[0]=position(a,b,offset)
  const g=testWorld(a,b,space,Number(road===1),Number(road===2))
  const dt=1/120,keys={}
  let clip
  for(let i=0;i<(recordingLimit+2)/dt;i++){
    if(!clip)a.v=pace
    g.time+=dt
    driveStep(g,keys,dt)
    clip??=crashes(g)[0]
    if(!clip&&g.time>1.8)break
    if(clip?.ended&&(clip.ended!=='At rest'||g.time>=clip.start+clip.end+followThrough))break
  }
  if(clip)clip.trial={...setup}
  return clip
}
