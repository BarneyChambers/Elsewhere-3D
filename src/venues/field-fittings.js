import {T} from '../mesh.js'
import {TAU} from '../geo.js'

const iron=0x303b42,green=0x497056,red=0xb84232,amber=0xe8ab3c,white=0xe5e4c9
const steel=0x828d91,glass=0x78b1b1,blue=0x2a5774,wood=0x88573a

export const fieldSizes={
  'seed-bank':[2.117,1.121,2.058],'wind-power':[2.276,1.373,1.749],
  'solar-power':[2.356,.917,1.837],'weather-station':[2.319,1.102,1.922],sawmill:[3.142,1.388,1.778]
}

// Stacks of cut boards, or latched cases for spare instruments. The
// frame follows the existing bay dimensions, including its upper rail.
function stores(box,id){
  const [w,d,h]=fieldSizes[id],timber=id==='sawmill'
  for(const x of [-1,1])for(const z of [-1,1])
    box(x*(w*.5-.049),z*(d*.5-.055),0,.096,.107,h,green,T.metal)
  for(let i=0;i<=3;i++){
    const y=.064+(h-.149)*i/3
    box(0,0,y,w-.031,d-.027,.084,iron,T.metal)
    if(i===3)break
    if(timber){
      for(let j=0;j<4;j++)for(const side of [-1,1])
        box((j%2?.017:-.019),side*d*.213,y+.084+j*.094,w-.256,d*.405,.091,
          (i+j+side)%3?0xb47d49:0xcc9b61,T.boards)
    }else for(const side of [-1,1]){
      const x=side*w*.219,z=d*.343
      box(x,0,y+.084,w*.403,z*2,.284,blue,T.enamel)
      box(x,0,y+.368,w*.409,z*2+.018,.084,steel,T.metal)
      box(x,z,y+.195,.269,.091,.089,iron,T.metal)
      for(const a of [-1,1])box(x+a*.313,z,y+.311,.071,.061,.108,amber,T.brass)
    }
  }
}

export function fieldEquipment({box,post,bar,loop,m,pt},id,stored){
  if(stored)return stores(box,id)
  if(id==='seed-bank'){
    box(0,-.308,.068,2.073,.414,1.931,green,T.louver)
    box(0,.123,1.919,2.104,.807,.112,white,T.enamel)
    for(const side of [-1,1])box(side*.988,.027,.046,.112,1.033,1.932,green,T.metal)
    for(let i=0;i<4;i++){
      const h=.173+i*.441
      box(0,.161,h,1.949,.711,.071,iron,T.metal)
      box(0,.371,h+.387,1.794,.156,.056,0xc2ffd7,T.light)
      for(let j=-3;j<=3;j++){
        const x=j*.256
        post(x,.147,h+.081,.091,.216,j%2?0x8db57b:0xc5af76,T.frosted,.097,8)
        post(x,.147,h+.297,.108,.054,white,T.enamel,.106,7)
        box(x,.243,h+.136,.137,.021,.108,white,T.solid)
        box(x,.255,h+.19,.107,.01,.027,[blue,red,green,amber][i],T.enamel)
      }
    }
  }else if(id==='wind-power'){
    box(0,0,.034,2.207,1.302,.187,iron,T.treadPlate)
    for(const s of [-1,1])box(s*.586,0,.21,.282,.979,.513,blue,T.enamel)
    bar(-1.07,0,.894,.771,0,.894,.538,blue,T.metal)
    for(let i=0;i<=11;i++){
      const a=i*TAU/12
      bar(-.97,.534*Math.cos(a),.894+.534*Math.sin(a),.618,.534*Math.cos(a),.894+.534*Math.sin(a),.039,steel)
    }
    bar(.543,0,.894,1.01,0,.894,.358,iron)
    bar(-1.104,0,.894,-.99,0,.894,.518,steel,T.louver)
    box(-.364,0,1.427,.713,.61,.263,white,T.enamel)
    box(-.364,.117,1.632,.341,.43,.084,red,T.enamel)
    box(.667,.332,.801,.582,.219,.537,amber,T.mark)
  }else if(id==='solar-power'){
    box(0,-.302,.016,2.326,.252,1.781,iron,T.seam)
    for(const s of [-1,1])box(s*1.092,0,.021,.113,.88,1.757,steel,T.metal)
    for(let j=0;j<2;j++){
      const h=.037+.52*j
      box(0,0,h,2.178,.829,.086,steel,T.metal)
      for(const i of [-1,0,1]){
        const x=i*.671
        box(x,.098,h+.086,.602,.549,.357,blue,T.enamel)
        box(x,.112,h+.401,.617,.578,.055,iron,T.enamel)
        box(x,.38,h+.178,.347,.031,.124,white,T.mark)
        for(const s of [-1,1])post(x+s*.214,.27,h+.46,.043,.048,s===1?red:steel)
      }
    }
    box(0,.054,1.087,1.397,.491,.584,white,T.enamel)
    box(-.233,.31,1.195,.461,.036,.287,glass,T.screen)
    for(const i of [-1,0,1])box(.322+i*.121,.32,1.336,.064,.042,.071,i?amber:green,T.light)
  }else if(id==='weather-station'){
    box(0,-.32,.016,2.284,.353,1.829,wood,T.boards)
    box(0,.187,.609,2.267,.691,.104,iron,T.metal)
    for(const s of [-1,1])box(s*1.047,.067,.023,.121,.819,.602,steel,T.metal)
    for(const x of [-.697,0,.697]){
      m.beam(pt(x,-.21,1.363),pt(x,-.054,1.363),.267,white,T.clock,14,.267,true)
      loop(x,-.039,1.363,.26,.26,.029,amber,T.brass)
      bar(x,-.023,1.363,x+.127,-.023,1.455+x*.084,.017,iron)
    }
    post(-.583,.18,.713,.23,.376,white,T.solid,.233,16)
    post(-.583,.18,1.094,.244,.031,steel)
    box(.417,.18,.714,.866,.427,.346,green,T.enamel)
    box(.417,.399,.825,.632,.041,.151,glass,T.screen)
    for(const s of [-1,1])box(s*.923,.281,.723,.083,.085,.587,blue,T.frosted)
  }else{
    box(0,0,.064,3.074,1.257,.099,iron,T.treadPlate)
    for(const x of [-1.294,0,1.294])box(x,0,.157,.179,1.107,.644,green,T.metal)
    box(0,0,.776,3.109,1.29,.107,steel,T.metal)
    for(let i=0;i<14;i++){
      const x=(i-6.5)*.216
      bar(x,-.523,.917,x,.52,.917,.071,iron)
    }
    box(-.39,-.352,1.007,2.116,.321,.162,0xb48b5e,T.wood)
    bar(.51,-.114,1.024,.51,.043,1.024,.442,steel,T.metal)
    loop(.51,.052,1.034,.433,.437,.027,iron)
    box(.51,-.027,1.329,1.064,.442,.306,amber,T.enamel)
    box(1.362,.411,.976,.252,.179,.392,green,T.metal)
    post(1.362,.411,1.372,.068,.081,red,T.enamel)
  }
}
