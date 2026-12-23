import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {civicPorch,porchColumn} from './landmarks.js'
import {solidRuns} from './russian-timber.js'

const sides=[-1,1],gold=0xeeb844,stone=0xa49683
const arch=[[-1,.114],[-.86,.486],[-.497,.722],[0,1],[.497,.722],[.86,.486],[1,.114]]
const folded=[[-1,.139],[-.287,.624],[0,1],[.287,.624],[1,.139]]

// The keel arches over the eaves form a second, lower silhouette. Their
// backs stop at the edge of the pitched roof, outside its walkable deck.
export function parishEaves(k,hall){
  const {w,d}=k,{trim,c,tex,roof}=hall.finish
  const wood=hall.id==='stave'||hall.id==='bell-gable'
  const simple=hall.id==='folded'
  const count=w<21?3:simple?7:5,step=w/count
  for(const s of sides){
    k.block(0,s*(d*.5+.113),-.16,w+.344,.336,.234,trim,T.slab)
    if(wood)continue
    const edge=(x,h,z)=>k.pt(x,s*(d*.5+z),h)
    for(let i=0;i<count;i++){
      const x=(i+.5-count*.5)*step,r=step*.496
      const high=(simple?1.87:2.12)*(Math.abs(x)<.01?1.21:i%2?.879:1)
      const profile=simple?folded:arch
      let a,h
      for(const [off,dy] of profile){
        const b=x+off*r,H=high*dy
        if(a!=null){
          k.face(edge(a,.049,.162),edge(b,.049,.162),edge(b,H,.162),edge(a,h,.162),c,tex,(b-a)/2,1)
          k.face(edge(a,h,.254),edge(b,H,.254),edge(b,H,.011),edge(a,h,.011),roof,T.seam,1,1)
          if(k.m){
            k.m.quad(edge(a,h-.192,.233),edge(b,H-.192,.233),edge(b,H,.233),edge(a,h,.233),trim,T.slab)
            k.m.quad(edge(a,.047,.011),edge(b,.047,.011),edge(b,H,.011),edge(a,h,.011),c,tex)
          }
        }
        a=b;h=H
      }
      if(!k.m)continue
      const q=z=>k.q(x,s*(d*.5+z))
      k.m.panel(q(.181),k.u,k.top+.052,step*.697,high*.593,trim,T.arch)
      k.n.panel(q(.199),k.u,k.top+.124,step*.36,high*.327,hall.enamel,T.arch)
      const y=.247*high,radius=.119*high
      k.m.quad(edge(x-radius,y,.21),edge(x,y-radius,.21),edge(x+radius,y,.21),edge(x,y+radius,.21),gold,T.brass)
    }
  }
}

function gable(tile,hall,{q,u,top,len}){
  const {trim,roof}=hall.finish,{rise}=hall,m=tile.base,n=tile.near
  const x=len*.5
  for(const s of sides){
    const a=x+s*(x-.023),p=(b,z,h)=>at(q(b,z),top+h)
    m.quad(p(a,.227,-.163),p(x,.227,rise-.163),p(x,.227,rise+.112),p(a,.227,.112),trim,T.slab)
    m.quad(p(a,.254,.116),p(x,.254,rise+.116),p(x,-.02,rise+.116),p(a,-.02,.116),roof,T.seam)
    n.quad(p(a,.242,-.088),p(x,.242,rise-.088),p(x,.242,rise-.037),p(a,.242,-.037),gold,T.brass)
    const dx=.434*x*s
    m.panel(q(x+dx,.117),u,top+.069,x*.494,rise*.344,trim,T.arch)
    n.panel(q(x+dx,.121),u,top+.071,x*.318,rise*.206,hall.enamel,T.arch)
  }
  // The vent is still visible under the medallion.
  const y=top+.581*rise,r=Math.min(.178*rise,.311*rise-.619)
  if(r<.128)return
  m.beam(at(q(x,.023),y),at(q(x,.173),y),r,trim,T.slab,16,r,true)
  m.beam(at(q(x,.161),y),at(q(x,.192),y),r*.831,hall.enamel,T.enamel,16,r*.831,true)
  m.panel(q(x,.204),u,y-r*.653,r*.141,r*1.285,gold,T.brass)
  m.panel(q(x,.207),u,y+.106*r,r*.867,.149*r,gold,T.brass)
  n.panel(q(x,.209),u,y+.375*r,r*.484,.095*r,gold,T.brass)
  const p=(a,b)=>at(q(x+a*r,.211),y+b*r)
  n.quad(p(-.27,-.201),p(.27,-.452),p(.27,-.344),p(-.27,-.093),gold,T.brass)
}

