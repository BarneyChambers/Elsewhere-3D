import {fabricAt} from './stock/workwear.js'
import {weapons} from './field-kit.js'
import {recordings} from './recordings.js'
import {icon} from './icons.js'
import {rewards} from './professions.js'
import {costumes} from './wardrobe/costume-loot.js'
import {gearArt} from './wardrobe/kit-art.js'
import {headArt} from './wardrobe/head-art.js'
import {garments} from './wardrobe/catalogue.js'
import {camo,recoverable,inventoryGear} from './wardrobe/ratings.js'
import {survivorIdentity} from './wardrobe/gameplay.js'
import {garmentFabric} from './wardrobe/wardrobe.js'
import {scale} from './geo.js'

const sheets={
  sleeves:recordings.map(t=>t.id).join(' '),
  motoring:'spare jack chains wax airhorn handbook dice pine eightball',
  parcels:'roadbook toolbox flightbag silk bell toolroll flask shortbread slides lens parcel postbag citrus orange valve dynamo',
  keepsakes:'camera binoculars diary postcard letter watch ticket perfume bouquet sewing scarf coins firstbox wrench compass cassette',
  market:'apple pear lemon tomato onion potato carrot mushroom eggs cheese sausage steak flour sugar coffee milk',
  kitchen:'juice lemonade brew latte toast omelette pie tart sandwich skillet roast soup curry skewers pastry marmalade',
  storage:'satchel ruck cargo jacket',
  field:'courier warden grouse ammo',
  kit:'water beans bandage lure torch spark soda pack key',
  pantry:'dirty fish cereal crackers chocolate berries greens bread rice tea stew jam porridge freshfish cookedfish spoiled',
  aid:'wrap kit tablets salve serum tonic cloth cell seed herbs thread soap book rag token empty',
  supply:'wood scrap wire tape fuse radio fuel service parts worms line compost matches gloves trainers boots',
  camp:'vest coat wall board fire bedroll stash collector plot snare pulse story map car timetable clock'
}
// Each object is a position in a painted sheet. They load once
// per document and the HUD only changes when the actual inventory changes.
const illustrations=new Map()
for(const [name,items] of Object.entries(sheets)){
  const list=items.split(' '),n=Math.sqrt(list.length)
  for(const [i,id] of list.entries()){
    // Three cuts between illustrations on the parcel sheet sit just
    // left of a quarter grid. Follow the clear gap, even on a large card.
    const shift=name==='parcels'?({4:5,5:5,10:5,11:5,14:10,15:10})[i]||0:0
    const x=((i%n)-shift*n/1254)*100/(n-1),y=Math.floor(i/n)*100/(n-1)
    illustrations.set(id,`<i aria-hidden="true" class="painted" style="background-image:var(--${name});background-size:${n*100}%;background-position:${x}% ${y}%"></i>`)
  }
}
export const stamp=(id,fallback='pack')=>illustrations.get(id)||icon(fallback)
// Compact linework for workshop goods stays legible at both sizes of the
// pack. Encode a complete SVG for each background so gradients stay local.
function workshopStamp(id,...art){
  illustrations.set(id,workshopArt(...art))
}
function workshopArt(light,dark,shape,detail,accent='',pattern,shadow=''){
  const check=pattern==='check'||pattern==='tartan'
  const repeat=camo.includes(pattern)?
    '<pattern id="p" patternUnits="userSpaceOnUse" width="19" height="16">'+
    '<path d="M1 3Q5 1 7 4T15 4L13 8Q8 10 6 7T1 3M15 11L19 10V15H13Z" fill="#1c2118" opacity=".58"/>'+
    '<path d="M1 12Q4 9 10 11L8 14H1Z" fill="#fff3c1" opacity=".46"/></pattern>':
    check||pattern==='stripe'?
    '<pattern id="p" patternUnits="userSpaceOnUse" width="8" height="8"><path d="M0 4H8'+(check?'M4 0V8':'')+
    '" stroke="#241d1b" stroke-width="2.4" opacity=".38"/></pattern>':''
  const print=repeat?repeat+'<path d="'+shape+'" fill="url(#p)"/>':''
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'+
    '<linearGradient id="g" x2="55%" y2="90%"><stop stop-color="'+light+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient>'+
    '<g stroke-linejoin="round" stroke-linecap="round">'+
    '<path d="'+shape+'" stroke="#f3e6c6" opacity=".64" stroke-width="4.6" fill="none"/>'+
    '<path d="'+shape+'" stroke="#302621" stroke-width="2.2" fill="url(#g)"/>'+print+
    (shadow?'<path d="'+shadow+'" fill="#28282b" opacity=".83"/>':'')+
    '<path d="'+detail+'" stroke="#35281f" stroke-width="1.7" opacity=".72" fill="none"/>'+
    '<path d="'+accent+'" stroke="#fff1c2" opacity=".84" stroke-width="2.3" fill="none"/></g></svg>'
  // Escape the gradient's parentheses inside the unquoted CSS url().
  const data=encodeURIComponent(svg).replaceAll('(','%28').replaceAll(')','%29')
  return '<i aria-hidden="true" class="painted" style="background-image:url(data:image/svg+xml,'+data+');background-size:contain"></i>'
}
workshopStamp('lantern','#fff6bc','#db782c',
  'M18 20V13Q18 3 32 3T46 13V20H42V13Q42 7 32 7T22 13V20ZM13 22L22 15H42L51 22V26H47V47L51 50V58Q32 63 13 58V50L17 47V26H13Z',
  'M14 22H50M17 26H47M17 47H47M13 51Q32 55 51 51M23 26L22 47M41 26L42 47M26 56H38',
  'M28 29V43M34 32V40M11 37H4M53 37H60M6 26L11 29M53 29L58 26M10 44L6 47M54 44L58 47')
