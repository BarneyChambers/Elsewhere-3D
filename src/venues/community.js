import {T} from '../mesh.js'
import {TAU} from '../geo.js'
import {glassHouse,louvers,ring,vault} from './pavilions.js'

const cream=0xe0d5b9,clay=0x9f5536,ink=0x2c4146,gilt=0xc09958,glass=0x709ca3
const jade=0x336858,steel=0x838e95,wine=0x8e3442,copper=0x487b74,slate=0x435666

function readingRoom(k){
  const {w,d,rise,footprint,section,block,m,pt}=k
  const x=w*.389,z=d*.654,h=rise+1.284
  footprint(0,0,x*2+.24,z+.22)
  glassHouse(k,0,0,0,2*x,z,h,glass,ink)
  for(const side of [-1,1]){
    const a=side<0?2.5:.18,b=side>0?2.5:.18
    section(side*x*.5,0,z,[[-x*.5,h],[-x*.5,h+a],[x*.5,h+b],[x*.5,h]],cream,T.precast)
    section(side*x*.5,0,z+.18,[[-x*.5,h+a],[-x*.5,h+a+.15],[x*.5,h+b+.15],[x*.5,h+b]],jade,T.seam)
    if(m)for(const sign of [-1,1]){
      m.beam(pt(0,z*.503*sign,h+.143),pt(side*x,z*.503*sign,h+2.459),.085,gilt,T.brass,4)
    }
  }
  block(0,0,h,.214,z+.22,.488,ink,T.metal)
}

function cinema(k){
  const {w,d,rise,footprint,block,n,top,q,u}=k
  const W=w*.514,D=d*.695,h=rise+2.93
  footprint(-w*.103,0,W,D)
  block(-w*.103,0,0,W,D,h,cream,T.precast)
  vault(k,-w*.103,0,h,W,D,Math.min(D*.292,3.61),wine,T.seam,gilt)
  const x=w*.255
  footprint(x,0,w*.17,d*.413)
  for(let i=-1;i<=1;i++){
    const a=x+w*.053*i,y=h+6.31-1.318*Math.abs(i),width=w*.052
    block(a,0,0,width,d*.414,y,cream,T.limewash)
    for(const side of [-1,1]){
      const z=side*d*.207
      block(a,z,h*.23,width*.483,.165,y-h*.23,wine,T.enamel)
      if(n)n.box(q(a,z+side*.087),top+h*.33,width*.133,y-h*.37,.049,0xffce85,T.light,u)
    }
  }
}

function courthouse(k){
  const {w,d,rise,footprint,tiers,block,n,top,q}=k
  const W=Math.min(w*.48,d*.691),h=rise+2.15
  footprint(0,0,W*1.076,W*1.076)
  tiers(0,0,[[0,W,W],[h,W,W,cream,T.ashlar],[h+.37,W*1.063,W*1.063,gilt,T.slab],
    [h+3.76,W*.922,W*.922,ink,T.louver],[h+4.05,W,W,cream,T.ashlar],
    [h+6.35,W*.331,W*.331,copper,T.seam],[h+6.91,W*.269,W*.269,ink,T.louver],
    [h+7.81,.163,.163,copper,T.seam]])
  for(const side of [-1,1]){
    const x=w*side*.328
    footprint(x,0,w*.164,d*.549)
    block(x,0,0,w*.164,d*.549,rise+1.198,cream,T.ashlar)
    block(x,0,rise+1.193,w*.164,d*.549,.269,copper,T.seam)
    if(n)for(let i=-2;i<=2;i++){
      const p=q(i*W*.174,side*W*.494)
      n.pole(p,top+h+.35,3.443,.171,cream,T.ashlar,7,.141)
    }
  }
}

