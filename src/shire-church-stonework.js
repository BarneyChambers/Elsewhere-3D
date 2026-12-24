import {at,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

// Two arcs strike from opposite springers. A second, slightly higher pair
// gives every block a return, including the joint at the point of the arch.
const lancet=[[-1,0],[-.928,.307],[-.732,.577],[-.414,.817],[0,1],
  [.414,.817],[.732,.577],[.928,.307],[1,0]]
const shadow=0x3d3c35

export function pointedHead(m,n,q,x,y,w,h,c,inside,band=.117,z=.191,glass=z*.33){
  const p=(t,a,d)=>at(q(x+t,d),y+a)
  const foot=p(0,0,glass)
  let inner,outer,back
  for(let i=0;i<lancet.length;i++){
    const [dx,dy]=lancet[i],v=w*.5*dx
    const a=p(v,h*dy,z),b=p(v+band*dx,(h+band)*dy,z),d=p(v,h*dy,glass)
    if(inner){
      const tone=scale(c,[1,.96,1.05,.994][i%4])
      m.quad(inner,a,b,outer,tone,T.dressedStone,.44,.17)
      m.tri(foot,back,d,inside,T.solid)
      n.quad(inner,back,d,a,scale(c,.67),T.slab)
    }
    inner=a;outer=b;back=d
  }
}

// Carve a foil through the head of the arch. Its four cusps meet on
// the roundel below the apex. Each ornament is a small fan of eight
// triangles, so the far silhouette and door opening need no decals.
function quatrefoil(m,q,x,y,r,depth,c,jewel){
  const p=(t,a,z)=>at(q(x+t*r*Math.cos(a),z),y+t*r*Math.sin(a))
  let outer=p(1,0,depth),inner=p(.79,0,depth+.004)
  const centre=p(0,0,depth+.009)
  for(let i=1;i<=8;i++){
    const a=i*TAU/8,t=i%2?.559:1
    const A=p(t,a,depth),B=p(t*.79,a,depth+.004)
    m.quad(outer,A,B,inner,c,T.slab)
    m.tri(centre,inner,B,jewel,T.glass)
    outer=A;inner=B
  }
}

// A moulded hood throws a thin shadow some way beyond the arch. The
// same arc forms the return down to each of the two carved label stops.
function hood(m,q,x,y,w,h,depth,c){
  let tip,back
  for(const [dx,dy] of lancet){
    const a=at(q(x+dx*w*.5,depth),y+dy*h)
    const b=at(q(x+dx*(w*.5+.058),depth-.113),y+dy*(h+.066))
    if(tip)m.quad(tip,a,b,back,c,T.slab)
    tip=a;back=b
  }
}

// The band over the real floor is a blind panel of dark quarries. It
// carries the eye up the length of each light, while the opening below
// and the light above shatter independently. Leave the glass slots clear.
function blindPanel(m,n,q,u,x,w,y,top,jewel){
  const h=top-y
  if(h<.19)return
  m.panel(q(x,.071),u,y,w,h,0x27383e,T.glass)
  const p=(dx,dy,z)=>at(q(x+dx*w,z),y+(dy+.5)*h)
  const hex=scale(jewel,1.111)
  m.quad(p(-.289,0,.078),p(0,-.369,.078),p(.289,0,.078),p(0,.369,.078),hex,T.glass)
  for(const k of [-1,1]){
    const a=p(0,.414*k,.092),b=p(-.441,0,.092),d=p(.441,0,.092)
    n.beam(a,b,.024,0xc69c58,T.brass,4)
    n.beam(a,d,.024,0xc69c58,T.brass,4)
  }
  for(const h of [y+.042,top-.042])m.panel(q(x,.113),u,h-.033,w,.066,0x766e56,T.metal)
}

export function stoneWindow(tile,wall,bay,windows,trim){
  if(!windows.length)return
  const {q,u,top}=wall,{x,w,full,entries,gap}=bay,{base:m,near:n}=tile
  const base=windows[0].base,last=windows.at(-1)
  const spring=last.base+last.h+.011
  const rise=Math.min(full*.863,top-spring-.486)
  const honey=scale(trim,1.073)
  // A chamfered water table, deep outer orders and a narrow central
  // mullion. Each arris has a solid return to the recess behind it.
  m.box(q(x,.121),base-.154,full+.446,.146,.319,trim,T.dressedStone,u)
  n.box(q(x,.157),base-.173,full+.333,.045,.297,scale(trim,.67),T.slab,u)
  function shaft(x,w,outer){
    const z=outer?.326:.243,lo=base-.006,h=spring-lo
    const L=x-w*.5,R=x+w*.5
    m.wall(q(L,z),q(R,z),lo,h,honey,T.dressedStone,w,h)
    for(const i of [L,R])m.wall(q(i,.018),q(i,z),lo,h,scale(trim,.692),T.slab)
    // The central roll extends up to the springer. At a distance the
    // broad facets remain visible when the fine carved roll is culled.
    n.wall(q(L,z),q(L+w*.265,z+.056),lo,h,trim,T.dressedStone)
    n.wall(q(L+w*.265,z+.056),q(R-w*.265,z+.056),lo,h,honey,T.dressedStone)
    n.wall(q(R-w*.265,z+.056),q(R,z),lo,h,trim,T.dressedStone)
    n.box(q(x,z*.74),spring-.115,w,.111,z*.933,trim,T.slab,u)
  }
  for(const side of [-1,1]){
    const jamb=x+(full*.5+.112)*side
    shaft(jamb,.213,true)
    m.box(q(jamb+side*.134,.254),spring-.126,.317,.142,.307,honey,T.slab,u)
    n.box(q(jamb+side*.134,.246),spring-.236,.234,.119,.242,trim,T.dressedStone,u)
  }
  for(let j=1;j<entries.length;j++)shaft((entries[j-1]+entries[j])*.5,gap-.012,false)
  if(rise<.25)return
  pointedHead(m,n,q,x,spring,full+.031,rise,honey,0x202c30,.183,.347)
  hood(n,q,x,spring,full+.332,rise+.152,.452,honey)
  const lights=entries.length
  for(let j=0;j<lights;j++){
    const centre=entries[j]
    const panes=windows.filter(a=>a.x===centre)
    for(let i=1;i<panes.length;i++){
      const below=panes[i-1]
      blindPanel(m,n,q,u,centre,w,below.base+below.h,panes[i].base,panes[i].jewel)
    }
    const light=scale(panes.at(-1).jewel,1.241)
    if(lights>1){
      const innerRise=rise*(lights===3&&j===1?.76:.531)
      pointedHead(m,n,q,centre,spring,w-.113,innerRise,trim,light,.061,.238,.147)
      const tip=at(q(centre,.157),spring+.057)
      for(const k of [-1,1]){
        n.beam(tip,at(q(centre+k*w*.339,.157),spring+.207*innerRise),.016,shadow,T.metal,4)
        n.beam(tip,at(q(centre+k*w*.216,.157),spring+.719*innerRise),.016,shadow,T.metal,4)
      }
    }
  }
  for(let j=1;j<lights;j++){
    const r=lights===2?.212:.163
    quatrefoil(m,q,(entries[j]+entries[j-1])*.5,spring+rise*.653,r*rise,.251,
      honey,scale(windows[j].jewel,1.427))
  }
  if(lights===1)quatrefoil(m,q,x,spring+rise*.447,.306*rise,.187,honey,windows[0].jewel)
}

// The rose sits in the unoccupied gable above the choir. Each light has
// an outer cusp, a stone spoke and a dark central roundel.
export function roseWindow(tile,q,x,y,r,trim,colours){
  const {base:m,near:n}=tile
  const centre=(z,d=0,a=0)=>at(q(x+d*r*Math.cos(a),z),y+d*r*Math.sin(a))
  for(const [back,z,k,c,t] of [[.017,.167,1.129,trim,T.slab],[.16,.18,.958,shadow,T.metal]])
    m.beam(centre(back),centre(z),r*k,c,t,20,r*k,'both')
  for(let i=0;i<10;i++){
    const a=TAU*i/10
    const p=(d,s=0)=>centre(.196,d,a+s*TAU/10)
    m.quad(p(.167),p(.65,-.403),p(.907),p(.65,.403),colours[i%colours.length],T.solid)
    n.beam(centre(.217,.177,a+TAU/20),centre(.217,.904,a+TAU/20),.028*r,trim,T.slab,4)
    n.beam(centre(.219,.94,a),centre(.219,.94,a+TAU/10),.047*r,trim,T.slab,5)
  }
  m.beam(centre(.197),centre(.23),r*.186,trim,T.dressedStone,10,r*.18,'both')
  n.beam(centre(.225),centre(.255),r*.119,0xbb8943,T.brass,10,r*.101,'both')
}
