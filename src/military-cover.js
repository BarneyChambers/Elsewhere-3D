import {at,basis,hash,normal,random,rect,scale} from './geo.js'
import {T} from './mesh.js'

const iron=0x39413c,zinc=0x8c9387,webbing=0x535241,ochre=0xe9ac37
const chalk=0xe8e5cd,oxide=0xad4828,teal=0x34747b,pair=[-1,1]

// Every run stays inside the level part of a pad. Share its rectangle
// with the concrete wear pass and collision, including the L returns.
export function coverFootprints({type,index},kind,place){
  const wall=(x,z,n,turn=false)=>place(x,z,turn?1.2:n*1.2,turn?n*1.2:1.2,'basket',n,turn)
  const bags=(x,z)=>place(x,z,4,.56,'bags')
  const tank=(x,z,service)=>place(x,z,4.28,2.22,service)
  if(type==='bunker'){
    for(const s of pair)wall(11.1*s,13.1,4)
  }else if(type==='control'||type==='signals'){
    if(kind!=='barracks')tank(11.4,-2.4,'fuel')
    bags(-9.6,7.7)
    wall(10.4,9.4,4)
    wall(12.2,7.6,2,true)
  }else if(type==='triage'&&index===0||type==='shelter'&&
    (kind==='stores'||kind==='barracks'&&index===0)){
    tank(-5.06,10.55,'water')
    wall(14.6,10.6,3,true)
  }else if(type==='freight'){
    wall(-11.16,10.23,5)
    wall(-13.56,8.43,2,true)
  }else if(type==='motor'&&index===3){
    bags(10.91,11.4)
  }else if(type==='hangar'&&kind==='transport'){
    wall(11.4,13.1,4)
  }
}

// Separate lined cells, bowed gravel tops and a thin outer cage. The
// diamond cutout is near detail, so the distant barrier stays opaque.
function baskets({m,n,p,y,u,r},count){
  const q=basis(p,u),v=normal(u)
  for(let i=0;i<count;i++){
    const x=(i+.5-count*.5)*1.2,point=q(x,0),top=y+r(1.08,1.15)
    const fabric=scale(0xb5a075,r(.87,1.06)),gravel=scale(0x907348,r(.91,1.09))
    m.box(point,y-.03,1.19,top-y+.03,1.166,fabric,T.clothDark,u)
    const rim=rect(point,u,1.154,1.13)
    const high=at(q(x+r(-.18,.18),r(-.21,.21)),top+r(.066,.094))
    for(let j=0;j<4;j++)m.tri(at(rim[j],top+.002),high,at(rim[(j+1)%4],top+.002),gravel,T.gravel,.75,.48)
    for(const s of pair){
      n.panel(q(x,s*.603),u,y,1.2,top-y,webbing,T.screen,3,3)
      n.panel(q(x,s*.589),u,top-.087,1.19,.086,scale(fabric,.69),T.cloth)
      if(i===0&&s<0||i===count-1&&s>0)
        n.panel(q(x+s*.614,0),v,y,1.19,top-y,webbing,T.screen,3,3)
    }
  }
  for(const s of pair){
    m.panel(q(0,s*.595),u,y+.008,count*1.2,.114,0x675842,T.clothDark)
    n.beam(at(q(-count*.6,s*.603),y+1.137),at(q(count*.6,s*.603),y+1.137),.021,zinc,T.metal,4)
    for(let i=0;i<=count;i++)m.pole(q((i-count*.5)*1.2,s*.588),y,1.162,.032,iron,T.metal,4,.032,false)
  }
}

// Four courses laid in bond. Each sack broadens at its seam and pinches
// at both ends. The half sacks on alternate rows finish the same line.
function sandbags({m,n,p,y,u,r}){
  const q=basis(p,u)
  for(let j=0;j<4;j++){
    const edges=j%2?[0,.5,1.5,2.5,3.5,4.5,5]:[0,1,2,3,4,5]
    for(let i=1;i<edges.length;i++){
      const w=(edges[i]-edges[i-1])*.8,x=(edges[i]+edges[i-1])*.4-2
      const z=r(-.036,.036),h=y+j*.244
      const tint=scale(0xa29467,r(.8,1.09))
      const ring=(width,d,t)=>rect(q(x,z),u,w*width,d).map(a=>at(a,h+t))
      const lower=ring(.87,.37,-.012),belt=ring(1,.524,.116),cap=ring(.88,.391,.256)
      for(let a=0;a<4;a++){
        const b=(a+1)%4
        m.quad(lower[a],belt[a],belt[b],lower[b],scale(tint,.77),T.cloth,w,.23)
        m.quad(belt[a],cap[a],cap[b],belt[b],tint,T.cloth,w,.22)
      }
      m.quad(cap[3],cap[2],cap[1],cap[0],tint,T.cloth,w,.46)
      if(j===3)for(const s of pair)
        n.panel(q(x,z+s*.264),u,h+.093,w*.95,.029,webbing,T.cloth)
    }
  }
}

