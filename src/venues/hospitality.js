import {at,TAU} from '../geo.js'
import {T} from '../mesh.js'

const iron=0x323d42,bronze=0xbd8a4d,cream=0xefe0bc,blue=0x254a68,green=0x265740
const terracotta=0xb55638,plum=0x633454,white=0xefe9db,teal=0x63b8ad,oak=0x69432e

function cycleHouse({w,d,rise,footprint,block,tiers,section,m,n,pt}){
  const span=Math.min(w*.692,9.882),length=Math.min(d*.578,6.246),h=rise+.758
  footprint(0,0,span+.188,length+.188)
  block(0,0,0,span,length,h,iron,T.siding)
  // A barrel roof over the workshop with the ribs of a cycle wheel.
  const arc=Array.from({length:15},(_,i)=>[-Math.cos(TAU*i/28)*span*.5,h+Math.sin(TAU*i/28)*2.656])
  section(0,0,length,arc,0x647e84,T.seam,0x689997,T.curtain)
  const x=-w*.257,z=d*.37
  footprint(x,z,1.361,1.365)
  tiers(x,z,[[0,1.151,1.151],[h+.877,1.021,1.021,iron,T.louver],[h+1.021,1.317,1.317,terracotta,T.enamel]])
  if(!m)return
  for(const s of [-1,1]){
    const Z=s*(length*.5+.083)
    for(let i=1;i<arc.length;i++){
      const [a,H]=arc[i-1],[X,Y]=arc[i]
      m.beam(pt(a,Z,H),pt(X,Z,Y),.087,terracotta,T.metal,6)
      n.beam(pt(0,Z,h),pt(X,Z,Y),.054,cream,T.metal,5)
    }
    m.beam(pt(0,Z,h),pt(0,Z+s*.116,h),.312,iron,T.metal,12,.312,true)
  }
}

function hotelTower({w,d,rise,footprint,tiers,block,m,pt}){
  const x=w*.164,z=-d*.108,a=Math.min(w*.472,11.32),b=Math.min(d*.591,9.657),h=rise+2.132
  footprint(x,z,a+.291,b+.291)
  tiers(x,z,[[0,a,b],[h-1.901,a,b,cream,T.ashlar],[h-1.754,a+.142,b+.121,bronze,T.brass],
    [h-.479,a,b,0x55777d,T.curtain],[h-.264,a,b,cream,T.ashlar],[h,a+.234,b+.247,bronze,T.brass],
    [h+.104,a*.808,b*.787,blue,T.enamel],[h+2.066,a*.808,b*.787,0x638794,T.curtain],
    [h+2.419,a*.849,b*.817,cream,T.precast],[h+2.52,a*.476,b*.604,bronze,T.brass],
    [h+4.297,a*.476,b*.604,blue,T.louver],[h+4.576,a*.527,b*.651,cream,T.ashlar],
    [h+5.576,a*.174,b*.185,bronze,T.seam],[h+6.918,.113,.113,iron,T.metal]])
  const X=-w*.319
  footprint(X,0,w*.233,d*.471)
  block(X,0,0,w*.228,d*.465,h-1.32,cream,T.ashlar)
  block(X,0,h-1.32,w*.231,d*.466,.718,blue,T.louver)
  block(X,0,h-.612,w*.232,d*.468,.109,bronze,T.metal)
  if(!m)return
  for(const side of [-1,1]){
    for(let j=-3;j<=3;j++){
      const X=x+j*a*.155,Z=z+side*(b*.5+.043)
      m.beam(pt(X,Z,.183),pt(X,Z,h-.279),.114,blue,T.woodwork,4)
      const A=x+side*(a*.5+.043),B=z+j*b*.155
      m.beam(pt(A,B,.183),pt(A,B,h-.279),.114,blue,T.woodwork,4)
    }
    for(let j=-1;j<=1;j++){
      const X=x+j*a*.199,Z=z+side*b*.308
      m.beam(pt(X,Z,h+2.536),pt(X,Z,h+4.196),.094,bronze,T.brass,5)
    }
  }
  for(let i=-3;i<=3;i++)for(const s of [-1,1]){
    const X=x+i*a*.119,Z=z+s*b*.401
    m.beam(pt(X,Z,h+.076),pt(X,Z,h+2.219),.111,bronze,T.brass,4)
  }
  m.beam(pt(x,z,h+6.809),pt(x,z,h+7.013),.087,cream,T.light,6)
}

