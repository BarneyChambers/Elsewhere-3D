import {T} from '../mesh.js'
import {at,TAU} from '../geo.js'

const iron=0x303e43,steel=0x838c8c,white=0xe4e5d7,glass=0x6ba1aa,green=0x365b42
const amber=0xeaa536,orange=0xbc542f,blue=0x2f5673,red=0xbd4535,oak=0x7d4b2e

// These are small ancillary plots beside the farmhouse and barn. Leave
// part of the population as ordinary sheds, especially the narrow stores.
export function fieldStation({w,d},code){
  if(w<9||d<6||w>24||d>15||(code>>>17)%3===0)return
  const candidates=stations.filter(m=>m.min<=w*d)
  return candidates[code%candidates.length]
}

function seedBank({w,d,cover,footprint,block,m,n,pt}){
  const a=w*.25,h=Math.min(a*.649,2.071)
  // Joined greenhouses have a common valley gutter and visible glazing bars.
  for(const side of [-1,1]){
    const x=a*side
    cover(x,0,d,[[-a,.391],[0,h+.391],[a,.391]],glass,T.curtain,0x91b4b0,T.frosted)
    if(!m)continue
    m.beam(pt(x,-d*.5,h+.442),pt(x,d*.5,h+.442),.069,white,T.metal,5)
    const steps=Math.ceil(d/1.74)
    for(let j=0;j<=steps;j++){
      const z=d*(j/steps-.5)
      for(const t of [-1,1]){
        m.beam(pt(x,z,h+.431),pt(x+t*a,z,.433),.044,white,T.metal,5)
        if(!j||j===steps)for(const i of [1,2,3]){
          const X=x+t*a*i*.25,Z=z+(j?.024:-.024)
          n.beam(pt(X,Z,.031),pt(X,Z,h*(1-i*.25)+.412),.041,green,T.metal,4)
        }
      }
    }
  }
  footprint(0,d*.273,.984,1.163)
  block(0,d*.273,0,.826,1.046,1.207,white,T.louver)
  block(0,d*.273,1.197,.984,1.163,.124,green,T.seam)
  if(m)for(const i of [-1,0,1])m.beam(pt(i*w*.5,-d*.5,.347),pt(i*w*.5,d*.5,.347),.099,green,T.metal,5)
}

function weather({w,d,footprint,block,drum,m,n,pt}){
  const r=Math.min(w*.214,d*.364,3.613),x=-w*.212,y=2.341+r
  footprint(x,0,r*2.03,r*2.03)
  drum(x,0,[[0,r*.78],[1.791,r*.78,white,T.seam],[1.819,r*.804,blue,T.enamel],
    [2.053,r*.833,iron,T.louver],[2.216,r*.824,orange,T.enamel]],12)
  const bands=[]
  for(let i=-4;i<=5;i++){
    const a=i*Math.PI*.098
    bands.push([y+Math.sin(a)*r,r*Math.cos(a),i%2?0xced8d9:white,T.enamel])
  }
  drum(x,0,bands,14)
  const X=w*.232,h=y+r+1.79
  footprint(X,0,1.863,1.836)
  block(X,0,0,1.813,1.788,.316,steel,T.precast)
  drum(X,0,[[.298,.169],[h,.07,steel,T.metal],[h+.296,.094,red,T.enamel]],8)
  if(!m)return
  for(let i=0;i<3;i++){
    const a=i*TAU/3,dx=.694*Math.cos(a),dz=.694*Math.sin(a)
    n.beam(pt(X,0,h-.216),pt(X+dx,dz,h-.217),.048,iron,T.metal,5)
    n.beam(pt(X+dx,dz,h-.319),pt(X+dx,dz,h-.106),.156,orange,T.enamel,7,.11,true)
    n.beam(pt(X,0,h*.429),pt(X+dx,dz,.232),.044,iron,T.metal,5)
  }
  m.beam(pt(X-.932,0,h-.827),pt(X+.99,0,h-.827),.072,red,T.enamel,5)
  m.tri(pt(X+.141,0,h-.827),pt(X+.867,0,h-.368),pt(X+.867,0,h-1.287),red,T.enamel)
  for(let i=0;i<5;i++){
    const y=.917+i*.338
    n.beam(pt(X-.529,.035,y),pt(X+.526,.035,y),.043,iron,T.metal,5)
  }
}

