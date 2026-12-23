import {at,basis,TAU} from './geo.js'
import {socket} from './lamp-impact.js'
import {streetQuarter} from './russian-streets.js'
import {T} from './surfaces.js'

const iron=0x283737,black=0x2b2e2d,brass=0xad8144,chalk=0xe8e0c8
const hexagon=ring(6),octagon=ring(8)
function ring(n){
  return Array.from({length:n},(_,i)=>{
    const a=(.5-i)*TAU/n
    return [Math.cos(a),Math.sin(a)]
  })
}

// The socket stays in the ground. Join painted sections edge to edge
// above it so a bent or fallen post is still a single continuous shell.
function turned({m,u,y,q},ring,r,profile){
  let bottom=socket
  for(const [top,radius,c,t=T.metal] of profile){
    const slope=(r-radius)/(top-bottom),k=1/Math.hypot(1,slope),start=m.n
    // Repeat the grain and enamel seam without stretching it across the
    // final facet. Bare metal shares the first two vertices instead.
    const count=ring.length+(t===T.wood||t===T.enamel?1:0)
    for(let i=0;i<count;i++){
      const [x,z]=ring[i%ring.length],s=i/ring.length
      const normal=[k*(x*u[0]-z*u[1]),k*slope,k*(z*u[0]+x*u[1])]
      m.vertex(at(q(x*r,z*r),y+bottom),normal,s,bottom/2.8,t,c)
      m.vertex(at(q(x*radius,z*radius),y+top),normal,s,top/2.8,t,c)
      if(i<ring.length){
        const j=start+2*i,l=start+2*((i+1)%count)
        m.indices.push(j,l,l+1,j,l+1,j+1)
      }
    }
    r=radius
    bottom=top
  }
  const start=m.n
  for(const [x,z] of ring)m.vertex(at(q(x*r,z*r),y+bottom),[0,1,0],x,z,T.metal,iron)
  for(let i=2;i<ring.length;i++)m.indices.push(start,start+i-1,start+i)
}

// Sloping edges recess the pressing into its backing. The same fold
// fastens the splice straps and the inspection doors.
function pressing({n,q},y,depth,w,h,lip,paint){
  const rim=(x,a,b)=>[at(q(x,a),y-b),at(q(x,-a),y-b),at(q(x,-a),y+b),at(q(x,a),y+b)]
  const edge=rim(depth-lip,w+lip,h+lip),face=rim(depth,w,h)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    n.quad(edge[i],edge[j],face[j],face[i],black,T.metal)
  }
  n.quad(...face,paint,T.enamel)
}

// The louvres and quarter-turn key face the carriageway.
function hatch(frame,depth,paint){
  const {q,n,y,u}=frame,side=[u[1],-u[0]]
  pressing(frame,y+.556,depth,.041,.16,.016,paint)
  for(const h of [.45,.49,.53])n.panel(q(depth+.002,0),side,y+h,.059,.012,black,T.metal)
  n.panel(q(depth+.003,0),side,y+.652,.019,.024,0xa69671,T.metal)
}

const square=[[1,1],[1,-1],[-1,-1],[-1,1]]
function precast(frame,mill){
  const {m,q,y,h}=frame
  // Paint the lime wash and the mill's diagonal bands directly onto
  // the tapered concrete. The four corners share the same grade.
  const row=(z,tilt=0)=>square.map(([a,b])=>{
    const height=z+(a+b)*tilt,r=.083-height*.0061
    return at(q(a*r,b*r),y+height)
  })
  let rim=row(socket),bottom=socket
  const courses=mill?[[.826,black],[1.05,0xd4982f],[1.274,black],[1.498,0xd4982f]]:
    [[.339,black],[.933,chalk],[1.128,black],[1.456,chalk]]
  for(const [z,c] of [...courses,[h,mill?0x9f9889:0xb6b1a4]]){
    const next=row(z,mill&&z<h?.093:0)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(rim[i],rim[j],next[j],next[i],c,z===h?T.concrete:T.slab,.066,(z-bottom)*.42)
    }
    rim=next;bottom=z
  }
  m.quad(...rim,iron,T.metal)
  hatch(frame,.087,mill?0x914f37:0x506564)
  // The lower diagonal of the existing lamp emerges through a steel
  // clamp. Keep it in the same detail batch as the diagonal.
  const z=h-1.11,r=.091-z*.0061,paint=mill?0x7c4029:0x495b59
  const band=level=>square.map(([a,b])=>at(q(a*r,b*r),y+level))
  const low=band(z-.059),top=band(z+.059),n=frame.n
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    n.quad(low[i],low[j],top[j],top[i],paint,T.metal)
  }
  n.quad(...top,paint,T.metal)
  n.quad(...low.reverse(),paint,T.metal)
}

// A poured concrete stub protects the foot of the wooden post. Two
// straps wrap both members and close over a pair of weathered bolts.
const strap=[[.1,.052],[.1,-.052],[-.018,-.078],[-.07,-.031],[-.07,.031],[-.018,.078]]
function village(frame){
  const {m,n,q,u,y,h}=frame,side=[u[1],-u[0]]
  turned(frame,octagon,.073,[[h,.049,0x78533b,T.wood]])
  const edge=(x,z)=>at(q(x,z),y+1.54-(x>.07?.052:0))
  const splice=[[.03,.05],[.098,.05],[.098,-.05],[.03,-.05]]
  const cap=splice.map(([x,z])=>edge(x,z))
  for(let i=0;i<3;i++)m.quad(at(q(...splice[i]),y+socket),at(q(...splice[i+1]),y+socket),
    cap[i+1],cap[i],0xb5ae9f,T.concrete,.047,.516)
  m.quad(...cap,0x958e81,T.concrete)
  const band=strap.map(([x,d])=>q(x,d))
  for(const z of [.487,1.261]){
    for(let i=0;i<band.length;i++)m.wall(band[i],band[(i+1)%band.length],y+z,.069,0x443b33,T.rust)
    pressing(frame,y+z+.0345,.105,.041,.023,.009,0x62605a)
    for(const d of [-.029,.029])n.panel(q(.107,d),side,y+z+.022,.022,.022,black,T.metal)
  }
}

function merchant(frame){
  const {q,n,y,h}=frame
  turned(frame,hexagon,.119,[[.312,.113,iron],[.391,.098,brass,T.brass],[1.03,.089,iron],
    [1.113,.111,iron],[1.192,.11,brass,T.brass],[1.378,.056,iron],[h,.046,iron]])
  // Raised ribs run between the two mouldings on the cast pedestal.
  for(const [a,b] of hexagon){
    const point=(x,z,h)=>at(q(a*x-b*z,b*x+a*z),y+h)
    const low=point(.097,0,.36),top=point(.097,0,1.078)
    n.quad(point(.081,.009,.36),low,top,point(.081,.009,1.078),0x46534d,T.metal)
    n.quad(low,point(.081,-.009,.36),point(.081,-.009,1.078),top,0x37433f,T.metal)
  }
}

export function russianColumn(tile,p,u,y,h,district=tile.district){
  const frame={m:tile.base,n:tile.near,u,y,h,q:basis(p,u)},kind=streetQuarter(tile,p,district)
  if(kind==='timber')return village(frame)
  if(kind==='perimeter')return merchant(frame)
  if(kind==='exchange'){
    turned(frame,octagon,.118,[[.322,.107,iron],[1.052,.101,0x254958,T.enamel],
      [1.145,.097,0xbdc8c8],[1.281,.083,iron],[h,.052,0x859398]])
    hatch(frame,.104,0x315e68)
  }else precast(frame,kind==='foundry')
}
