import {T} from '../mesh.js'
import {TAU} from '../geo.js'

const iron=0x353e3d,cream=0xe8d9b0,white=0xede9d8,copper=0x498579,green=0x326140
const brick=0x9f5135,red=0x9e332e,blue=0x2e6196,glass=0x82afb0,salmon=0xcb7165

function bakehouse({w,d,rise,block,footprint,tiers,m,pt}){
  // A stepped gable around the old oven flue rises above either pitch.
  const span=Math.min(w*.661,8.453),z=-d*.5+.38
  footprint(0,z,span+.24,.746)
  for(let j=0;j<5;j++){
    const h=rise+j*.556,b=span*(1-j*.188)
    block(0,z,j?h-.072:0,b,.467,j?.611:h+.541,brick,T.brick)
    block(0,z,h+.474,b+.187,.681,.124,cream,T.ashlar)
  }
  for(const s of [-1,1]){
    const x=w*.187*s,Z=d*.238,h=rise+(s<0?2.683:3.841)
    footprint(x,Z,1.361,1.367)
    tiers(x,Z,[[0,1.25,1.27],[h-1.418,1.003,1.066,brick,T.brick],[h-1.209,1.329,1.321,cream,T.ashlar],
      [h-1.145,1.067,1.092,iron],[h-.617,.934,.981,brick,T.brick],[h-.474,1.215,1.215,cream,T.ashlar]])
    block(x,Z,h-.476,.562,.562,.487,iron,T.louver)
    if(m&&s===1)m.beam(pt(0,z-.257,rise+1.063),pt(0,z-.338,rise+1.063),.747,cream,T.clock,12,.744,true)
  }
}

function coldHall({w,d,rise,drum,footprint,block,m,pt}){
  const r=Math.min(w*.213,d*.213,2.513)
  const h=rise+1.719
  footprint(0,0,2.061*r,2.061*r)
  drum(0,0,[[0,r],[h-.147,r,white,T.azulejo],[h,r*1.014,red,T.enamel],
    [h+.668,r*.833,iron,T.louver],[h+1.41,.291,0x4d6669,T.seam],[h+1.822,.163,iron,T.metal]],8)
  for(const s of [-1,1]){
    const x=w*.371*s,z=d*.306
    footprint(x,z,.874,.874)
    block(x,z,0,.771,.771,h-.619,red,T.brick)
    block(x,z,h-.748,.857,.857,.311,white,T.slab)
    if(m)for(let i=0;i<4;i++){
      const a=(i+.5)*TAU/4
      m.beam(pt(x+.36*Math.cos(a),z+.36*Math.sin(a),h-.456),
        pt(x+.36*Math.cos(a),z+.36*Math.sin(a),h-.148),.154,iron,T.metal,7)
    }
  }
}

function winterGarden({w,d,rise,block,footprint,section,m,n,pt}){
  const span=Math.min(w*.732,11.387),depth=Math.min(d*.736,9.297),h=rise+.859
  footprint(0,0,span+.188,depth+.197)
  block(0,0,0,span,depth,h,cream,T.limewash)
  block(0,0,h-.095,span+.146,depth+.136,.221,copper,T.metal)
  const profile=Array.from({length:11},(_,i)=>{
    const a=TAU*i/20
    return [-Math.cos(a)*span*.5,h+Math.sin(a)*2.39]
  })
  section(0,0,depth,profile,glass,T.curtain)
  block(0,0,h+2.286,.663,depth,.337,copper,T.louver)
  if(!m)return
  for(let i=0;i<6;i++){
    const z=(i/5-.5)*(depth+.093)
    for(let j=1;j<profile.length;j++){
      const [a,H]=profile[j-1],[b,K]=profile[j]
      m.beam(pt(a,z,H),pt(b,z,K),.077,copper,T.metal,5)
      if((!i||i===5)&&j<10)n.beam(pt(b,z,h),pt(b,z,K),.041,white,T.metal,5)
    }
  }
}

function produceMarket({w,d,rise,block,footprint,cover,section,m,pt}){
  // Seried north lights fit a low market shed. Over a pitched roof they
  // sit together on one narrower sorting room.
  const span=rise?Math.min(w*.664,11.108):w,depth=rise?d*.571:d
  const h=rise?rise+.29:0
  if(rise){
    footprint(0,0,span,depth)
    block(0,0,0,span,depth,h,0x9e825f,T.boards)
  }else{
    const x=w*.386
    footprint(x,0,.718,1.416)
    block(x,0,0,.704,1.408,2.128,green,T.louver)
  }
  const count=Math.min(5,Math.max(2,Math.floor(span/4))),bay=span/count
  for(let i=0;i<count;i++){
    const x=bay*(i+.5-count*.5)
    const roof=[[-bay*.5,h+.186],[bay*.297,h+1.728],[bay*.5,h+.186]]
    if(rise)section(x,0,depth,[[-bay*.5,h],...roof,[bay*.5,h]],green,T.seam,cream,T.siding)
    else cover(x,0,depth,roof,green,T.seam,cream,T.siding)
    if(m)for(const s of [-1,1]){
      const z=s*(depth*.5+.071)
      m.beam(pt(x-bay*.5,z,h+.186),pt(x+bay*.297,z,h+1.728),.073,green,T.wood,4)
      m.beam(pt(x+bay*.297,z,h+1.728),pt(x+bay*.5,z,h+.186),.082,white,T.wood,4)
    }
  }
}

