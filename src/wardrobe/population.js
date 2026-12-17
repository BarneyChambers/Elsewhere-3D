import {clamp,pick,roll,scale} from '../geo.js'
import {conflicts,dress,equip,infect,remove} from './wardrobe.js'
import {garments} from './catalogue.js'
import {clothingKey} from './distributions.js'
import {attireCode,infectionStage,spawnAttire,unpackAttire,validAttire} from './encounters.js'
import {regions} from './regions.js'
export {environments} from './distributions.js'
export {regions}

const onDuty=new Set([16,21,26,28,37,40,104,105,106,112,115,116])
const fieldUnit=new Set([41,42,43,44,46,48,50,54])
const campaign={arid:'desert',cold:'arctic',hot:'jungle'}
const casual=new Set([1,2,4,5,6,7,8,9,10,11,12,13,14,15,61,114])
// Families exchange cuts while retaining the wearer's coordinated dyes.
// A chef remains in uniform. A shopper can wear the same jeans as a student.
const alternatives=[
  ['tee','graphicTee','polo','rolledShirt'],['dressShirt','blouse','rolledShirt'],
  ['chinos','jeans','skinnyJeans','cords','slacks'],['cargos','workPants','jeans'],
  ['trainers','highTops','runners','designerShoes'],['loafers','dressShoes','heels'],
  ['cardigan','jumper','hoodie','fleece'],['daypack','fieldPack','rucksack']
]

// Fit the healthy clothes first. Infection always reaches the last layer,
// even when the climate added sleeves or changed the regional headgear.
function assemble(code,key,stage){
  const {preset,region,band,budget,wet,rural}=unpackAttire(code)
  const pack=regions[region]
  let state=dress(preset,key)
  const add=(id,chance=1,channel=0)=>{
    if(roll(key,channel)<chance&&!conflicts(state,id).length)state=equip(state,id)
  }
  const dyes={}
  if(preset===31){
    state=equip(remove(state,'headwear'),pack.patrol)
    Object.assign(dyes,{uniformShirt:pack.shirt,vest:pack.trousers,slacks:pack.trousers,
      [pack.patrol]:pack.trousers})
    add('watch',.32,23)
    add('pouches',.36,24)
  }
  if(preset===36){
    Object.assign(dyes,{fireJacket:pack.fire,firePants:pack.fire})
    add(pack.fireKit)
  }
  if(preset===37){
    Object.assign(dyes,{rescueJacket:pack.medic,workPants:pack.medic})
    add(pack.medicKit)
  }
  if(preset===21)Object.assign(dyes,{uniformShirt:pack.mail,postCap:pack.mail})
  if(onDuty.has(preset))dyes.highVis=pack.work
  if(fieldUnit.has(preset)){
    const print=campaign[band]||pack.camo
    for(const i of state.items)if(['fieldJacket','combatPants','parka'].includes(i.id))i.pattern=print
    add(pack.field)
    add('pouches',.52,25)
    add('watch',.46,26)
  }

  if(casual.has(preset)){
    const original=state.items
    for(const item of original){
      const family=alternatives.find(group=>group.includes(item.id))
      if(!family)continue
      const channel=60+2*alternatives.indexOf(family)
      if(roll(key,channel)>.38)continue
      const id=pick(family,key,channel+1)
      if(id===item.id||conflicts(state,id).some(k=>garments[k].slot!==garments[id].slot))continue
      state=equip(state,id,{color:item.color})
    }
    if(!wet&&band==='mild'){
      add(pick(['snapback','baseballCap','beanie','bandanna','fedora'],key,78),.31,79)
      add(pick(['fleece','hoodie','cardigan'],key,80),.21,81)
      add(pick(['fieldJacket','varsityJacket','designerJacket'],key,82),.14,83)
    }
    add(pick(['silverChain','pearls'],key,87),.115,88)
    add('belt',.22,89)
    add('socks',.32,90)
    if(band==='cold'){
      add('parka',.92,30)
      add('beanie',.79,31)
      add('scarf',.67,32)
      add('mittens',.49,33)
      if(state.items.some(i=>garments[i.id].slot==='shorts'))
        state=equip(remove(state,'shorts'),'chinos')
      if(roll(key,34)<.68||[6,13,14].includes(preset))state=equip(state,pack.boots)
    }else if(band==='hot'||band==='arid'){
      add(band==='arid'?'bushHat':'sunHat',.39,35)
      add('shades',.43,36)
    }
    if(wet){
      add('raincoat',.68,37)
      add('rainHat',.39,38)
      if(roll(key,39)<(rural?.74:.16))state=equip(state,'wellies')
    }else if(rural&&roll(key,40)<.32)state=equip(state,pack.boots)
    add(pick(['satchel','daypack','slingBag'],key,41),.19,42)
    add('watch',.21,43)
    add('spectacles',.11,44)
  }
  // All items belong to this fresh state. No mutations of the catalogue
  // or other actors. Vary individual lots within a coordinated uniform.
  for(const item of state.items){
    const slot=garments[item.id].slot
    if(dyes[item.id]!==undefined)item.color=scale(dyes[item.id],.92+.13*roll(key,51))
    item.quality=clamp(item.quality+(budget-1)*.13)
    if((band==='hot'||band==='arid')&&slot==='shirt'&&roll(key,52)<.64)
      item.sleeve=Math.min(item.sleeve,.57)
    if(wet)item.condition.wet=.25+.51*roll(key,53)
    if(band==='arid'&&['footwear','trousers','shorts'].includes(slot))
      item.condition.dusty=Math.max(item.condition.dusty||0,.13+.35*roll(key,54))
  }
  if(stage>=3){
    // Damage can cost a boot or just one glove. A missing side is stable
    // as infection progresses and has no effect on the separate loot roll.
    for(const [slot,channel] of [['footwear',93],['gloves',95]]){
      if(roll(key,channel)<(stage-2)*.085)state=remove(state,slot,roll(key,channel+1)<.5?'left':'right')
    }
  }
  return infect(state,stage)
}
export function generateOutfit(seed,characterId,context={}){
  const key=clothingKey(seed,characterId)
  const stage=context.stage??(context.infected?infectionStage(key,context.days??0):-1)
  return assemble(attireCode(seed,characterId,context),key,stage)
}

// Never attach large item graphs to the save, the simulation or a packet.
// Reuse until the next infection stage. Renderers treat this state as read-only.
const dressed=new WeakMap()
export function actorOutfit(game,actor,infected=false){
  const day=infected?game.day??1:0
  const cached=dressed.get(actor)
  if(cached&&cached.day===day&&cached.seed===game.seedInt&&cached.code===actor.attire)return cached.state
  const p=actor.home||actor.p
  const code=validAttire(actor.attire)?actor.attire:
    spawnAttire(game,game.space?.get(p),actor.id,p,actor.outfit)
  const key=clothingKey(game.seedInt,actor.id)
  const state=assemble(code,key,infected?infectionStage(key,day-1):-1)
  dressed.set(actor,{seed:game.seedInt,day,code:actor.attire,state})
  return state
}
