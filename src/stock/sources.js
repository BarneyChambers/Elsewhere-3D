import {offcuts} from '../wardrobe/offcuts.js'
import {sewAtTable} from '../wardrobe/pattern-book.js'
import {souvenirs,souvenirAt} from '../souvenirs.js'
import {venues} from '../venues/sites.js'
import {tableItems} from './drop-table.js'
import {roadFinder} from './road-guide.js'
import {orders,amountText} from '../forecourt/orders.js'
import {vehicleStock} from './transport.js'
import {cargoFor} from '../delivery.js'
import {mementos,homeDeliveries,travel,extrasFor,possibleExtras,privateStorage,uniformCase,extraLuggage} from './extras.js'
import {markets} from '../food/seasonings.js'
import {restaurants} from './kitchens.js'
import {counters,specialistCounters} from './merchants.js'
import {possibleRegion,locality,regionalTables,cuisines,cuisineNames} from './regional-food.js'
import {displays} from './displays.js'
import {gatheringFor,harvests} from './gathering.js'
import {wildPicks} from '../wild-signs.js'
import {dist2} from '../geo.js'
import {newGrowth} from '../fieldwork.js'
import {items,preparations} from '../items.js'
import {outfits,rewards} from '../professions.js'
import {classics} from '../classics.js'
import {companies} from '../companies.js'
import {yardFinds} from '../yard-finds.js'
import {stalls} from '../yard-stock.js'
import {recordings} from '../recordings.js'
import {inventoryGear,recoverable} from '../wardrobe/ratings.js'
import {presets} from '../wardrobe/catalogue.js'
import {pools,storageDraw} from './supplies.js'
import {trades,homes,wild,fittings,motoring,fixtureStock} from './fixtures.js'
import {specialties,specialtyFor} from './specialties.js'
import {ranges,acceptsClothes} from './workwear.js'
import {homeSafe,safePistols} from './home-safe.js'
import {equipmentHint,surfaceEquipment,nearbySources} from './locations.js'
import {militaryCases,militaryLine} from './military.js'

export const workplaces={
  kitchen:'Restaurant kitchens, bakeries and butchers',service:'Pubs and bars',takeaway:'Takeaways and ice cream counters',
  coffee:'Coffee shops',workshop:'Garages and cycle shops',courier:'Cycle depots',mail:'Post offices and sorting halls',
  ramp:'Air cargo terminals',ship:'Ferry terminals and lighthouses',patrol:'Police stations',turnout:'Fire stations',
  security:'Banks and courts',medical:'Hospitals and clinics',surgery:'Dentists',rescue:'Emergency departments',
  lab:'Laboratories and pharmacies',trade:'Factories and workshops',power:'Power stations and signal depots',
  field:'Farms and stables',forestry:'Weather stations and refuges',games:'Sports centres',boxing:'Boxing clubs',
  climbing:'Climbing centres',pool:'Swimming pools',athletic:'Gyms and dance studios',diving:'Aquariums',
  event:'Theatres and cinemas',reception:'Hotels and hostels',cold:'Cold stores',rail:'Clothing shops',
  shoes:'Shoe shops',wardrobe:'Bedroom wardrobes',hall:'Hall stands'
}
export const tradeNames={
  coffee:'Coffee shops',pub:'Pubs',restaurant:'Restaurants',grocery:'Grocers',bakery:'Bakeries',
  butcher:'Butchers',medical:'Clinics',clothes:'Clothes shops',salon:'Hair salons',
  electronics:'Electronic shops',auto:'Auto shops',hardware:'Hardware stores',office:'Offices',
  civic:'Civic halls',books:'Bookshops',school:'Schools',laboratory:'Laboratories',pavilion:'Sports halls',
  florist:'Florists',gift:'Gift shops',farm:'Farm stores',transit:'Stations',hotel:'Hotels',bank:'Banks'
}
export const fittingNames={
  kitchen:'Kitchen drawers',larder:'Pantry shelves',kitchenPrep:'Kitchen worktops',cold:'Refrigerators',
  pantry:'Home fridges',dairy:'Bakery fridges',chilledMeat:'Butcher’s fridges',drinks:'Drinks fridges',
  dispensary:'Medical fridges',paper:'Desks and files',mail:'Mailboxes',books:'Bookcases',till:'Tills',
  boxOffice:'Cinema box offices',quay:'Ferry desks',drawers:'Cabinets',counter:'Counters',rescue:'Fire stations',uniform:'Police lockers',
  outdoors:'Sporting goods shops',cargo:'Cargo pallets',garage:'Garage benches',luggage:'Travel trunks'
}
// Untagged gathering pools survive for older fixtures. Only named
// harvests are generated now, and those describe their own sources.
const oldWild=new Set(['woodland','berry','crops'])
const poolNames={
  home:'Homes',wash:'Washstands',
  medical:'First aid lockers',parts:'Parts cases',tools:'Tool chests',food:'Food stores',garden:'Gardens',
  clothes:'Wardrobes',library:'Bookcases',scrap:'Scrap piles',car:'Vehicles',bag:'Travel bags',crate:'Supply crates'
}
// Invert the physical manifests, including quantity-limited clothing lines.
// Only eligibility is needed. Looking for a uniform must never choose its
// actual wearer, consume a roll or inspect a closed container.
function clothingIds(line){
  const ids=new Set()
  for(const n of line.presets)for(const cut of presets[n-1].items){
    const p=recoverable.get(cut)
    if(p&&(!line.slots.length||line.slots.includes(p.slot)))ids.add(p.id)
  }
  for(const cut of line.spares??[])ids.add(recoverable.get(cut).id)
  return [...ids]
}
const inventoryBy=(catalogue,identify)=>Object.fromEntries(Object.entries(catalogue)
  .map(([key,entry])=>[key,[...new Set(identify(entry))]]))