function portal(tile,f,hall,w){
  const {q,u,flip,len,y,mid,dw}=w,{trim,roof}=hall.finish,{base:m,near:n}=tile
  const {posts,h,depth,r}=hall.spire?civicPorch({...w,church:true}):{posts:[]}
  for(const x of posts)porchColumn(tile,q(x,depth),u,y,h,r,trim)
  // This porch may be asymmetric. The post centres stay fixed even if
  // the actual threshold is well away from the middle of the long wall.
  const room=2*Math.min(mid,len-mid)-.144
  const span=Math.min(room,Math.max(4.31,Math.min(8.75,(f.tags.name?.length||12)*.326)))
  if(span<dw+.43)return
  const left=posts.length?Math.min(posts[0]-.408,mid-span*.5):mid-span*.5
  const right=posts.length?Math.max(posts.at(-1)+.408,mid+span*.5):mid+span*.5
  const width=right-left,x=(left+right)*.5
  const deep=posts.length?depth+.441:hall.id==='stave'?1.154:.976
  for(const s of sides){
    const a=mid+s*(dw*.5+.117)
    m.box(q(a,.162),y,.192,2.663,.297,trim,T.limewash,u)
    n.box(q(a,.227),y+.182,.133,2.049,.208,stone,T.slab,u)
    n.beam(at(q(a,.242),y+2.404),at(q(a,deep-.031),y+2.722),.059,hall.enamel,T.metal,5)
  }
  m.box(q(x,deep*.5),y+2.607,width,.494,deep,trim,T.slab,u,true)
  m.box(q(x,deep),y+2.632,width+.017,.643,.159,hall.enamel,T.enamel,u,true)
  if(f.tags.name)tile.label(q(mid,deep+.088),u,y+2.711,span-.144,.491,f.tags.name,hall.enamel,flip,{ink:0xffedbf})
  for(const height of [2.624,3.247])n.box(q(x,deep+.086),y+height,width+.058,.046,.054,gold,T.brass,u)
  const p=(a,z,b)=>at(q(x+a,z),y+b)
  for(const s of sides){
    const end=s*(width*.5+.122)
    m.quad(p(0,.026,3.879),p(end,.026,3.276),p(end,deep+.179,3.276),p(0,deep+.179,3.879),roof,T.seam)
    m.tri(p(0,deep+.086,3.87),p(end,deep+.086,3.263),p(0,deep+.086,3.263),trim,T.limewash)
    m.beam(p(0,deep+.159,3.87),p(end,deep+.159,3.263),.073,roof,T.metal,4)
    n.box(q(x+s*.294*width,deep*.637),y+2.578,.097,.041,.51,0xffdea2,T.light,u)
  }
  n.panel(q(x,deep+.101),u,y+3.312,width*.437,.36,hall.enamel,T.arch)
}

export function parishWall(tile,f,hall,w){
  const {q,u,len,cols,top,y,dy,front,mid,dw,windows}=w
  const {trim,roof}=hall.finish,{base:m,near:n}=tile
  const step=len/cols,shade=scale(trim,.721),wood=hall.id==='stave'||hall.id==='bell-gable'
  const tex=wood?T.woodwork:T.limewash
  for(const [a,b] of solidRuns(w,false)){
    m.box(q((a+b)*.5,.078),y-.119,b-a,.62,.217,stone,T.ashlar,u)
    n.box(q((a+b)*.5,.12),y+.487,b-a,.092,.224,trim,T.slab,u)
  }
  const end=Math.abs(len-hall.d)<.012
  if(end){
    m.box(q(len*.5,.125),top-.15,len+.264,.231,.341,trim,T.slab,u)
    gable(tile,hall,w)
  }
  for(let i=0;i<=cols;i++){
    const border=!i||i===cols
    const x=border?(i?len-.159:.159):i*step
    if(front&&Math.abs(x-mid)<dw*.5+.398)continue
    const width=border?.296:i%2?.201:.38
    m.box(q(x,.122),y+.091,width,top-y-.201,.289,trim,tex,u)
    n.box(q(x,.233),top-.386,width+.112,.207,.19,shade,T.slab,u)
    n.panel(q(x,.271),u,y+.674,.069,top-y-1.125,hall.enamel,T.enamel)
  }
  m.box(q(len*.5,.076),y+dy-.048,len+.109,.143,.241,trim,tex,u)
  n.panel(q(len*.5,.103),u,y+dy+.109,len,.337,hall.enamel,wood?T.fret:T.azulejo,Math.round(len/.41),1)
  for(const {x,w:b,h,base} of windows){
    const head=base+h+.038
    m.panel(q(x,.163),u,head,b+.34,.571,trim,T.arch)
    n.panel(q(x,.17),u,head,b+.018,.423,hall.enamel,T.arch)
    n.panel(q(x,.182),u,head,.091,.479,gold,T.brass)
    n.box(q(x,.118),base-.127,b+.317,.127,.289,trim,T.slab,u,true)
    for(const s of sides)n.panel(q(x+s*(b*.5+.083),.128),u,base,.143,h+.081,trim,tex)
    n.box(q(x,.116),base+h+.021,b+.32,.078,.192,wood?roof:shade,tex,u)
  }
  if(front)portal(tile,f,hall,w)
}