workshopStamp('clay','#feb07d','#884329','M5 40L10 25 27 14 49 17 58 32 52 46 22 52Z','M10 25L26 33 49 17M22 52L26 33 43 39 58 32M38 24l7 4','M14 24L28 17 42 19M12 31l9 5')
workshopStamp('gravel','#e4ddcc','#68696d','M8 42L15 28 23 29 28 17 44 14 50 26 43 33 53 33 60 46 47 53 29 49 18 54Z','M23 29L32 39 26 49M32 39L43 33M17 31l1 11 11 4M29 18l9 9 12-1M47 52l-2-10 9-4','M28 24l4-4 9-2M12 41l4-7M40 38l9-2')
workshopStamp('sand','#ffda82','#b78244','M4 43Q18 26 22 23Q31 12 39 21L60 44Q40 56 4 43Z','M27 23L18 36M25 44l4-6M41 30l6 10M38 42h1M15 40h1M33 28h1','M13 37l12-13 6-3M23 34l4-5')
workshopStamp('rush','#d5cc69','#4f703c','M9 50Q35 29 38 5L39 26 56 7 43 28 59 20 21 58Z','M13 51l25-26M18 54l30-27M20 41l10 9M22 38l11 10','M26 36l7 6M36 29l13-14')
workshopStamp('brick','#f5a574','#9f412d','M4 29L39 12 59 22 59 37 24 55 4 44Z','M4 29l20 11 35-18M24 40v14M17 27l10 5 19-9-10-5Z','M8 29l17 8 28-14')
workshopStamp('pane','#d8fdff','#4e959b','M16 9L55 15 49 55 9 49Z','M12 45l34 6 6-34M46 51l3 4','M20 27l10-10M18 38l20-20M36 39l8-8')
workshopStamp('braid','#f5cc76','#965c2a','M6 44Q3 36 14 35Q10 26 21 25Q19 18 31 18Q28 9 47 7L57 20Q54 30 44 28Q48 37 37 39Q40 47 26 47Q21 59 10 55Z','M12 35l14 12M21 25l16 14M31 18l13 10M7 44l7 9M14 39l21-18M29 34l21-18','M10 42l7 5M16 32l9 6M25 23l9 7M35 15l8 6')
workshopStamp('linen','#f9e9bd','#ad9678','M7 24L41 12 57 25 54 35 58 42 22 55 6 42 11 35Z','M7 24l17 14 33-13M24 38l-2 16M10 35l12 11 32-11M22 18l16 14','M12 25l26-9M29 40l21-8')
workshopStamp('batterycase','#e9d595','#476663','M9 22L14 15 22 16 25 10 34 12 32 16 43 18 45 13 52 15 51 20 56 23 51 53 6 47Z','M9 22l40 7 7-6M49 29l-5 23M15 18l34 6M12 30l29 5-2 10-28-5Z','M16 25l26 4M16 34l14 3')
for(const [id,light,dark] of [['unfired','#d9bba7','#754930'],['crock','#fcb578','#96422e'],['waterjar','#9edcd7','#286161']]){
  workshopStamp(id,light,dark,'M19 10Q32 5 45 10L43 20Q59 30 47 53Q31 61 17 53Q5 30 21 20Z',
    'M19 10Q32 17 45 10M20 20Q33 25 43 20M15 32Q32 40 49 32M17 47Q32 54 47 47','M24 11h15M21 27l-3 6M19 39l1 5'+(id==='waterjar'?'M26 42q4-4 7 0t7 0':''))
}
// The tear strip and the brass seal echo the markings on deep reserve cases.
workshopStamp('vaultRation','#ffcf5e','#b34727','M13 6H51L48 14 55 54 50 58H14L9 54 16 14Z',
  'M13 10H51M16 14H48M11 49H53M14 54H50M19 34Q32 55 45 34ZM19 45H45',
  'M25 30Q28 27 25 23T25 17M32 30Q35 27 32 23T32 17M39 30Q42 27 39 23T39 17')
