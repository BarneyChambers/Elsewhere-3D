import {recoverable} from './ratings.js'
import {notionIds} from './notions.js'
import {dyeIds,printIds} from './dyestuff.js'

// A pattern finishes an existing cut. Keeping the original inventory key
// preserves its fit, dyes, pockets and equipment behaviour across saves.
// Small repairs and hand knits travel. Structured seams need a machine.
const hand={
  bandanna:{cloth:1,thread:1},
  toque:{cloth:2,thread:1},
  scrubCap:{cloth:1,elastic:1,thread:1},
  nurseCap:{cloth:1,lining:1,thread:1},
  beret:{woolYarn:2,thread:1},
  beanie:{woolYarn:2},
  pomHat:{woolYarn:2,thread:1},
  turban:{silk:1,thread:1},
  balaclava:{cloth:2,elastic:1,thread:1},
  camoWrap:{cloth:2,thread:1},
  tie:{silk:1,thread:1},
  bowTie:{silk:1,elastic:1},
  cravat:{silk:1,lining:1},
  lanyard:{webbing:1,wire:1},
  tank:{cloth:1,thread:1},
  tee:{cloth:2,thread:1},
  stringer:{cloth:2,thread:1},
  mittens:{woolYarn:2,thread:1},
  socks:{woolYarn:1,thread:1},
  sportsSocks:{cloth:1,thread:1,elastic:1},
  slippers:{woolYarn:1,lining:1,thread:1},
  sandals:{soles:1,hidePatch:1,thread:1},
  tote:{duckCloth:1,webbing:1,thread:1}
}
const machine={
  snapback:{cloth:1,lining:1,buckle:1,thread:1},
  mechanicCap:{duckCloth:1,thread:1,lining:1},
  postCap:{cloth:1,lining:1,thread:1,buttons:1},
  baseballCap:{cloth:1,lining:1,elastic:1,thread:1},
  sunHat:{duckCloth:1,thread:1,elastic:1},
  boonie:{duckCloth:1,webbing:1,laces:1,thread:1},
  ushanka:{woolYarn:2,batting:1,lining:1,thread:1},
  fedora:{woolYarn:2,lining:1,thread:1},
  rainHat:{oiledCloth:1,elastic:1,thread:1},
  thermal:{woolYarn:2,lining:1,thread:1},
  polo:{cloth:2,buttons:1,thread:1},
  dressShirt:{cloth:3,lining:1,buttons:1,thread:1},
  rolledShirt:{cloth:2,buttons:1,thread:1},
  blouse:{cloth:2,buttons:1,lining:1,thread:1},
  flannel:{cloth:3,buttons:1,thread:1},
  satinShirt:{silk:2,buttons:1,thread:1},
  workShirt:{duckCloth:1,cloth:2,buttons:1,thread:1},
  tunic:{cloth:3,lining:1,thread:1},
  jersey:{cloth:2,elastic:1,thread:1},
  scrubTop:{cloth:2,lining:1,thread:1},
  hoodie:{cloth:3,zipper:1,laces:1,thread:1},
  cardigan:{woolYarn:3,buttons:1,thread:2},
  jumper:{woolYarn:4,thread:2},
  poncho:{woolYarn:3,lining:1,thread:1},
  waistcoat:{woolYarn:3,lining:1,buttons:1,thread:1},
  fleece:{batting:1,lining:2,zipper:1,thread:1},
  highVis:{cloth:2,safetyTape:2,zipper:1,thread:1},
  blazer:{woolYarn:5,buttons:1,lining:2,thread:1},
  bikerJacket:{hidePatch:4,lining:1,zipper:2,thread:2},
  chefJacket:{cloth:5,buttons:1,thread:2},
  gi:{cloth:5,webbing:1,thread:2},
  rescueJacket:{oiledCloth:3,safetyTape:2,zipper:1,thread:2},
  skiJacket:{oiledCloth:2,batting:2,lining:1,zipper:1,thread:2},
  trench:{oiledCloth:4,lining:2,buttons:2,buckle:1,thread:2},
  labCoat:{cloth:7,lining:2,buttons:1,thread:2},
  raincoat:{oiledCloth:4,rubberRoll:2,buttons:1,thread:2},
  robe:{cloth:6,lining:2,webbing:1,thread:2},
  greatcoat:{woolYarn:4,batting:2,lining:2,buttons:1,thread:2},
  leatherGloves:{hidePatch:2,thread:2},
  jeans:{denim:2,zipper:1,buttons:1,thread:1},
  dungarees:{denim:3,buckle:2,webbing:1,buttons:1,thread:2},
  chinos:{cloth:4,zipper:1,buttons:1,thread:1},
  slacks:{woolYarn:4,lining:1,zipper:1,thread:1},
  leggings:{cloth:4,elastic:1,thread:1},
  paddedPants:{cloth:2,batting:2,elastic:1,thread:1},
  workPants:{duckCloth:2,cloth:1,zipper:1,thread:2},
  scrubPants:{cloth:4,elastic:1,laces:1,thread:1},
  skiPants:{oiledCloth:2,batting:1,webbing:1,zipper:1,thread:2},
  giPants:{cloth:3,webbing:1,thread:1},
  cargoShorts:{duckCloth:1,cloth:1,zipper:1,thread:1},
  gymShorts:{cloth:1,elastic:1,thread:1},
  skirt:{woolYarn:2,zipper:1,thread:1},
  hospitalGown:{cloth:4,laces:1,thread:1},
  coveralls:{duckCloth:6,zipper:1,buttons:1,thread:2},
  highTops:{duckCloth:2,soles:1,laces:1,thread:2},
  clogs:{rubberRoll:2,soles:1,tape:1},
  loafers:{hidePatch:3,soles:1,thread:1},
  runners:{cloth:2,lining:1,soles:1,laces:1,thread:1},
  fieldPack:{duckCloth:4,webbing:2,buckle:2,zipper:1,thread:2},
  rucksack:{duckCloth:5,webbing:3,buckle:2,zipper:1,thread:2},
  medicPack:{duckCloth:3,webbing:2,safetyTape:1,zipper:2,thread:2},
  purse:{hidePatch:2,zipper:1,thread:1},
  slingBag:{duckCloth:2,webbing:1,buckle:1,thread:1},
  aidBag:{oiledCloth:2,webbing:1,zipper:1,safetyTape:1,thread:1}
}

