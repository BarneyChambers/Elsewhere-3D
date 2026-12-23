import {T} from './surfaces.js'
import {worksFinish} from './works-fronts.js'
import {arcadePalette} from './chinese-arcades.js'
import {scale} from './geo.js'
import {estateApartment} from './russian-panels.js'
import {perimeterBlock} from './russian-attics.js'
import {timberHome} from './russian-verges.js'
import {estateRow,timberWalkup} from './russian-row-roofs.js'

// Turn the surveyed wall material into a local finish. The three columns
// are masonry or render, edge trim and doors. Long streets share suppliers,
// with a few addresses retaining older paint.
const palette={
  finance:   [[0xbac8cc,0x9eafb5,0x939899,0xcad2cf],0xd5dddc,0x273a49],
  gardens:   [[0xd9d0c0,0xe9dcc0,0xbbc5c8,0xd9d9d5,0xbbb5af],0xf3f0df,0x3b525f],
  workUnits: [[0xc3bba7,0xadadac,0xc4beb3,0xc6ada4,0xc5b28f],0xe4d1ad,0x3f554f],
  lilong:    [[0xeae6d9,0xf0ede4,0xd6d3c8,0xdcd7c5],0x64544d,0x4a2820],
  quay:      [[0xf3ebd3,0xf4f4e8,0xe6e4dc,0xe6dbca],0x51433f,0x452d26],
  arcade:    [[0xd7cab3,0xeee6d9,0xbbb9b4,0xc6c6c3,0xe6d3b7],0x614435,0x592d1d],
  mill:      [[0x89979a,0xafa597,0xaba69b,0x989895],0x395469,0x405563],
  exchange:  [[0xc6c0b3,0x9d9791,0xd4cdc1,0x7b828e],0xd9dde3,0x374356],
  perimeter: [[0xe9bc77,0x98bfb1,0xd1d4ca,0xb5cdd6,0xebc4ae,0xb2b1b7],0xf2e9d3,0x364445],
  estate:    [[0xaaa9a2,0xadaea4,0xabafaf,0xcecabd,0xccbda3],0xe4e0d6,0x354a51],
  timber:    [[0x316875,0x687157,0x71654a,0xa26d44,0x5f7f86,0x914b39],0xe9e1ca,0x27433e],
  foundry:   [[0x883e31,0x914937,0xb3694b,0x773d34],0xd6aa81,0x443b3a],
  boulevard: [[0xe7d7b8,0xdfc598,0xd8d3be,0xddbe91],0xfcedc9,0x574438],
  souk:      [[0xcf9665,0xe3ba81,0xe7c99d,0xcda37a,0xc9855e],0xf0ddbc,0x53372b],
  courts:    [[0xe0b285,0xe7c591,0xd5ad83,0xd9a87c,0xe7c6a1],0xf7deb9,0x59382a],
  coastal:   [[0xe0d5be,0xe8e3d6,0xf0ecd3,0xe5dcc0],0xf9f4dd,0x493228],
  hillside:  [[0xd0b799,0xb99c83,0xe2ccb2,0xc7b398],0xece1cc,0x44362b],
  villas:    [[0xe9ddcf,0xf1e4cd,0xe8cab0,0xe5d8b6,0xe4c5aa],0xfff7e7,0x5e4935],
  depot:     [[0xcbbda9,0xab9890,0x998575,0xd9cfc1],0x465c64,0x584838]
}
const glass={
  zh:[[0x377b90,0x459d99,0x528fab,0x6093a0],0xc2e9ee,0x153849],
  ru:[[0x647a99,0x808caa,0x436482,0x53667e],0xe7e5dd,0x2f3445],
  ar:[[0x3a8d91,0x2c767f,0x446e73,0x648c94],0xf5d39a,0x644128]
}

// Village compounds keep their lime finish over the structural masonry.
// On an urban lane several addresses share the same facing bricks, with
// occasional replastered bays. Use that same finish out to the horizon.
function lanePalette(a,form,material){
  const {block,seed}=a
  const village=form==='homestead'||form==='court'&&!a.city.large
  const wood=material==='wood'&&!a.city.large&&(block>>>6)%3!==0
  const old=village||wood||!a.city.large&&(block>>>5)%5===1
  const lime=old||material!=='brick'&&((block>>>3)%5===2||seed%7===0)
  const wall=lime?[0xf0ecdf,0xeae6dc,0xeceadf,0xe9e8e0]:
    (block>>>3)%3?[0x975444,0x834d44,0x955746,0x854c3f]:[0x636368,0x6b6664,0x696568,0x676363]
  a.lane=village?'village':wood?'timber':old?'court':'shikumen'
  a.c=scale(wall[(block+(seed>>>11)%3)%4],.927+.012*((seed>>>2)%10))
  a.tex=lime?T.limewash:T.brick
  a.ink=[0x372922,0x464035,0x3a2828,0x46322b,0x262b29][(seed>>>7)%5]
  a.trim=(old?[0x504c46,0x494445,0x675b4c]:[0xd1c6b0,0xf1dfc3,0xc7bcb0])[(block>>>9)%3]
}