function publicHouse({w,d,rise,footprint,drum,block,n,pt}){
  const r=Math.min(2.187,w*.192,d*.229),h=rise+1.124
  for(const s of [-1,1]){
    const x=s*w*.231,z=s*d*.134,H=h+(s<0?.837:0),a=s*r*.627
    footprint(x,z,r*2.143,r*2.143)
    drum(x,z,[[0,r],[H,r,0x98533a,T.brick],[H+.196,r*1.047,oak,T.boards],
      [H+2.158,.451,0x5b887c,T.seam],[H+2.642,.297,iron,T.louver],[H+2.817,.461,cream,T.metal]],12)
    block(x,z,H+2.792,.193,.176,.436,iron,T.metal)
    if(!n)continue
    n.beam(pt(x-a,z,H+3.256),pt(x+a,z,H+3.256),.047,bronze,T.brass,5)
    n.beam(pt(x-a,z,H+3.173),pt(x-a,z,H+3.482),.117,bronze,T.brass,4)
    for(let i=0;i<12;i++){
      const angle=(i+.5)*TAU/12
      n.beam(pt(x+Math.cos(angle)*r,z+Math.sin(angle)*r,H+.216),
        pt(x+Math.cos(angle)*.447,z+Math.sin(angle)*.447,H+2.159),.042,iron,T.metal,5)
    }
  }
}

function coffeeRotunda({w,d,rise,footprint,drum,m,n,pt}){
  const x=-w*.228,z=-d*.197,r=Math.min(3.181,w*.212,d*.238),h=rise+1.051
  footprint(x,z,2.238*r,2.238*r)
  drum(x,z,[[0,r],[h,r,0xa65e40,T.brick],[h+.186,r*1.107,cream,T.ashlar],
    [h+1.684,r*.909,0x88b1a1,T.curtain],[h+1.862,r*1.074,green,T.enamel],
    [h+2.911,.532,0x678779,T.seam],[h+3.166,.491,iron,T.louver],[h+3.375,.063,bronze,T.brass]],16)
  if(!m)return
  const p=(i,R,y)=>pt(x+Math.cos(i*TAU/16)*R,z+Math.sin(i*TAU/16)*R,y+h)
  for(let j=0;j<16;j++){
    m.beam(p(j+.5,r*.996,.179),p(j+.5,r*.937,1.782),.079,green,T.metal,5)
    n.beam(p(j+.5,r*1.068,1.866),p(j+.5,.541,2.951),.051,bronze,T.brass,5)
  }
}

function terrace({w,d,rise,footprint,block,section,n,pt}){
  const x=-w*.166,z=d*.061,a=Math.min(8.874,w*.548),b=Math.min(d*.727,9.581),h=rise+.531
  footprint(x,z,a+.332,b+.329)
  block(x,z,0,a,b,h,0xb78456,T.siding)
  block(x,z,h-.189,a+.287,b+.292,.219,0xbe9264,T.boards)
  // A dining pavilion with turned posts and a tiled ridge.
  for(const s of [-1,1])for(const j of [-1,0,1]){
    const X=x+(a*.5-.116)*s,Z=z+j*(b*.5-.132)
    block(X,Z,h,.178,.188,2.319,oak,T.wood)
    if(n){
      n.beam(pt(X,Z,h+1.718),pt(X-s*.512,Z,h+2.322),.068,oak,T.wood,4)
      n.beam(pt(X,Z,h+.799),pt(X,Z,h+1.119),.147,terracotta,T.clay,7)
    }
  }
  section(x,z,b+.293,[[-a*.5-.12,h+2.216],[0,h+3.791],[a*.5+.12,h+2.216]],
    terracotta,T.clay,cream,T.limewash)
  for(const s of [-1,1]){
    const Y=h+.317,Z=z+s*b*.342
    block(x,Z,h,a*.697,.633,.613,terracotta,T.clay)
    if(n)for(let i=-3;i<=3;i++){
      const X=x+i*a*.092
      n.beam(pt(X,Z,Y+.157),pt(X,Z,Y+.826),.389,i%2?green:0x668f42,T.leaf,6,.287,true)
    }
  }
  const X=w*.267
  footprint(X,0,1.816,1.383)
  block(X,0,0,1.66,1.246,h+2.874,0x9a533b,T.brick)
  block(X,0,h+2.536,1.798,1.359,.326,cream,T.ashlar)
}