workshopStamp('vaultSerum','#63ede0','#125262','M20 5H44V15L49 22V51Q49 58 43 58H21Q15 58 15 51V22L20 15Z',
  'M20 11H44M20 15H44M16 24H48V48H16ZM20 19H32M19 52H27',
  'M29 28H35V33H40V39H35V44H29V39H24V33H29ZM23 8H41M33 53H44')
for(const {id,art} of Object.values(rewards))illustrations.set(id,illustrations.get(art))
// Embroidered badges on folded costume cases. The same silhouette is
// used for the bag and action bar, with a different motif for every set.
const embroidery={
  121:['#a476a9','M31 35Q20 15 25 14T32 31Q35 12 40 15T34 35M26 40Q32 34 38 40L38 44 32 41 26 44Z'],
  122:['#df5062','M29 23H35V30H42V36H35V43H29V36H22V30H29Z'],
  123:['#9ada38','M22 20L30 41H34L42 20M27 21L32 34 37 21M20 34L31 41 44 34'],
  124:['#4e80b1','M21 24Q32 25 32 20Q34 25 43 24Q45 37 32 44Q19 38 21 24ZM26 31L32 36 39 29'],
  125:['#75658b','M32 19V44M24 27H40M17 39L24 44M47 39L40 44'],
  126:['#d27036','M32 44Q15 39 26 24L30 29Q36 25 33 17Q54 39 32 44ZM31 43Q27 38 33 33L36 41'],
  127:['#796b85','M21 23L32 30 43 23V37L32 31 21 37ZM32 38V39M32 43V44'],
  128:['#cd8240','M22 34L27 20 32 25 37 20 42 34M15 32Q32 42 49 32M24 29H40'],
  129:['#cb394b','M17 22Q20 32 26 28L32 35 38 28Q44 32 47 22Q46 36 39 36L32 44 25 36Q17 34 17 22Z'],
  130:['#7aa8c1','M32 40Q34 23 49 26L44 33 38 34 42 36 32 40 22 36 26 34 20 33 15 26Q30 23 32 40ZM25 21Q32 16 39 21Q32 26 25 21Z'],
  131:['#5a7691','M21 34L21 22 29 28H35L43 22V34L33 41H31ZM17 35L26 37 18 40M47 35L38 37 46 40'],
  132:['#8a5162','M26 29Q22 19 32 19T38 29L35 33H29ZM29 26V27M35 26V27M20 35L44 44M20 44L44 35'],
  133:['#b68a57','M22 36Q32 14 42 36ZM24 32Q14 29 15 21L26 28M40 32Q50 29 49 21L38 28M32 26V42'],
  134:['#e3a136','M17 37H47M21 36Q20 21 32 22Q44 21 43 36M28 21V31M36 21V31M24 41H40'],
  135:['#c83240','M20 35Q29 11 45 27Q35 25 39 35ZM21 35V40H40V35M44 29Q48 24 49 30T44 29'],
  136:['#b16d3f','M24 24L41 41M22 31L30 23M23 43L40 26M34 24L42 32M18 19L27 21 21 27ZM46 19L37 21 43 27Z'],
  137:['#dc5b48','M21 31A11 11 0 1 1 43 31A11 11 0 1 1 21 31M27 31A5 5 0 1 1 37 31A5 5 0 1 1 27 31M24 23L28 27M40 23L36 27M24 39L28 35M40 39L36 35'],
  138:['#319c8b','M32 42Q12 29 32 25Q52 29 32 42ZM29 25L24 17M35 25L40 17M26 31L29 34M38 31L35 34'],
  139:['#559852','M19 40L24 29 22 22 30 24 35 18 41 25 46 28 43 34 34 34 29 41M36 27H37M37 35L39 38 41 35'],
  140:['#9e425e','M23 39L17 24 28 30 32 18 36 30 47 24 41 39ZM24 43H40M28 34H29M35 34H36']
}
for(const {id,preset} of costumes){
  const [colour,badge]=embroidery[preset]
  workshopStamp(id,colour,'#392936','M11 14L24 10V5H40V10L53 14 56 51 11 55 8 51Z',
    'M11 14L53 14M9 46L55 46M17 14L15 46M48 14L50 46M24 10H40',badge)
}

