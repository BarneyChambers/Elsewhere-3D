import {fabricFor} from '../Elsewhere/src/fabric.js'
import {householdBrief} from '../Elsewhere/src/dwellings.js'
import {scale} from './geo.js'
import {T} from './surfaces.js'

// Clay from a common firing reads across several houses. Old tile is
// softer and dustier than the dark hard-fired courses in a cold town.
const clay={
  cool:[0x7e4740,0x8a4935,0x72463e,0x915c4a],
  old:[0xb77952,0x9e664b,0xb57049,0xa57356],
  warm:[0xc27a47,0xd28951,0xb57145,0xc6875d],
  villa:[0xa34a32,0x9a583c,0xaf603a,0xa56c45]
}
const slate={
  wet:[0x405557,0x44535c,0x38535c,0x495e62],
  cool:[0x394453,0x495065,0x434e5e,0x4a525b],
  warm:[0x645d5c,0x554e50,0x615c62,0x51535a]
}
const metal={
  hill:[0x646e77,0x687a81,0x4b616a,0x6d7270],
  old:[0x81574a,0x726057,0x735149,0x68514b],
  zinc:[0x758083,0x8e9695,0x7b8282,0x8b8982],
  painted:[0x366260,0x4e6f6d,0x3b565e,0x526470]
}
// A run of upland houses buys buff clay, light weathered stone and
// mineral-painted standing seams locally. Salt and wind soften the tones
// on the coast. Keep the measured covering and its surface response.
const upland={
  roof_tiles:[0xc1936c,0xd4ac81,0xd2a373,0xc49e7b],
  slate:[0x9d9a88,0x918e80,0xaca898,0x979589],
  metal:[0xc8bea4,0xb3b4a9,0xcdc3b4,0xaaa595]
}
const harbour={
  roof_tiles:[0xc29473,0xd3b193,0xb78663,0xd5b793],
  slate:[0x839696,0x99a7a0,0x8e9f9c,0x8c9892],
  metal:[0x9fb0af,0xbbc6be,0xc9c7b4,0x90a8a4]
}
const concrete={
  coast:[0xb7b8ac,0xbfc1b9,0xc5c2b4,0xaaa99f],
  cool:[0x8b8c88,0x8d9192,0x979993,0x979490],
  pale:[0xcac4b6,0xd5cbb8,0xc1bdb1,0xccc6b8],
  sand:[0xb8a58a,0xc1b29d,0xbba994,0xb4a18b]
}

// Keep a record of the original skin even on a refurbished building.
// The dwelling brief gives an installation year on inherited streets
// whose original shell predates the town's construction survey.
export function arabianCover(f,a,plan){
  const {city,quarter,seed,block}=a,{district,form}=quarter
  if(district==='depot')return
  const mapped=f.tags['roof:material']
  if(mapped==='earth')return {colour:plan.colour,skin:T.plaster}
  if(mapped&&!['roof_tiles','metal','slate','concrete'].includes(mapped))return
  const record=fabricFor(f.tags)??householdBrief(f.tags)
  const old=record?.year<1965&&!record.renovated
  const renewed=record?.renovated||record?.year>=1995
  const hill=city.mountain||district==='hillside'
  const cold=hill||city.frozen,coast=city.port||district==='coastal'||record?.coast
  const wet=coast||city.humid||record?.wet>.63
  const hot=!cold&&(city.arid||city.hot||record?.heat>.66)
  const shops=district==='souk',villa=district==='villas'
  const material=mapped||(!plan.rise?'concrete':hill?'metal':cold?'slate':shops&&wet?'metal':'roof_tiles')
  let stock,skin
  if(material==='roof_tiles'){
    stock=cold?clay.cool:old?clay.old:villa||!hot?clay.villa:clay.warm
    skin=T.clay
  }else if(material==='slate'){
    stock=wet?slate.wet:cold?slate.cool:slate.warm
    skin=T.roof
  }else if(material==='metal'){
    stock=old&&!wet&&(block>>>6)%3===0?metal.old:wet&&!renewed?metal.painted:hill?metal.hill:metal.zinc
    skin=T.seam
  }else{
    const white=hot&&(renewed||villa||form==='office'||form==='walkup')
    stock=cold?concrete.cool:coast?concrete.coast:white?concrete.pale:concrete.sand
    skin=T.concrete
  }
  const market=shops&&form==='market'&&f.tags.building==='retail'
  const quarry=district==='hillside'?upland:district==='coastal'?harbour:market?(coast?harbour:upland):null
  if(plan.rise&&quarry?.[material])stock=quarry[material]
  // The block controls the main supplier. A replaced roof or an odd
  // neighbouring lot picks another batch without altering the plan.
  const lot=renewed||seed%5===0?(seed>>>9)%stock.length:0
  const paint=stock[((block>>>9)+lot)%stock.length]
  const frost=plan.rise&&quarry?(city.frozen?-.058:city.arid?.037:0):0
  const weather=frost+(record?.wear??0)*(material==='roof_tiles'?.102:-.128)
  const finish={skin,colour:scale(paint,.951+.009*((seed>>>14)%13)+weather)}
  if(plan.rise&&(plan.shell||f.tags['roof:shape']==='gabled'))finish.gable=a.c
  return finish
}
