import {T} from '../mesh.js'
import {at,TAU} from '../geo.js'
import {vault,glassHouse,louvers,ring} from './pavilions.js'

const chalk=0xe7e4cf,graphite=0x37434a,glass=0x678c91,blue=0x28628a,gold=0xd39b46
const jade=0x266759,red=0xb85536,copper=0x448374,steel=0x69757b,charcoal=0x283238
const prism=[0x287699,0xda6e45,0xd6ae47,0x3d947b,0x955377]

function observatory(k){
  const {w,d,m,n,footprint,drum,pt,block}=k
  const x=-w*.24,s=Math.min(1.15,d/17,w/30),r=5.55*s
  footprint(x,0,r*2.12,r*2.12)
  drum(x,0,[[0,r],[3.1*s,r,chalk,T.precast],[4.11*s,r,graphite,T.louver],
    [4.36*s,r*1.058,blue,T.enamel],[4.64*s,r*1.04,steel,T.metal],[6.94*s,r*.934,chalk,T.seam],
    [8.56*s,r*.682,chalk,T.seam],[9.71*s,r*.306,chalk,T.seam],[9.97*s,r*.042,chalk,T.seam]],16)
  const l=w*.29
  footprint(.213*w,0,l,d*.31)
  glassHouse(k,.213*w,0,0,l,d*.31,2.1*s,glass,graphite)
  if(!m)return
  for(let j=0;j<=5;j++){
    const slit=(i,offset=0)=>pt(x+offset*s,-r*Math.cos(i*.25),s*(4.501+5.51*Math.sin(i*.25)))
    m.quad(slit(j,-1.13),slit(j,1.13),slit(j+1,1.13),slit(j+1,-1.13),charcoal,T.solid)
    for(const side of [-1,1])n.beam(slit(j,side*1.14),slit(j+1,side*1.14),.087*s,steel,T.metal,4)
  }
  const lens=t=>pt(x,-s*t,(4.66+t*.733)*s)
  m.beam(lens(3),lens(7.23),.761*s,graphite,T.metal,12,.874*s,true)
  m.beam(lens(6.57),lens(7.43),.89*s,chalk,T.enamel,12,.95*s,true)
  m.beam(lens(7.43),lens(7.463),.777*s,blue,T.pane,12,.777*s,true)
  for(let j=0;j<5;j++)block(.213*w+(j-2)*l*.18,0,2.1*s,.151,d*.31,.097,graphite,T.metal)
}

// North-facing studio lights rise from a continuous glazed gallery.
function ateliers(k){
  const {w,d,footprint,tiers,m,n,pt}=k
  const width=Math.min(w*.84,51),depth=d*.64,step=width/5
  footprint(0,0,width,depth)
  glassHouse(k,0,0,0,width,depth,2.08,0x75959c,graphite,10)
  for(let i=0;i<5;i++){
    const x=step*(i-2),h=2.41+(i%2?.61:0)
    tiers(x,0,[[2.08,step-.05,depth],[2.53+h,step*.134,depth,0xb3c4c3,T.curtain],
      [2.73+h,step*.151,depth+.126,graphite,T.metal]])
    if(!m)continue
    for(const sign of [-1,1]){
      m.beam(pt(x-step*.5,sign*depth*.5,2.074),pt(x-step*.067,sign*depth*.5,2.58+h),.119,prism[i],T.enamel,4)
      n.box(k.q(x,sign*depth*.5),k.top+1.74,step-.072,.345,.26,prism[i],T.enamel,k.u)
    }
  }
}

function conservatoire(k){
  const {w,d,footprint,block,drum,pt,m}=k,x=w*.246,s=Math.min(w/41,d/17,1.12)
  const length=w*.347
  footprint(-.166*w,0,length,d*.61)
  block(-.166*w,0,0,length,d*.61,2.1,0x92574c,T.brick)
  vault(k,-.166*w,0,2.1,length,d*.61,2.991*s,copper,T.seam,gold)
  footprint(x,0,s*8.74,s*4.27)
  block(x,0,-.017,8.54*s,4.26*s,1.65*s,walnut,T.siding)
  for(let i=-4;i<=4;i++){
    const xx=x+i*.846*s,h=(10.43-Math.abs(i)*1.357)*s
    drum(xx,0,[[1.61*s,.337*s],[h-.56*s,.337*s,steel,T.metal],[h-.53*s,.368*s,gold,T.brass],
      [h,.368*s,0xbcb9a7,T.metal]],8)
    if(m)m.beam(pt(xx,-.327*s,h-1.104*s),pt(xx,-.327*s,h-.734*s),.115*s,graphite,T.louver,4)
  }
  block(x,0,2.79*s,8.55*s,1.06*s,.29*s,walnut,T.siding)
}
const walnut=0x71402f

