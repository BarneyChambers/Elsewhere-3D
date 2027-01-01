import {clamp} from '../geo.js'
import {garments,materials} from './catalogue.js'

// Base mass in kg, exposed body fraction, movement cost, spare pockets,
// and external mounts. These are game balance coefficients, not PPE data.
// Closure, coverage and protection come from the construction. Changing
// the finish to steel in a preview does not turn a tie into a breastplate.
const slotsPerPocket=10
const cuts={
  headwear:[.12,.05,.002],helmet:[1.1,.1,.03,0,1],eyewear:[.06,.01,.002],
  faceCovering:[.08,.03,.005],respirator:[.46,.05,.04],neckwear:[.07,.025,.002],
  jewellery:[.05,0,0],undershirt:[.15,.2,.003],shirt:[.25,.32,.006],
  midlayer:[.46,.33,.014,2],jacket:[.81,.38,.025,4],coat:[1.23,.5,.048,6],
  chestArmour:[4.2,.25,.12,2,3],shoulderArmour:[1.35,.08,.048],elbowProtection:[.34,.04,.013],
  forearmProtection:[.56,.06,.017],gloves:[.18,.04,.008],belt:[.2,0,.003,0,1],
  utilityBelt:[.57,0,.018,3,4],underwear:[.06,.05,.001],trousers:[.56,.34,.012,2],
  shorts:[.25,.16,.004,1],skirt:[.33,.17,.012],dress:[.58,.44,.03],
  kneeProtection:[.42,.045,.017],shinProtection:[.7,.07,.02],socks:[.075,.05,.001],
  footwear:[.63,.06,.012],backpack:[.88,.04,.041,12,2],shoulderBag:[.4,.01,.021,6],
  holster:[.29,0,.003,0,1],pouches:[.4,0,.008,4],radio:[.23,0,.002],watch:[.06,0,0],
  climbing:[1.4,.03,.032,0,4],specialist:[.38,0,.01],suit:[1.6,.76,.06,2],
  costume:[2,.53,.22]
}
const overrides={}
function build(ids,mass,restriction,storage=0,attachments=0){
  for(const id of ids.split(' '))overrides[id]={mass,restriction,storage,attachments}
}
build('satchel',.47,.021,6)
build('daypack',1.14,.029,18,1)
build('scarf',.24,.002)
build('workGloves',.31,.008)
build('trainers',.43,.012)
build('fieldPack courierBox snowPack',1.1,.055,20,2)
build('expeditionPack rucksack',1.68,.075,24,4)
build('lifeSupport eodPack powerPack scbaPack rebreather scubaTank',5,.11,0,1)
build('sashimono',.9,.06)
build('bedroll',1.7,.04)
build('parachute',5.4,.13)
build('toolRig ammoBelt',1.8,.04,3,2)
build('roundShield riotShield heaterShield',3.2,.11)
build('badgePass compass stethoscope',.11,.001)
build('cargos workPants combatPants',.61,.017,6)
build('fieldJacket',.81,.031,12,2)
build('parka',.96,.04,6)
build('rubberGloves medicalGloves',.08,.004)
build('boxingGloves',.7,.14)
build('gauntlets',.86,.046)
build('fireJacket firePants',2.1,.06,4)
build('workBoots',.78,.012)
build('flipFlops slippers sandals',.21,.01)
build('skiBoots skates flippers',1.6,.2)
build('fireBoots combatBoots sabatons',1.34,.044)
build('vest',1.26,.054,6,1)
build('footballPads',1.78,.057)
build('plateCarrier',6.3,.14,4,6)
build('heavyPlate poweredChest',9.6,.19,2,5)
build('cuirass scrapPlate lamellar',7.5,.18)
build('spaceSuit',15,.4)
build('eodHelmet',3.9,.12)
build('eodSuit',22,.48)
build('hazmatSuit',2.4,.14)
build('powerSuit',8.5,.18)
build('weddingDress',2.1,.16)
// Performance pieces can use the same attachment point as protective
// equipment or luggage. Only the physical construction supplies pockets.
build('bunnyTail devilTail catTail',.12,.006)
build('dinoTail',.53,.06)
build('featherWings',.96,.09)
build('rescueFloat',.62,.035)
build('arenaHarness',.4,.016)
build('suspenders',.09,.003)
build('wristCuffs goldCuffs',.074,.003)
build('mankini bunnyLeotard rescueSwimsuit devilLeotard',.18,.008)
build('catLeotard orbitSuit',.32,.012)
build('patrolShorts turnoutShorts denimHotpants',.18,.004,1)
build('furBikiniBottom scaleBikiniBottom',.11,.003)
build('furBikiniTop scaleBikiniTop',.12,.003)
build('openVest',.11,.004)
build('openTurnout',.43,.01,2)
build('furBoots thighBoots orbitPlatforms',.98,.04)
build('dinosaurHead',.97,.06)
build('hornedHelm',.4,.025)
build('moustache',.012,0)

