import {items} from '../items.js'
import {guns} from '../field-kit.js'
import {inventoryGear,recoverable} from '../wardrobe/ratings.js'
import {presets} from '../wardrobe/catalogue.js'
import {sourceIndex} from './sources.js'
import {equipmentHint} from './locations.js'

const plain=value=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
const slots={
  back:'backpack',sling:'shoulder bag',shirt:'shirt',mid:'mid layer',body:'outerwear jacket',armour:'body armour',
  feet:'shoes boots',legs:'trousers pants',hands:'gloves',head:'hat helmet',eyes:'glasses eyewear',face:'mask',
  base:'base layer',suit:'one piece',wrist:'watch',waist:'belt',neck:'neckwear'
}
export function shelfGroup(item){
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
    const tags=[...sources.values()].flatMap(values=>[...values])
    const garment=inventoryGear[id]?'outfit uniform '+(slots[item.slot]??item.slot):''
    return {id,group,name:plain(name),sources,search:plain([name,group,guns[id]?.family,garment,careTerms(item),...tags].join(' '))}
  })
  return records
}

// A query for “chef hat” can match the chef’s toque even when the player
// has never seen that item. Prefer a name hit to a supplier or outfit hit.
export function matchingGoods({query='',group='',scope='',leads,bag}){
  const phrase=plain(query),words=phrase.split(' ')
  const direct=[],related=[]
  for(const row of guideItems()){
    if(group&&row.group!==group)continue
    if(scope==='local'&&!leads.has(row.id)||scope==='carried'&&!bag[row.id])continue
    if(!words.every(word=>row.search.includes(word)))continue
    if(row.name.includes(phrase))direct.push(row)
    else related.push(row)
  }
  return direct.concat(related)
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
