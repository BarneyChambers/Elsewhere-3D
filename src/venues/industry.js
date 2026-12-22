import {at,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {companies} from '../companies.js'
import {glassHouse,louvers,ring,vault} from './pavilions.js'

const iron=0x38434b,steel=0x78858a,white=0xdddac5,cream=0xc6b899,gold=0xd3a548
const rust=0x985338,navy=0x2c4868,red=0xa43d2f,green=0x468056,glass=0x698e93

function paintWorks(k){
  const {w,d,footprint,block,drum,pt,m}=k
  const W=w*.493,D=d*.723,h=2.51
  footprint(-w*.119,0,W,D)
  block(-w*.119,0,0,W,D,h,white,T.precast)
  vault(k,-w*.119,0,h,W,D,Math.min(D*.218,3.371),steel,T.seam,iron,6)
  const r=Math.min(w*.081,d*.127,1.548)
  for(const side of [-1,1]){
    const x=w*.294,z=side*d*.177,H=side>0?8.573:7.381
    footprint(x,z,r*2.495,r*2.495)
    drum(x,z,[[0,r],[1.68,r,iron,T.metal],[3.774,r*.619,steel,T.seam],
      [H-1.099,r*.619,white,T.seam],[H-.757,r*.633,red,T.enamel],[H-.364,r*.815,iron,T.louver],
      [H-.27,r*1.147,steel,T.metal],[H,r*1.223,steel,T.metal]],12)
    if(m)m.beam(pt(.117*w,z,1.742),pt(x,z,1.742),r*.427,white,T.seam,9)
  }
}

function spares(k){
  const {w,d,footprint,block,m,pt}=k
  const W=w*.713,D=d*.628,h=2.838
  footprint(0,0,W,D)
  block(0,0,0,W,D,h,iron,T.seam)
  louvers(k,0,0,.464,W,D,1.739,steel)
  for(const side of [-1,1]){
    const z=side*D*.447
    block(0,z,h+2.114,W,.246,.678,gold,T.enamel)
    for(let j=-2;j<=2;j++)block(j*W*.237,z,h-.036,.231,.221,2.714,gold,T.metal)
    if(m)for(let j=-2;j<2;j++)
      m.beam(pt(j*.237*W,z,h),pt((j+1)*W*.237,z,h+2.191),.074,gold,T.metal,4)
    block(side*.128*W,0,h+2.653,.386,D,.387,gold,T.enamel)
  }
  block(W*.13,0,h+1.316,1.127,1.57,1.395,red,T.metal)
}

function frameShop(k){
  const {w,d,footprint,block,section,n,pt}=k,W=w*.746,D=d*.711
  footprint(0,0,W,D+.31)
  block(0,0,0,W,D,1.481,rust,T.brick)
  for(let j=0;j<4;j++){
    const x=W*((j+.5)/4-.5),r=W*.124,h=3.741+(j%2)*.536
    section(x,0,D,[[-r,1.472],[-r,h],[r,1.834],[r,1.472]],glass,T.curtain)
    section(x,0,D+.17,[[-r,h],[-r,h+.182],[r,2.024],[r,1.834]],navy,T.seam)
    if(n)for(const s of [-1,1]){
      const z=s*(D*.5+.082)
      n.beam(pt(x-r,z,1.408),pt(x-r,z,h),.078,gold,T.brass,4)
      n.beam(pt(x-r,z,h),pt(x+r,z,1.828),.078,white,T.metal,4)
    }
  }
}

function cycleDepot(k){
  const {w,d,footprint,block,tiers}=k
  const W=w*.821,D=d*.678
  footprint(0,0,W+.195,D+.188)
  glassHouse(k,0,0,0,W,D,1.762,glass,navy,10)
  for(const side of [-1,1]){
    const x=side*W*.249
    tiers(x,0,[[1.752,W*.49,D],[3.443,W*.371,D,steel,T.seam],
      [4.526,W*.174,D,white,T.seam],[4.612,W*.139,D+.07,navy,T.enamel]])
    block(x,0,4.609,W*.103,D*.828,.387,glass,T.curtain)
  }
}

function mailOffice(k){
  const {w,d,footprint,block,m,u,top,q,n}=k
  const W=w*.347,D=d*.537,x=-.23*w,h=6.146
  footprint(x,0,W,D)
  block(x,0,0,W,D,h,rust,T.brick)
  block(x,0,h-.076,W+.092,D+.132,.268,cream,T.ashlar)
  const r=Math.min(W*.364,1.759)
  footprint(w*.183,0,w*.394,d*.713)
  glassHouse(k,w*.183,0,0,w*.394,d*.713,2.673,glass,iron)
  if(!m)return
  for(const sign of [-1,1]){
    const z=sign*(D*.5+.067),H=top+h-2.247
    m.panel(q(x,z),u,H-r,2*r,2*r,white,T.clock)
    ring(m,q,x,z+.041*sign,H,r,r,.091,iron,T.metal,16)
    n.beam(at(q(x,z+.104*sign),H),at(q(x+r*.609,z+.104*sign),H+.07),.052,iron,T.metal,4)
  }
}

function freight(k){
  const {w,d,footprint,block,m,pt}=k
  const W=w*.863,D=d*.349
  footprint(0,0,W,D)
  block(0,0,0,W,D,2.136,navy,T.siding)
  for(const side of [-1,1]){
    const z=side*d*.266
    footprint(0,z,W,d*.261)
    block(0,z,3.15,W,d*.261,.356,steel,T.seam)
    for(const s of [-1,1])block(0,z+s*d*.118,2.754,W,.191,.433,gold,T.enamel)
    for(let j=-3;j<=3;j++){
      const x=j*W*.157
      block(x,z,0,.217,.284,3.169,navy,T.metal)
      if(m)for(const a of [-1,1])m.beam(pt(x,z,1.942),pt(x,z+a*d*.113,3.161),.082,iron,T.metal,4)
    }
  }
}

function cannery(k){
  const {w,d,footprint,drum,block,m,pt}=k
  const r=Math.min(w*.128,d*.283,3.46),h=6.124
  for(let j=-1;j<=1;j++){
    const x=j*w*.266
    footprint(x,0,r*2.099,r*2.099)
    drum(x,0,[[0,r],[.778,r,iron,T.metal],[h-1.54,r,steel,T.seam],[h-.899,r,green,T.enamel],
      [h-.486,r*1.034,white,T.enamel],[h+.286,r*.26,steel,T.metal],[h+.613,r*.195,iron,T.metal]],12)
    if(m)m.beam(pt(x,0,h+.536),pt(x,0,h+1.644),.129,iron,T.metal,7)
  }
  footprint(0,0,w*.577,.428)
  block(0,0,h+1.513,w*.577,.428,.294,green,T.metal)
}

function coldStore(k){
  const {w,d,footprint,block,n,q,top,pt}=k
  const W=w*.719,D=d*.286,h=2.683
  for(const sign of [-1,1]){
    const z=sign*d*.201
    footprint(0,z,W,D)
    block(0,z,0,W,D,h,white,T.precast)
    louvers(k,0,z,.694,W,D,1.322,navy)
    if(!n)continue
    const r=Math.min(D*.393,W*.107,2.459)
    for(let j=-1;j<=1;j++){
      const x=j*W*.314
      n.pole(q(x,z),top+h,.182,r,iron,T.metal,12)
      for(let i=0;i<5;i++){
        const a=i*TAU/5
        n.beam(pt(x,z,h+.207),pt(x+Math.cos(a)*r*.82,z+Math.sin(a)*r*.82,h+.244),r*.093,steel,T.metal,4,r*.162)
      }
    }
  }
}

function coilShop(k){
  const {w,d,footprint,block,drum}=k
  const W=w*.489,D=d*.578,x=-w*.168
  footprint(x,0,W+.171,D+.164)
  glassHouse(k,x,0,0,W,D,2.773,glass,iron,7)
  vault(k,x,0,2.766,W,D,Math.min(D*.268,3.29),steel,T.seam,white)
  const r=Math.min(w*.108,d*.136,1.833)
  for(const side of [-1,1]){
    const z=side*d*.189,a=w*.252
    footprint(a,z,r*2.315,r*2.315)
    const bands=[[0,r],[1.847,r,iron,T.metal]]
    for(let j=0;j<5;j++){
      const h=1.902+j*.787
      bands.push([h,r*1.127,cream,T.enamel],[h+.231,r*1.127,rust,T.metal],
        [h+.468,r*.792,rust,T.metal],[h+.756,r*.803,iron,T.louver])
    }
    bands.push([6.094,r,steel,T.metal],[6.277,r*.778,cream,T.slab])
    drum(a,z,bands,10)
  }
  block(w*.252,0,1.267,.471,d*.414,.437,iron,T.metal)
  footprint(w*.252,0,.471,d*.414)
}

function signalDepot(k){
  const {w,d,footprint,drum,block,n,pt}=k
  const W=w*.799,D=d*.612,h=2.343
  footprint(0,0,W,D)
  block(0,0,0,W,D,h,navy,T.precast)
  louvers(k,0,0,.741,W,D,1.089,iron)
  for(let j=-1;j<=1;j++){
    const x=j*W*.317,r=Math.min(W*.144,D*.363,3.17)
    drum(x,0,[[h,r*.263],[h+1.184,r*.228,iron,T.metal],[h+1.389,r*.561,cream,T.metal],
      [h+2.342,r,white,T.enamel],[h+2.457,r*.972,steel,T.metal],[h+2.473,r*.829,glass,T.pane]],12)
    if(n)for(let i=0;i<3;i++){
      const a=TAU*i/3
      n.beam(pt(x+r*.946*Math.cos(a),r*.946*Math.sin(a),h+2.421),pt(x,0,h+3.519),.052,iron,T.metal,5)
    }
  }
}

export const industry=[
  ['paint-works','Automotive paint works',paintWorks,0xccc4b2,iron,T.precast,red,'car_repair',500],
  ['spares','Motor parts depot',spares,0x977062,iron,T.brick,gold,'car_repair',300],
  ['frame-shop','Bicycle frame works',frameShop,0xa36a49,navy,T.brick,navy,'bicycle',600],
  ['cycle-depot','Cycle warehouse',cycleDepot,0xabbdc2,steel,T.siding,navy,'bicycle',600],
  ['sorting','Mail sorting office',mailOffice,0xa96f52,iron,T.brick,navy,'post_office',900],
  ['freight','Freight depot',freight,0xa7adb3,navy,T.seam,navy,'post_office',600],
  ['cannery','Fruit cannery',cannery,0xcab699,iron,T.slab,green,'greengrocer',800],
  ['cold-store','Produce cold store',coldStore,0xc9d4d5,steel,T.precast,navy,'greengrocer',800],
  ['coil-shop','Radio component works',coilShop,0x856957,iron,T.brick,rust,'electronics',650],
  ['signal-depot','Communications warehouse',signalDepot,0xa1abb2,navy,T.siding,navy,'electronics',600]
].map(([id,title,draw,wall,roof,material,trim,work,minArea],i)=>
  ({id,title,draw,wall,roof,material,trim,work,minArea,storehouse:i%2===1}))

// Reserve the larger plant for the first parcel along a block edge or
// a site with space for its own yard. Use the stable atlas lot index so
// the skyline and the street agree even when neighbours are not loaded.
export function factoryModel(f,{w,d},company){
  if(w<12||d<10)return
  const role=companies[company]?.business,warehouse=f.tags.building==='warehouse'
  const model=industry.find(m=>m.work===role&&m.storehouse===warehouse)
  const area=w*d
  if(!model||area<model.minArea)return
  if(/\/lot\d+-0$/.test(f.id))return model
  // Sorting and canning need end access for frequent deliveries.
  if(model.id==='sorting'||model.id==='cannery')return
  if(area>=1200||model.id==='spares'&&area<=500)return model
}
