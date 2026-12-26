import {classics} from '../classics.js'

// Measured in the converted meshes, +x forward, +z to the driver's right.
// The face of each wheel sits just beyond the original baked wheel centres.
export const vehicleFit=[
  {axle:[-1.26,1.25],hub:.306,radius:.212,z:.842,lamp:[-2.135,.817,.609,.306,.144],plate:[-2.221,.517],nose:[2.142,.656,.59]},
  {axle:[-1.22,1.34],hub:.308,radius:.213,z:.82,lamp:[-2.169,.723,.733,.134,.25],plate:[-2.179,.668],nose:[2.122,.683,.584]},
  {axle:[-1.49,1.38],hub:.321,radius:.189,z:.787,lamp:[-2.10,1.013,.626,.133,.319],plate:[-2.202,.811],nose:[2.122,.824,.589]},
  {axle:[-1.24,1.28],hub:.301,radius:.248,z:.81,lamp:[-2.209,.727,.672,.187,.133],plate:[-2.218,.755],nose:[2.188,.876,.61]},
  ...classics.map(v=>v.fit)
]

// A body can be shorter, longer or wider than its donor platform.
// Use the same steering and contact geometry for the live car, tyre
// tracks and studio. The rear bogie shares a pair of suspension loads.
export function fittedGear(p){
  if(p.gearFit)return p.gearFit
  const fit=vehicleFit[p.model],front=p.axles.at(-1)
  const rear=p.tandem?(p.axles[0]+p.axles[1])*.5:p.axles[0]
  const ratio=(front-rear)/(fit.axle[1]-fit.axle[0])
  const rearRadius=p.rearRadius??(p.key==='hotrod'?p.radius*1.115:p.radius)
  return p.gearFit={...fit,axle:[rear,front],z:p.track+.11,hub:p.hub,
    rolling:[rearRadius,p.frontRadius??p.radius],single:p.key==='trike',frontWidth:p.frontWidth??p.tyreWidth,
    yawScale:Math.max(1,ratio*ratio)}
}

// The open racers have a small fly screen, not a topped windscreen. The
// driver's sight line goes above it and above the intake on the rail.
export function sightHeight({form,key,top,sill,hip,legacy,high}){
  if(form==='racer')return key==='dragster'?hip[1]+.784:Math.max(1.161,hip[1]+.762)
  const natural=sill+(top-sill)*.55
  if(legacy)return natural
  // A raised cargo roof shouldn't lift the camera away from the seat.
  return Math.min(natural,Math.max(sill+.186,hip[1]+(high?.752:form==='brass'?.756:.711)))
}

// Back of the exterior mirror in vehicle coordinates. Both the ordinary
// housing and the live cockpit reflection are positioned from this mount.
export function wingMirror(p){
  const tall=p.highCab||p.truck||p.key==='military'
  return {
    x:p.doorA-(p.sport?.252:.121),y:p.sill+(p.truck?.23:p.utility?.116:.063),
    z:p.w+(p.high?.208:.145),tall,
    h:tall?.296:p.rugged?.152:.118,d:tall?.163:.181,
    round:p.brass||p.era<1977&&!p.utility
  }
}

// Rotation axis for the right door and travel relative to the boarding
// animation. Reflect the first two components for the opposite hinge.
export const sideHinge=[0,1,0,1]
const scissor=[.165,.267,-Math.sqrt(1-.165**2-.267**2),1.148]
const gullwing=[-1,0,0,1.67]
export const hingeNames=['Factory','Side hinge','Scissor','Gullwing']
export const liftingDoors=p=>!p.open&&p.key!=='targa'&&
  (p.form==='sport'||p.key==='gt'||p.key==='fastback'||p.key==='tuner')
export function hingeMounts(p){
  if(!liftingDoors(p))return
  const {key,design,order}=p
  const standard=key==='prototype'||key==='gt'&&design.index===2||key==='hypercar'&&design.index===2?3:
    key==='supercar'&&design.index!==0||key==='hypercar'?2:1
  const choice=order.spec?.hinge||standard
  if(choice===1)return
  p.hingeY=choice===3?p.top-.012:p.sill-.171
  p.hingeZ=choice===3?p.roofW+.019:p.w
  p.motion=choice===3?gullwing:scissor
}
export function doorRotation(motion=sideHinge,side,angle){
  const [x,y,z,speed]=motion
  return [x*side,y*side,z,angle*side*speed]
}
// Same axis-angle rotation used for vertex motion, the studio camera
// bounds and the reaching hand. Coordinates are relative to the hinge.
export function swingPoint(x,y,z,[a,b,c,angle]){
  const co=Math.cos(angle),si=Math.sin(angle),dot=(a*x+b*y+c*z)*(1-co)
  return [x*co+(b*z-c*y)*si+a*dot,y*co+(c*x-a*z)*si+b*dot,z*co+(a*y-b*x)*si+c*dot]
}