export const sewingPatterns=Object.create(null)
for(const [book,bench] of [[hand,false],[machine,true]])for(const [cut,cost] of Object.entries(book)){
  const {id,slot}=recoverable.get(cut)
  sewingPatterns[id]={cut,slot,cost,bench}
}
const supplies=new Set(['cloth','thread','braid','linen',...notionIds])
const finishes=new Set([...dyeIds,...printIds])
const workroom=new Set(['jacket','scarf','gloves','cargo','boots','trainers','satchel','pack','ruck','coat',
  ...Object.keys(sewingPatterns),...supplies,...finishes])
const machineSupplies=new Set(['duckCloth','batting','soles',...printIds])
export const needlework=r=>!r.custom&&workroom.has(r.id)
export const sewAtTable=r=>!r.custom&&(!!sewingPatterns[r.id]||machineSupplies.has(r.id)||r.id==='jacket'||r.id==='ruck')
export const sewingTables=['sewingRoom','haberdashery']
export const sewingTable=f=>sewingTables.includes(f.displayLine)
export function patternGroup(r){
  return supplies.has(r.id)?'supplies':finishes.has(r.id)?'finishes':r.bench?'machine':'hand'
}
export function registerPatterns(make){
  for(const [id,{cost,bench}] of Object.entries(sewingPatterns))make(id,cost,1,false,'craft',bench)
}
