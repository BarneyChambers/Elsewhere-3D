import {at,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {glassHouse,louvers,ring,vault} from './pavilions.js'

const bone=0xddd9c2,navy=0x273b59,steel=0x685f5a,gold=0xd5a54b,orange=0xb34e26
const lake=0x488c93,glass=0x7ca9b1,wine=0x8c3832,dark=0x263138,grass=0x437758
const accents=[0xd65936,0x3a918c,0xddad48,0xa06382]

function gymnasium(k){
  const {w,d,rise,footprint,block,pt,m}=k,W=.811*w,D=d*.737,h=rise+2.584
  footprint(0,0,W+.34,D+.336)
  glassHouse(k,0,0,0,W,D,h,0x768994,navy,9)
  vault(k,0,0,h,W,D,Math.min(5.13,D*.302),bone,T.seam,navy,8)
  for(const side of [-1,1]){
    const z=side*D*.5
    block(0,z,h-.679,W+.31,.342,.564,orange,T.enamel)
    if(m)for(let i=-4;i<=4;i++){
      const x=i*W/9,a=pt(x-W/18,z,.083),b=pt(x+W/18,z,.083)
      const c=pt(x,z,h-.151)
      m.beam(a,c,.081,bone,T.metal,4)
      m.beam(b,c,.081,bone,T.metal,4)
    }
  }
}

function climbing(k){
  const {w,d,rise,footprint,section,block,n,q,u,top}=k
  const D=d*.673,span=w*.218,h=rise+1.74
  footprint(0,0,span*4.06,D+.37)
  block(0,0,0,span*4,D,h,steel,T.precast)
  for(const side of [-1,1]){
    const x=side*span,y=side>0?h+5.473:h+3.19
    section(x,0,D,[[-span,h],[-span,h+.91],[span*.459,y],[span,h+1.483],[span,h]],side>0?orange:navy,T.precast)
    if(n)for(const sign of [-1,1])for(let j=0;j<5;j++)for(let i=0;i<3;i++){
      const a=x+span*((i-1)*.413+.149*Math.sin(j*8)+.139)
      n.box(q(a,sign*(D*.5+.084)),top+h-.872+j*.539,.262,.129,.187,accents[(i+j)%4],T.enamel,u)
    }
  }
}

function boxing(k){
  const {w,d,rise,footprint,tiers,block,n,q,top,u}=k
  const W=Math.min(w*.739,d*.738),h=rise+1.491
  footprint(0,0,W*1.13,W*1.13)
  tiers(0,0,[[0,W,W],[h,W,W,wine,T.brick],[h+.16,W*1.08,W*1.08,bone,T.slab],
    [h+2.14,W*.689,W*.689,navy,T.seam],[h+3.29,W*.689,W*.689,glass,T.frosted],
    [h+3.44,W*.76,W*.76,bone,T.enamel],[h+4.53,W*.329,W*.329,navy,T.seam]])
  for(const side of [-1,1])for(const end of [-1,1]){
    const x=side*W*.498,z=end*W*.498
    block(x,z,0,.266,.264,h+.513,navy,T.enamel)
    if(n)n.box(q(x,z),top+h+.419,.305,.223,.317,side>0?wine:bone,T.enamel,u)
  }
}

function bowling(k){
  const {w,d,rise,footprint,block,section,n,q,u,top}=k
  const W=w*.779,D=d*.839,h=rise+1.461
  footprint(0,0,W+.36,D+.21)
  block(0,0,0,W,D,h,steel,T.precast)
  for(let j=-2;j<=2;j++){
    const x=j*W/5,r=W*.099
    const shape=[[-r,h],[-r,h+.412],[-r*.686,h+1.539],[0,h+1.833],[r*.686,h+1.539],[r,h+.412],[r,h]]
    section(x,0,D,shape,j%2?lake:bone,T.seam)
    if(n)for(const side of [-1,1]){
      const z=side*(D*.5+.025)
      n.box(q(x,z),top+h-.681,r*1.68,.633,.106,glass,T.curtain,u)
      n.box(q(x,z),top+h-.037,r*1.96,.124,.152,orange,T.enamel,u)
    }
  }
}

function dance(k){
  const {w,d,rise,footprint,drum,n,pt}=k
  const r=Math.min(w*.388,d*.405),h=rise+1.017
  footprint(0,0,r*2.129,r*2.129)
  drum(0,0,[[0,r],[h,r,bone,T.ashlar],[h+.211,r*1.057,gold,T.brass],
    [h+2.364,r*.863,glass,T.curtain],[h+2.477,r*.911,bone,T.precast],
    [h+3.721,r*.474,0x517471,T.seam],[h+4.361,r*.323,glass,T.curtain],
    [h+4.973,r*.081,gold,T.brass]],8)
  if(n)for(let j=0;j<8;j++){
    const a=(j+.5)*TAU/8
    const point=(R,y)=>pt(Math.cos(a)*R,Math.sin(a)*R,y)
    n.beam(point(r*1.057,h+.19),point(r*.892,h+2.473),.071,bone,T.metal,5)
  }
}

function arcade(k){
  const {w,d,rise,footprint,block,n,q,top,u}=k
  const D=d*.578,W=w*.792,h=rise+1.36
  footprint(0,0,W,D+.152)
  block(0,0,0,W,D,h,dark,T.slab)
  for(let i=-3;i<=3;i++){
    const H=1.317+((i+4)*3%5)*.53,x=i*W/7
    block(x,0,h,W/7-.037,D,H,0x443856,T.enamel)
    block(x,0,h+H-.274,W/7,D+.126,.293,accents[(i+3)%4],T.neon)
    if(n)for(const side of [-1,1])for(let j=0;j<3;j++){
      n.box(q(x,side*(D*.5+.033)),top+h-.3+j*.421,W*.081,.26,.072,accents[(i+3+j)%4],T.light,u)
    }
  }
}

function skate(k){
  const {w,d,rise,footprint,block,section,m,pt}=k,W=w*.832,D=d*.706,h=rise+1.144
  footprint(0,0,W,D+.18)
  block(0,0,0,W,D,h,steel,T.seam)
  // The canopy follows the connected chords of a half pipe.
  const curve=t=>h+.337+3.427*t*t
  for(let i=-4;i<4;i++){
    const a=i*W/8,b=(i+1)*W/8,A=curve(i/4),B=curve((i+1)/4)
    section(0,0,D,[[a,h],[a,A],[b,B],[b,h]],i%2?0x597078:0x415f70,T.seam)
    if(m)for(const sign of [-1,1])
      m.beam(pt(a,D*.5*sign,A),pt(b,D*.5*sign,B),.143,orange,T.enamel,5)
  }
}

function swimming(k){
  const {w,d,rise,footprint,block}=k
  const x=-w*.111,W=w*.618,D=d*.739,h=rise+1.665
  footprint(x,0,W+.228,D+.199)
  glassHouse(k,x,0,0,W,D,h,lake,bone,8)
  for(const side of [-1,1])vault(k,x,side*D*.247,h,W,D*.505,Math.min(D*.216,4.52),glass,T.curtain,bone,6)
  const plant=w*.291
  footprint(plant,0,w*.167,d*.617)
  block(plant,0,0,w*.167,d*.617,h+1.051,bone,T.precast)
  louvers(k,plant,0,h-.631,w*.167,d*.617,1.298,navy)
  block(plant,0,h+.974,w*.167,d*.617,.279,lake,T.enamel)
}

function billiards(k){
  const {w,d,rise,footprint,block,drum}=k
  const r=Math.min(w*.124,d*.207,2.348),h=rise+1.161
  footprint(0,0,w*.846,d*.391)
  block(0,0,0,w*.846,d*.391,h,0x955a42,T.brick)
  for(const i of [-1,0,1]){
    const x=i*w*.257
    footprint(x,0,2.05*r,2.05*r)
    drum(x,0,[[h,r*.914],[h+.961,r*.914,glass,T.curtain],[h+1.173,r*1.026,gold,T.brass],
      [h+2.183,r*.471,grass,T.seam],[h+2.464,r*.281,gold,T.brass],[h+2.741,r*.129,grass,T.seam]],8)
  }
}

function fitness(k){
  const {w,d,rise,footprint,block,section,m,pt}=k
  const W=w*.732,D=d*.721,h=rise+1.389
  footprint(0,0,W+.18,D)
  block(0,0,0,W,D,h,dark,T.precast)
  section(0,0,D,[[-W*.5,h],[-W*.5,h+2.924],[W*.5,h+.893],[W*.5,h]],glass,T.curtain)
  section(0,0,D,[[-W*.5,h+2.924],[-W*.5,h+3.13],[W*.5,h+1.12],[W*.5,h+.893]],steel,T.metal)
  if(!m)return
  for(let j=-3;j<=3;j++){
    const z=D*j*.156
    m.beam(pt(-W*.5,z,h+3.176),pt(W*.5,z,h+1.158),.095,orange,T.enamel,4)
    for(const side of [-1,1])m.beam(pt(side*W*.5,z,.116),pt(side*W*.5,z,h+2.16-side*1.028),.084,bone,T.metal,4)
  }
}

export const sports=[
  ['gymnasium','Gymnasium',gymnasium,0xb2bfc3,navy,T.precast,navy,18,13,320],
  ['climbing','Bouldering centre',climbing,0x9e9788,dark,T.precast,orange,9,8,86],
  ['boxing','Boxing club',boxing,0x9e5f4e,wine,T.brick,wine,10,9,110],
  ['bowling','Bowling alley',bowling,0xcebea3,steel,T.limewash,lake,10,13,156],
  ['dance','Dance academy',dance,bone,steel,T.limewash,0x87596d,7.5,7.5,82],
  ['arcade','Games arcade',arcade,0x877890,dark,T.precast,0x634277,7.5,7,65],
  ['skate','Indoor skate park',skate,0xa4aaab,dark,T.siding,0x344d5e,15,12,200],
  ['swimming','Aquatic training centre',swimming,0xbdcccb,navy,T.azulejo,0x2c7180,15,11,190],
  ['billiards','Billiard hall',billiards,0xad8263,grass,T.brick,0x2b6049,8,8,81],
  ['fitness','Weightlifting gym',fitness,0x9fa7a6,dark,T.precast,dark,8,8,85]
].map(([id,title,draw,wall,roof,material,trim,w,d,area],i)=>
  ({id,title,draw,wall,roof,material,trim,lease:{amenity:i===5?'amusement_arcade':'sports_hall',
    sport:true,supply:i===5?'parts':'clothes',w,d,area}}))

// Sculpted signs are carried by a pair of short brackets over the
// entrance canopy. Their colours match each hall's sports equipment.
export function sportsSign(tile,id,trim,q,u,x,width,y,depth){
  const m=tile.base,n=tile.near,z=depth*.758,b=y+3.102
  const point=(a,h,r=z)=>at(q(x+a,r),b+h)
  const box=(a,h,w,H,c,r=z,D=.151)=>m.box(q(x+a,r),b+h,w,H,D,c,T.enamel,u)
  const bar=(a,h,A,H,r,c=bone)=>m.beam(point(a,h),point(A,H),r,c,T.enamel,6)
  const circle=(a,h,r,c)=>ring(m,q,x+a,z,b+h,r,r,.069,c,T.enamel,16)
  const W=Math.min(width*.884,5.08)
  box(0,-.077,W,.166,trim,z,.452)
  for(const s of [-1,1]){
    const X=s*W*.361
    n.beam(point(X,.026),point(X,-.459,.063),.053,dark,T.metal,4)
    box(X,-.52,.094,.538,bone)
  }
  if(id==='gymnasium'){
    m.beam(point(0,.968,z-.176),point(0,.968,z-.033),.939,orange,T.enamel,16,.939,true)
    circle(0,.968,.902,bone)
    bar(0,.061,0,1.862,.037,dark)
    bar(-.857,.962,.853,.962,.036,dark)
    for(const s of [-1,1])for(let j=-3;j<3;j++){
      const a=i=>point(s*(.411+.023*i*i),.962+i*.214)
      n.beam(a(j),a(j+1),.037,dark,T.enamel,4)
    }
  }else if(id==='fitness'){
    box(0,.057,.137,.631,trim)
    bar(-1.696,.72,1.696,.72,.097)
    for(const s of [-1,1])for(let i=0;i<3;i++)
      box(s*(.864+i*.276),.102+.133*i,.239,1.247-i*.266,i===0?orange:dark,z,.327)
  }else if(id==='arcade'){
    for(let j=-2;j<=2;j++)for(let i=0;i<5;i++){
      if((i===4&&Math.abs(j)!==1)||(i===0&&Math.abs(j)!==2))continue
      box(j*.359,i*.359,.342,.341,i===2&&j%2?dark:accents[i%4])
    }
  }else if(id==='climbing'){
    for(const [a,r,h,c,offset] of [[-.746,.911,1.316,navy,0],[.569,1.131,1.998,orange,.071]]){
      m.tri(point(a-r,0,z+offset),point(a,h,z+offset),point(a+r,0,z+offset),c,T.enamel)
      m.tri(point(a-.341,h*.68,z+offset+.032),point(a,h,z+offset+.032),point(a+.343,h*.68,z+offset+.032),bone,T.enamel)
    }
  }else if(id==='skate'){
    bar(-1.257,.399,1.257,.399,.106,orange)
    for(const s of [-1,1]){
      bar(s*1.222,.409,s*1.668,.817,.106,orange)
      circle(s*.841,.203,.179,dark)
    }
  }else if(id==='bowling'){
    for(let j=-2;j<=2;j++){
      const P=q(x+j*.581,z),H=1.67-Math.abs(j)*.247
      const part=(h,t,r,R,c)=>m.pole(P,b+h*H,t*H,r,c,T.enamel,9,R)
      part(0,.32,.188,.247,bone)
      part(.32,.316,.247,.111,bone)
      part(.636,.089,.111,.102,wine)
      part(.725,.163,.102,.144,bone)
      part(.888,.121,.144,.072,bone)
    }
  }else if(id==='boxing'){
    for(const s of [-1,1]){
      box(s*.573,.057,.71,.516,wine)
      box(s*.573,.126,.752,.213,bone,z+.041)
      m.beam(point(s*.573,.679,z-.076),point(s*.573,1.216,z),.359,wine,T.enamel,9,.513,true)
      m.beam(point(s*.573,1.216),point(s*.573,1.714),.513,wine,T.enamel,9,.217,true)
    }
  }else if(id==='billiards'){
    for(let j=0;j<3;j++)for(let i=0;i<3-j;i++){
      const a=(i-1+j*.5)*.723,h=.319+j*.614
      const c=j===2?dark:j===1?wine:grass
      m.beam(point(a,h,z-.092),point(a,h,z+.033),.343,c,T.enamel,12,.343,true)
      n.beam(point(a,h,z+.041),point(a,h,z+.071),.131,bone,T.enamel,9,.131,true)
    }
  }else if(id==='dance'){
    for(const s of [-1,1]){
      bar(s*.424,.006,0,.972,.087,gold)
      bar(0,.971,s*.883,1.466,.089,gold)
      bar(s*.883,1.466,s*1.153,1.332,.091,gold)
    }
    circle(0,1.496,.243,trim)
    m.tri(point(0,1.037),point(-.704,.499),point(.704,.499),trim,T.enamel)
  }else{
    box(0,.029,.113,.634,trim)
    for(let j=0;j<3;j++)for(let i=-8;i<8;i++){
      const p=t=>point(t*.196,.369+j*.437+.173*Math.sin(t*.771))
      m.beam(p(i),p(i+1),.098,j===1?bone:lake,T.enamel,5)
    }
  }
}
