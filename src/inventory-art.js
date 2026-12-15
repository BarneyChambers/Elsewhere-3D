import {icon} from './icons.js'

const sheets={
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
    const x=(i%n)*100/(n-1),y=Math.floor(i/n)*100/(n-1)
    illustrations.set(id,`<i aria-hidden="true" class="painted" style="background-image:var(--${name});background-size:${n*100}%;background-position:${x}% ${y}%"></i>`)
  }
}
export const stamp=(id,fallback='pack')=>illustrations.get(id)||icon(fallback)

for(const [i,id] of ['burst','falcon','comet','sword','grenade','book'].entries()){
  illustrations.set(id,`<i aria-hidden="true" class="painted" style="background-image:var(--depot);background-size:300% 200%;background-position:${i%3*50}% ${i>=3?100:0}%"></i>`)
}
