import {add,sub,dot,normal,rect} from './geo.js'

// Horizontal metres in the fitted well. x points into the first flight.
// The worker stores plain data only. Derive frames, never ship closures.
export const local=(s,p)=>[dot(sub(p,s.p),s.u),dot(sub(p,s.p),s.v)]
export const onStair=(s,x,z)=>add(add(s.p,s.u,x),s.v,z)
export const arc=3*Math.PI/4
export const spiralPoint=(s,angle,r)=>onStair(s,s.half+r*Math.cos(angle),r*Math.sin(angle))
// Bottom of the pendant, relative to the upper deck. Account for the
// head reaching towards the next tread and for the diameter of the shade.
// Only a straight or a winding, single-storey climb has an overhead drop.
export function pendantHeight(s){
  const t=s.kind==='wind'
    ?.5+Math.asin((.22+.152)/(.559*s.half))/(2*arc)
    :.396+(.22+.189+.03)/s.run
  const tread=Math.min(1,Math.ceil(t*s.steps)/s.steps)
  return Math.max(1.751+(s.design.seed%257)/1024,2.187-s.rise*(1-tread))
}
// First tread under which the supporting steel gives a full head height.
export const windClear=s=>s.design.frame==='stone'
  ?Math.ceil(s.steps*2.284/s.rise):Math.floor(s.steps*2.31/s.rise)
export function spiralTangent(s,angle){
  const a=Math.sin(angle),b=Math.cos(angle)
  return [s.u[0]*a-s.v[0]*b,s.u[1]*a-s.v[1]*b]
}
// A winding corner shares one continuous walking line with both
// flights. x is travel along that line and z is the offset to the right.
// Extending the tangents past either portal lets a leading shoe land on
// the deck before the trailing shoe has left the last tread.
export function turnTravel(s,x,z){
  const a=x-s.run,b=z-s.half+s.turn,r=s.turn*.5
  if(a<0)return [x,b-r]
  if(b<0)return [s.run+Math.PI*.5*r-b,a-r]
  return [s.run+r*Math.atan2(a,b),Math.hypot(a,b)-r]
}
export function turnPoint(s,x,z=0){
  const r=s.turn*.5,a=x-s.run,L=s.half-s.turn,d=a-Math.PI*r*.5
  if(a<=0)return onStair(s,x,L+r+z)
  if(d>=0)return onStair(s,s.run+r+z,L-d)
  return onStair(s,s.run+(r+z)*Math.sin(a/r),L+(r+z)*Math.cos(a/r))
}
export function turnTangent(s,x){
  const a=Math.max(0,Math.min(Math.PI/2,(x-s.run)*2/s.turn))
  return add(s.u.map(t=>t*Math.cos(a)),s.v,-Math.sin(a))
}
export const lowerRise=s=>s.winders?s.rise*s.steps/(2*s.steps+s.winders):s.rise*.5
const reverse=u=>[-u[0],-u[1]]
export function inWell(s,p,pad=0){
  const [x,z]=local(s,p)
  if(x< -pad||x>s.length+pad||Math.abs(z)>s.half+pad)return false
  if(s.kind==='elbow')return x>=s.run-pad||z>=s.half-s.turn-pad
  if(s.kind==='wind'){
    const a=x-s.half
    return a*a+z*z<=(s.half+pad)**2&&Math.abs(z)+a>=-Math.SQRT2*pad
  }
  return true
}
export function wellOpening(s){
  const {half:w,length:l,run:r}=s
  if(s.kind==='elbow'){
    const z=w-s.turn-.014
    return [[-.013,z],[r-.013,z],[r-.013,-w-.014],[l+.013,-w-.014],[l+.013,w+.014],[-.013,w+.014]]
      .map(([x,t])=>onStair(s,x,t))
  }
  if(s.kind==='wind')return [onStair(s,w,0),...Array.from({length:2*s.steps+1},(_,i)=>
    spiralPoint(s,arc*(i/s.steps-1),w+.014))]
  return rect(onStair(s,l*.5,0),s.u,l+.026,2*w+.028)
}

// Each flight faces uphill. The same basis drives the mesh, the foot
// solver and the test probe which compares the two at every nosing.
export function flightList(s){
  const {run,half:w,turn:b,rise,steps,gap=0}=s
  const f=(x,z,u,half,base,h,outer=1)=>({
    p:onStair(s,x,z),u,v:normal(u),run,half,base,rise:h,steps,outer
  })
  const h=lowerRise(s)
  if(s.kind==='wind')return []
  if(s.kind==='straight')return [f(0,0,s.u,w,0,rise)]
  if(s.kind==='elbow')return [
    f(0,w-b/2,s.u,b/2,0,h),f(run+b/2,w-b,reverse(s.v),b/2,rise-h,rise-(rise-h))]
  if(s.kind==='fork'){
    const v=s.split,t=(v+w)/2,a=(w-v)/2
    return [f(0,0,s.u,v,0,h,0),f(run,-t,reverse(s.u),a,h,h),f(run,t,reverse(s.u),a,h,h,-1)]
  }
  const t=(gap+w)/2,a=(w-gap)/2
  return [f(0,t,s.u,a,0,h),f(run,-t,reverse(s.u),a,h,h)]
}

