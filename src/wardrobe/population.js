import {inventoryGear,clothingManifest} from './ratings.js'
import {garments as gearLayers,bags} from '../infected-gear.js'
import {clamp,pick,roll,scale} from '../geo.js'
import {conflicts,dress,equip,garmentFabric,infect,remove} from './wardrobe.js'
import {costumeFor} from './costume-loot.js'
import {garments} from './catalogue.js'
import {clothingKey,everyday} from './distributions.js'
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
// Street basics use cotton, denim and knit colours. Retain contrast
// between layers even on a grey day. Dyes precede blood and weathering.
export const basics=[
  [0x989999,0x334152,0x36494a],[0x464950,0x535b66,0x6c5d51],
  [0x53687a,0x35383c,0x8c8a80],[0x868173,0x3c4750,0x554648],
  [0xa4a195,0x515248,0x45434b],[0x744951,0x424045,0x626970],
  [0x40474c,0x686158,0x5e685f],[0x495553,0x343941,0x817b6b],
  [0x636765,0x454f5e,0x4e3c40],[0xaa9989,0x4b4844,0x415260],
  [0x52695f,0x454445,0x807562],[0x7c6e7b,0x3f4854,0x575854]
]
export const basicPalette=key=>Math.floor(roll(key,121)*basics.length)
// A downpour should not put a whole city in the same raincoat. Preserve
// the occasional commuter caught in shirtsleeves and keep knitwear common.
const showers=['raincoat','raincoat','raincoat','trench','parka','varsityJacket','hoodie','fleece','jumper',null,null]
const winter=['parka','parka','parka','skiJacket','trench','greatcoat','varsityJacket','fleece','hoodie']
const winterHats=['beanie','beanie','beanie','pomHat','baseballCap']
const basicShoes=key=>pick([0x373739,0x575553,0x50473f,0x736f69,0xadaca5],key,125)
export function basicLayer(key,cold,wet){
  return cold?pick(winter,key,127):wet?pick(showers,key,127):null
}
const basicDye={shirt:0,undershirt:0,trousers:1,shorts:1,headwear:2,midlayer:2,jacket:2,coat:2,
  neckwear:2,gloves:2,backpack:2,shoulderBag:2}
const ordinaryCuts={tee:['tee','polo','rolledShirt'],trainers:['trainers','highTops','runners'],
  loafers:['loafers','dressShoes','trainers'],daypack:['daypack']}

// The shared crowd needs the visible layers before a worker can fit the
// garments. Resolve the independent choices in one place, without dressing
// every distant actor or changing the order in which items are equipped.
function casualChoices(key,preset,band,wet,plain){
  const cold=band==='cold',hot=band==='hot'||band==='arid'
  const fitted=plain&&!wet&&!cold&&[1,4,7].includes(preset)&&roll(key,732)<.225
  const mild=!wet&&band==='mild'&&!fitted&&preset!==15
  const cap=mild&&roll(key,79)<(plain?.08:.31)&&
    pick(plain?['baseballCap','beanie']:['snapback','baseballCap','beanie','bandanna','fedora'],key,78)
  const mid=mild&&roll(key,81)<(plain?.15:.21)&&pick(['fleece','hoodie','cardigan'],key,80)
  const layer=plain&&!fitted&&basicLayer(key,cold,wet)
  const hat=cold?roll(key,31)<(plain?.51:.79)&&(plain?pick(winterHats,key,128):'beanie'):
    hot&&roll(key,35)<(plain?.17:.39)&&(band==='arid'?'bushHat':'sunHat')
  const rain=wet&&roll(key,38)<(plain?.09:.39)
  const gloves=cold&&roll(key,33)<(plain?.35:.49)
  const bag=roll(key,42)<(plain?.035:.19)&&pick(['satchel','daypack','slingBag'],key,41)
  return {fitted,cap,mid,layer,hat,rain,gloves,bag}
}

export function basicLook(key,code){
  const {preset,band,wet}=unpackAttire(code)
  const {fitted,cap,mid,layer,hat,rain,gloves,bag}=casualChoices(key,preset,band,wet,true)
  // An existing item blocks an optional one in the same slot. The fitted
  // summer cut replaces the cardigan but keeps an office worker's satchel.
  return {
    hat:preset===2?'snapback':cap||hat||rain&&'rainHat',
    layered:!!(mid||layer||preset===2||preset===13||preset===7&&!fitted),
    coat:layer&&garments[layer].slot==='coat'&&layer,
    shorts:preset===6&&band!=='cold',gloves,shoes:basicShoes(key),
    shoulder:preset===4||!!bag&&bag!=='daypack',pack:bag==='daypack'
  }
}