function bandstand({w,d,rise,footprint,block,tiers,m,pt}){
  const h=rise+1.297,x=-w*.083,z=-d*.157
  const span=Math.min(9.797,w*.69),a=span*.469
  footprint(x,z,span+.137,3.334)
  block(x,z,0,span,3.197,h,0x59404d,T.siding)
  block(x,z,h-.318,span+.109,3.268,.367,iron,T.metal)
  for(let i=-3;i<=3;i++){
    const X=x+a*i/3.37,H=h+4.796-Math.abs(i)*.909,W=span*.13
    tiers(X,z,[[h,W,2.554],[H-.762,W,2.554,plum,T.seam],
      [H-.184,W,2.475,teal,T.frosted],[H,W,2.569,bronze,T.brass]])
    if(m)for(const s of [-1,1])m.beam(pt(X,z+s*1.306,h+.063),pt(X,z+s*1.306,H-.142),.049,teal,T.light,5)
  }
}

export const hospitality=[
  ['bicycle','cycle-shop','Cycle showroom',cycleHouse,0xa05640,T.brick,iron,0xe6753c],
  ['hotel','hotel','Grand hotel',hotelTower,0xd0bc9c,T.ashlar,blue,bronze],
  ['pub','pub','Public house',publicHouse,0xe2d0ac,T.limewash,green,oak],
  ['cafe','coffeehouse','Coffee house',coffeeRotunda,0xb47857,T.brick,0x5d3c2c,cream],
  ['restaurant','restaurant','Terrace restaurant',terrace,0xd8b17a,T.limewash,0x96382e,cream],
  ['bar','jazz-bar','Jazz bar',bandstand,0x594758,T.siding,plum,teal]
]

export function hospitalityMark({id,bar,dot,box,disc}){
  if(id==='cycle-shop'){
    for(const s of [-1,1]){
      disc(.208*s,-.089,.132,.024,white)
      bar(.208*s,-.089,.116*s,.107,.017,0xf39459)
      bar(0,-.091,s*.116,.107,.017,0xf39459)
    }
    bar(-.123,.108,.132,.108,.018,0xf39459)
    bar(-.16,.176,-.077,.176,.024,white)
    bar(.114,.107,.137,.227,.021,white)
  }else if(id==='hotel'){
    disc(-.128,.118,.136,.039,cream)
    bar(-.029,.019,.206,-.214,.037,cream)
    for(const x of [.084,.168])bar(x,-x,x+.079,-x+.079,.036,cream)
  }else if(id==='pub'){
    box(-.061,-.033,.307,.383,0xce8c39)
    disc(.127,-.043,.113,.038,cream)
    for(let i=-1;i<=1;i++)dot(-.066+i*.109,.146,.08,cream)
  }else if(id==='coffeehouse'){
    disc(.111,.042,.114,.038,cream)
    box(-.063,.021,.341,.264,cream)
    bar(-.321,-.188,.301,-.188,.024,cream)
    for(const x of [-.141,0])bar(x,.178,x+.041,.277,.023,white)
  }else if(id==='restaurant'){
    for(const x of [-.124,.126])bar(x,-.273,x,.144,.026,cream)
    for(let j=-1;j<=1;j++)bar(-.124,.034,-.124+j*.066,.239,.022,cream)
    dot(.126,.142,.103,cream)
  }else{
    for(const s of [-1,1]){
      const x=.149*s,y=s*.053
      dot(x-.067,y-.179,.099,teal)
      bar(x,y-.182,x,y+.187,.038,teal)
    }
    bar(-.149,.126,.149,.232,.046,teal)
  }
}

