import {settleBike} from './cycles/contact.js'
import {isBike} from './cycles/catalogue.js'
import {series} from './range.js'
import {bodyPoint} from './body-style.js'
import {wreckHeight} from './wreck-body.js'
import {poseRoll} from './rollover.js'
import {lowered} from './tyre-condition.js'
import {classics} from './classics.js'
import {add,normal,clamp,mix} from './geo.js'

import {vehicleFit} from './coach/mounts.js'
import {coachPlan,upperProfile,rackPosition,runningGear} from './coach/plan.js'
import {cargoHeight} from './coach/clearance.js'
export {vehicleFit,runningGear}

// Plane of best fit through the four tyre contact points, correcting for
// asymmetric wheelbase. A hub can straddle a still-streaming neighbour.
export function suspension(space,v,fit){
  if(isBike(v))return settleBike(space,v,coachPlan(v))
  if(v.military||Number.isInteger(v.variant))fit=runningGear(v)
  const [rear,front]=fit.axle,width=fit.z-.11
  const side=normal(v.u)
  const elevation=(x,z)=>{
    const p=add(add(v.p,v.u,x),side,z)
    return space.get(p)?space.height(p,v.y):v.y
  }
  const a=elevation(rear,-width)-lowered(v,fit,0),b=elevation(rear,width)-lowered(v,fit,1)
  const track=fit.single?0:width
  const c=elevation(front,-track)-lowered(v,fit,2),d=elevation(front,track)-lowered(v,fit,3)
  const rise=(c+d-a-b)*.5/(front-rear)
  v.pitch=clamp(Math.atan(rise),-.43,.43)
  v.bank=clamp(Math.atan((a-b+c-d)*.5/(width+track)*Math.cos(v.pitch)),-.32,.32)
  v.ride=clamp((a+b+c+d)*.25-rise*(front+rear)*.5-v.y,-.36,.36)-.013
  if(v.tumble)poseRoll(v,v.bank,v.pitch,v.y+v.ride)
}