const uniforms=inventoryBy(ranges,clothingIds)
const vehicleItems=inventoryBy(vehicleStock,tableItems)
const specialtyItems=inventoryBy(specialties,tableItems)
const harvestItems=inventoryBy(harvests,t=>[...tableItems(t),...Object.keys(t.regrowth)])
const loose=offer=>offer.stock.flatMap(bundle=>bundle.split(' '))
const stallItems=inventoryBy(stalls,loose),yardItems=inventoryBy(yardFinds,loose)
const music=recordings.map(r=>r.id)
stallItems.records=stallItems.records.filter(id=>id!=='cassette').concat(music)

let index
export function sourceIndex(){
  if(index)return index
  const result=new Map()
  const add=(ids,group,label)=>{
    if(!label)throw Error('Missing source description in '+group)
    for(const id of ids){
      if(!result.has(id))result.set(id,new Map())
      const groups=result.get(id)
      if(!groups.has(group))groups.set(group,new Set())
      groups.get(group).add(label)
    }
  }
  for(const [key,ids] of Object.entries(harvestItems))add(ids,'Gather',harvests[key].name)
  for(const {name,goods,where} of Object.values(wildPicks))
    add(Object.keys(goods),'Gather',name+' '+where+' · Journal → Trades')
  for(const [key,ids] of Object.entries(uniforms))add(ids,'Clean clothing',workplaces[key])
  for(const {id,title} of venues){
    const piece=souvenirs[id]
    if(piece)add([piece.id],'Keepsakes',title+(id==='bunker'?' · expedition reserve':' · main shelf'))
  }
  for(const [key,ids] of Object.entries(markets)){
    add(ids,'Regional kitchens',locality[key]+' region · Grocers, restaurants and home pantries')
    add(ids,'Occasional deliveries','Imported groceries at selected grocers')
    add(ids,'Shops and services',locality[key]+' region · Local grocery and restaurant counters')
  }
  for(const [cuisine,codes] of Object.entries(cuisines))for(const code of codes){
    const name=cuisineNames[cuisine]
    add(markets[code],'Regional kitchens',name)
    add(markets[code],'For sale',name)
  }
  for(const {shelf,chilled,bench,seller} of Object.values(restaurants)){
    add([...shelf,...chilled,...bench],'Regional kitchens',seller.label)
    add(seller.wares,'For sale',seller.label)
  }
  for(const {label,ids} of Object.values(regionalTables))add(ids,'For sale',label)
  for(const {label,ids} of Object.values(displays))add(ids,'On tables',label)
  for(const {wares,label} of [...Object.values(counters),...Object.values(specialistCounters)])
    add(wares,'For sale',label)
  for(const [key,ids] of Object.entries(specialtyItems))add(ids,'Specialists',specialties[key].name)
  for(const c of companies){
    add(c.products,'Suppliers',c.name)
    add(c.products,'For sale',c.name)
    add(c.stock,'Stockrooms',c.name)
  }
  for(const [key,ids] of Object.entries(fittings))add(ids,'Look in',fittingNames[key])
  for(const [key,ids] of Object.entries(trades))add(ids,'Shops and services',tradeNames[key])
  for(const {cost,take} of Object.values(orders))
    add(Object.keys(take),'Parts exchange','Map → Find a stocked parts exchange · 1 repair + '+amountText(cost))
  for(const [key,ids] of Object.entries(pools))if(!oldWild.has(key))add(ids,'Look in',poolNames[key])
  for(const [key,ids] of Object.entries(wild))if(!oldWild.has(key))add(ids,'Look in',poolNames[key])
  for(const [key,ids] of Object.entries(yardItems))add(ids,'Household yards',yardFinds[key].name)
  for(const [key,ids] of Object.entries(stallItems))add(ids,'Street stalls',stalls[key].name)
  for(const ids of Object.values(homes))add(ids,'Look in','Household shelves')
  add(storageDraw,'Look in','Clothes rails and bags')
  for(const [key,ids] of Object.entries(vehicleItems)){
    const row=vehicleStock[key]
    add(ids,row.kind==='car'?'Vehicle boots':'Bikes',row.name)
  }
  for(const [model,{tune}] of classics.entries()){
    const cargo=cargoFor({kind:'car',vehicle:true,model:model+4})
    if(cargo?.personal)add(cargo.personal,'Vehicle boots',tune.name)
  }
  for(const [kind,label] of [['car','Vehicle boots'],['bag','Travel bags']]){
    add(travel[kind],'Look in',label)
  }
  for(const [place,label] of Object.entries(tradeNames)){
    const {consignment}=extrasFor({place,fitting:'shelf'},trades[place])
    if(consignment)add(consignment,'Occasional deliveries',label)
  }
  add(mementos,'Look in','Household keepsakes')
  add(homeDeliveries,'Occasional deliveries','Household shelves')
  add(motoring.motor,'Look in','Motor suppliers')
  add(motoring.car,'Look in','Vehicle boots')
  add(motoring.hardware,'Look in','Hardware stores')
  add(music,'Recordings','Night Owl Radio, tape exchanges and vehicle boots')
  for(const [id,item] of Object.entries(items)){
    const weapon=equipmentHint(id)
    if(weapon)add([id],'Equipment',weapon)
    if(offcuts[id])add(Object.keys(offcuts[id]),'Unpick',item.name)
    if(item.salvage)add(Object.keys(item.salvage),'Salvage',item.name)
    if(item.packet)add([id],'Grow',items[item.packet].name+' in a vegetable plot')
    if(item.costume)add([id],'Complete costume','Defeat an infected wearing this rare costume')
  }
  add(['vaultRation'],'Sealed stores','Reserve relic cases at 32 m or deeper')
  add(['vaultSerum'],'Sealed stores','Bottom-level reserve relic cases at 40 m')
  for(const {name,ids} of Object.values(militaryCases)){
    add(ids.filter(id=>!equipmentHint(id)),'Sealed stores',name+' on the surface')
  }
  add(['clay','gravel','sand','rush'],'Gather','Stand on open ground and gather through Journal → Trades')
  add(['waterjar'],'Make','Fill a stoneware jar with two bottles in Journal → Trades')
  add(['water'],'Gather','Fill an empty bottle at a clean tap')
  add(['dirty'],'Gather','Fill an empty bottle from open water')
  add(['freshfish'],'Gather','Fish with a line and worms')
  add(['coldFire'],'Pack','Pack an extinguished campfire. Add timber after placing the ring.')
  add(['roadTin'],'Roadside','Stand beside a parked petrol vehicle. Open its storage and use 1 scrap to draw 1 L. Leave at least 0.5 L behind.')
  add(['spoiled'],'Salvage','Let perishable provisions spoil')
  add(['orange'],'Unpack','Open a citrus crate')
  for(const [role,{id}] of Object.entries(rewards))add([id],'Rare encounter',outfits[role].role)
  for(const {id,loot,role} of Object.values(outfits)){
    add(loot,'Infected pockets',role)
    if(rewards[id])add([rewards[id].id],'Recover','Defeat this rare infected and search their belongings')
  }
  for(const [id,cut] of Object.entries(inventoryGear)){
    if(recoverable.get(cut)?.id!==id)continue
    const names=presets.filter(p=>!p.stagewear&&p.items.includes(cut)).map(p=>p.name)
    add([id],'Recover','Search an infected wearing this piece')
    for(const name of names)add([id],'Worn with',name)
  }
  for(const {id,bench,fire,skill} of preparations)
    add([id],'Make',bench?'At a workbench':fire?'At a lit fire or stove':skill==='cook'?'Prepare cold':'By hand')
  for(const r of preparations)if(r.bench&&sewAtTable(r))add([r.id],'Make','Sewing rooms and tailors')
  index=result
  return index
}