function planetarium(k){
  const {w,d,rise,footprint,drum,block,m,n,pt}=k
  const x=-w*.065,r=Math.min(w*.318,d*.413),h=rise+1.772
  footprint(x,0,r*2.126,r*2.126)
  drum(x,0,[[0,r],[h-.38,r,slate,T.precast],[h-.26,r*1.06,gilt,T.brass],
    [h+.09,r,ink,T.louver],[h+r*.322,r*.956,slate,T.seam],[h+r*.624,r*.795,slate,T.seam],
    [h+r*.84,r*.522,slate,T.seam],[h+r*.976,r*.237,slate,T.seam],[h+r,.059,slate,T.seam]],20)
  footprint(w*.334,0,w*.128,d*.451)
  block(w*.334,0,0,w*.128,d*.451,h-1,cream,T.precast)
  if(!m)return
  for(let i=0;i<30;i++){
    const a=i*TAU/30,t=i%2?.22:.45
    const s=r*(Math.cos(t)+.036)
    const p=pt(x+Math.cos(a)*s,Math.sin(a)*s,h+r*Math.sin(t))
    const b=[p[0],p[1]+.087,p[2]]
    n.beam(p,b,.076,gilt,T.light,5,.032,true)
  }
}

function aquarium(k){
  const {w,d,rise,footprint,block,section,n,pt}=k
  const W=w*.821,D=d*.635,h=rise+1.352
  footprint(0,0,W,D)
  glassHouse(k,0,0,0,W,D,h,0x306571,0x9ebec1)
  for(let i=0;i<3;i++){
    const x=(i-1)*W/3,r=W/6,H=i===1?3.447:2.146
    const poly=[[-r,h],[-r,h+.539],[-r*.386,h+H*.822],[r*.223,h+H],[r,h+.125],[r,h]]
    section(x,0,D,poly,i===1?0x457e8b:0x68989b,T.curtain)
    if(n)for(const sign of [-1,1])for(let j=2;j<5;j++){
      const p=([a,b])=>pt(x+a,sign*D*.5,b)
      n.beam(p(poly[j-1]),p(poly[j]),.093,cream,T.enamel,5)
    }
  }
  block(0,0,h-.16,W+.061,D,.203,cream,T.metal)
}

function radio(k){
  const {w,d,rise,m,pt,footprint,block,drum}=k
  const W=w*.447,D=d*.59,h=rise+2.36
  footprint(-w*.14,0,W,D)
  block(-w*.14,0,0,W,D,h,cream,T.precast)
  louvers(k,-w*.14,0,h-1.836,W,D,1.41,ink)
  const x=w*.255,r=Math.min(w*.131,d*.154,1.67)
  footprint(x,0,r*2.126,r*2.126)
  drum(x,0,[[0,r],[rise+.856,r,ink,T.metal],[rise+.92,r*.279,steel,T.metal],
    [h+7.113,.13,steel,T.metal],[h+8.046,.043,wine,T.enamel]],6)
  if(!m)return
  const leg=(i,t)=>pt(x+r*(1-t*.928)*Math.cos(i*TAU/3),r*(1-t*.928)*Math.sin(i*TAU/3),rise+.81+t*8.612)
  for(let i=0;i<3;i++){
    m.beam(leg(i,0),leg(i,1),.066,wine,T.enamel,4)
    for(let j=0;j<6;j++){
      m.beam(leg(i,j/6),leg(i+1,(j+1)/6),.039,cream,T.metal,4)
      m.beam(leg(i,(j+1)/6),leg(i+1,(j+1)/6),.041,wine,T.enamel,4)
    }
  }
  m.pole(k.q(x,0),k.top+h+7.93,.159,.113,0xfa6036,T.tail,6)
}

function gallery(k){
  const {w,d,rise,footprint,block,section}=k
  const W=w*.762,D=d*.779,h=rise+.578
  footprint(0,0,W,D)
  block(0,0,0,W,D,h,ink,T.precast)
  for(let i=0;i<3;i++){
    const width=W/3-.043,x=(i-1)*W/3,r=width*.497
    section(x,0,D,[[-r,h],[-r,h+2.13],[r,h+.144],[r,h]],cream,T.seam)
    block(x-r,0,h,.112,D,2.067,glass,T.curtain)
    block(x-r,0,h+2.11,.117,D,.196,[wine,gilt,jade][i],T.enamel)
  }
}

