import {at,dot,normal,scale} from './geo.js'
import {T} from './surfaces.js'
import {atticPlan} from './russian-attics.js'

// The first or last bay of a period apartment house can carry a little
// six-sided tent on corbels. It stands in front of the parapet. Nothing
// lands on the occupied roof, the flues or the pitched roof's light wells.
export function turretPlan(a,w,t){
  const q=a.quarter
  if(q?.region!=='ru'||q.district!=='perimeter'||q.form!=='mansion'||t.plain||t.wood||
    w.index!==0||w.levels<2||w.len<10.9||w.gap<2.04)return
  // Leave early classical rooflines to the central pediment.
  if(t.year&&t.year<1850)return
  const kind=(a.seed>>>15)%10
  if(kind<5)return
  const step=w.len/w.cols,x=Math.min(step*.5,1.985)
  const half=Math.min(1.534,x-.083)
  const centre=atticPlan(a,w,t)
  if(x+half+.123>(w.len-(centre?.span||0))*.5)return
  const paired=w.cols>=6&&(kind===5||kind===9)
  const xs=paired?[x,w.len-x]:[kind%2?x:w.len-x]
  const high=w.levels>=3
  const ogee=t.year?t.year>=1870&&t.year<1918:kind>=8
  const cap=high?1.754:1.286
  const rise=half*(high?2.127:1.726)+(ogee?.394:0)
  const roof=[0x397668,0x4a5d68,0x436355,0x875347][(a.block>>>5)%4]
  return {xs,half,cap,rise,roof,ogee}
}

const section=[[-1,-1],[-1,.23],[-.59,1],[.59,1],[1,.23],[1,-1]]

// Cross sections stay in the same order around the building for either
// winding of the parent lot. The lowest course keys into the main cornice.
function profile(g,w,x,top){
  const cut=dot(normal(w.u),w.out)<0?section.slice().reverse():section
  const ring=(y,k,z=.524,d=.482*k)=>cut.map(([u,v])=>at(w.q(x+u*g.half*k,z+v*d),top+y))
  const {cap,rise}=g
  const base=ring(-.171,.691,.173,.148),neck=ring(.271,.853)
  const head=ring(cap-.172,.853),eave=ring(cap,1)
  const knee=ring(cap+rise*(g.ogee?.301:.151),g.ogee?.818:.713)
  const tip=at(w.q(x,.524),top+cap+rise)
  return {ring,base,neck,head,eave,knee,tip}
}

function drum(m,l,h,c,tex){
  for(let i=0;i<l.length;i++){
    const j=(i+1)%l.length
    m.quad(l[i],l[j],h[j],h[i],c,tex)
  }
}

export function streetTurrets(tile,a,w,t){
  const g=turretPlan(a,w,t)
  if(!g)return
  const m=tile.base,n=tile.near
  for(const x of g.xs){
    const {ring,base,neck,head,eave,knee,tip}=profile(g,w,x,w.top)
    drum(m,base,neck,t.trim,T.ashlar)
    drum(m,neck,head,a.c,a.tex)
    drum(m,head,eave,t.trim,T.slab)
    drum(m,eave,knee,g.roof,T.seam)
    const crest=g.ogee?ring(g.cap+g.rise*.673,.216):knee
    if(g.ogee)drum(m,knee,crest,scale(g.roof,.92),T.seam)
    for(let i=0;i<crest.length;i++){
      m.tri(crest[i],crest[(i+1)%crest.length],tip,g.roof,T.seam)
      n.beam(eave[i],knee[i],.023,t.iron,T.metal,4)
      if(g.ogee)n.beam(knee[i],crest[i],.023,t.iron,T.metal,4)
      n.beam(crest[i],tip,.023,t.iron,T.metal,4)
    }
    const {q,u,top}=w,h=g.cap-.768
    n.panel(q(x,.944),u,top+.407,.838,h,t.trim,T.slab)
    n.panel(q(x,.952),u,top+.484,.627,h-.156,t.iron,T.louver)
    n.panel(q(x,.987),u,top+.342,1.012,.086,t.trim,T.slab)
    const p=q(x,.524)
    m.pole(p,tip[1]-.062,.661,.054,t.iron,T.metal,5,.014,'both')
    n.pole(p,tip[1]+.058,.126,.043,0xd4a75b,T.brass,8,.133,false)
    n.pole(p,tip[1]+.184,.126,.133,0xd4a75b,T.brass,8,.043,'both')
  }
}

// Reuse the full-width eave and the two main creases. From across
// town the ribs, finial, inset louvres and corbels are subpixel.
export function turretOutline(a,w,t,top,origin,vertex,indices){
  const g=turretPlan(a,w,t)
  if(!g)return
  const point=(p,c)=>vertex(p[0]-origin[0],p[1],p[2]-origin[1],c,78)
  for(const x of g.xs){
    const {base,eave,knee,tip}=profile(g,w,x,top)
    const b=base.map(p=>point(p,a.c)),e=eave.map(p=>point(p,t.trim))
    const k=knee.map(p=>point(p,g.roof)),v=point(tip,g.roof)
    for(let i=0;i<e.length;i++){
      const j=(i+1)%e.length
      indices.push(b[i],b[j],e[j],e[j],e[i],b[i],e[i],e[j],k[j],k[j],k[i],e[i],k[i],k[j],v)
    }
  }
}