function turbine({w,d,footprint,block,drum,section,m,n,pt}){
  const r=Math.min(w*.448,7.918),h=2.011+r*1.82
  footprint(0,0,2.024,2.012)
  drum(0,0,[[0,.932],[.509,.993,iron,T.precast],[.637,.687,blue,T.enamel],
    [1.476,.522,blue,T.enamel],[h-.363,.326,white,T.seam]],12)
  block(0,.468,h-.456,1.298,2.317,.984,white,T.enamel)
  block(0,1.598,h-.382,1.079,.139,.849,iron,T.louver)
  // A tapered set of three blades fits in the swept diameter of its own lot.
  // Preserve their silhouette in the distant mesh even at a low detail level.
  const Z=-.971
  for(let i=0;i<3;i++){
    const a=i*TAU/3+.137,x=Math.cos(a),z=Math.sin(a)
    const edge=(s,t)=>[x*s-z*t,h+z*s+x*t]
    const rows=[[.214,.157],[.384*r,.343],[.882*r,.154],[r,.082]]
    for(let j=1;j<rows.length;j++){
      const [a0,b0]=rows[j-1],[a1,b1]=rows[j],c=j===3?red:white
      section(0,Z,.138,[edge(a0,-b0),edge(a1,-b1),edge(a1,b1),edge(a0,b0)],c,T.enamel)
    }
  }
  if(m)m.beam(pt(0,-.697,h),pt(0,-1.743,h),.618,white,T.enamel,12,.273,true)
  if(n)n.beam(pt(0,1.437,h+.466),pt(0,1.437,h+.829),.076,red,T.light,6)
}

function solar({w,d,cover,footprint,block,m,n,pt}){
  const h=Math.min(.216*w,2.746)
  cover(0,0,d,[[-w*.5,h],[w*.5,.226]],0x334c62,T.photovoltaic,white,T.siding)
  footprint(w*.427,d*.369,.919,1.01)
  block(w*.427,d*.369,0,.841,.947,1.319,iron,T.louver)
  block(w*.427,d*.369,1.314,.919,1.01,.108,steel,T.enamel)
  if(!m)return
  const rows=Math.ceil(d/1.884),count=Math.ceil(w/2.296)
  const cell=(x,z,dy=0)=>pt(w*(x-.5),d*(z-.5),h*(1-x)+x*.226+dy)
  for(let i=0;i<=rows;i++){
    const z=i/rows
    m.beam(cell(0,z,.047),cell(1,z,.047),.054,steel,T.metal,4)
    if(i===rows)continue
    for(let j=0;j<count;j++){
      const x=j/count,X=(j+1)/count,Z=(i+1)/rows
      n.quad(cell(x,z,.036),cell(X,z,.036),cell(X,Z,.036),cell(x,Z,.036),
        (i+j)%3?0x294964:0x385879,T.photovoltaic)
    }
  }
  for(let i=0;i<=count;i++)m.beam(cell(i/count,0,.055),cell(i/count,1,.055),.047,white,T.metal,4)
}

function timberRoof({w,d,cover}){
  const a=w*.5,h=Math.min(w*.182,2.689)
  cover(0,0,d,[[-a,.084],[a*.419,h],[a,.084]],0x5b7561,T.seam,oak,T.boards)
  return h
}

