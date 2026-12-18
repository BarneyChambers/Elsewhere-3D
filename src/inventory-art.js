import {weapons} from './field-kit.js'
import {recordings} from './recordings.js'
import {icon} from './icons.js'
import {rewards} from './professions.js'
import {costumes} from './wardrobe/costume-loot.js'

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
function workshopStamp(id,light,dark,shape,detail,accent=''){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'+
    '<linearGradient id="g" x2="55%" y2="90%"><stop stop-color="'+light+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient>'+
    '<g stroke-linejoin="round" stroke-linecap="round"><path d="'+shape+'" stroke="#382a21" stroke-width="2.2" fill="url(#g)"/>'+
    '<path d="'+detail+'" stroke="#35281f" stroke-width="1.7" opacity=".72" fill="none"/>'+
    '<path d="'+accent+'" stroke="#fff1c2" opacity=".84" stroke-width="2.3" fill="none"/></g></svg>'
  illustrations.set(id,'<i aria-hidden="true" class="painted" style="background-image:url(data:image/svg+xml,'+encodeURIComponent(svg)+');background-size:contain"></i>')
}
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
