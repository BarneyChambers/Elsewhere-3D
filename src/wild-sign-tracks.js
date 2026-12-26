import {dist2,width,clamp} from './geo.js'
import {isLooseRoad} from './road-profile.js'
import {pavedGround} from './wild-signs.js'

// The renderer observes the same moving poses in solo play and on a
// dedicated client. No replicated state, random draws or saved positions.
export const printLimit=128
const trails=new WeakMap()
const blank=[]
const hoof={shape:1,length:.106,breadth:.076,stride:.57}
const tracks={
  'roe-deer':hoof,reindeer:hoof,sheep:hoof,pig:hoof,
  moose:{shape:1,length:.144,breadth:.101,stride:.78},
  'dairy-cow':{shape:1,length:.136,breadth:.103,stride:.69},
  'red-fox':{shape:2,length:.087,breadth:.072,stride:.43},
  'mountain-hare':{shape:3,length:.208,breadth:.112,stride:1.29}
}
export const printShape=kind=>tracks[kind]?.shape
export const forgetPrints=wildlife=>trails.delete(wildlife)
export const animalPrints=g=>trails.get(g.wildlife)?.marks??blank

function stamp(g,state,a,track,dx,dz,side){
  const {space}=g
  const lateral=track.shape===3?0:side*a.radius*.25
  const p=[a.p[0]-dz*lateral,a.p[1]+dx*lateral],d=space.get(p)
  if(!d||space.room(p)||space.water(p))return
  const road=space.road(p)
  const hard=pavedGround(d,p)||road&&road.d<width(road.feature.tags)*.5&&!isLooseRoad(road.feature.tags,road.feature.roadSurface)
  const snow=g.packSnow>(hard?.78:.32)
  if(!snow&&(hard||['concrete','paving','bare_rock','asphalt'].includes(d.env?.cover)))return
  const y=space.height(p)
  if(Math.abs(a.y-y)>.16||!Number.isFinite(y)||space.publicFloor(p,y))return
  const w=track.breadth*a.size,h=track.length*a.size
  const ux=-dz*w,uz=dx*w,vx=dx*h,vz=dz*h
  const slope=(x,z)=>{
    const q=[p[0]+x,p[1]+z],r=[p[0]-x,p[1]-z]
    if(!space.get(q)||!space.get(r))return
    const delta=(space.height(q)-space.height(r))*.5
    if(Math.abs(delta)<Math.hypot(x,z)*.65)return delta
  }
  const sx=slope(ux,uz),sz=slope(vx,vz)
  if(sx===undefined||sz===undefined)return
  const damp=g.wet>.44||d.env?.biome==='wetland'
  const life=snow?152:damp?103:60
  state.marks.push({kind:a.kind,id:a.id,p,y,sx,sz,ux,uz,vx,vz,angle:Math.atan2(dx,-dz),
    shape:track.shape,snow,damp,running:!!a.alert,life,fresh:1,level:d.wetLimit})
}

// Accumulate weather exposure, never recalculate it from today's weather.
// A clear spell cannot restore prints already washed away by a storm.
export function samplePrints(g){
  const w=g.wildlife
  if(!w?.animals||g.benchmark||g.mode==='horde')return blank
  let state=trails.get(w)
  if(g.photo)return state?.marks??blank
  if(!state||g.time<state.t||g.clock<state.clock){
    state={t:g.time,clock:g.clock,marks:[],steps:new WeakMap()}
    trails.set(w,state)
  }else if(g.time-state.t<.066&&g.clock-state.clock<1)return state.marks
  const delta=Math.max(g.time-state.t,g.clock-state.clock)
  const erosion=delta*(1+5*(g.rain||0)+2*(g.snow||0))
  const {marks}=state
  state.t=g.time;state.clock=g.clock
  let n=0
  for(const f of marks){
    f.fresh-=erosion/f.life
    if(f.fresh<=0||dist2(f.p,g.p)>58**2||f.snow&&g.packSnow<.15)continue
    const d=g.space.get(f.p)
    if(!d||f.level!==d.wetLimit&&g.space.water(f.p))continue
    f.level=d.wetLimit
    marks[n++]=f
  }
  marks.length=n
  if(g.flight||g.pilot||g.trainTrip)return marks
  for(const a of w.animals){
    const track=tracks[a.kind]
    if(!track||a.down||a.air||dist2(a.p,g.p)>45**2||Math.abs(a.y-g.y)>12)continue
    const prev=state.steps.get(a)
    if(!prev||delta>2||g.time-prev.seen>.5){
      state.steps.set(a,{x:a.p[0],z:a.p[1],seen:g.time,side:a.id%2?1:-1})
      continue
    }
    prev.seen=g.time
    const dx=a.p[0]-prev.x,dz=a.p[1]-prev.z,span=dx*dx+dz*dz
    const stride=track.stride*a.size*(a.alert?1.26:1)
    if(span<stride*stride)continue
    prev.x=a.p[0];prev.z=a.p[1];prev.side*=-1
    if(span>2.8**2)continue
    const scale=1/Math.sqrt(span)
    stamp(g,state,a,track,dx*scale,dz*scale,prev.side)
  }
  if(marks.length>printLimit)marks.splice(0,marks.length-printLimit)
  return marks
}

const corners=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1]
export function drawPrints(g,origin,vertices,stamp,n){
  const [ox,oz]=origin
  for(const f of samplePrints(g)){
    const d=dist2(g.p,f.p)
    if(d>24**2)continue
    const fade=clamp((24**2-d)/270)*clamp(f.fresh*1.45)
    // The integral part selects the footprint and the fraction is opacity.
    // Existing boot soles always have magnitude below one.
    const ink=(f.snow?1:-1)*(f.shape+fade*(f.snow?.76:f.damp?.73:.58))
    for(let i=0;i<12;i+=2){
      const x=corners[i],z=corners[i+1]
      vertices.setXYZ(n,f.p[0]-ox+f.ux*x+f.vx*z,f.y+f.sx*x+f.sz*z+.009,f.p[1]-oz+f.uz*x+f.vz*z)
      stamp.setXYZ(n++,x,z,ink)
    }
  }
  return n
}
