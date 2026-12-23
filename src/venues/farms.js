import {T} from '../mesh.js'
import {TAU} from '../geo.js'
import {louvers} from './pavilions.js'

const chalk=0xe2d7b9,wood=0x876344,oak=0x68432e,red=0x984338,steel=0x889091
const brown=0x765245,slate=0x4b5963,green=0x3e6758,copper=0x598074,clay=0xaf6545
const glass=0x79a1a1,gold=0xce9a46,iron=0x363f43

// All farm blocks retain the atlas outline and the farm lane between
// the house and barn. Every pitch spans a real part of the same deck.
function shed(k,x,width,path,roof,wall,finish=T.siding,skin=T.seam){
  const {d,m,pt,cover}=k
  cover(x,0,d,path,roof,skin,wall,finish)
  if(!m)return
  for(const s of [-1,1]){
    for(let i=1;i<path.length;i++){
      const p=([dx,h])=>pt(x+dx,s*(d*.5+.026),h)
      m.beam(p(path[i-1]),p(path[i]),.097,chalk,T.wood,4)
    }
    const y=s===-1?path[0][1]:path.at(-1)[1]
    m.beam(pt(x+s*width*.5,-d*.5,y),pt(x+s*width*.5,d*.5,y),.096,iron,T.metal,5)
  }
}

function pitched(k,x,w,h,roof,wall,t,skin){
  shed(k,x,w,[[-w*.5,.094],[0,h],[w*.5,.094]],roof,wall,t,skin)
}

function gambrel(k){
  const {w,d,footprint,block,m,n,q,pt,top,u}=k
  const h=Math.min(w*.329,6.89)
  shed(k,0,w,[[-w*.5,.108],[-w*.332,h*.68],[0,h],[w*.332,h*.68],[w*.5,.108]],slate,red)
  const z=d*.133
  footprint(0,z,2.754,2.827)
  block(0,z,h-1.04,2.638,2.617,2.151,chalk,T.siding)
  louvers(k,0,z,h+.171,2.636,2.617,.866,iron)
  k.tiers(0,z,[[h+1.119,2.788,2.812],[h+2.627,.247,.247,slate,T.seam]])
  if(!m)return
  for(const s of [-1,1]){
    const z=s*(d*.5+.081)
    m.box(q(0,z),top+.432,2.696,2.184,.177,oak,T.boards,u)
    for(const a of [-1,1])n.beam(pt(-1.314,z+s*.117,a>0?.461:2.593),pt(1.314,z+s*.117,a>0?2.593:.461),.083,chalk,T.siding,4)
    m.box(q(0,z+s*.447),top+2.787,.164,.179,1.276,oak,T.wood,u)
    n.pole(q(0,z+s*.814),top+1.721,1.118,.021,iron,T.metal,5)
  }
}

function oast(k){
  const {w,d,footprint,drum,block}=k
  const H=Math.min(w*.247,4.367),r=Math.min(w*.166,d*.224,3.457),x=w*.259
  pitched(k,-.203*w,w*.594,H,clay,0xa9664b,T.brick,T.clay)
  pitched(k,.297*w,w*.406,H*.641,slate,0xa9664b,T.brick)
  for(const side of [-1,1]){
    const z=side*d*.237
    footprint(x,z,2.128*r,2.128*r)
    drum(x,z,[[0,r],[H+1.042,r,0xa15c41,T.brick],[H+1.243,r*1.056,chalk,T.ashlar],
      [H+1.427,r*1.05,red,T.clay],[H+5.784,r*.202,red,T.clay],[H+6.471,r*.162,iron,T.louver],
      [H+6.612,r*.288,chalk,T.seam],[H+7.653,r*.037,chalk,T.seam]],14)
    block(x+r*.299,z,H+6.746,r*.471,.097,.639,chalk,T.wood)
  }
}

function dairy(k){
  const {w,d,footprint,drum,m,pt}=k
  const D=Math.min(w*.189,3.831)
  pitched(k,-w*.147,w*.706,D,green,chalk,T.limewash)
  shed(k,w*.353,w*.294,[[-w*.147,D*.387],[w*.147,.115]],steel,chalk,T.limewash)
  const x=w*.329,r=Math.min(w*.108,d*.139,2.047)
  for(const sign of [-1,1]){
    const z=sign*d*.173
    footprint(x,z,r*2.191,r*2.191)
    drum(x,z,[[0,r],[1.319,r,iron,T.slab],[1.563,r*1.042,steel,T.metal],
      [5.617,r*1.045,0xb4baba,T.seam],[5.899,r*1.036,green,T.enamel],
      [6.431,r*.743,steel,T.metal],[6.674,r*.181,steel,T.metal]],14)
  }
  if(m){
    const a=pt(x,-d*.173,6.622),b=pt(x,d*.173,6.622)
    m.beam(a,b,.139,iron,T.metal,7)
    m.beam(pt(x,0,1.178),pt(x,0,6.644),.121,steel,T.metal,7)
  }
  footprint(x,0,.319,d*.396)
}