// Use the catalogue dye for each cut. Share the outlines, then pick out
// the seams and fastenings that identify similar pieces at pack size.
const tee='M23 9Q32 17 41 9L52 14 61 26 50 33 46 28 47 55H17L18 28 14 33 3 26 12 14Z'
const shirt='M24 7Q32 13 40 7L52 13 60 48 50 51 45 29 47 56H17L19 29 14 51 4 48 12 13Z'
const vest='M17 9L24 7Q32 21 40 7L47 9Q43 23 51 28L50 54Q32 60 14 54L13 28Q21 23 17 9Z'
const coat='M24 5H40L51 12 60 43 51 46 45 28 50 58H14L19 28 13 46 4 43 13 12Z'
const collar='M24 8L21 21 32 15 43 21 40 8M32 15V55'
const lapels='M24 8L32 32 40 8M20 12L24 16 20 19 32 32 44 19 40 16 44 12'
const front=lapels+'M32 32V55'
const pockets='M20 37H29V46H20ZM35 37H44V46H35Z'
const cuffs='M7 43L14 45M50 45L57 43M20 51H44'
const trousers='M16 6H48L54 57 37 59 32 26 27 59 10 57Z'
const slim='M16 6H48Q51 25 46 59H37L32 26 27 59H18Q13 25 16 6Z'
const waist='M16 12H48M32 12V25M16 21L24 12M48 21L40 12'
const hems='M14 53L24 54M40 54L50 53M20 9H28'
const shorts='M14 11H50L57 49 36 52 32 33 28 52 7 49Z'
const skirt='M18 11H46L58 49Q32 58 6 49Z'
const glove='M20 58V48L7 29Q6 22 12 25L20 32 16 11Q19 5 23 10L28 25 27 6Q31 2 34 6L36 25 38 10Q42 5 45 11L44 27 49 17Q55 14 55 21L50 39 45 48V58Z'
const boot='M11 10L35 7 36 30 44 36Q59 36 59 47L57 53 32 54 23 51 22 54H7V40L12 30Z'
const shoe='M7 26Q21 35 29 20L40 31Q59 35 60 42L58 49Q37 54 5 47Z'
const sole='M6 42Q36 49 58 43M18 29Q23 32 28 43'
const laces='M29 28L33 25M33 32L37 29M37 36L41 33'
const tread='M8 46L22 46 34 49 57 47M12 29Q22 30 23 45M34 48Q37 37 44 36'
const bootLaces='M28 16L34 15M28 22L34 21M29 28L35 27M32 34L38 32'
const cuts={
  ...headArt,...gearArt,
  // Older supplies keep their painted shop art. Inside a pack give
  // each the same dyed fabric and details as its wearable counterpart.
  scarf:['M11 12Q25 3 45 7L54 15 49 27 53 50 39 55 34 32 26 58 12 54 20 29 9 21Z',
    'M12 12Q31 24 53 14M10 21Q28 33 49 23M20 29L34 32M14 48L27 52M38 49L51 44',
    'M17 16Q33 9 46 13M18 44L25 46M38 44L48 40'],
  fieldJacket:[shirt,collar+pockets+'M21 23H29V30H21ZM35 23H43V30H35Z',cuffs+'M23 26H27M37 26H41'],
  parka:[coat,'M16 11Q32 35 48 11M32 22V58'+pockets,'M20 9Q32 23 44 9M17 31H47M16 51H48'],
  vest:[vest,'M17 24H47M15 33H49M16 43H48M32 15V55','M20 18L23 12M44 18L41 12M19 39H27M37 39H45'],
  workGloves:[glove,'M20 47H45M20 53H45M17 31L25 42 40 39 44 28','M23 34Q34 27 43 33M28 25L29 28M36 25V28'],
  cargos:[trousers,waist+'M14 29H26L25 40H12M50 29H38L39 40H52',hems+'M16 33H24M40 33H48'],
  trainers:[shoe,sole+'M32 23L25 37M40 31L32 45M8 33H21',laces+'M42 40H55'],
  workBoots:[boot,tread+'M11 16L35 13M11 22L20 21V30',bootLaces+'M41 42H55'],
  tie:['M22 6H42L37 17 43 49 32 59 21 49 27 17Z','M27 17H37M25 30L37 23M23 43L39 34','M27 10H37M26 48L37 42'],
  bowTie:['M7 15L29 26H35L57 15V49L35 38H29L7 49Z','M27 25V39M37 25V39M14 27L27 32 14 37M50 27L37 32 50 37','M11 20L22 25M31 29V35M42 26L53 20'],
  cravat:['M15 7H49L40 21 49 52 28 58 16 48 25 21Z','M25 21H40L16 48M21 9L36 18M26 52L39 33','M33 13L42 10M24 45L36 30'],
  lanyard:['M9 7H16L32 31 48 7H55L36 37H46V58H18V37H28Z','M18 37H46M23 51H40','M24 44H32M18 16L25 27'],
  gorget:['M8 21L20 10Q32 18 44 10L56 21 59 37 32 54 5 37Z','M17 14Q32 35 47 14M7 31L32 46 57 31','M15 25L32 36 49 25'],
  ruff:['M5 27L10 17 19 18 22 13 32 16 42 13 45 18 54 17 59 27 55 35 56 42 43 44 39 51 31 48 22 51 17 44 7 42 9 34Z','M15 26Q32 8 49 26Q32 40 15 26ZM16 27L9 35M24 31L19 44M32 32V46M40 31L45 44M48 27L55 35','M14 30Q32 44 50 30'],
  priestCollar:['M6 21Q32 10 58 21V43Q32 53 6 43Z','M6 21Q32 31 58 21M24 26V43H40V26','M12 33L19 35M45 35L52 33'],

  tee:[tee,'M20 11Q32 25 44 11M17 50H47','M9 24L14 27M50 27L55 24M23 52H40'],
  polo:[tee,'M23 9L20 22 32 15 44 22 41 9M32 15V30','M37 27H42M20 51H44'],
  graphicTee:[tee,'M20 11Q32 25 44 11M17 50H47','M22 38L29 28 33 34 37 30 43 38ZM37 24H39'],
  dressShirt:[shirt,collar,'M16 16L21 13M36 26H42M28 25V26M28 35V36M28 45V46'],
  rolledShirt:['M24 7Q32 13 40 7L52 13 60 33 48 38 45 29 47 56H17L19 29 16 38 4 33 12 13Z',collar+'M7 28L16 32M48 32L57 28','M10 24L16 27M48 27L54 24'],
  blouse:[shirt,'M22 9Q32 29 42 9M32 19L25 26M32 19L39 26M18 43Q32 48 46 43',cuffs],
  stringer:[vest,'M19 9Q32 41 45 9M14 49H50','M19 12Q32 46 45 12'],
  clericalShirt:[shirt,collar,'M28 13H36M28 16H36'],
  flannel:[shirt,collar+'M23 22V55M41 22V55M19 27H45M18 37H46M18 47H46','M14 16L9 39M21 31H43M21 42H43'],
  hawaiian:[tee,'M23 10L32 22 41 10M32 22V55','M22 23L28 29M22 29L28 23M35 38L42 45M35 45L42 38M40 21V29M36 25H44M21 43H27M24 40V46'],
  satinShirt:[shirt,collar,'M14 17L9 37M23 27L21 45M37 28L39 38'],
  workShirt:[shirt,collar+'M21 25H28V33H21ZM36 25H43V33H36Z',cuffs],
  tunic:[shirt,'M22 9L32 24 42 9M19 36H45V42H19Z','M22 13L32 29 42 13M21 51H43'],
  uniformShirt:[shirt,collar,'M14 16L20 13M44 13L50 16M36 25H43L40 31Z'],
  jersey:[tee,'M22 10L32 19 42 10M8 20L16 25M48 25L56 20','M25 29L28 26V41M34 26H41L36 41'],
  refereeShirt:[tee,'M21 14V53M28 18V53M36 18V53M43 14V53M8 20L16 25M48 25L56 20','M24 20V46M39 20V46'],
  scrubTop:[tee,'M22 10L32 22 42 10'+pockets,'M25 11L32 18 39 11M36 27H42'],
  hoodie:['M20 11Q20 2 32 3Q44 2 44 11L52 15 60 48 50 51 45 29 47 56H17L19 29 14 51 4 48 12 15Z','M20 11L32 20 44 11M21 46L26 36H38L43 46Z','M28 19V30M36 19V27'+cuffs],
  cardigan:[shirt,'M23 8L32 26 41 8M32 26V55'+pockets,'M23 14L29 27M35 30V31M35 48V49'],
  jumper:[shirt,'M21 10Q32 26 43 10M17 47H47','M21 24L32 30 43 24M21 31L32 37 43 31'+cuffs],
  poncho:['M23 9Q32 15 41 9L61 41 32 57 3 41Z','M9 34L32 47 55 34M19 16L32 23 45 16','M10 39L32 51 54 39'],
  waistcoat:[vest,'M21 9L32 31 43 9M32 31V56M17 40L26 43M38 43L47 40','M35 33V34M35 41V42M35 49V50'],
  fleece:[shirt,'M20 10L32 20 44 10M32 20V55M20 44L26 37M38 37L44 44',cuffs+'M35 21V29'],
  highVis:[vest,'M24 9L32 27 40 9M32 27V56','M21 13V37H43V13M17 38H47M17 46H47'],
  blazer:[shirt,front,'M20 41H27M37 41H44M36 26H42'],
  dressJacket:[shirt,front,'M14 16L20 13M44 13L50 16M26 32V33M38 32V33M26 42V43M38 42V43'+cuffs],
  bikerJacket:[shirt,'M22 10L41 29 46 18M40 8L24 31V55M29 39L42 33','M40 13L27 32V51M15 16L10 35'],
  designerJacket:[shirt,'M23 8L32 20 41 8M32 20V55'+pockets,cuffs+'M37 23L42 27 37 31Z'],
  chefJacket:[shirt,'M21 10H40V56M21 10V56','M25 19V20M36 19V20M25 29V30M36 29V30M25 39V40M36 39V40'],
  gi:[shirt,'M23 8L32 22 41 8M32 22L21 39M18 36H46V42H18ZM32 42L38 51','M39 14L26 34'],
  fireJacket:[shirt,collar+pockets,'M20 29H44M8 36L14 37M50 37L56 36'+cuffs],
  rescueJacket:[shirt,'M32 10V56'+pockets,'M21 14V31H43V14'+cuffs],
  ghillieJacket:[shirt,'M32 10V56M13 16L17 26 23 17 28 27 32 17 37 27 42 17 47 26 51 16M20 37L24 47 29 37 34 47 39 37 44 47','M12 26L9 35M24 29L27 34M40 26L37 33'],
  varsityJacket:[shirt,'M20 10L19 29M44 10L45 29M32 11V56',cuffs+'M35 23L39 32 43 23'],
  skiJacket:[shirt,'M32 10V56M19 33H45M18 43H46','M16 16L32 26 48 16'+cuffs],
  tuxedo:[shirt,front,'M24 10L32 14 40 10V18L32 14 24 18ZM32 19V26'],
  trench:[coat,front+'M17 32H47V38H17Z','M28 33H36V37H28ZM21 14L30 29'],
  tailcoat:['M24 5H40L51 12 60 43 51 46 45 28 47 59 32 39 17 59 19 28 13 46 4 43 13 12Z',lapels,'M23 10L32 30 41 10M21 37H43'],
  labCoat:[coat,front+pockets,'M37 24H43M16 14L10 37'],
  raincoat:[coat,'M24 5L32 17 40 5M32 17V58'+pockets,'M16 14L10 37M20 53H44'],
  robe:[coat,'M23 6L32 19M41 6L21 36M28 36L26 58M16 34H48','M40 12L26 32M31 35L38 47'],
  greatcoat:[coat,front+pockets,'M23 25H24M40 25H41M23 32H24M40 32H41M19 52H45'],
  plateCarrier:[vest,'M21 19H43V38H21ZM14 43H50M24 43V55M40 43V55','M25 24H39M25 29H39'],
  heavyPlate:[vest,'M18 24L32 17 46 24V42L32 51 18 42ZM32 17V51','M20 27L32 34 44 27M20 34L32 41 44 34'],
  flakVest:[vest,'M32 15V55M15 33H49M15 43H49','M20 15L26 21V49M44 15L38 21V49'],
  scrapPlate:[vest,'M17 26L40 19 45 36 21 43ZM25 42L27 51 44 47 42 37','M21 28L36 24M21 32L25 31'],
  footballPads:['M23 8Q32 16 41 8L55 12 61 27 48 31 46 54H18L16 31 3 27 9 12Z','M16 31L21 10M48 31L43 10M21 34L32 41 43 34','M24 13L32 21 40 13M7 24L14 26M50 26L57 24'],
  cuirass:[vest,'M18 26Q32 37 46 26M15 39L32 50 49 39M32 16V50','M21 17L27 24M22 36L28 40'],
  lamellar:[vest,'M14 29H50M15 38H49M15 47H49M21 29V54M32 29V55M43 29V54','M21 23H43M25 33H28M36 33H39'],
  poweredChest:[vest,'M19 12L32 22 45 12M15 29L32 45 49 29M15 39L32 55 49 39','M25 28L32 22 39 28 32 35Z'],

  leatherGloves:[glove,'M20 48H45M18 31L27 40','M24 28L29 35M32 27L35 35M40 27L41 35'],
  medicalGloves:[glove,'M20 52H45M14 30L23 38','M21 14L24 25M31 9L32 25M24 44L36 46'],
  boxingGloves:['M15 58L16 45Q5 37 7 25Q8 19 15 20Q13 6 31 5Q53 3 55 21Q56 36 45 46L46 58Z','M16 45H45M15 20Q24 21 24 32L17 34M24 32Q45 35 50 25','M20 16Q22 9 35 10M21 51H39'],
  gauntlets:[glove,'M20 48H45M22 40H49M21 31H52M24 24H45','M23 35H44M25 52H40'],
  mittens:['M20 58V46L6 29Q4 18 14 21L20 28 19 17Q19 5 34 5Q50 5 50 20L48 35 43 46V58Z','M20 46H43M25 48V57M32 48V57M39 48V57','M24 29L30 35 36 29 42 35M25 17Q26 10 34 10'],
  tacticalGloves:[glove,'M20 47H45M24 29H46V37H24Z','M27 33H30M34 33H37M41 33H43M23 52H33'],
  rubberGloves:[glove,'M20 43H48M20 51H45','M22 47H43M13 30L24 40'],

  jeans:[trousers,waist,hems],
  skinnyJeans:[slim,waist,'M20 9H28M20 25L22 52'],
  rippedJeans:[trousers,waist,'M16 32L27 30M17 36L25 35M38 42L48 39M39 46L46 44'],
  dungarees:['M18 5H24V13H40V5H46L54 57 37 59 32 35 27 59 10 57Z','M16 29H48M25 16H39V24H25Z','M14 53L24 54M40 54L50 53'],
  combatPants:[trousers,waist+'M14 26H26V38H13M50 26H38V38H51','M16 30H24M40 30H48'],
  chinos:[trousers,waist,hems],
  cords:[trousers,waist+'M21 20L17 54M26 20L22 54M38 20L42 54M43 20L47 54',hems],
  slacks:[trousers,waist,'M24 20L20 54M40 20L44 54'],
  leggings:[slim,'M16 15H48','M19 13H45M20 24L22 50'],
  tightPants:[slim,waist,'M19 22L27 17M37 17L45 22M20 53H25M39 53H44'],
  paddedPants:[trousers,waist+'M16 31H26V41H16ZM38 31H48V41H38Z','M17 35H24M40 35H47'+hems],
  workPants:[trousers,waist+'M14 24H25V36H13M38 33H49V43H38Z',hems+'M16 28H23'],
  scrubPants:[trousers,'M16 13H48','M24 10H40M32 11L27 21M32 11L36 18'],
  firePants:[trousers,waist,hems+'M15 46H26M38 46H49'],
  ghilliePants:[trousers,waist+'M15 25L21 33 27 25M37 25L43 33 49 25M15 40L20 48 26 40M38 40L44 48 49 40','M18 20L20 24M18 36L21 40M41 36L44 40'],
  skiPants:[trousers,waist+'M13 38H28M36 38H51','M20 22L16 49M44 22L48 49'],
  giPants:[trousers,'M16 13H48M32 11L26 20M32 11L40 17',hems],
  hakama:['M18 7H46L58 55 35 58 32 30 29 58 6 55Z','M16 15H48M24 15L15 54M40 15L49 54','M20 11H44M28 19L23 53M36 19L41 53'],
  cargoShorts:[shorts,'M13 18H51M32 18V33M11 28H24V41H9M53 28H40V41H55','M13 32H22M42 32H51M18 15H28'],
  gymShorts:[shorts,'M13 18H51M10 43L28 46M36 46L54 43','M18 20L14 44M46 20L50 44'],
  swimShorts:[shorts,'M13 18H51M27 25L32 18 38 26','M13 36Q17 30 21 36T28 36M37 36Q41 30 45 36T52 36'],
  trunks:['M11 16H53L55 43 36 46 32 35 28 46 9 43Z','M11 23H53M32 23V35','M13 39H25M39 39H51'],
  skirt:[skirt,'M16 18H48M24 19L19 51M40 19L45 51','M14 46Q32 51 50 46'],
  kilt:[skirt,'M16 18H48M12 31H52M9 43H55M22 18L18 50M32 18V53M42 18L46 50','M15 27H49M13 39H51M26 21V48'],
  tutu:['M19 13H45L47 23 61 41 54 39 52 47 43 44 40 51 32 46 24 51 21 44 12 47 10 39 3 41 17 23Z','M17 23H47M26 23L14 44M38 23L50 44M32 23V45','M21 18H43M15 35Q32 43 49 35'],

  highTops:[boot,tread,bootLaces],
  loafers:[shoe,sole+'M21 32L33 26 38 31 25 38Z','M26 33L32 30'],
  sandals:['M6 42L9 23 16 25 18 36 29 35 34 26 42 30 41 37 54 37 60 43 58 49 6 49Z','M7 43H58M17 36L35 31','M12 27L14 38M35 38L38 31'],
  cowboyBoots:['M6 6Q19 17 36 6L33 31 41 39 60 42 55 49 32 52 21 48 20 55H8L12 34Z','M8 14Q19 24 35 14M10 44L32 48 52 45','M14 21L21 30 29 21M21 30V37'],
  runners:[shoe,sole,laces+'M12 33L22 40 33 36'],
  designerShoes:[shoe,sole,'M13 33L21 39 30 35M33 39L42 35'],
  combatBoots:[boot,tread,bootLaces+'M13 14L20 13'],
  platforms:['M7 22Q21 31 29 18L40 29Q59 32 60 40L58 54H5Z','M6 40Q36 47 58 41M6 48H58',laces],
  dressShoes:[shoe,sole+'M47 35L43 45','M12 30L21 33M47 37L54 40'],
  tacticalBoots:[boot,tread+'M10 22H35M10 28H35','M15 17L30 15M16 24H31M27 34H37'],
  heels:['M10 53V36Q4 29 10 13L19 15Q25 35 39 39Q53 33 60 46L56 51H34L17 33 14 53Z','M8 24Q15 22 22 26M36 38L41 50','M14 18L17 22M43 41L50 40'],
  slippers:['M5 37L23 34Q28 21 38 22Q60 28 59 45L56 49H6Z','M6 43H57M23 34Q33 25 39 42','M31 26Q40 24 47 30'],
  flipFlops:['M35 9Q55 6 51 23L38 53Q33 63 18 55Q9 52 15 38L24 16Q27 8 35 9Z','M18 34L36 20 44 40M36 20L38 13','M20 36L35 24 42 41'],
  clogs:[shoe,sole+'M10 30L26 36 34 27','M39 36H40M45 39H46M38 41H39'],
  wellies:[boot,tread+'M11 18L35 15','M15 14L31 12M17 21L16 30'],
  fireBoots:[boot,tread,'M14 15L32 13M14 22L32 20M11 42H20M43 42H54'],
  flippers:['M24 6H40Q48 13 42 26L59 56Q32 48 5 56L22 26Q16 13 24 6Z','M22 26H42M26 14Q32 7 38 14V21H26Z','M26 30L17 49M38 30L47 49'],
  skates:['M10 7H32L36 27 43 31Q58 31 58 42H8L12 26ZM14 42H20V51H43V42H49V51L58 48 54 56H6V51H14Z','M9 37H56',bootLaces],
  cleats:['M7 24Q21 33 29 18L40 29Q59 33 60 40L58 46 53 47V52H47V48H39V53H33V48L14 46V51H8V46L5 45Z',sole,laces],
  skiBoots:[boot,tread+'M11 20H35M11 29H35','M15 15H32M15 24H32M23 33H36'],
  boxingBoots:[boot,tread,bootLaces+'M16 15V27'],
  clownShoes:['M6 23Q15 29 25 22L32 32Q42 14 56 25Q64 33 56 47Q36 55 5 47Z','M6 42Q37 49 58 41M32 32Q40 39 35 50','M41 28Q48 23 54 30M20 30L26 28'],
  sabatons:[boot,tread+'M11 20H35M11 28H35M27 30V46M33 33V47M46 36V47','M15 14L30 12M16 24H31']
}
const hex=c=>'#'+c.toString(16).padStart(6,'0')
function fabricArt(cut,{color,pattern}){
  const [shape,detail,accent,shadow]=cuts[cut]
  return workshopArt(hex(scale(color,.72)+0x474747),hex(scale(color,.78)),shape,detail,accent,pattern,shadow)
}
for(const [key,{id,existing}] of recoverable){
  if(!existing&&cuts[key])illustrations.set(id,fabricArt(key,garments[key]))
}