function botanicalSchool(k){
  const {w,d,footprint,block,n,q,top,u}=k
  const width=w*.713,depth=Math.min(8.02,d*.36),h=2.219
  for(const side of [-1,1]){
    const z=side*d*.206
    footprint(0,z,width,depth)
    glassHouse(k,0,z,0,width,depth,h,0x66897c,chalk,10)
    vault(k,0,z,h,width,depth,depth*.439,0x93aea4,T.curtain,chalk,9)
    if(n)for(let j=-3;j<=3;j++){
      const p=q(j*width*.13,z+side*depth*.513)
      n.box(p,top+.369,width*.094,.47,.224,0xa98364,T.clay,u)
      n.box(p,top+.819,width*.097,.21,.217,0x526c42,T.hedge,u)
    }
  }
  for(const side of [-1,1]){
    footprint(side*w*.413,0,w*.096,d*.638)
    block(side*w*.413,0,0,w*.096,d*.638,1.73,chalk,T.ashlar)
  }
}

function emergency(k){
  const {w,d,q,u,top,footprint,block,pt,m}=k
  const x=-w*.314,h=6.74,W=w*.19,D=d*.53
  footprint(x,0,W+.24,D+.24)
  block(x,0,-.02,W,D,h,chalk,T.precast)
  block(x,0,h-.42,W+.24,D+.24,.51,blue,T.enamel)
  louvers(k,x,0,2.71,W,D,2.09,graphite)
  if(!m)return
  // The H and perimeter paint are flush with the supporting slab. Keep
  // this landing clear of both plant and invisible keep-out rectangles.
  const pad=q(.154*w,0),r=Math.min(w*.267,d*.392,11.89)
  m.flat(pad,u,top+.019,r*2.08,r*2.08,0x43585a,T.concrete)
  for(let j=0;j<32;j++){
    const a=(i,t)=>pt(w*.154+r*t*Math.cos(i*TAU/32),r*t*Math.sin(i*TAU/32),.029)
    m.quad(a(j,.937),a(j,1),a(j+1,1),a(j+1,.937),chalk,T.mark)
  }
  for(const side of [-1,1])m.flat(q(w*.154+side*r*.364,0),u,top+.034,r*.165,r*1.19,chalk,T.mark)
  m.flat(pad,u,top+.039,r*.73,r*.14,chalk,T.mark)
  for(const side of [-1,1]){
    const z=side*(D*.5+.113)
    m.box(q(x,z),top+.35,1.71,1.71,.116,blue,T.enamel,u)
    m.box(q(x,z+side*.071),top+1.01,1.26,.36,.069,chalk,T.enamel,u)
    m.box(q(x,z+side*.093),top+.594,.36,1.214,.073,chalk,T.enamel,u)
  }
}

function childrensHospital(k){
  const {w,d,footprint,drum,block,m,n,top,q}=k
  const r=Math.min(w/9,d*.28,5.55),x=w*.297
  footprint(-w*.128,0,w*.499,d*.476)
  glassHouse(k,-w*.128,0,0,w*.499,d*.476,2.773,glass,chalk,9)
  vault(k,-w*.128,0,2.773,w*.499,d*.476,3.29,glass,T.curtain,chalk,8)
  footprint(x,0,2.28*r,2.28*r)
  drum(x,0,[[0,r],[3.4,r,chalk,T.precast],[4.8,r,0x567883,T.curtain],
    [5.14,r*1.13,gold,T.enamel],[5.45,r*1.129,red,T.enamel],[7.31,.77*r,chalk,T.seam],
    [8.11,.114*r,chalk,T.seam],[8.94,.256,red,T.enamel]],16)
  if(!m)return
  for(let j=0;j<16;j++){
    const a=j*TAU/16
    n.pole(q(x+r*Math.cos(a),r*Math.sin(a)),top+.226,4.795,.118,prism[j%5],T.enamel,5)
  }
}

