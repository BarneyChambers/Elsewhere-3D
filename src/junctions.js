import {nodeLines} from '../Elsewhere/src/topology.js'
import {direction,driveable} from '../Elsewhere/src/traffic-rules.js'
import {add,bounds,clamp,dist,dist2,dot,hits,inShape,inside,key,linedRoute,normal,pad,segDist2,sub,unit,vergeWalk,width} from './geo.js'
import {isLooseRoad,roadMaterials,roadSurface} from './road-profile.js'

const ranks={trunk:6,primary:5,secondary:4,tertiary:3,unclassified:2,residential:1,living_street:1}
const eligible=f=>{
  const t=f.tags
  return f.kind==='line'&&ranks[t.highway]&&driveable(t)&&!t.bridge&&!t.tunnel&&!+t.layer&&!t.junction&&
    !f.stratum&&!f.isle&&!f.ghost&&!f.port&&!f.transit&&!f.hydro&&!f.abbey&&!f.polder&&
    width(t)>=4&&width(t)<=15&&!isLooseRoad(t,f.roadSurface)
}

// A surveyed change of slope can be centimetres from a crossroads. Follow
// the straight through it, stopping at a real bend or the next junction.
function approach(f,i,step,nodes){
  const t=f.tags,p=f.p[i],u=unit(sub(f.p[i+step],p)),v=normal(u)
  let span=0
  for(let k=i+step;k>=0&&k<f.p.length;k+=step){
    const q=f.p[k]
    if(dot(sub(q,p),u)<=0||Math.abs(dot(sub(q,p),v))>.04)break
    span=dist(p,q)
    if(nodes.get(key(q,100))?.length>=3){span*=.5;break}
    if(span>18)break
  }
  const surface=f.roadSurface||roadSurface(t)
  return {u,w:width(t)*.5,span,walk:vergeWalk(t),rank:ranks[t.highway],surface,
    inbound:direction(t)!==step,oneWay:!!direction(t),lined:linedRoute(t)&&roadMaterials[surface]<24}
}

// Offset each road edge by its own half-width. A circle tangent to both
// edges replaces the sharp intersection, with less sweep on tight streets.
function corner(centre,a,b,angle){
  if(angle<.78||angle>Math.PI+.22)return
  if(angle>Math.PI-.22)return {p:[],start:0,end:0}
  const sin=Math.sin(angle),cos=Math.cos(angle)
  const x=(b.w+a.w*cos)/sin,y=(a.w+b.w*cos)/sin
  const tangent=Math.min(5.5,clamp(Math.min(a.w,b.w),2.5,4.2)*(1+cos)/sin,a.span-x-.1,b.span-y-.1)
  if(tangent<.55||Math.min(x,y)+tangent<0)return
  const start=x+tangent,end=y+tangent,r=tangent*sin/(1+cos)
  const v=normal(a.u),c=add(add(centre,a.u,start),v,a.w+r)
  const count=Math.max(3,Math.ceil((Math.PI-angle)*r/.7)),p=[]
  for(let i=0;i<=count;i++){
    const turn=(angle-Math.PI)*i/count
    p.push(add(add(c,v,-r*Math.cos(turn)),a.u,r*Math.sin(turn)))
  }
  return {p,start,end,walkA:a.walk,walkB:b.walk,centre:c,r}
}

function layout(centre,arms,signals){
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
  const controlled=signals.some(q=>dist2(q,centre)<.25)
  for(let i=0;i<n;i++){
    const a=arms[i],left=corners[(i+n-1)%n],right=corners[i]
    const depth=Math.max(left.end,right.start)
    if(depth<1||depth>16||depth>a.span)return
    const mouth=add(centre,a.u,depth),v=normal(a.u)
    if(depth>left.end+.001)p.push(add(mouth,v,-a.w))
    if(depth>right.start+.001)p.push(add(mouth,v,a.w))
    p.push(...right.p)
    a.depth=depth
    if(a.lined)a.edges=[left.end,right.start]
    a.line=Math.min(depth-.4,Math.max(main.w+1,left.end))
    if(a.inbound&&a.w>=2.6&&roadMaterials[main.surface]<24){
      if(controlled)a.mark='stop'
      else if(a.rank<main.rank&&main.rank>1)a.mark='yield'
    }
  }
  return {centre,p,box:bounds(p),surface:main.surface,arms,corners:corners.filter(c=>c.p.length)}
}

// Work on full centre lines in the sector halo. The clipped traffic lanes
// alone lose the opposite approach when a corner straddles a sector edge.
export function planJunctions(fs,box){
  const reach=pad(box,24),limit=pad(reach,24)
  const roads=fs.filter(f=>eligible(f)&&hits(f.box,limit))
  if(roads.length<2)return []
  const nodes=new Map(),out=[]
  for(const f of nodeLines(roads,{limit}).lines){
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
  for(const rays of nodes.values()){
    if(rays.length<3||rays.length>4)continue
    const centre=rays[0].f.p[rays[0].i]
    if(!inside(centre,reach))continue
    const j=layout(centre,rays.map(({f,i,step})=>approach(f,i,step,nodes)),signals)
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
