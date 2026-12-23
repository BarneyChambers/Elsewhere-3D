import {add,at,basis,hash} from './geo.js'
import {T} from './surfaces.js'
import {streetQuarter} from './russian-streets.js'

const blue=0x20559e,ink=0x182731,white=0xf8f4dc,brass=0xc5964a,iron=0x283a3b
const sides=[-1,1]

// A double-sided stop flag, enamel name board and route diagram share
// the same narrow post. The name and service use the route atlas reserve.
export function russianBusPlate(tile,p,u,y,name){
  const m=tile.base,n=tile.near,q=basis(p,u)
  m.pole(p,y,3.08,.05,0x606e72,T.metal,7)
  tile.solid(p,p,y,3.08,null,.05)
  n.pole(p,y,.379,.063,0x354d55,T.metal,7)
  n.pole(p,y+.31,.036,.066,white,T.enamel,7)
  m.box(p,y+2.216,.737,.864,.104,blue,T.enamel,u,true)
  m.box(p,y+1.102,.473,.736,.107,ink,T.metal,u,true)
  if(name)m.box(p,y+1.932,1.287,.276,.116,ink,T.metal,u,true)
  for(const s of sides){
    const axis=u.map(z=>z*s)
    const mark=(batch,x,h,w,t,z,c)=>batch.panel(q(x,s*z),axis,y+h,w,t,c,T.solid)
    mark(m,0,2.583,.62,.438,.058,white)
    mark(m,0,2.737,.484,.19,.063,ink)
    for(const a of sides){
      m.beam(at(q(a*.146,s*.059),y+2.725),at(q(a*.146,s*.068),y+2.725),.046,ink,T.solid,8,.046,true)
      mark(n,a*.121,2.819,.206,.078,.07,white)
      mark(n,a*.165,2.754,.027,.112,.074,white)
    }
    tile.label(q(0,.06*s),u,y+2.246,.356,.313,'А',blue,s,{ink:white},true)
    if(name)tile.label(q(0,.066*s),u,y+1.948,1.253,.241,name,white,s,{ink},true)
    mark(m,0,1.129,.434,.681,.061,white)
    mark(n,0,1.717,.431,.093,.065,blue)
    mark(n,s*-.143,1.206,.012,.463,.068,blue)
    for(let j=0;j<5;j++){
      const h=1.197+j*.112
      mark(n,s*-.143,h,.038,.036,.072,j===3?0xbf4731:blue)
      mark(n,s*-.028,h+.012,.12,.017,.068,ink)
      mark(n,s*.127,h+.012,j%2?.087:.124,.017,.068,ink)
    }
  }
}

// The roof section runs across the bench. Only the rear uprights touch
// the ground, leaving both ends free for boarding and the lost bag.
function canopy({m,n,pt,kind,paint}){
  const timber=kind==='timber',arch=kind==='perimeter',light=kind==='exchange'
  const profile=timber?[[-1.5,2.417],[0,3.051],[1.5,2.417]]:
    arch?Array.from({length:9},(_,i)=>[(i-4)*.375,2.963-.034*(i-4)**2]):
    light?[[-1.5,2.489],[1.5,2.489]]:[[-1.5,2.96],[-.223,2.534],[.223,2.534],[1.5,2.96]]
  const thick=timber?.119:arch?.084:light?.106:.169,folded=!timber&&!arch&&!light
  const trim=arch?brass:light?0xa6becc:white
  const surface=folded?T.slab:arch?T.glass:T.metal
  for(let i=1;i<profile.length;i++){
    const [a,h]=profile[i-1],[b,k]=profile[i]
    const left=(s,d=0)=>pt(a,.802*s,h-d),right=(s,d=0)=>pt(b,.802*s,k-d)
    m.quad(left(-1),left(1),right(1),right(-1),folded?0xb2a698:paint,surface,b-a,1.6)
    m.quad(left(-1,thick),right(-1,thick),right(1,thick),left(1,thick),folded?white:paint,surface,b-a,1.6)
    for(const s of sides){
      m.quad(left(s),right(s),right(s,thick),left(s,thick),folded?paint:trim,T.enamel)
      n.beam(pt(a,.803*s,h-.015),pt(b,.803*s,k-.015),.021,trim,T.enamel,5)
    }
    if(arch||timber)n.beam(left(-1),left(1),.033,paint,T.metal,5)
  }
  for(const s of sides){
    const h=profile[0][1],x=s*1.5
    m.quad(pt(x,-.802,h),pt(x,.802,h),pt(x,.802,h-thick),pt(x,-.802,h-thick),paint,T.enamel)
    const end=profile[s<0?0:profile.length-1],adj=profile[s<0?1:profile.length-2]
    const head=h-thick+.19*(adj[1]-h)/Math.abs(end[0]-adj[0])
    m.beam(pt(1.31*s,.54,2.062),pt(s*1.31,-.646,head),.038,paint,T.metal,5)
    n.beam(pt(1.31*s,.54,2.179),pt(1.31*s,.54,head+.041),.052,paint,T.metal,6)
  }
}