function elevator(k){
  const {w,d,footprint,drum,block,tiers}=k
  const x=-w*.219,H=9.432,W=w*.353,D=d*.565
  pitched(k,0,w,Math.min(4.272,w*.238),slate,0xa6825c,T.boards)
  footprint(x,0,W+.171,D+.181)
  block(x,0,0,W,D,H,0xb99464,T.siding)
  louvers(k,x,0,H-1.698,W,D,1.312,iron)
  tiers(x,0,[[H,W+.171,D+.181],[H+1.994,.161,D+.181,slate,T.seam]])
  const r=Math.min(w*.153,d*.129,2.551)
  for(let j=-1;j<=1;j++){
    const z=j*d*.282,a=w*.208
    footprint(a,z,r*2.147,r*2.147)
    drum(a,z,[[0,r],[6.951,r,steel,T.seam],[7.142,r*1.048,iron,T.metal],
      [8.123,r*.23,steel,T.seam],[8.456,r*.197,iron,T.metal]],12)
  }
  footprint(0,0,w*.489,.619)
  block(0,0,8.134,w*.489,.619,.419,iron,T.metal)
  footprint(w*.208,0,.615,d*.648)
  block(w*.208,0,8.134,.615,d*.648,.419,iron,T.metal)
}

function stable(k){
  const {w,d,m,n,pt,top,q,u,block,footprint}=k
  const H=Math.min(w*.197,4.516),W=w*.383
  pitched(k,0,W,H,green,wood)
  shed(k,-w*.34575,w*.3085,[[-w*.15425,.121],[w*.15425,H*.549]],brown,wood)
  shed(k,w*.34575,w*.3085,[[-w*.15425,H*.549],[w*.15425,.121]],brown,wood)
  // A lengthwise open-louvred monitor and two short finials.
  const width=.158*w
  footprint(0,0,width,d*.818)
  block(0,0,H*.597,width,d*.818,H*.403+.679,oak,T.louver)
  k.tiers(0,0,[[H+.641,width,d*.818],[H+1.539,.108,d*.818,green,T.seam]])
  if(!m)return
  for(const s of [-1,1]){
    m.pole(q(0,s*d*.386),top+H+1.444,.823,.073,chalk,T.wood,6,.019)
    for(let j=-3;j<=3;j++)n.beam(pt(s*width*.5,j*d*.114,H*.657),pt(s*width*.5,j*d*.114,H+.736),.064,chalk,T.wood,4)
    m.box(q(0,s*(d*.5+.06)),top+.241,W*.627,.812,.153,oak,T.louver,u)
  }
}

function press(k){
  const {w,d,footprint,block,pt,m}=k
  const H=Math.min(w*.203,4.577)
  for(const s of [-1,1])pitched(k,s*w*.25,w*.5,H*(s>0?.794:1),clay,0xab7a55,T.siding,T.clay)
  const x=w*.293,z=d*.171
  footprint(x,z,1.406,1.409)
  block(x,z,0,1.134,1.147,H+2.627,0x875339,T.brick)
  block(x,z,H+2.584,1.412,1.409,.317,chalk,T.ashlar)
  if(m)for(const sign of [-1,1]){
    const Z=sign*(d*.5+.081)
    m.beam(pt(-w*.259,Z,.187),pt(-w*.259,Z,H-.169),.119,oak,T.wood,4)
    m.beam(pt(-w*.426,Z,.151),pt(-w*.079,Z,.151),.123,oak,T.wood,4)
  }
}