function timberYard(g){
  const {w,d,footprint,block,drum,m,n,pt,q,top}=g
  const h=timberRoof(g),x=w*.287,z=d*.183
  // A timber shavings collector with a swan-neck extraction duct.
  footprint(x,z,2.087,2.079)
  block(x,z,0,1.142,1.114,h+1.391,iron,T.seam)
  drum(x,z,[[h+.549,.244],[h+2.513,.961,steel,T.metal],[h+3.921,.962,steel,T.seam],
    [h+4.21,.842,green,T.metal],[h+4.695,.26,steel,T.seam]],12)
  if(!m)return
  const L=-w*.27
  m.beam(pt(L,z,.387),pt(L,z,h+3.157),.297,steel,T.metal,8)
  m.beam(pt(L,z,h+3.157),pt(x,z,h+3.157),.293,steel,T.metal,8)
  for(let i=0;i<5;i++){
    const X=L+(x-L)*i/5
    n.beam(pt(X-.038,z,h+3.157),pt(X+.038,z,h+3.157),.341,iron,T.metal,9)
  }
  for(const t of [-1,1])for(const side of [-1,1])
    n.pole(q(x+t*.633,z+side*.633),top,h+2.88,.062,green,T.metal,6)
}

export const stations=[
  ['seed-bank','Seed bank',seedBank,0xd4dfc2,T.siding,green,61],
  ['wind-power','Wind power station',turbine,0xdad8cd,T.seam,blue,91],
  ['solar-power','Solar power house',solar,0xb6c5cd,T.precast,0x28475c,68],
  ['weather-station','Weather station',weather,white,T.precast,blue,82],
  ['sawmill','Sawmill',timberYard,0x9e6b3c,T.boards,green,126]
].map(([id,title,draw,wall,material,trim,min])=>({id,title,draw,wall,material,trim,min,roof:iron,field:true}))

// The store is part of the existing operation, without a second
// catalogue entry. Retain the same walkable roof and remove the plant.
export function fieldStore({id,...model}){
  const timber=id==='sawmill'
  return {...model,storageFor:id,title:timber?'Timber store':'Instrument store',
    draw:timber?timberRoof:()=>{}}
}

export function fieldFront(tile,site,wall,door){
  const {q,y,top,front,mid,dw,cols,len,u,flip}=wall
  const {id,title,trim}=site.model,m=tile.base,n=tile.near
  const timber=(id||site.model.storageFor)==='sawmill',energy=id==='solar-power'||id==='wind-power'
  const box=(x,z,h,w,d,H,c,t=T.enamel)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  const cap=top-y
  box(len*.5,.139,cap-.344,len+.19,.397,.372,trim,timber?T.wood:T.enamel)
  if(energy){
    box(len*.5,.044,.024,len,.235,.469,trim,T.metal)
    for(let i=0;i<=cols;i++){
      const x=(.5+i*(len-1)/cols)
      if(front&&Math.abs(x-mid)<dw*.5+.287)continue
      box(x,.136,.062,.177,.149,cap-.26,steel,T.metal)
    }
  }else if(timber){
    for(let i=0;i<=cols;i++){
      const x=.18+i*(len-.36)/cols
      if(front&&Math.abs(x-mid)<dw*.5+.211)continue
      box(x,.143,.02,.328,.341,cap,oak,T.wood)
      for(const s of [-1,1]){
        if(!i&&s===-1||i===cols&&s===1)continue
        n.beam(at(q(x,.264),top-1.33),at(q(x+.973*s,.264),top-.13),.106,oak,T.wood,4)
      }
    }
  }
  if(!front)return
  const width=Math.min(5.593,Math.max(2.977,title.length*.259+.47),len-.283),depth=timber?1.261:.821
  box(mid,depth*.5,2.61,width,depth,.113,trim,T.seam)
  box(mid,depth,2.45,width,.173,.533,trim)
  tile.label(q(mid,depth+.092),u,y+2.499,width-.124,.429,title,trim,flip,{ink:white})
  for(const side of [-1,1]){
    const x=mid+side*(dw*.5+.134)
    box(x,.104,.019,.184,.268,2.582,trim)
    if(energy)for(let j=0;j<4;j++)box(x,.246,.114+j*.246,.186,.026,.118,amber,T.mark)
    n.beam(at(q(x,.011),y+3.145),at(q(x,depth),y+2.664),.049,iron,T.metal,6)
  }
  door.awning={p:q(mid,depth),y:y+2.45,depth,span:width,left:tile.h(q(mid-width/2,depth)),right:tile.h(q(mid+width/2,depth))}
}