export function hospitalityFront({id,trim,accent},{len,cols,dy,levels},band,n,pt){
  const step=len/cols
  const rod=(x,h,X,H,r,c)=>n.beam(pt(x,.259,h),pt(X,.259,H),r,c,T.enamel,5)
  if(id==='hotel'){
    const h=dy*(levels-1)
    for(let i=1;i<cols;i++){
      const x=step*i
      band(x,.106,dy+.097,.244,.316,h-.224,cream,T.quoin)
      band(x,.211,dy+.264,.071,.186,h-.648,accent,T.brass)
      for(const y of [dy+.136,dy*levels-.589])band(x,.187,y,.483,.337,.297,trim)
    }
    return
  }
  for(let i=0;i<cols;i++){
    const x=step*(i+.5)
    if(id==='cycle-shop'){
      band(x,.103,dy+.071,step,.221,.517,iron,T.siding)
      for(let j=-1;j<=1;j++){
        const X=x+j*step*.296
        rod(X-.136,dy+.094,X+.136,dy+.309,.053,accent)
        rod(X+.136,dy+.309,X-.136,dy+.542,.053,accent)
      }
    }else if(id==='pub'){
      for(let j=1;j<levels;j++){
        const y=j*dy
        band(x,.117,y+.136,step,.211,.166,oak,T.wood)
        band(x-step*.5+.081,.111,y+.124,.193,.246,dy-.216,oak,T.wood)
        for(const s of [-1,1])rod(x+s*(step*.5-.088),y+.798,x+s*.584,y+.19,.061,oak)
      }
    }else if(id==='restaurant'){
      const h=dy+.317
      band(x,.231,h-.144,step*.831,.35,.224,terracotta,T.clay)
      for(let j=0;j<4;j++){
        const X=x+(j-1.5)*step*.178
        n.beam(pt(X,.337,h+.056),pt(X,.337,h+.391),.234,j%2?green:0x6d9146,T.leaf,7,.299,true)
      }
    }else if(id==='coffeehouse'){
      const p=j=>pt(x+.966*Math.cos(j*TAU/20),.311,dy+2.469+.563*Math.sin(j*TAU/20))
      for(let j=0;j<10;j++)n.beam(p(j),p(j+1),.079,cream,T.ashlar,5)
      for(const s of [-1,1])band(x+s*.963,.191,dy+.443,.111,.258,2.069,cream,T.ashlar)
      band(x,.243,dy+.426,2.313,.361,.16,trim,T.woodwork)
    }else{
      // Seven naturals and five accidentals to a bay.
      band(x,.136,dy+.068,step,.249,.538,iron)
      for(let j=0;j<7;j++){
        const X=x+(j-3)*step/7
        band(X,.267,dy+.094,step/7-.017,.073,.466,cream)
        if(![2,6].includes(j))band(X+step/14,.322,dy+.319,step/12,.091,.273,iron)
      }
    }
  }
}

export function hotelCanopy(tile,q,u,y,x,span){
  const m=tile.base,n=tile.near,depth=2.29
  const box=(z,h,w,d,H,c,t)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  box(depth*.5,2.487,span,depth,.319,blue,T.siding)
  box(depth*.5,2.418,span+.092,depth+.097,.076,bronze,T.brass)
  box(depth*.5,2.789,span+.176,depth+.151,.129,cream,T.ashlar)
  for(const s of [-1,1]){
    const a=x+s*span*.419
    m.beam(at(q(a,.171),y+3.499),at(q(a,depth),y+2.873),.049,bronze,T.brass,6)
    for(let i=0;i<5;i++)n.pole(q(x+s*span*(i+.5)*.086,1.797),y+2.393,.069,.074,cream,T.shopLamp,7)
  }
  return depth
}