function pottery(k){
  const {w,d,rise,footprint,drum}=k
  const r=Math.min(w*.176,d*.342,2.96),h=rise+1.528
  for(const side of [-1,1]){
    const x=side*w*.219,y=side===1?h+3.174:h+1.929
    footprint(x,0,r*2.074,r*2.074)
    drum(x,0,[[0,r],[h,r,clay,T.brick],[h+.11,r*1.032,ink,T.metal],
      [y,r*.47,clay,T.brick],[y+1.14,r*.41,clay,T.brick],[y+1.31,r*.455,cream,T.limewash],
      [y+1.44,r*.455,ink,T.metal],[y+1.445,r*.337,ink,T.dark]],12)
  }
}

function bath(k){
  const {w,d,rise,footprint,drum,n,top,q,u}=k
  const r=Math.min(w*.237,d*.318,5.123),h=rise+1.444
  for(const [x,z,t] of [[-w*.168,0,1],[w*.208,-d*.197,.596],[w*.208,d*.197,.596]]){
    const R=r*t
    footprint(x,z,R*2.113,R*2.113)
    drum(x,z,[[0,R],[h,R,cream,T.limewash],[h+.184,R*1.051,copper,T.enamel],
      [h+R*.451,R*.857,0x93acaa,T.azulejo],[h+R*.716,R*.518,0x93acaa,T.azulejo],
      [h+R*.842,R*.221,cream,T.limewash],[h+R*.946,R*.211,ink,T.louver],
      [h+R*1.053,.035,copper,T.enamel]],12)
    if(n)for(const side of [-1,1])n.box(q(x,z+R*side),top+h-.784,R*.71,.574,.109,0x86b4b4,T.frosted,u)
  }
}

function theatre(k){
  const {w,d,rise,footprint,block,n,q,top,u}=k
  const W=w*.537,D=d*.614,h=rise+4.63
  footprint(0,0,W+.41,D+.43)
  block(0,0,0,W,D,h,wine,T.brick)
  block(0,0,h,W+.41,D+.43,.347,cream,T.ashlar)
  louvers(k,0,0,h-1.652,W,D,1.202,ink)
  for(const side of [-1,1]){
    const x=side*w*.347
    footprint(x,0,w*.14,d*.737)
    block(x,0,0,w*.14,d*.737,h-2.33,wine,T.brick)
    vault(k,x,0,h-2.33,w*.14,d*.737,1.93,copper,T.seam,gilt,2)
    if(n){
      const z=side*(D*.5+.174)
      n.box(q(0,z),top+h-1.311,1.783,1.784,.162,wine,T.enamel,u)
      ring(n,q,0,z+side*.093,top+h-.462,.684,.684,.073,gilt,T.brass)
    }
  }
}

export const community=[
  ['reading','Reading room',readingRoom,cream,jade,T.ashlar,jade,'library','library',8,8,85],
  ['cinema','Picture palace',cinema,0xdeceb0,ink,T.limewash,wine,'cinema','parts',13,11,170],
  ['courthouse','Municipal courthouse',courthouse,0xc1b69e,slate,T.ashlar,ink,'courthouse','library',14,11,178],
  ['planetarium','Planetarium',planetarium,0x999d9c,ink,T.precast,slate,'planetarium','parts',13,11,155],
  ['aquarium','Aquarium',aquarium,0xabc4bc,0x447982,T.azulejo,0x266b77,'aquarium','garden',10,10,134],
  ['studio','Community radio',radio,0x965444,ink,T.brick,0x8e3434,'studio','parts',7.5,7,69],
  ['art-house','Art gallery',gallery,0xe0dbce,slate,T.precast,0x38535a,'arts_centre','library',8.5,8,80],
  ['pottery','Ceramics workshop',pottery,0xc89e76,clay,T.limewash,0x79402e,'craft','tools',8.5,7,80],
  ['bath','Public bathhouse',bath,0xededdb,copper,T.limewash,0x3d7774,'public_bath','medical',9,8,99],
  ['theatre','Playhouse',theatre,0x986052,ink,T.brick,0x702e3a,'theatre','clothes',14,11,177]
].map(([id,title,draw,wall,roof,material,trim,amenity,supply,w,d,area])=>
  ({id,title,draw,wall,roof,material,trim,lease:{amenity,supply,w,d,area}}))
