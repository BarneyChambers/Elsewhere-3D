import {nodeLines} from '../Elsewhere/src/topology.js'
import {driveDirection,driveable} from '../Elsewhere/src/traffic-rules.js'
import {add,bounds,clamp,dist,dist2,dot,hits,inShape,inside,key,linedRoute,normal,pad,segDist2,stripeSpan,sub,unit,vergeWalk,width} from './geo.js'
import {isLooseRoad,roadMaterials,roadSurface} from './road-profile.js'

// The outer lips of a shallow fork can stay together for a whole block.
// This fits within the atlas halo, including the neighbouring node used
// to divide the straight lengths between successive junctions.
const forkReach=112
const ranks={motorway:7,trunk:6,primary:5,secondary:4,tertiary:3,unclassified:2,residential:1,living_street:1}
const eligible=(f,crossings)=>{
  const t=f.tags
  const main=t.highway==='motorway'
  return f.kind==='line'&&ranks[t.highway]&&(!main||crossings)&&
    driveable(t)&&(f.atGrade||!t.bridge&&!+t.layer)&&!t.tunnel&&!t.junction&&
    !f.stratum&&!f.isle&&!f.ghost&&!f.port&&!f.transit&&!f.hydro&&!f.abbey&&!f.polder&&!f.rotary&&
    width(t)>=4&&width(t)<=(main?20:15)&&!isLooseRoad(t,f.roadSurface)
}

// Divide the space between the facing edges of the two roads.
// A four-lane road needs more of that distance than a parallel side street.
function crossWidth(rays,u){
  let w=0
  for(const {f,i,step} of rays){
    if(Math.abs(dot(u,unit(sub(f.p[i+step],f.p[i]))))<.8)w=Math.max(w,width(f.tags)/2)
  }
  return w
}

// A surveyed change of slope can be centimetres from a crossroads. Follow
// the straight through it, stopping at a real bend or the next junction.
function approach(f,i,step,nodes){
  const t=f.tags,p=f.p[i],u=unit(sub(f.p[i+step],p)),v=normal(u)
  let span=0
  let way=f,k=i,dir=step,connector=!!f.atGrade
  // A straight can carry survey points between the mouths of two
  // opposing forks. Look through those grade samples to the next turn.
  const w=width(t),one=driveDirection(t)
  const reach=w>=6.3&&w<8&&!one&&(!t.lanes||+t.lanes===2)?2*forkReach:18
  while(span<(connector?36:reach)){
    k+=dir
    const q=way.p[k]
    if(!q||dot(sub(q,p),u)<=0||Math.abs(dot(sub(q,p),v))>.04)break
    if(dist2(p,q)<=span*span)break
    span=dist(p,q)
    const next=nodes.get(key(q,100))
    if(next?.length>=3){
      // Leave 16 metres for an ordinary turn at the far end. Only two
      // opposing long forks need to share the whole straight equally.
      const clearEnd=span>32&&!connector&&next.filter(r=>
        dot(u,unit(sub(r.f.p[r.i+r.step],q)))<-.89).length<2
      span=clearEnd?span-16:span*.5
      if(connector)span+=(crossWidth(nodes.get(key(p,100)),u)-crossWidth(next,u))*.5
      break
    }
    // A mapped span may end just centimetres before a second crossing.
    if(!way.p[k+dir]&&way.source&&next?.length===2){
      const link=next.find(r=>r.f!==way&&r.f.source===way.source)
      if(!link||!way.atGrade&&!link.f.atGrade)break
      way=link.f;k=link.i;dir=link.step
      connector=true
    }
  }
  const surface=f.roadSurface||roadSurface(t)
  return {u,w:w*.5,span,walk:vergeWalk(t,f.atGrade),rank:ranks[t.highway],surface,connector,
    stripe:stripeSpan(t,w),lanes:+t.lanes||(t.highway==='motorway'?4:2),
    inbound:one!==step,oneWay:!!one,lined:linedRoute(t)&&roadMaterials[surface]<24}
}