// A timber frame can have lime infill between the uprights. Leave some
// boards exposed and retain the grey brick and taller concrete walk-ups.
function quayPalette(a,material){
  const {seed,block}=a
  const brick=material==='brick',timber=material==='wood'||material==='bamboo'
  const boards=timber&&(seed>>>8)%5===0
  const modern=material==='concrete'||a.quarter.form==='office'
  a.quay=modern?'walkup':timber?'timber':brick?'brick':'lime'
  const wall=brick?[0x767574,0x85837d,0x717374,0x976857]:boards?[0x764a35,0x805339,0x654735,0x795344]:
    [0xeeeade,0xf3f1e7,0xebe7dc,0xe3e3d9]
  a.c=scale(wall[(block+(seed>>>12)%3)%4],.931+.01*((seed>>>6)%11))
  a.tex=brick?T.brick:boards?T.siding:modern?T.precast:T.limewash
  a.ink=[0x392820,0x452f26,0x3b3130,0x4b291c,0x302a26][(seed>>>9)%5]
  a.trim=[0x694530,0x5d4034,0x593c32,0x354841,0x7d3727][(block+(seed>>>17)%3)%5]
}

// Used by both the skyline batch and the full collision tile.
export function districtPalette(a,quarter,material){
  const {seed,block}=a
  const {district,region,form}=quarter
  const glazed=material==='glass'
  let [field,trim,ink]=glazed?glass[region]:palette[district]
  if(!glazed){
    if(material==='brick'&&region==='zh')field=[0x7e584c,0x81554a,0x595555,0x725042,0x685f59]
    if(material==='brick'&&district==='perimeter')field=[0xb87551,0x904732,0xad6552,0xbd9166]
    if(material==='wood'&&region==='ar'&&district==='hillside')field=[0xae684a,0xbc8459,0x9e5e49,0xbf896d,0xac7456]
    if(material==='wood'&&region==='zh')field=[0x664133,0x8f5036,0x713b27,0x6d4738]
    if(material==='adobe')field=[0xbc8052,0xd19466,0xc0936a,0xba885d]
    if(!material){
      a.tex=region==='ar'?T.limewash:district==='timber'?T.siding:
        district==='estate'||district==='gardens'||district==='workUnits'?T.precast:T.plaster
    }
  }
  if(estateRow(quarter)){
    if(material==='brick')field=[0xb9654a,0x9d553f,0xc9926b,0x945349,0xbe9778]
    if(material==='stone')field=[0xc8bfa7,0xb3aa9a,0x938579,0xb8a785,0xb2aaa0]
    if(material==='plaster')field=palette.perimeter[0]
  }
  if(perimeterBlock(quarter)&&material==='wood')field=[0x456e6c,0x4d7181,0x826148,0x975538,0x777952]
  if(timberHome(quarter)){
    if(material==='brick')field=[0xb56d54,0x965646,0xac775a,0xb5806a]
    else if(material==='stone'||material==='concrete')field=palette.estate[0]
    else if(material&&material!=='wood')field=[0xe0c08a,0xbfcbb8,0xc9a57e,0xc5b395,0xb5c5c8]
  }
  if(estateApartment(quarter)&&!glazed){
    // A walk-up can share a street with wooden cottages. Keep its own
    // render, brick or concrete skin across town climate boundaries.
    [field,trim,ink]=palette.estate
    if(material==='concrete'||!material)a.tex=T.precast
    if(material==='brick')field=[0xb28a6e,0xbb7760,0xc99b86,0xb2664c]
    if(timberWalkup(quarter)){
      if(material==='wood')[field,trim,ink]=palette.timber
      else if(material==='stone'||material==='plaster')field=[0xe0bf83,0xb6c5bd,0xcfa17b,0xb6a9b2]
    }
  }
  const lot=(seed>>>12)%(seed%5?3:field.length)
  a.c=scale(field[(block+lot)%field.length],.914+((seed>>>5)%16)*.01)
  a.trim=scale(trim,.938+((seed>>>21)%11)*.01)
  a.ink=ink
  a.quarter=quarter
  a.glazed=glazed&&a.office&&(form==='office'||form==='tower')
  if(form==='works')return worksFinish(a,material)
  if(region==='zh'){
    a.chinese=({lilong:'lane',quay:'wharf',arcade:'lane'})[district]||'avenue'
    a.infill=material==='plaster'
    if(district==='lilong')lanePalette(a,form,material)
    if(district==='quay'&&!glazed)quayPalette(a,material)
    if(district==='arcade'&&!glazed)arcadePalette(a,material)
    a.roof=[0x36393b,0x4a4b4d,0x464547,0x343332][seed%4]
  }else if(region==='ar'){
    a.medina=district!=='souk'&&district!=='boulevard'&&district!=='depot'
    a.roof=scale(a.c,.856)
  }else{
    a.roof=[0x38574d,0x454f57,0x75493a,0x576167][seed%4]
  }
  if(form==='tower')a.roof=scale(ink,1.24)
  return a
}