const construction={}
function protect(ids,bite,scratch,impact,ballistic,chemical,fire){
  for(const id of ids.split(' '))construction[id]={bite,scratch,impact,ballistic,chemical,fire}
}
protect('plateCarrier heavyPlate poweredChest combatHelmet tacticalHelmet nvgHelmet heavyHelmet',.99,1,.77,.91,.06,.45)
protect('flakVest riotHelmet maritimeHelmet',.88,.95,.7,.48,.04,.35)
protect('vest',.65,.74,.58,.08,.04,.09)
protect('eodHelmet eodSuit',.97,.99,.98,.73,.23,.85)
protect('spaceHelmet spaceSuit',.62,.86,.45,.03,.82,.65)
protect('hazmatSuit hazmatHood rubberGloves gasMask scbaMask',.12,.2,.05,0,.99,.07)
protect('fireHelmet fireJacket firePants fireBoots',.51,.73,.37,.01,.25,.99)
protect('footballPads elbowPads kneePads shinPads gridiron hockeyHelmet motoHelmet hardHat minerHelmet',.66,.8,.83,0,.02,.06)
protect('cuirass lamellar greatHelm gauntlets pauldrons greaves sabatons scrapPlate scrapHelmet',.96,.99,.6,.05,0,.3)
protect('flightSuit raceSuit',.17,.36,.14,0,.03,.72)
protect('dinosaur banana burger boxRobot',.018,.03,.036,0,0,0)

