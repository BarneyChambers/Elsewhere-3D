import {random,hash} from '../geo.js'
import {extraDraw} from '../skills.js'
import {yardFinds} from '../yard-finds.js'
import {outfitLoot,profession} from '../professions.js'

// The handfuls in the world are authored as ordered unit weights. Build the
// arrays once. An unrecognised source is empty, never a roll on a default shop.
export const lists=rows=>Object.fromEntries(Object.entries(rows).map(([key,row])=>[key,row.split(' ')]))
export const pools=lists({
  woodland:'wood wood wood herbs thread worms seed',
  crops:'greens greens seed worms',berry:'berries berries herbs seed',
  home:'cloth rag soap matches radio book water empty beans chocolate bread cell seed cereal bandage wire thread',
  wash:'soap soap cloth rag wrap bandage soap cloth empty tablets plasters',
  medical:'bandage bandage kit tablets soap serum tonic salve wrap cell cloth gauze gauze fieldPad plasters',
  parts:'wire wire radio fuse cell cell parts parts scrap tape book',
  tools:'tape wood wood scrap scrap wire gloves matches cell parts wrench thread',
  food:'water soda soda fish beans rice chocolate cereal berries crackers bread juice empty',
  garden:'seed seed herbs seed wood wood thread berries tape empty worms',
  clothes:'cloth cloth rag gloves coat trainers boots thread jacket scarf',
  library:'book book token tape cell diary book postcard letter',
  scrap:'empty cloth scrap tape wood rag wire parts spoiled shortAerial carHorn hingeSet',
  car:'fuel scrap cell tape fuse parts water bandage cloth matches service',
  bag:'book water apple bandage crackers radio matches cell thread',
  crate:'beans water cell parts bandage wire fuse wood matches salve fuel tape radio'
})
export const storageDraw='satchel satchel jacket cargo cargo coat vest pack ruck'.split(' ')
export const storageChance={clothes:.76,bag:.18,home:.08,crate:.08}
export const hasStorageDraw=kind=>Object.hasOwn(storageChance,kind)
export const serumChance=.55
export const guaranteed={woodland:'wood',parts:'parts',garden:'seed'}

export function handful(id,seed,skill,pool,low,high){
  const r=random(hash(id,seed)),bag={}
  const n=r.int(low,high)+(skill>0&&random(hash(id+'/forage',seed))()<extraDraw(skill)?1:0)
  for(let i=0;i<n;i++){
    const k=r.pick(pool)
    bag[k]=(bag[k]||0)+1
  }
  return bag
}

export function storageBonus(id,kind,seed){
  const supply=random(hash(id,seed+4033))
  if(supply()<storageChance[kind])return supply.pick(storageDraw)
}

export function contents(id,kind,seed,skill=0){
  if(Object.hasOwn(yardFinds,kind)){
    const draw=random(hash(id,seed)).pick(yardFinds[kind].stock),bag={}
    for(const item of draw.split(' '))bag[item]=(bag[item]||0)+1
    return bag
  }
  if(kind==='infected')return outfitLoot(id,seed,profession(id,seed))
  if(!Object.hasOwn(pools,kind))return {}
  const bag=handful(id,seed,kind==='woodland'?0:skill,pools[kind],2,4)
  const put=k=>bag[k]=(bag[k]||0)+1
  if(guaranteed[kind])put(guaranteed[kind])
  const bonus=storageBonus(id,kind,seed)
  if(bonus)put(bonus)
  if(kind==='medical'&&random(hash(id+'/dispensary',seed))()<serumChance)put('serum')
  return bag
}