// Fit the healthy clothes first. Infection always reaches the last layer,
// even when the climate added sleeves or changed the regional headgear.
function assemble(code,key,stage,residentPalette){
  const {preset,region,band,budget,wet,rural}=unpackAttire(code)
  const pack=regions[region]
  const plain=residentPalette&&everyday(preset)
  const palette=plain&&basics[basicPalette(key)]
  const boots=plain&&pack.boots==='combatBoots'?'workBoots':pack.boots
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
      const id=pick(plain&&ordinaryCuts[family[0]]||family,key,channel+1)
      if(id===item.id||conflicts(state,id).some(k=>garments[k].slot!==garments[id].slot))continue
      state=equip(state,id,{color:item.color})
    }
    // Sleeker street cuts use ordinary stock and the same muted dyes.
    // Keep the local uniform and rarity tables independent of body type.
    const {fitted,cap,mid,layer,hat,rain,gloves,bag}=casualChoices(key,preset,band,wet,plain)
    if(fitted){
      const top=pick(['stringer','satinShirt','blouse','satinShirt'],key,733)
      state=equip(remove(state,'midlayer'),top,roll(key,735)<.42?{length:.73}:undefined)
      state=equip(state,pick(['skinnyJeans','tightPants','jeans'],key,734))
    }
    if(!wet&&band==='mild'&&!fitted&&preset!==15){
      if(cap)add(cap)
      if(mid)add(mid)
      if(!plain)add(pick(['fieldJacket','varsityJacket','designerJacket'],key,82),.14,83)
    }
    if(preset===15){
      const shirt=state.items.find(item=>item.id==='satinShirt')
      if(shirt&&!wet&&band!=='cold'){
        if(roll(key,735)<.44)shirt.length=.68
        if(!rural&&roll(key,737)<.44)state=equip(state,'heels')
      }
      dyes.satinShirt=pick([0x842c38,0x4a5768,0x263c47,0xafa696,0x85243f,0x36333c],key,739)
      dyes.tightPants=pick([0x27262b,0x302834,0x384458,0x463634],key,740)
    }
    if(!plain)add(pick(['silverChain','pearls'],key,87),.115,88)
    add('belt',.22,89)
    add('socks',.32,90)
    if(layer)add(layer)
    if(band==='cold'){
      if(!plain)add('parka',.92,30)
      if(hat)add(hat)
      add('scarf',plain?.37:.67,32)
      if(gloves)add('mittens')
      if(state.items.some(i=>garments[i.id].slot==='shorts'))
        state=equip(remove(state,'shorts'),'chinos')
      if(roll(key,34)<.68||[6,13,14].includes(preset))state=equip(state,boots)
    }else if(band==='hot'||band==='arid'){
      if(hat)add(hat)
      add('shades',plain?.11:.43,36)
    }
    if(wet){
      if(!plain)add('raincoat',.68,37)
      if(rain)add('rainHat')
      if(roll(key,39)<(rural?.74:.16))state=equip(state,'wellies')
    }else if(rural&&roll(key,40)<.32)state=equip(state,boots)
    if(bag)add(bag)
    add('watch',plain?.09:.21,43)
    add('spectacles',plain?.065:.11,44)
  }
  // All items belong to this fresh state. No mutations of the catalogue
  // or other actors. Vary individual lots within a coordinated uniform.
  for(const item of state.items){
    const slot=garments[item.id].slot
    if(dyes[item.id]!==undefined)item.color=scale(dyes[item.id],.92+.13*roll(key,51))
    // Nomads and preppers can wear surplus equipment. Keep their prints
    // separate from the camouflage used to identify an infected soldier.
    if(residentPalette&&(preset===64||preset===66)&&item.pattern==='woodland')item.pattern='plain'
    if(plain){
      const channel=basicDye[slot]
      if(channel!==undefined)item.color=scale(palette[channel],.88+.24*roll(key,122+channel))
      if(slot==='footwear')item.color=basicShoes(key)
      if(slot==='shirt'||slot==='midlayer')item.pattern=roll(key,126)<.09?'stripe':'plain'
    }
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
  return assemble(attireCode(seed,characterId,context),key,stage,stage>=0)
}

// Never attach large item graphs to the save, the simulation or a packet.
// Reuse until the next infection stage. Renderers treat this state as read-only.
const dressed=new WeakMap()
export function actorOutfit(game,actor,infected=false){
  const day=infected?game.day??1:0
  const cached=dressed.get(actor)
  if(cached&&cached.id===actor.id&&cached.day===day&&cached.seed===game.seedInt&&cached.code===actor.attire)return cached.state
  const p=actor.home||actor.p
  const code=validAttire(actor.attire)?actor.attire:
    spawnAttire(game,game.space?.get(p),actor.id,p,actor.outfit)
  const key=clothingKey(game.seedInt,actor.id)
  // Pick the same cuts, dyes and prints for a resident on either side of
  // infection. The crowd palette also drives distant outfits and loot.
  // Standalone healthy fashion generation keeps the wider catalogue.
  const state=assemble(code,key,infected?infectionStage(key,day-1):-1,true)
  dressed.set(actor,{id:actor.id,seed:game.seedInt,day,code:actor.attire,state})
  return state
}

// The independently rolled jacket, coat or vest must fit over the same
// layers in the live model and in its belongings. Bags use separate art.
export function gearCut(state,gear){
  const id=inventoryGear[gear]
  if(!id)return
  const slot=garments[id].slot
  // The spare vest remains loot. Replacing heavy plate here would make
  // the fitted specialist and the recovered clothes lose their armour.
  if(!conflicts(state,id).some(k=>k==='heavyPlate'||garments[k].slot!==slot))return id
}
export function gearFabric(game,actor){
  if(!Object.hasOwn(gearLayers,actor.gear))return
  const state=actorOutfit(game,actor,true),cut=gearCut(state,actor.gear)
  if(cut)return garmentFabric(state,cut)
}

// Use exactly the same layers for the live mesh and for the inventory.
// InfectedPacks draws an extra bag separately. It replaces the decorative
// backpack, and dropBelongings accounts for it independently.
export function uniformWithGear(state,gear){
  if(!gear||costumeFor(state.preset))return state
  if(bags.includes(gear))return {...state,items:state.items.filter(i=>garments[i.id].slot!=='backpack')}
  const id=gearCut(state,gear)
  return id?equip(state,id):state
}

// Recover complete garments from the actual actor, including the print of
// each layer. A lone glove cannot be converted into a fresh pair. A folded
// stage costume stays one reward and cannot also mint the individual cuts.
export function recoveredGarments(game,actor){
  if(!actor.attire)return
  const state=actorOutfit(game,actor,true)
  if(costumeFor(state.preset))return
  return clothingManifest(uniformWithGear(state,actor.gear),actor.gear)
}