// Offset each road edge by its own half-width. A circle tangent to both
// edges replaces the sharp intersection, with less sweep on tight streets.
function corner(centre,a,b,angle){
  if(angle<.05||angle>Math.PI+.22)return
  if(angle>Math.PI-.22)return {p:[],start:0,end:0}
  const sin=Math.sin(angle),cos=Math.cos(angle)
  const x=(b.w+a.w*cos)/sin,y=(a.w+b.w*cos)/sin
  // Nearly parallel two-way streets share a widening carriageway up
  // to the first point that can actually support an island between them.
  // Both branches must have the same two-way section at ground level.
  const fork=angle<.47
  if(fork&&(Math.abs(a.w-b.w)>.01||a.w<3.15||a.w>=4||
    [a,b].some(arm=>!arm.lined||arm.connector||arm.oneWay||arm.lanes!==2)))return
  const limit=fork?forkReach:16
  const tangent=Math.min(5.5,clamp(Math.min(a.w,b.w),2.5,4.2)*(1+cos)/sin,
    Math.min(limit,a.span)-x-.1,Math.min(limit,b.span)-y-.1)
  if(tangent<.55||Math.min(x,y)+tangent<0)return
  const start=x+tangent,end=y+tangent,r=tangent*sin/(1+cos)
  const v=normal(a.u),c=add(add(centre,a.u,start),v,a.w+r)
  const count=Math.max(3,Math.ceil((Math.PI-angle)*r/.7)),p=[]
  for(let i=0;i<=count;i++){
    const turn=(angle-Math.PI)*i/count
    p.push(add(add(c,v,-r*Math.cos(turn)),a.u,r*Math.sin(turn)))
  }
  return {p,start,end,walkA:a.walk,walkB:b.walk,centre:c,r,...(fork&&{fork:true})}
}

function layout(centre,arms,signals,crosswalks){
  arms.sort((a,b)=>Math.atan2(a.u[1],a.u[0])-Math.atan2(b.u[1],b.u[0]))
  const n=arms.length,corners=[],p=[]
  for(let i=0;i<n;i++){
    const a=arms[i],b=arms[(i+1)%n]
    let angle=Math.atan2(b.u[1],b.u[0])-Math.atan2(a.u[1],a.u[0])
    if(i===n-1)angle+=2*Math.PI
    const c=corner(centre,a,b,angle)
    if(!c)return
    corners.push(c)
  }
  const main=arms.slice().sort((a,b)=>b.rank-a.rank||b.w-a.w)[0]
  const controlled=signals.some(q=>dist2(q,centre)<.25),express=main.rank===ranks.motorway
  const local=!express&&arms.some(a=>a.connector)&&arms.every(a=>a.walk)
  for(let i=0;i<n;i++){
    const a=arms[i],left=corners[(i+n-1)%n],right=corners[i]
    // A central leg cannot belong to two different forks. Its inner
    // lip must meet the nose, never the outside kerb of a second turn.
    if(left.fork&&right.fork)return
    const depth=Math.max(left.end,right.start)
    if(depth<1||depth>a.span||depth>(left.fork||right.fork?forkReach:16))return
    const mouth=add(centre,a.u,depth),v=normal(a.u)
    if(depth>left.end+.001)p.push(add(mouth,v,-a.w))
    if(depth>right.start+.001)p.push(add(mouth,v,a.w))
    p.push(...right.p)
    a.depth=depth
    if(a.lined)a.edges=[left.end,right.start]
    if(express&&a.rank===main.rank&&a.lanes===4&&!a.oneWay&&a.lined){
      // Leave an opening wide enough for the side street at the median.
      a.opening=Math.max(arms[(i+n-1)%n].w,arms[(i+1)%n].w)+.9
    }
    a.line=Math.min(depth-.4,Math.max(main.w+1,left.end))
    const partner=right.fork&&arms[(i+1)%n]
    if(partner){
      const outer=corners[(i+1)%n].start
      const mouth=Math.max(left.end,outer,main.w+1)
      const nose=dist(centre,right.centre)-right.r
      if(express||mouth+6>nose||right.start<left.end||right.end<outer)return
      a.fork={u:unit(add(a.u,partner.u)),split:Math.max(mouth+1,nose-18)}
      a.line=mouth
    }
    if(!left.fork&&a.inbound&&a.w>=2.6&&roadMaterials[main.surface]<24){
      if(controlled)a.mark='stop'
      else if(Math.max(a.rank,partner?.rank||0)<main.rank&&main.rank>1){
        a.mark=express?'stop':'yield'
        if(express){
          a.sign=add(add(centre,a.u,left.end),v,-a.w-.84)
          a.line=Math.max(a.line,Math.min(depth-.4,main.w+2.25))
        }else if(!right.fork&&local&&left.p.length&&right.p.length&&a.line-main.w>=2.9){
          // Carry both footways over the parallel street inside its yield
          // lines. Drop the kerb at the same station as the painted bars.
          const x=a.line-1.68,mid=add(centre,a.u,x)
          if(!crosswalks.some(q=>dist2(q,mid)<5**2)){
            a.crosswalk=x
            left.ramp=right.ramp={p:mid,u:a.u}
          }
        }
      }
    }
  }
  return {centre,p,box:bounds(p),surface:main.surface,arms,corners:corners.filter(c=>c.p.length)}
}