function mill(k){
  const {w,d,footprint,drum,pt,m,n}=k
  const H=Math.min(w*.169,3.522),r=Math.min(w*.196,d*.218,3.619)
  const x=-.136*w,z=-.182*d
  pitched(k,0,w,H,slate,chalk,T.limewash)
  footprint(x,z,r*2.096,r*2.096)
  drum(x,z,[[0,r],[8.667,r*.714,chalk,T.limewash],[8.826,r*.814,oak,T.siding],
    [9.447,r*.765,iron,T.louver],[11.471,.223,slate,T.seam]],12)
  // A regional builder supplying its own rotor also owns its skyline.
  if(k.millSails===false)return
  const plane=z-r*.839
  if(m)m.beam(pt(x,z,8.63),pt(x,plane-.446,8.63),.226,oak,T.wood,8,.316,true)
  else k.block(x,(z+plane-.446)/2,8.41,.44,z-plane+.446,.44,oak,T.wood)
  const L=Math.min(6.59,w*.311),rotor=(a,t,b=0)=>pt(x+Math.cos(a)*t-Math.sin(a)*b,plane-.224,8.63+Math.sin(a)*t+Math.cos(a)*b)
  for(let j=0;j<4;j++){
    const a=j*TAU/4+.676
    if(m)m.beam(rotor(a,0),rotor(a,L),.101,oak,T.wood,4)
    else if(j<2)k.face(rotor(a,-L,-.101),rotor(a,L,-.101),rotor(a,L,.101),rotor(a,-L,.101),oak,T.wood)
    k.face(rotor(a,L*.243,.101),rotor(a,L,.101),rotor(a,L,.946),rotor(a,L*.243,.693),chalk,T.cloth)
    if(n)for(let i=0;i<=4;i++){
      const t=L*(.243+.184*i)
      n.beam(rotor(a,t),rotor(a,t,.719+.061*i),.037,wood,T.wood,4)
    }
  }
}

function honey(k){
  const {w,d,footprint,block}=k
  const H=Math.min(4.197,w*.193)
  pitched(k,-w*.078,w*.844,H,green,0xc19961,T.siding)
  shed(k,w*.422,w*.156,[[-w*.078,H*.413],[w*.078,.151]],slate,wood)
  footprint(-w*.25,d*.151,1.181,1.198)
  block(-w*.25,d*.151,0,.994,.997,H+1.137,oak,T.brick)
  block(-w*.25,d*.151,H+1.137,1.181,1.198,.197,creamCap,T.ashlar)
}
const creamCap=0xd5c9b1

function nursery(k){
  const {w,d,footprint,block,n,pt}=k
  const H=Math.min(w*.231,4.526)
  pitched(k,-w*.166,w*.668,H,slate,0x8a7457,T.siding)
  shed(k,w*.334,w*.332,[[-w*.166,H*.578],[w*.166,.163]],glass,green,T.siding,T.curtain)
  const z=-d*.182
  footprint(-w*.166,z,1.619,2.114)
  block(-w*.166,z,H-.876,1.619,2.114,1.343,glass,T.curtain)
  block(-w*.166,z,H+.431,1.62,2.117,.179,green,T.metal)
  if(!n)return
  for(let j=-3;j<=3;j++){
    const z=d*j*.163
    n.beam(pt(.168*w,z,H*.586),pt(.5*w,z,.204),.068,chalk,T.metal,4)
  }
}

function smokehouse(k){
  const {w,d,footprint,block}=k
  const H=Math.min(w*.279,4.916)
  shed(k,0,w,[[-w*.5,.138],[-w*.182,H],[w*.185,H],[w*.5,.124]],clay,0x967961,T.ashlar,T.clay)
  for(const s of [-1,1]){
    const x=w*s*.098,z=s*d*.186
    footprint(x,z,1.394,1.569)
    block(x,z,H-.088,1.189,1.342,2.152,0x965e46,T.brick)
    block(x,z,H+1.826,1.394,1.569,.277,chalk,T.ashlar)
    block(x,z,H+2.109,.882,1.093,.427,iron,T.louver)
  }
}

export const farms=[
  ['gambrel','Hayloft barn',gambrel,red,slate,T.siding,chalk],
  ['oast','Hop kiln',oast,0xa56447,red,T.brick,chalk],
  ['dairy','Milking parlour',dairy,chalk,green,T.limewash,green],
  ['elevator','Grain elevator',elevator,0xb39167,steel,T.siding,oak],
  ['stable','Stable block',stable,wood,green,T.boards,chalk],
  ['press','Orchard press',press,0xb87f58,clay,T.siding,green],
  ['mill','Windmill',mill,chalk,slate,T.limewash,oak],
  ['honey','Honey house',honey,0xc2965a,green,T.siding,oak],
  ['nursery','Plant nursery',nursery,0xc8c3a7,green,T.limewash,green],
  ['smokehouse','Smokehouse',smokehouse,0x967961,clay,T.ashlar,chalk]
].map(([id,title,draw,wall,roof,material,trim],i)=>({id,title,draw,wall,roof,material,trim,farm:true,house:i>=7}))

export function farmModel(type,{w,d},code){
  if(w<12.5||d<8.7||(code>>>9)%9===0)return
  if(type==='barn'&&d>=11)return farms[code%7]
  if(type==='farm')return farms[7+code%3]
}