// Two glazed cranes cross the sun over a band of water. Each stop
// reverses the composition independently of the road's direction.
function mosaic({m,n,pt,seed,paint}){
  const turn=seed&1?1:-1,sky=0x77b4b4,gold=0xf6b539
  for(const s of sides){
    const face=(x,h,z)=>pt(x*turn,.54+s*z,h)
    const sun=(angle,r,z)=>face(-.497+r*Math.cos(angle),1.696+r*Math.sin(angle),z)
    const fill=(a,b,c,d,col)=>m.quad(a,b,c,d,col,T.wallTile)
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=a+Math.PI/8
      m.tri(face(-.497,1.696,.061),sun(a,.345,.061),sun(b,.345,.061),gold,T.solid)
      if(i%2===0)n.tri(sun(a,.38,.06),sun(b,.38,.06),sun((a+b)*.5,.526,.06),gold,T.solid)
    }
    for(let i=0;i<4;i++){
      const y=.347+i*.21,z=.052+i*.004,c=i%2?sky:paint
      m.quad(face(-1.219,y,z),face(1.219,y,z),face(1.219,y+.209,z),face(-1.219,y+.092,z),c,T.wallTile,2.438,.154)
    }
    const bird=(x,y,r)=>{
      const p=(a,b)=>face(x+a*r,y+b*r,.069)
      fill(p(-.547,.108),p(-.193,.029),p(.096,-.146),p(-.149,-.07),white)
      m.tri(p(.096,-.146),p(.02,-.002),p(.393,.227),white,T.enamel)
      m.tri(p(.02,-.002),p(.359,-.067),p(.096,-.146),white,T.enamel)
      m.tri(p(.336,-.057),p(.556,-.101),p(.353,-.027),gold,T.enamel)
    }
    bird(.389,1.788,1.146)
    bird(.786,1.349,.604)
  }
}

function gable({m,n,pt,paint}){
  for(const s of sides){
    const p=(x,h,d)=>pt(x,.694*s+s*d,h)
    m.tri(p(-1.381,2.345,0),p(1.381,2.345,0),p(0,2.948,0),paint,T.wood)
    n.beam(p(-1.4,2.353,.019),p(1.4,2.353,.019),.039,white,T.wood,5)
    for(const a of sides)n.beam(p(0,2.927,.021),p(a*1.38,2.348,.021),.034,white,T.wood,5)
    for(let i=-2;i<=2;i++){
      const x=i*.347,h=.217-Math.abs(i)*.074
      n.quad(p(x-.143,2.406+h,.023),p(x,2.406,.023),p(x+.143,2.406+h,.023),p(x,2.406+2*h,.023),
        i%2?brass:white,T.wood)
    }
  }
}

export function russianShelter(tile,b,u,y,f){
  const q=basis(b,u),level=Math.max(y,tile.h(b)),m=tile.base,n=tile.near,screen=q(0,.54)
  const kind=streetQuarter(tile,b),seed=hash(f.id+'/shelter',tile.seed)
  const timber=kind==='timber',arch=kind==='perimeter',light=kind==='exchange'
  const paint=timber?(seed&2?0x8f4033:0x376551):arch?0x204d45:light?0x334b59:
    kind==='foundry'?0x9d442c:seed&2?0x146579:0x15736c
  const pt=(x,z,h)=>at(q(x,z),level+h),g={m,n,q,pt,kind,seed,paint}
  const panel=timber?T.boards:arch||light?T.glass:T.wallTile
  const colour=timber?0xb58455:arch?0x74938b:light?0x85afc3:0x378d9c
  m.box(screen,level+.153,2.612,2.155,.084,colour,panel,u,true)
  for(const side of sides){
    const post=add(screen,u,1.31*side),base=Math.min(y,tile.h(post))-.052
    m.pole(post,base,level+2.364-base,.074,paint,timber?T.wood:T.metal,8)
    n.pole(post,base,level+.324-base,.085,iron,T.metal,8)
    n.pole(post,level+.302,.043,.089,timber?white:brass,T.enamel,8)
  }
  for(const z of [.108,2.249])m.box(screen,level+z,2.677,.107,.122,paint,T.metal,u,true)
  canopy(g)
  if(timber)gable(g)
  if(timber||arch||light){
    for(const x of [-.91,-.443,.443,.91])n.box(q(x,.54),level+.209,.045,2.041,.108,paint,T.metal,u)
    for(const z of [1.081,2.056])n.box(screen,level+z,2.593,.059,.132,paint,T.metal,u,true)
    for(const s of sides){
      const axis=u.map(z=>z*s)
      if(arch)m.panel(q(0,.54+s*.062),axis,level+1.271,.596,.596,white,T.clock)
      if(!light)for(const a of sides)for(const up of sides){
        const x=a*.687
        n.beam(pt(x,.54+s*.061,1.59+.429*up),pt(x+.208,.54+s*.061,1.59),.017,arch?brass:white,T.enamel,5)
        n.beam(pt(x,.54+s*.061,1.59+.429*up),pt(x-.208,.54+s*.061,1.59),.017,arch?brass:white,T.enamel,5)
      }
      if(light)n.panel(q(0,.54+s*.059),axis,level+1.5,2.534,.112,0xd99c44,T.enamel)
    }
  }else mosaic(g)
  n.box(q(0,.419),level+2.267,1.734,.061,.129,0xffcf84,T.light,u,true)
  tile.solid(add(screen,u,-1.31),add(screen,u,1.31),y,2.36,null,.075)
}