// A skid-mounted service tank, with a recessed filler, tie straps,
// isolation valve, level gauge and a slung return hose.
function utility({m,n,p,y,u},water){
  const q=basis(p,u),point=(x,z,h)=>at(q(x,z),y+h)
  const shell=water?0x598384:0x73794e,band=water?teal:oxide
  const tube=(a,b,r,c,sides=12,r2=r,cap=false)=>m.beam(point(a,0,1.21),point(b,0,1.21),r,c,T.metal,sides,r2,cap)
  const box=(x,z,h,w,d,t,c,tex=T.metal)=>m.box(q(x,z),y+h,w,t,d,c,tex,u,h>0)
  box(0,0,-.02,4.28,2.22,.231,iron,T.treadPlate)
  tube(-1.73,1.73,.904,shell)
  for(const s of pair){
    tube(s*1.73,s*1.978,.904,shell,12,.677,'both')
    const x=s*1.182
    box(x,0,.21,.27,1.62,.464,iron)
    tube(x-.079,x+.079,.93,iron)
    tube(x-.032,x+.032,.937,zinc)
    box(s*1.84,0,.211,.11,1.24,.122,ochre,T.enamel)
    box(s*1.42,.95,.214,.31,.178,.36,iron)
    n.panel(q(s*1.42,1.048),u,y+.3,.228,.127,ochre,T.enamel)
  }
  m.pole(p,y+2.031,.26,.312,iron,T.metal,10,.312,'both')
  m.pole(p,y+2.28,.093,.37,band,T.enamel,10,.37,'both')
  for(const s of pair){
    const side=[u[0]*s,u[1]*s]
    box(0,s*.879,.904,1.86,.082,.656,iron)
    m.panel(q(0,s*.932),side,y+.944,1.78,.572,band,T.enamel)
    const corner=(x,h)=>at(q(x,.944*s),y+h)
    // Stencilled droplet or lightning flash, visible from either aisle.
    if(water){
      m.tri(corner(-.172,1.166),corner(.172,1.166),corner(0,1.46),chalk,T.enamel)
      m.quad(corner(-.172,1.166),corner(-.104,1.029),corner(.104,1.029),corner(.172,1.166),chalk,T.enamel)
    }else{
      m.quad(corner(.02,1.46),corner(.191,1.46),corner(-.024,1.233),corner(-.219,1.194),ochre,T.enamel)
      m.tri(corner(-.087,1.263),corner(.174,1.263),corner(-.201,1.002),ochre,T.enamel)
    }
    for(const j of pair)for(let i=0;i<3;i++)
      n.panel(q(j*.572,.947*s),side,y+1.106+i*.105,.36,.037,chalk,T.enamel)
  }
  box(1.64,.868,.838,.33,.2,.912,iron)
  n.panel(q(1.64,.975),u,y+.918,.186,.728,zinc,T.metal)
  n.panel(q(1.64,.979),u,y+.918,.1,.412,ochre,T.enamel)
  for(let j=0;j<7;j++)n.panel(q(1.694,.99),u,y+.981+j*.092,.084,.028,iron,T.enamel)
  const hose=t=>point(-1.42+2.84*t,.993,.631-.282*Math.sin(t*Math.PI))
  for(let i=0;i<9;i++)n.beam(hose(i/9),hose((i+1)/9),.05,0x202724,T.metal,5)
  for(const s of pair)n.beam(point(s*1.42,.69,.632),hose(s<0?0:1),.082,zinc,T.metal,6,.082,'both')
  n.beam(point(-1.42,.923,.627),point(-1.42,.923,.899),.043,zinc,T.metal,6)
  n.pole(q(-1.42,.923),y+.85,.065,.156,oxide,T.enamel,7,.156,'both')
}

export function militaryCover(tile,camp){
  for(const lot of camp.lots){
    const q=basis(lot.p,lot.u)
    coverFootprints(lot,camp.kind,(x,z,w,d,shape,count,turn)=>{
      const p=q(x,z),u=turn?normal(lot.u):lot.u,y=tile.h(lot.p)
      const k={p,y,u,m:tile.base,n:tile.near,r:random(hash(p,tile.seed))}
      if(shape==='basket')baskets(k,count)
      else if(shape==='bags')sandbags(k)
      else utility(k,shape==='water')
      const h=shape==='basket'?1.21:shape==='bags'?.99:2.14
      tile.obstacle(p,lot.u,w,d,y,h)
    })
  }
}
