import {approachFinish} from './roundabout-paving.js'
import {fitRamps} from './junction-ramps.js'
import {nodeLines} from '../Elsewhere/src/topology.js'
import {driveDirection,driveable} from '../Elsewhere/src/traffic-rules.js'
import {add,bounds,clamp,cross,dist,dist2,dot,hits,inShape,inside,intersection,key,linedRoute,normal,pad,segDist2,stripeSpan,sub,unit,vergeWalk,width} from './geo.js'
import {isLooseRoad,roadMaterials,roadSurface,villageLane} from './road-profile.js'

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
function approach(f,i,step,nodes,beyondBend=false){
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
    if(next?.circleEnd){
      span-=next.circleEnd
      break
    }
    if(next?.length>=3){
      // Leave 16 metres for an ordinary turn at the far end. Only two
      // opposing long forks need to share the whole straight equally.
      const clearEnd=span>32&&!connector&&next.filter(r=>
        dot(u,unit(sub(r.f.p[r.i+r.step],q)))<-.89).length<2
      // Across a bend the other end sees a turn, so it cannot know
      // about this junction or split the distance in half. Protect its
      // full 16 m of turning space even on short connecting streets.
      span=clearEnd?span-16:beyondBend?Math.min(span*.5,span-16):span*.5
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
  const surface=f.roadSurface||roadSurface(t),village=villageLane(t)
  return {u,w:w*.5,span,walk:!village&&(f.pavedVerge||vergeWalk(t,f.atGrade)),rank:ranks[t.highway],surface,connector,
    ...(village&&{village:true}),
    stripe:stripeSpan(t,w),lanes:+t.lanes||(t.highway==='motorway'?4:2),
    inbound:one!==step,oneWay:!!one,lined:linedRoute(t)&&roadMaterials[surface]<24}
}

// Offset each road edge by its own half-width. A circle tangent to both
// edges replaces the sharp intersection, with less sweep on tight streets.
function corner(centre,a,b,angle){
  if(angle<.05||angle>Math.PI+.22)return
  // A compound junction can have slightly offset centre lines. Their
  // tangent stations belong to the surveyed approaches, not an averaged
  // centre. Project the displacement onto the two converging axes.
  const offset=a.origin&&sub(b.origin,a.origin)
  if(angle>Math.PI-.22){
    if(offset&&Math.abs(cross(offset,a.u))>.05)return
    return {p:[],start:0,end:0}
  }
  const sin=Math.sin(angle),cos=Math.cos(angle)
  const x=(b.w+a.w*cos+(offset?cross(offset,b.u):0))/sin
  const y=(a.w+b.w*cos+(offset?cross(offset,a.u):0))/sin
  // Nearly parallel two-way streets share a widening carriageway up
  // to the first point that can actually support an island between them.
  // Both branches must have the same two-way section at ground level.
  const fork=angle<.47
  if(fork&&(offset||Math.abs(a.w-b.w)>.01||a.w<3.15||a.w>=4||
    [a,b].some(arm=>!arm.lined||arm.connector||arm.oneWay||arm.lanes!==2)))return
  const limit=fork?forkReach:16
  const tangent=Math.min(5.5,clamp(Math.min(a.w,b.w),2.5,4.2)*(1+cos)/sin,
    Math.min(limit,a.span)-x-.1,Math.min(limit,b.span)-y-.1)
  if(tangent<.55||Math.min(x,y)+tangent<0)return
  const start=x+tangent,end=y+tangent,r=tangent*sin/(1+cos)
  const v=normal(a.u),c=add(add(a.origin||centre,a.u,start),v,a.w+r)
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
    if(a.bend&&Math.min(left.end,right.start)<a.bend)return
    const depth=Math.max(left.end,right.start)
    if(depth<1||depth>a.span||depth>(left.fork||right.fork?forkReach:16))return
    const mouth=add(a.origin||centre,a.u,depth),v=normal(a.u)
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
    if(!left.fork&&a.inbound&&a.w>=2.6&&roadMaterials[main.surface]<24&&(!a.village||controlled)){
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

// Two turning areas can share the same pavement. Follow actual connecting
// segments to the next crossing, including short survey samples. Nearby
// streets without a common road must remain independent.
function shortLink(ray,nodes){
  const {f,i,step}=ray,p=f.p[i],w=Math.min(7.5,width(f.tags))
  let length=0
  for(let k=i+step;f.p[k];k+=step){
    length+=dist(f.p[k-step],f.p[k])
    if(length>w)return
    const other=nodes.get(key(f.p[k],100))
    if(!other||other.length<2)return
    if(other.length>=3){
      if(dist2(p,f.p[k])>.0001)return other
      return
    }
  }
}

function groupAt(first,nodes,checked){
  const members=new Set([first]),links=new Set()
  let viable=true
  for(const rays of members){
    checked.add(rays)
    for(const ray of rays){
      if(ray.f.atGrade||ray.f.tags.highway==='motorway')viable=false
      const next=shortLink(ray,nodes)
      if(!next)continue
      links.add(ray)
      members.add(next)
    }
  }
  if(!viable||members.size<2||members.size>8)return
  const outer=[],points=[]
  for(const rays of members){
    const p=rays[0].f.p[rays[0].i]
    if(points.some(q=>dist2(p,q)>8**2))return
    points.push(p)
    for(const ray of rays)if(!links.has(ray))outer.push(ray)
  }
  if(outer.length<3||outer.length>8)return
  return {outer,points,members}
}

// Sometimes a side street changes bearing while still within the through
// carriageway. Align the two tangent points with the first exposed length.
// A bend outside that strip, a fork, or an intervening junction ends it.
function bentTurn(rays,nodes,signals,crosswalks){
  if(rays.some(({f})=>f.atGrade||f.tags.highway==='motorway'))return
  const p=rays[0].f.p[rays[0].i],arms=[],points=[p]
  for(const {f,i,step} of rays){
    const a=approach(f,i,step,nodes)
    const k=i+step,q=f.p[k],r=f.p[k+step]
    if(!r||a.span>7.5||dist2(p,q)>7.5**2||nodes.get(key(q,100))?.length!==2||
        !rays.some(b=>b.f!==f&&segDist2(q,p,b.f.p[b.i+b.step])<=(width(b.f.tags)*.5)**2)){
      arms.push({...a,origin:p})
      continue
    }
    const u=unit(sub(r,q)),change=dot(a.u,u)
    if(change<.90||change>.99999){
      arms.push({...a,origin:p})
      continue
    }
    const exposed=approach(f,k,step,nodes,true),bend=dot(sub(q,p),u)
    arms.push({...exposed,origin:add(q,u,-bend),span:exposed.span+bend,bend})
    points.push(q)
  }
  if(points.length===1)return
  const j=layout(p,arms,signals,crosswalks)
  if(singleOutline(j,points))return j
}

// Require one simple outline containing every original crossing. If any
// tangent failed to fit, retain the independent turn plans.
function singleOutline(j,points){
  if(!j||points.some(p=>!inShape(p,j)))return false
  const ps=j.p,n=ps.length
  for(let i=0;i<n;i++)for(let k=i+2;k<n;k++){
    if(i===0&&k===n-1)continue
    if(intersection(ps[i],ps[(i+1)%n],ps[k],ps[(k+1)%n]))return false
  }
  return true
}

function sharedTurns(nodes,reach,signals,crosswalks){
  const checked=new Set(),plans=new Map()
  for(const rays of nodes.values()){
    if(rays.length<3||checked.has(rays)||!inside(rays[0].f.p[rays[0].i],reach))continue
    const group=groupAt(rays,nodes,checked)
    if(!group)continue
    const {outer,points}=group
    const arms=outer.map(({f,i,step})=>({...approach(f,i,step,nodes),origin:f.p[i]}))
    // Choose a real node and retain any signal that governs this crossing.
    const centre=points.find(p=>signals.some(q=>dist2(q,p)<.25))||points[0]
    const j=layout(centre,arms,signals,crosswalks)
    if(!singleOutline(j,points))continue
    for(const member of group.members)plans.set(member,j)
  }
  return plans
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
  // The atlas has replaced these streets with a closed one-way lane.
  // Use its tangent returns directly. Keep its internal vertices out of
  // the ordinary junction solver and reserve the outer end of each mouth.
  const circles=fs.filter(f=>f.circle&&hits(f.circle.box,pad(box,6))).map(f=>({
    ...f.circle,circle:true,surface:'fresh_asphalt',id:f.id,
    arms:f.circle.arms.map(a=>approachFinish(a,roads)),
    corners:f.circle.corners.map(c=>({...c,walkA:true,walkB:true}))
  }))
  if(roads.length<2)return circles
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
  for(const f of fs)if(f.circle&&hits(f.circle.box,limit))for(const a of f.circle.arms){
    const node=nodes.get(key(a.join,100))
    if(node)node.circleEnd=a.depth-dot(sub(a.join,a.origin),a.u)+.05
  }
  const signals=fs.filter(f=>f.tags.highway==='traffic_signals').flatMap(f=>f.controls||f.p)
  const crosswalks=crossings?fs.filter(f=>f.tags.highway==='crossing').map(f=>f.p[0]):[]
  // Ignore incidental intersections with other roads in the same halo,
  // including when measuring how much space a nearby corner can use.
  if(crossings)for(const [id,rays] of nodes){
    if(rays.length>=3&&rays.some(r=>r.f.tags.highway==='motorway')&&!rays.some(r=>r.f.atGrade))nodes.delete(id)
  }
  const shared=sharedTurns(nodes,reach,signals,crosswalks)
  for(const rays of nodes.values()){
    if(rays.length<3||rays.length>8)continue
    const compound=shared.get(rays)
    if(compound){
      if(hits(compound.box,pad(box,6))&&!out.includes(compound))out.push(compound)
      continue
    }
    const centre=rays[0].f.p[rays[0].i]
    if(!inside(centre,reach))continue
    const j=layout(centre,rays.map(({f,i,step})=>approach(f,i,step,nodes)),signals,crosswalks)||
      bentTurn(rays,nodes,signals,crosswalks)
    if(j&&hits(j.box,pad(box,6)))out.push(j)
  }
  fitRamps(fs,out)
  return circles.length?out.concat(circles):out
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