// Work on full centre lines in the sector halo. The clipped traffic lanes
// alone lose the opposite approach when a corner straddles a sector edge.
export function planJunctions(fs,box){
  // Include the mouths and kerbs just outside the region, plus the far
  // end of a shared straight. Stay within the 272 m Land survey margin.
  const apron=8,reach=pad(box,forkReach+apron),limit=pad(reach,forkReach+16)
  // Only confirmed ground crossings may interrupt an expressway. The
  // atlas keeps the original deck and route graph for navigation.
  const crossings=fs.some(f=>f.atGrade&&ranks[f.tags.highway]&&hits(f.box,limit))
  const roads=fs.filter(f=>eligible(f,crossings)&&hits(f.box,limit))
  if(roads.length<2)return []
  const nodes=new Map(),out=[]
  for(const f of nodeLines(roads,{limit,planar:crossings}).lines){
    for(let i=0;i<f.p.length;i++){
      const p=f.p[i]
      if(!inside(p,limit))continue
      const id=key(p,100)
      if(!nodes.has(id))nodes.set(id,[])
      const rays=nodes.get(id)
      for(const step of [-1,1])if(f.p[i+step]&&dist2(p,f.p[i+step])>.0001)rays.push({f,i,step})
    }
  }
  const signals=fs.filter(f=>f.tags.highway==='traffic_signals').flatMap(f=>f.controls||f.p)
  const crosswalks=crossings?fs.filter(f=>f.tags.highway==='crossing').map(f=>f.p[0]):[]
  // Ignore incidental intersections with other roads in the same halo,
  // including when measuring how much space a nearby corner can use.
  if(crossings)for(const [id,rays] of nodes){
    if(rays.length>=3&&rays.some(r=>r.f.tags.highway==='motorway')&&!rays.some(r=>r.f.atGrade))nodes.delete(id)
  }
  for(const rays of nodes.values()){
    if(rays.length<3||rays.length>8)continue
    const centre=rays[0].f.p[rays[0].i]
    if(!inside(centre,reach))continue
    const j=layout(centre,rays.map(({f,i,step})=>approach(f,i,step,nodes)),signals,crosswalks)
    if(j&&hits(j.box,pad(box,6)))out.push(j)
  }
  return out
}

export function touchesJunction(junctions,p,margin=0){
  if(!junctions)return false
  for(const j of junctions){
    if(!inside(p,margin?pad(j.box,margin):j.box))continue
    if(inShape(p,j))return true
    if(margin&&j.p.some((a,i)=>segDist2(p,a,j.p[(i+1)%j.p.length])<margin*margin))return true
  }
  return false
}