const dark=c=>((c>>16)*.21+(c>>8&255)*.72+(c&255)*.07)/255
export const camo=['woodland','desert','arctic','jungle','urban','digital']
export function properties(item){
  const {id,condition:c}=item,g=garments[id],m=materials[item.material]
  const [mass,area,cost,pockets=0,mounts=0]=cuts[g.slot]
  const spec=overrides[id]??{mass,restriction:cost,storage:pockets,attachments:mounts}
  const pair=item.side==='both'?1:.5
  const coverage=pair*(g.coverage??area*(g.sleeve===undefined?1:.72+.28*item.sleeve))
  const wear=clamp((c.worn||0)*.28+(c.deteriorated||0)*.62+(c.torn||0)*.39+(c.burned||0)*.56+
    (c.cracked||0)*.31+(c.rusted||0)*.19+(c.punctured||0)*.24-(c.patched||0)*.22)
  const intact=(1-wear)*(.73+.27*item.quality)
  const barrier=coverage*intact
  const protection=construction[id]??{bite:m.durability*.3,scratch:m.durability*.43,impact:.06,ballistic:0,chemical:0,fire:0}
  const conspicuous=item.pattern==='reflective'?1:camo.includes(item.pattern)?.12:.24+dark(item.color)*.51
  return {
    weight:spec.mass*pair*(1+(c.wet||0)*(1-m.waterproofing)*.25),
    durability:m.durability*intact,
    warmth:coverage*(id==='parka'?1:m.warmth)*intact*(1-(c.wet||0)*.57),
    breathability:1-coverage*(1-m.breathability),
    waterproofing:barrier*m.waterproofing,windResistance:barrier*(1-m.breathability*.84),
    biteResistance:barrier*protection.bite,scratchResistance:barrier*protection.scratch,
    impact:barrier*protection.impact,ballistic:barrier*protection.ballistic,
    chemical:barrier*protection.chemical,fireResistance:barrier*protection.fire,
    noise:pair*m.noise*(.021+Math.min(.27,spec.mass*.049)),
    restriction:pair*spec.restriction,visibility:coverage*conspicuous,
    storage:slotsPerPocket*Math.floor(pair*spec.storage),attachments:Math.floor(pair*spec.attachments)
  }
}
const totals=['weight','storage','attachments']
export function stats(state){
  const sum={weight:0,durability:0,warmth:0,breathability:1,waterproofing:0,windResistance:0,
    biteResistance:0,scratchResistance:0,impact:0,ballistic:0,chemical:0,fireResistance:0,noise:0,
    restriction:0,visibility:0,storage:0,attachments:0}
  for(const item of state.items){
    const row=properties(item)
    for(const k of Object.keys(row)){
      if(k==='breathability')sum[k]*=row[k]
      else if(k==='durability')sum[k]+=row[k]*row.weight
      else if(totals.includes(k))sum[k]+=row[k]
      else sum[k]=clamp(sum[k]+row[k])
    }
  }
  if(sum.weight)sum.durability/=sum.weight
  return sum
}

// Inventory IDs are long-lived save keys, distinct from the mesh names.
// A cosmetic selection can never issue inventory or open extra pockets.
export const inventoryGear={
  satchel:'satchel',pack:'daypack',ruck:'expeditionPack',cargo:'cargos',jacket:'fieldJacket',
  vest:'vest',coat:'parka',gloves:'workGloves',trainers:'trainers',boots:'workBoots',scarf:'scarf',
  skylark:'slingBag',postbag:'mailBag',flightbag:'satchel',routezero:'mailBag'
}
// Stable inventory keys keep a recovered cut separate from an actor's rig,
// colour, infection stage and identity. Reuse existing equipment when possible.
const wearableSlots={trousers:'legs',shorts:'legs',skirt:'legs',shirt:'shirt',midlayer:'mid',
  jacket:'body',coat:'body',chestArmour:'armour',footwear:'feet',gloves:'hands',neckwear:'neck',
  headwear:'head',helmet:'head',eyewear:'eyes',faceCovering:'face',respirator:'face',
  jewellery:'jewellery',undershirt:'base',shoulderArmour:'shoulders',elbowProtection:'elbows',
  forearmProtection:'forearms',belt:'waist',utilityBelt:'waist',holster:'holster',pouches:'pouches',
  radio:'radio',watch:'wrist',dress:'suit',suit:'suit',costume:'suit',kneeProtection:'knees',
  shinProtection:'shins',socks:'socks',backpack:'back',shoulderBag:'sling',climbing:'harness',specialist:'tool'}
// The default look and inventory share silhouettes, but only real items
// add storage and protection. Old single-strap packs keep their back slot.
export function coversEquipment(id,slot){
  const cut=garments[id].slot
  if(cut==='suit'||cut==='dress'||cut==='costume')return slot==='suit'||slot==='body'||slot==='legs'
  if(cut==='undershirt'&&slot==='body')return true
  return (recoverable.get(id)?.slot??wearableSlots[cut])===slot
}
// A one-piece suit can hide real equipment without changing the
// inventory. Name the outer layer while keeping the item actionable.
export function hiddenBy(outfit,id){
  const cut=inventoryGear[id]
  if(!cut||outfit.some(i=>i.id===cut))return ''
  const outer=outfit.find(i=>['suit','dress','costume'].includes(garments[i.id].slot))
  return 'Hidden by '+(outer?garments[outer.id].name:'outfit')
}
// Several rare or trade rewards share a mesh with an ordinary bag.
// Never convert its appearance into a duplicate of the premium reward.
const stocked=new Map(Object.entries(inventoryGear)
  .filter(([key])=>!['flightbag','skylark','routezero'].includes(key)).map(([key,id])=>[id,key]))
