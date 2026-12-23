import {items} from '../items.js'
import {guns} from '../field-kit.js'
import {inventoryGear,recoverable} from '../wardrobe/ratings.js'
import {offcuts} from '../wardrobe/offcuts.js'
import {presets} from '../wardrobe/catalogue.js'
import {sourceIndex} from './sources.js'
import {equipmentHint} from './locations.js'
import {plain,roadMatches} from './road-guide.js'

const slots={
  back:'backpack',sling:'shoulder bag',shirt:'shirt',mid:'mid layer',body:'outerwear jacket',armour:'body armour',
  feet:'shoes boots',legs:'trousers pants',hands:'gloves',head:'hat helmet',eyes:'glasses eyewear',face:'mask',
  base:'base layer',suit:'one piece',wrist:'watch',waist:'belt',neck:'neckwear'
}
export function shelfGroup(item){
  if(item.souvenir)return 'Keepsakes'
  if(item.costume)return 'Costumes'
  if(inventoryGear[item.id])return 'Clothing'
  if(equipmentHint(item.id))return 'Weapons'
  return item.group
}

const recovery={
  heal:'health healing',injury:'injury injuries wound treatment',bleed:'bleeding blood dressing',pain:'pain relief',
  infection:'infection fever',illness:'illness sickness',strain:'strain exercise',stress:'stress nerves',
  warmth:'warmth cold',energy:'energy fatigue',mood:'mood spirits'
}
function careTerms(it){
  if(it.group!=='Care')return ''
  const effects=Object.entries(recovery).filter(([key])=>it[key]).map(([,words])=>words)
  return ['first aid',it.site,...effects].join(' ')
}

let records
export function guideItems(){
  if(records)return records
  const index=sourceIndex()
  records=Object.values(items).map(item=>{
    const {id,name}=item,group=shelfGroup(item)
    const sources=index.get(id)??new Map()
    // A material can come from several unrelated cuts. Listing them all
    // in ordinary search suggests twine for “chef hat”.
    const tags=[...sources].flatMap(([label,values])=>label==='Unpick'?[]:[...values])
    const garment=inventoryGear[id]?'outfit uniform '+(slots[item.slot]??item.slot):''
    const unpick=offcuts[id]?plain('unpick spare fabric '+Object.keys(offcuts[id]).map(k=>items[k].name).join(' ')):''
    if(item.salvage)tags.push('dismantle recover salvage',...Object.keys(item.salvage).map(k=>k+' '+items[k].name))
    return {id,group,name:plain(name),sources,unpick,search:plain([name,group,guns[id]?.family,garment,item.printed?'paper printed journal read':'',careTerms(item),...tags].join(' '))}
  })
  return records
}

// A query for “chef hat” can match the chef’s toque even when the player
// has never seen that item. Prefer a name hit to a supplier or outfit hit.
export function matchingGoods({query='',group='',scope='',leads,bag,parcels,offers}){
  const {text:phrase,matches,exact}=roadMatches(query),words=phrase.split(' ')
  const direct=[],models=[],related=[],salvaging=words.includes('unpick')
  for(const row of guideItems()){
    if(group&&row.group!==group)continue
    if(scope==='local'&&!leads.has(row.id)||scope==='carried'&&!bag[row.id]||scope==='parcels'&&!parcels?.has(row.id))continue
    if((scope==='buy'||scope==='sell')&&!offers?.[scope]?.has(row.id))continue
    if(row.name.includes(phrase))direct.push(row)
    else if(matches.has(row.id))models.push(row)
    else if(!exact&&words.every(word=>row.search.includes(word)||salvaging&&row.unpick.includes(word)))related.push(row)
  }
  return direct.concat(models,related)
}

export function carriedSalvage(bag,id){
  return Object.keys(bag).filter(key=>bag[key]>0&&items[key]?.salvage?.[id])
    .sort((a,b)=>items[b].salvage[id]-items[a].salvage[id]||items[a].name.localeCompare(items[b].name))
}

export function outfitPieces(id){
  const cut=inventoryGear[id]
  if(!cut||recoverable.get(cut)?.id!==id)return []
  const groups=[]
  for(const preset of presets){
    if(preset.stagewear||!preset.items.includes(cut))continue
    const ids=preset.items.map(key=>recoverable.get(key)?.id).filter(Boolean)
    if(ids.length>1)groups.push({name:preset.name,ids})
  }
  return groups
}

const order=['Keepsakes','Clean clothing','Equipment','Suppliers','Sealed stores','Rare encounter','Complete costume','Gather','Grow',
  'Unpack','Salvage','Regional kitchens','Make','On tables','Unpick','Specialists','Look in','Recover','Shops and services','For sale','Street stalls','Household yards',
  'Recordings','Vehicle boots','Bikes','Stockrooms','Occasional deliveries','Infected pockets']

// Keep every source in the index available, even when a new kind hasn't
// been given an editorial priority. Outfit names have their own selector.
export function sourceGroups({id,sources},query=''){
  const vehicles=roadMatches(query).matches.get(id)??[]
  if(vehicles.length){
    sources=new Map(sources)
    for(const group of new Set(vehicles.map(v=>v.label))){
      const names=vehicles.filter(v=>v.label===group).map(v=>v.name)
      sources.set(group,new Set([...names,...sources.get(group)??[]]))
    }
  }
  const words=plain(query).split(' ').filter(Boolean)
  const rank=label=>{
    const text=plain(label)
    return words.reduce((score,w)=>score+Number(text.includes(w)),0)
  }
  const groups=[]
  for(const [label,values] of sources){
    if(label==='Worn with')continue
    const entries=[...values].map(name=>({name,score:rank(name)})).sort((a,b)=>b.score-a.score)
    const first=order.indexOf(label)
    groups.push({label,list:entries.map(e=>e.name),score:entries[0].score,priority:first<0?order.length:first})
  }
  return groups.sort((a,b)=>b.score-a.score||a.priority-b.priority)
}