// Keep at most one personalised drawing per cut, even across new games.
// The regular action bar only requests art when a cell actually changes.
const dyed=new Map()
export function packStamp(g,id,fallback,source){
  const cut=inventoryGear[id]
  if(!cuts[cut])return stamp(id,fallback)
  const fabric=source?fabricAt(g,source,id):g.fabrics?.[id]
  const base=fabric?null:g.wardrobe??survivorIdentity(g).state
  const cached=dyed.get(id)
  if(cached&&cached.color===fabric?.color&&cached.pattern===fabric?.pattern&&
    cached.seed===base?.seed&&cached.preset===base?.preset)return cached.art
  const art=fabricArt(cut,fabric??garmentFabric(base,cut))
  dyed.set(id,{color:fabric?.color,pattern:fabric?.pattern,seed:base?.seed,preset:base?.preset,art})
  return art
}

// A paper band identifies the shelf-stable version of a familiar ration.
for(const [id,art] of Object.entries({orchard:'pear',trailcakes:'crackers',driedfish:'cookedfish',relish:'marmalade'})){
  illustrations.set(id,illustrations.get(art).replace('class="painted"','class="painted preserved"'))
}

for(const [i,id] of ['burst','falcon','comet','sword','grenade','book'].entries()){
  illustrations.set(id,`<i aria-hidden="true" class="painted" style="background-image:var(--depot);background-size:300% 200%;background-position:${i%3*50}% ${i>=3?100:0}%"></i>`)
}

// The 14 × 14 sheet is packed in save-number order by tools/armory-art.mjs.
for(const id of Object.keys(weapons)){
  const i=Number(id.slice(2))-1
  const x=(i%14)*100/13,y=Math.floor(i/14)*100/13
  illustrations.set(id,`<i aria-hidden="true" class="painted" style="background-image:var(--armory);background-size:1400%;background-position:${x}% ${y}%"></i>`)
}