function superstore({w,d,rise,block,footprint,pt,m,n}){
  const h=rise+1.183,z=d*.113
  for(const s of [-1,1]){
    const x=w*.227*s,b=w*.355
    footprint(x,z,b+.14,d*.459)
    block(x,z,0,b,d*.443,h+.451,0x829398,T.louver)
    block(x,z,h+.341,b+.123,d*.453,.191,blue,T.enamel)
  }
  const x=-w*.289,Z=-d*.264,a=Math.min(7.964,w*.358)
  footprint(x,Z,a+.201,2.397)
  block(x,Z,0,a,2.31,h+4.207,blue,T.siding)
  block(x,Z,h-.076,a+.179,2.372,.512,white,T.enamel)
  block(x,Z,h+4.071,a+.179,2.372,.274,white,T.enamel)
  if(!m)return
  for(const s of [-1,1]){
    const p=(X,y)=>pt(x+X*s,Z+1.221*s,h+y)
    for(let j=0;j<3;j++)n.beam(p(-1.261+j*.14,2.941-j*.511),p(1.261,2.941-j*.511),.091,white,T.enamel,5)
    for(const i of [-1,1]){
      m.beam(p(1.261*i,2.941),p(1.023*i,1.392),.109,white,T.enamel,6)
      m.beam(p(i*.189,3.794),p(1.053*i,2.911),.123,0xe8bb43,T.enamel,6)
      n.beam(p(i*.431,2.911),p(.482*i,1.392),.072,white,T.enamel,5)
    }
    m.beam(p(-1.086,1.392),p(1.086,1.392),.113,white,T.enamel,6)
  }
}

function parlour({w,d,rise,drum,footprint,m,pt}){
  const r=Math.min(2.021,w*.216,d*.248),x=w*.216,z=-d*.176,h=rise+1.47
  footprint(x,z,r*2.183,r*2.183)
  drum(x,z,[[0,r],[h,r,cream,T.limewash],[h+.19,r*1.084,salmon,T.enamel],
    [h+1.059,r*.94,glass,T.curtain],[h+1.173,r*1.062,white,T.enamel],
    [h+1.788,r*.978,salmon,T.seam],[h+2.467,r*.769,white,T.seam],
    [h+2.796,r*.486,salmon,T.seam],[h+3.012,.227,white,T.seam],[h+3.493,.118,0xc89457,T.brass]],14)
  if(m)for(let i=0;i<14;i++){
    const a=TAU*(i+.5)/14,X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r
    m.beam(pt(X,Z,h+.083),pt(X,Z,h+1.112),.083,copper,T.metal,5)
  }
}

// Keep one business role per building. The name and location come from
// the atlas, including those translated or abbreviated on the shopfront.
export const markets=[
  ['bakery','bakery','Brick bakehouse',bakehouse,0xad6e4e,T.brick,0x75412a,cream],
  ['butcher','butcher','Butcher’s shop',coldHall,0xe1d8bf,T.limewash,red,white],
  ['florist','florist','Flower shop & winter garden',winterGarden,0xcdbd9e,T.limewash,0x256754,0xdda68c],
  ['greengrocer','greengrocer','Produce market',produceMarket,0xbca572,T.siding,green,0xe9b542],
  ['supermarket','supermarket','Supermarket',superstore,0xb9c3c2,T.precast,blue,0xecc140],
  ['ice_cream','gelato','Gelato parlour',parlour,0xecd0bd,T.limewash,0x9a4948,0x72b2a8]
]

export function marketMark({id,bar,dot,disc,box}){
  if(id==='bakery'){
    for(const side of [-1,1]){
      const x=side*.168,c=0xe4ae58
      disc(x,.084,.176,.053,c)
      bar(2*x,.077,-.148*side,-.249,.056,c)
      bar(x,-.209,0,-.236,.057,c)
    }
  }else if(id==='butcher'){
    box(-.086,.088,.419,.282,white)
    bar(-.297,.228,.337,.229,.036,white)
    box(.226,.208,.234,.097,0xc08e54)
    bar(-.279,-.047,.127,-.047,.028,iron)
  }else if(id==='florist'){
    for(let i=0;i<6;i++)dot(Math.cos(i*TAU/6)*.21,Math.sin(i*TAU/6)*.21,.114,i%2?0xefaaac:white)
    dot(0,0,.137,0xebb636)
  }else if(id==='greengrocer'){
    for(const x of [-.103,.103])dot(x,-.052,.173,0xd54a2c)
    bar(0,.012,-.026,.282,.038,0xe8b75d)
    bar(-.018,.147,.165,.238,.064,0x95b944)
  }else if(id==='supermarket'){
    for(const s of [-1,1]){
      bar(.284*s,.079,.226*s,-.189,.029,white)
      bar(.193*s,.072,.044*s,.246,.033,0xedbc48)
    }
    for(let i=0;i<3;i++)bar(-.284+i*.029,.073-i*.126,.284-i*.029,.073-i*.126,.028,white)
  }else{
    for(let i=0;i<5;i++)bar(-i*.037,.032,i*.037,.032,.031,cream)
    for(const s of [-1,1])bar(s*.157,.031,0,-.327,.084,0xe7b665)
    for(const i of [-1,1,0])dot(.109*i,i?.066:.191,.114,i<0?0xf4abb2:i>0?0xa7d0ae:white)
  }
}