export const recoverable=new Map()
for(const piece of Object.values(garments)){
  const existing=stocked.get(piece.id)
  const slot=existing&&piece.slot==='shoulderBag'?'back':wearableSlots[piece.slot]
  if(!slot||piece.stagewear)continue
  const id=existing??'found_'+piece.id
  inventoryGear[id]=piece.id
  recoverable.set(piece.id,{id,slot,name:piece.name,existing:!!existing})
}
// Stocked uniforms and worn equipment use the same physical inventory IDs.
export function clothingManifest(state,gear){
  const fabrics={}
  for(const {id,side,color,pattern} of state.items){
    const piece=recoverable.get(id)
    if(!piece||side!=='both'&&side!==garments[id].side||piece.id===gear)continue
    fabrics[piece.id]={color,pattern}
  }
  return fabrics
}

export const issued=Object.fromEntries(Object.entries(inventoryGear).map(([key,id])=>[key,
  properties({...garments[id],side:garments[id].side??'both',quality:1,condition:{}})]))

// Existing survival tuning. A torso bite strikes the padded section 60%
// of the time. Outdoor bonuses use the game's temperature and pace units.
for(const [cut,{id}] of recoverable){
  const {slot}=garments[cut],gear=issued[id]
  if(slot==='jacket'||slot==='coat')gear.insulation=Math.max(1,Math.round(gear.warmth*28))
  if(cut==='skiJacket')gear.insulation=12
  if(cut==='raincoat')gear.rainShield=.94
  if(slot==='chestArmour'&&construction[cut])gear.mitigation=construction[cut].bite*.6
  if(slot==='shirt'||slot==='midlayer'||slot==='chestArmour')
    gear.insulation=Math.max(1,Math.round(gear.warmth*16))
  if(slot==='headwear'||slot==='helmet')gear.insulation=Math.min(4,Math.round(gear.warmth*75))
  if(slot==='helmet')gear.mitigation=Math.round(gear.impact*100)/100
  if(['shoulderArmour','elbowProtection','forearmProtection','kneeProtection','shinProtection'].includes(slot))
    gear.mitigation=Math.max(.01,Math.round(gear.impact*100)/100)
  if(slot==='suit'){
    gear.insulation=Math.round(gear.warmth*14)
    gear.mitigation=Math.round(gear.biteResistance*59)/100
    // The load-bearing frame supports its own accessories. The full
    // suit, pack and helmet still leave less room than a hiking pack.
    if(cut==='eodSuit')gear.carry=120
    if(cut==='powerSuit')gear.carry=150
    if(cut==='spaceSuit')gear.carry=90
  }
  if(slot==='undershirt'||slot==='socks')gear.insulation=Math.max(1,Math.round(gear.warmth*24))
  // Derive load support from the physical pockets to keep the original kilogram rating.
  if(slot==='backpack')gear.carry=cut==='eodPack'?80:10*Math.round(gear.storage/(2*slotsPerPocket))
  if(['roundShield','heaterShield','riotShield'].includes(cut))gear.mitigation=.1
}
// The heavy shell trades mobility and pocket space for greater protection.
// Only worn pieces count. The helmet covers a fraction of the remaining damage.
issued.found_heavyPlate.mitigation=.68
issued.found_heavyHelmet.mitigation=.12
issued.vest.insulation=4
issued.coat.insulation=15
issued.jacket.insulation=4
issued.scarf.insulation=5
issued.boots.staminaSaving=.269
issued.trainers.audibility=.64