const own=(data,key)=>Object.hasOwn(data,key)?data[key]:undefined
// Return possibilities only. Do not call peekLoot, use the world seed or
// present a player stash, emptied container or private delivery as a store.
export function surfaceGoods(f,regrown=false){
  if(f.metro||f.reserve||f.type==='stash'||f.kind==='infected')return
  if(regrown)return Object.keys(newGrowth(f))
  if(f.stall)return own(stallItems,f.stall)
  if(f.gathering&&gatheringFor(f))return harvestItems[f.gathering]
  if(f.pickup)return [f.pickup]
  if(homeSafe(f))return [...new Set(safePistols),'ammo']
  if(privateStorage(f))return
  if(f.military)return militaryLine(f)?.ids
  const clothes=f.workwear&&acceptsClothes(f)?uniforms[f.workwear]:null
  if(clothes&&uniformCase(f))
    return extraLuggage(f)?clothes.concat(storageDraw):clothes
  const tools=surfaceEquipment(f)
  const line=specialtyFor(f)
  const souvenir=souvenirAt(f)
  if(line)return specialtyItems[line].concat(clothes??[],tools??[],souvenir??[])
  const pool=fixtureStock(f)
  const plan=extrasFor(f,pool)
  const ids=[...(plan.transport?vehicleItems[plan.transport]:pool??own(yardItems,f.kind)??own(pools,f.kind)??[])]
  if(clothes)ids.push(...clothes)
  if(tools)ids.push(...tools)
  possibleExtras(plan,ids)
  possibleRegion(f,ids)
  if(souvenir)ids.push(souvenir)
  return ids
}

// Index the neighbourhood once per visit, even on every keystroke. Read
// the streets again before pinning, since another player can drive away.
export function supplyFinder(g,visit){
  const spots=g.space?.nearby?nearbySources(g,surfaceGoods,visit):new Map()
  const m=g.mission
  if(m?.shipment&&m.cache&&m.cachePos&&!m.claimed&&!Object.hasOwn(g.cache,m.cache)){
    const target={key:m.cache,p:m.cachePos,name:m.cacheName||'Relay supplies',
      distance:dist2(g.p,m.cachePos)}
    const supplies=['warden','ammo','fuse','cell']
    visit?.(target,supplies)
    for(const id of supplies)if(target.distance<(spots.get(id)?.distance??Infinity))spots.set(id,target)
  }
  return roadFinder(g,spots,surfaceGoods,visit)
}
export function supplyLeads(g,query=''){
  return supplyFinder(g)(query)
}
