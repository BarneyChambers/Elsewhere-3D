import {recordings} from './recordings.js'
import {icon} from './icons.js'
import {rewards} from './professions.js'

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
for(const {id,art} of Object.values(rewards))illustrations.set(id,illustrations.get(art))
// A paper band identifies the shelf-stable version of a familiar ration.
for(const [id,art] of Object.entries({orchard:'pear',trailcakes:'crackers',driedfish:'cookedfish',relish:'marmalade'})){
  illustrations.set(id,illustrations.get(art).replace('class="painted"','class="painted preserved"'))
}

for(const [i,id] of ['burst','falcon','comet','sword','grenade','book'].entries()){
  illustrations.set(id,`<i aria-hidden="true" class="painted" style="background-image:var(--depot);background-size:300% 200%;background-position:${i%3*50}% ${i>=3?100:0}%"></i>`)
}