function practice(k){
  const {w,d,rise,footprint,block}=k
  const W=Math.min(.54*w,10.57),D=Math.min(.64*d,9.36),x=-w*.11
  footprint(x,0,W+.32,D+.32)
  block(x,0,-.04,W,D,rise+.69,chalk,T.slab)
  glassHouse(k,x,0,rise+.638,W,D,1.646,glass,blue,5)
  block(x,0,rise+2.302,W+.31,D+.31,.26,blue,T.metal)
  const r=Math.min(w*.063,d*.129)
  footprint(w*.328,0,2*r,2*r)
  k.drum(w*.328,0,[[0,r],[rise+3.11,r,graphite,T.louver],[rise+3.31,r*1.078,chalk,T.enamel]],8)
}

function dental(k){
  const {w,d,rise,footprint,block}=k
  const W=Math.min(.87*w,21.45),D=Math.min(.76*d,10.63),z=-d*.045
  footprint(0,z,W+.16,D+.22)
  block(0,z,0,W,D,rise+.29,blue,T.curtain)
  for(let i=0;i<3;i++)vault(k,W*(i-1)/3,z,rise+.27,W/3-.03,D,i===1?2.48:1.52,chalk,T.porcelain,glass,2)
}

function optician(k){
  const {w,d,rise,footprint,drum,block,m,q,u,top}=k
  const r=Math.min(w*.155,d*.277,3.19),h=rise+1.32
  for(const sign of [-1,1]){
    const x=sign*w*.22
    footprint(x,0,2.218*r,2.218*r)
    drum(x,0,[[0,r],[h,r,graphite,T.metal],[h+.21,1.094*r,gold,T.brass],
      [h+.51,.922*r,0x7d9ab4,T.curtain],[h+.9,.565*r,blue,T.curtain],[h+.99,.09*r,glass,T.curtain]],16)
    if(m)for(const side of [-1,1])ring(m,q,x,side*r,top+h-.64,.433,.433,.064,gold,T.brass,10)
  }
  const gap=w*.44-1.91*r
  footprint(0,0,gap,1.11)
  block(0,0,-.02,gap,1.11,h+.119,0xb0a685,T.metal)
}

function chemist(k){
  const {w,d,rise,footprint,block,m,q,top,u}=k
  const x=-w*.27,r=Math.min(w*.14,d*.23,2.783),h=rise+4.49
  footprint(x,0,r*2.14,r*2.14)
  block(x,0,0,2*r,2*r,h,jade,T.wallTile)
  block(x,0,h-.07,2.13*r,2.13*r,.217,chalk,T.slab)
  const width=w*.392
  footprint(w*.151,0,width,d*.54)
  glassHouse(k,w*.151,0,0,width,d*.54,rise+1.762,glass,jade)
  if(!m)return
  for(const side of [-1,1]){
    const p=q(x,side*(r+.082)),s=Math.min(1,r*.735)
    m.box(p,top+h-2.63,.59*s,2.01*s,.132,chalk,T.enamel,u)
    m.box(p,top+h-2.63+.71*s,2.01*s,.59*s,.151,chalk,T.enamel,u)
  }
}

export const education=[
  ['observatory','Astronomy school',observatory,0x9b6450,graphite,T.brick,blue],
  ['ateliers','School of art and design',ateliers,0xd2cabc,0x686867,T.precast,red],
  ['conservatoire','Music conservatory',conservatoire,0x9c614c,copper,T.brick,walnut],
  ['botanical','Horticultural school',botanicalSchool,0xd6c69b,jade,T.limewash,jade],
  ['emergency','Emergency hospital',emergency,chalk,0x666e71,T.precast,blue],
  ['children','Children’s hospital',childrensHospital,0xdfd8ca,steel,T.plaster,0x38859a],
  ['practice','Family medical practice',practice,0xb7c3bf,steel,T.precast,blue],
  ['dental','Dental surgery',dental,chalk,graphite,T.plaster,0x368b92],
  ['optician','Optical dispensary',optician,0xcdbba0,graphite,T.ashlar,0x3c5965],
  ['chemist','Dispensing pharmacy',chemist,0xd0ccb9,jade,T.plaster,jade]
].map(([id,title,draw,wall,roof,material,trim],i)=>({id,title,draw,wall,roof,material,trim,campus:i<6}))

const clinics=new Map([['doctors',education[6]],['dentist',education[7]],['optician',education[8]],['pharmacy',education[9]]])
export function educationModel(type,{w,d},code,role){
  if(type==='school'||type==='hospital'){
    if(w<20||d<11||w*d<370||(code>>>13)%7===0)return
    if(type==='school')return education[code%4]
    return education[4+code%2]
  }
  if(w>=6.4&&d>=6.4)return clinics.get(role)
}