export function shaftEntry(s,level,back=.955){
  if(level&&s.kind==='straight')return {p:onStair(s,s.length+back,0),u:reverse(s.v),out:reverse(s.u)}
  if(level&&s.kind==='elbow')return {p:onStair(s,s.run+s.turn/2,-s.half-back),u:reverse(s.u),out:s.v}
  return {p:onStair(s,-back,s.kind==='elbow'?s.half-s.turn/2:0),u:s.v,out:s.u}
}

export function approaches(s){
  if(s.kind==='straight'||s.kind==='elbow')return [shaftEntry(s,0,.73).p,shaftEntry(s,1,.73).p]
  const z=s.kind==='fork'?(s.split+s.half)/2:.7
  const lanes=s.kind==='fork'?[-z,0,z]:[-z,z]
  return lanes.map(k=>onStair(s,-.73,k))
}

export function route(s,direction,side=-1){
  const {half:w,run:r,turn:b,gap=0}=s
  const p=(x,z)=>onStair(s,x,z)
  let points
  if(s.kind==='straight')points=[p(-.853,0),p(-.04,0),p(r+.04,0),p(r+.978,0)]
  else if(s.winders){
    const a=r/s.steps
    points=[p(-.853,w-b/2),p(-.04,w-b/2)]
    for(let i=0;i<=2*s.winders;i++)points.push(turnPoint(s,r+i*a*.5))
    points.push(p(r+b/2,-w),p(r+b/2,-w-1.012))
  }else if(s.kind==='elbow'){
    const t=w-b/2,x=r+b/2
    points=[p(-.853,t),p(-.04,t),p(r+.147,t),p(x-.124,t-.124),p(x,t-b/2-.147),p(x,-w),p(x,-w-1.012)]
  }else if(s.kind==='wind'){
    const radius=s.walkRadius
    points=[p(-.849,.533),p(-.023,.316)]
    for(let i=0;i<=s.steps;i++)points.push(spiralPoint(s,arc*(1-2*i/s.steps),radius))
    points.push(p(-.023,-.316),p(-1.016,-.533))
  }else{
    const fork=s.kind==='fork',a=fork?0:(w+gap)/2,c=fork?side*(s.split+w)/2:-a
    points=[[-.853,a],[-.036,a],[r+.179,a],[r+.638,a*.81+c*.19],[r+.733,(a+c)*.5],
      [r+.638,a*.19+c*.81],[r+.179,c],[-.045,c],[-1.108,c]].map(([x,z])=>p(x,z))
  }
  return direction<0?points.reverse():points
}

// Floor and circulation masks include the relevant arrival aprons. Keep
// the inside corner of the L available to the furniture and wall solvers.
export function stairRects(s,back=0){
  const {half:w,run:r,turn:b,length:l}=s
  const box=(a,z,c,t)=>({p:onStair(s,(a+c)/2,(z+t)/2),u:s.u,w:c-a,d:t-z})
  if(s.kind==='elbow')return [box(-back,w-b,r,w),box(r,-w-back,l,w)]
  return [box(-back,-w,s.kind==='straight'?l+back:l,w)]
}
export function reserved(s,p,u,w,d,pad=.23){
  if(!s)return false
  // Separating axes for the candidate fixture and the stair plus its lobby.
  const v=normal(u)
  const hit=(center,a,b)=>{
    const delta=sub(p,center)
    for(const axis of [s.u,s.v,u,v]){
      const r=a*Math.abs(dot(s.u,axis))+b*Math.abs(dot(s.v,axis))
      const h=w*.5*Math.abs(dot(u,axis))+d*.5*Math.abs(dot(v,axis))
      if(Math.abs(dot(axis,delta))>=r+h)return false
    }
    return true
  }
  if(s.kind==='elbow')return stairRects(s,1.864).some(box=>hit(box.p,box.w/2+pad,box.d/2+pad))
  const end=s.length+(s.kind==='straight'?1.864:0)
  return hit(onStair(s,(end-1.864)/2,0),(end+1.864)/2+pad,s.half+pad)
}

// The rear support can be seen through but blocks movement. Derive the
// height of its connections from the same pitch as the adjacent shoes.
export function braceFrame(s){
  const {frame,open}=s.design
  if(!s.bay||!open||!['steel','timber','cane'].includes(frame))return null
  const h=s.rise*(1-s.bay/s.run/(s.kind==='straight'?1:2))
  const top=h-(frame==='steel'?.186:frame==='cane'?.119:.174)
  return {top,offset:frame==='steel'?.083:frame==='cane'?.129:.082,
    low:.136,high:top-.221,radius:frame==='steel'?.022:.035}
}

// The player below a return stair stands on the ground floor. An actor
// directly above, in the same horizontal footprint, stays on the flight.
export function beneath(s,p,ref){
  if(!s||ref==null||ref>s.y+1.06)return false
  if(s.kind==='wind'){
    const [x,z]=local(s,p)
    return inWell(s,p)&&Math.atan2(z,x-s.half)<arc*(1-2*windClear(s)/s.steps)
  }
  if(!s.bay)return false
  const [x,z]=local(s,p),w=s.half
  if(x<0||x>s.length||Math.abs(z)>w)return false
  if(s.kind==='straight')return x>=s.length-s.bay-.023
  if(s.kind==='elbow')return x>=s.run&&z<=-w+s.bay+.023
  return x<=s.bay+.023&&(s.kind==='fork'?Math.abs(z)>=s.split:z<0)
}
export const onFlight=(s,p,y,pad=0)=>!!s&&inWell(s,p,pad)&&!beneath(s,p,y)