// Samples through the actual converted car bodies, in vehicle
// metres. +X runs toward the bonnet, +Z across the body to its right.
// Pickups have a separate low cargo bed and a vertical rear cab wall.
const profiles=[
  [-2.1,1.04,-1.67,1.09,-1,1.39,-.65,1.41,0,1.4,.38,1.35,1,.99,1.67,.93,2.13,.81],
  [-2.1,1,-1.61,1.42,-1.34,1.45,.37,1.45,.95,1,1.64,.93,2.13,.86],
  [-2.1,1.52,-1.8,1.92,-1.4,1.96,0,1.96,.57,1.86,1.36,1.28,2.13,1.05],
  [.3,1.85,.68,1.87,1.35,1.87,1.82,1.63,2.13,1.28],
  [-2.1,.56,-1.4,.92,-.82,1.4,.39,1.38,.9,.91,1.8,.88,2.12,.79],
  [-2.1,1.21,-1.77,1.7,-1.5,1.76,-.54,1.76,.49,1.69,1.02,1.17,2.1,1.09],
  [-.43,1.66,-.21,1.76,.49,1.77,.79,1.66,1.04,1.31,2.11,1.22],
  [-2.1,1.56,-1.8,2.03,-1.4,2.09,1.14,2.09,1.54,2.06,1.93,1.47,2.12,1.29],
  ...classics.map(v=>v.profile)
]
// Fitted luggage carriers. The visible rails and the climbable lid share
// these dimensions including the shorter elevated cab on the pickup.
export const carriers=[
  {x:-.371,length:1.37,h:1.418},
  {x:-.586,length:1.87,h:1.465},
  {x:-.612,length:2.16,h:1.979},
  {x:.934,length:1.02,h:1.885},
  ...classics.map(v=>v.carrier)
]
const cab=[0,0,0,.302,0,0,-.46,0]
const beds=[0,0,0,.775,0,0,.65,0]
const shells=new Map()
function shaped(v,k){
  const model=series(v)
  if(!model.shape)return null
  let shell=shells.get(model)
  if(shell)return shell
  const p=profiles[k],curve=[]
  for(let j=0;j<p.length;j+=2){
    const [x,y]=bodyPoint(model.shape,p[j],p[j+1])
    curve.push(x,y)
  }
  const {x,h,length}=carriers[model.model]
  const [cx,cy]=bodyPoint(model.shape,x,h)
  shell={curve,carrier:{x:cx,h:cy,length}}
  shells.set(model,shell)
  return shell
}
// Kept for the original unnumbered save records and the GLB survey.
// A survey may have a variant but must never sample a new coach body.
export function surveyPlatform(v,wreck=false){
  // Wrecks keep slots 4–7 in the walkable profiles.
  const model=v.model||0
  const k=wreck?4+model%4:model>=4?model+4:model
  const style=wreck?null:shaped(v,k)
  return {v,k,wreck,cab:beds[k]&&style?style.curve[0]:cab[k]||0,bed:beds[k]||0,style}
}
export function platform(v,wreck=false){
  if(wreck?v.id==null:!Number.isInteger(v.variant))return surveyPlatform(v,wreck)
  const p=coachPlan(v,wreck)
  const style=p.deckStyle??={curve:upperProfile(p),carrier:rackPosition(p)}
  const k=wreck?4+(v.model||0)%4:p.model<4?p.model:p.model+4
  const bed=p.bed||p.troopBed
  return {v,k,wreck,style,plan:p,cab:bed?p.rear:0,bed:bed?p.bedY:0,span:p.L*.5,radius:p.w}
}
export function parked(deck,driver){
  return deck&&!deck.plan?.cycle&&!deck.v.traffic&&deck.v.id!==driver&&!deck.v.rolling&&!deck.v.tumble&&Math.abs(deck.v.v||0)<.05
}
export function shell(deck,x,z){
  if(deck.v.rack&&!deck.wreck){
    const carrier=deck.style?.carrier||carriers[deck.v.model||0]
    if(Math.abs(x-carrier.x)<carrier.length*.5&&Math.abs(z)<.629)return carrier.h+.338
  }
  if(deck.plan&&!deck.wreck&&(deck.plan.kit.rack||deck.plan.payload.duty||deck.bed)){
    const load=cargoHeight(deck.plan,x,z)
    if(load!=null)return load
  }
  if(deck.bed&&x<deck.cab)return deck.wreck?wreckHeight(2,x,deck.bed,z):deck.bed
  const a=deck.style?.curve||profiles[deck.k]
  let i=2
  while(i<a.length-2&&x>a[i])i+=2
  const h=mix(a[i-1],a[i+1],clamp((x-a[i-2])/(a[i]-a[i-2])))
  const top=h-.024*clamp((z/.53)**2)
  return deck.wreck?wreckHeight(deck.k-4,x,top,z):top
}
// Invert the same YZX suspension rotation as the renderer. The body
// tilts around the axle plane, so both feet and ledges shift horizontally
// as a function of height. The local profile is piecewise linear.
export function roofAt(space,deck,p){
  const {v}=deck
  if(v.ride===undefined||v.pitch===undefined)suspension(space,v,vehicleFit[v.model||0])
  const dx=p[0]-v.p[0],dz=p[1]-v.p[1]
  const u=v.u[0]*dx+v.u[1]*dz,w=v.u[0]*dz-v.u[1]*dx
  const cp=Math.cos(v.pitch),cb=Math.cos(v.bank),tp=Math.tan(v.pitch),tb=Math.tan(v.bank)
  // Start at the upper surface. On a graded pickup the back of the
  // cab can project over the bed, and the upper face is encountered first.
  let x=u,z=w,h=deck.bed?(deck.style?.curve||profiles[deck.k])[1]:shell(deck,u,w)
  for(let k=0;k<3;k++){
    x=u/cp+tp*(h/cb-w*tb)
    z=w/cb-h*tb
    h=shell(deck,x,z)
  }
  return {x,z,y:v.y+v.ride+u*tp+(h/cb-w*tb)/cp,span:deck.span,radius:deck.radius}
}
export function roofPoint(space,deck,x,z){
  const {v}=deck
  if(v.ride===undefined||v.pitch===undefined)suspension(space,v,vehicleFit[v.model||0])
  const h=shell(deck,x,z),b=Math.cos(v.bank),s=Math.sin(v.bank)
  return add(add(v.p,v.u,x*Math.cos(v.pitch)-Math.sin(v.pitch)*(b*h-s*z)),normal(v.u),s*h+b*z)
}
export const onRoof=({x,z,span=2.23,radius=.882})=>Math.abs(x)<=span-.236&&Math.abs(z)<=radius-.208

// The four side walls protect a camera approaching from outdoors. When
// orbiting from above, also sweep the body profile under the camera path.
export function roofCamera(g,start,y,end,rise,limit){
  const deck=g.space.decks.get(g.vault?.support||g.support)
  if(!deck)return limit
  const dx=end[0]-start[0],dz=end[1]-start[1]
  const steps=Math.ceil(Math.hypot(dx,dz,rise)*limit/.128)
  for(let i=1;i<=steps;i++){
    const t=limit*i/steps
    const loc=roofAt(g.space,deck,[start[0]+dx*t,start[1]+dz*t])
    if(Math.abs(loc.x)>(deck.span??2.23)-.02||Math.abs(loc.z)>(deck.radius??.882)+.068)continue
    if(y+rise*t<loc.y+.19)return limit*(i-1)/steps
  }
  return limit
}
