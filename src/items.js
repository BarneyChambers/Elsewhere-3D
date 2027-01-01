import {lamps,fireRadius} from './camp-light.js'
import {prepareVariants} from './recipe-variants.js'
export {contents} from './stock/supplies.js'
import {guns,gunIds,starterIds} from './field-kit.js'
import {blades} from './melee-kit.js'
import {ordnance} from './ordnance.js'
import {registerFood} from './provisions.js'
import {registerPantry} from './food/pantry.js'
import {registerKitchens} from './food/kitchens.js'
import {registerTearoom} from './food/tearoom.js'
import {registerPreserves} from './food/preserves.js'
import {registerMarkets} from './food/seasonings.js'
import {registerGarden} from './food/garden.js'
import {registerPatterns} from './wardrobe/pattern-book.js'
import {registerNotions} from './wardrobe/notions.js'
import {registerDyestuff} from './wardrobe/dyestuff.js'
import {registerCare} from './care.js'
import {registerSalvage} from './salvage.js'
import {registerWild} from './food/wild.js'
import {registerFields} from './food/milling.js'
import {registerProducts} from './products.js'
import {registerTrades} from './trade-goods.js'
import {registerTapes} from './recordings.js'
import {registerMotoring} from './motor-goods.js'
import {registerSouvenirs} from './souvenirs.js'
import {registerPapers} from './papers.js'
import {registerGoods} from './goods.js'
import {outfits,rewards} from './professions.js'
import {clamp} from './geo.js'
import {obstructingGear} from './wardrobe/loadout.js'
import {issued,recoverable} from './wardrobe/ratings.js'
import {costumes} from './wardrobe/costume-loot.js'
import {dress,stats} from './wardrobe/wardrobe.js'

export const items={}
// Direct pickup is allowed to fill an empty slot, never to swap gear.
export function autoWear(g,id,source){
  const item=items[id]
  return !!item?.slot&&!g.equip?.[item.slot]&&!obstructingGear(g.equip??{},id,item.slot)&&(item.recovered||id==='cargo'||
    (!source||!!source.outfit||!!source.workwear||source.kind==='dropped')&&!!item.fieldWear)
}
function item(id,name,group,weight,icon,properties={}){
  if(Object.hasOwn(items,id))throw Error('Duplicate item '+id)
  items[id]={id,name,group,weight,icon,...properties}
}
function provision(id,name,weight,food,water,note,extra={}){
  item(id,name,'Provisions',weight,water>food?'drop':'food',{food,water,note,...extra})
}
provision('water','Spring water',.5,0,38,'Clean water in a sealed bottle.',{returns:'empty'})
provision('dirty','Untreated water',.5,0,26,'May make you ill. Purify it at a fire.',{risk:44,returns:'empty'})
provision('soda','Orange soda',.35,7,23,'Sugar and a little caffeine.',{energy:6})
provision('beans','Tinned beans',.42,34,4,'Keeps indefinitely.')
provision('fish','Tinned mackerel',.24,29,-4,'Salty, but filling.')
provision('cereal','Dry oats',.27,24,-5,'Can be cooked as porridge.')
provision('crackers','Oat biscuits',.16,16,-3,'A dry ration.')
provision('chocolate','Chocolate',.1,15,0,'A quick boost.',{energy:14,mood:12})
provision('berries','Wild berries',.12,9,6,'Fresh fruit. Spoils after two days.',{perish:2880,mood:3})
provision('greens','Garden greens',.25,15,7,'Freshly harvested.',{perish:2880})
provision('bread','Bread',.28,25,-2,'A plain loaf. Eat now or split it for sandwiches.',{perish:2160})
provision('rice','Rice pouch',.3,17,0,'Makes a filling stew.')
provision('tea','Herbal tea',.38,2,28,'Warms you up and eases fatigue.',{warmth:26,mood:15,energy:9})
provision('stew','Camp stew',.63,67,17,'A hot meal for a long walk.',{warmth:20,mood:18,perish:1800})
provision('jam','Berry preserve',.25,34,2,'Lasts for weeks.',{mood:7})
provision('porridge','Porridge',.32,41,14,'A warming oat breakfast.',{warmth:13})
provision('freshfish','River fish',.46,18,0,'Cook before eating.',{perish:1440,risk:72})
provision('cookedfish','Grilled fish',.35,44,0,'Fresh from the fire.',{perish:2160,mood:8})
provision('spoiled','Spoiled food',.23,4,-4,'Use as compost or risk illness.',{risk:92})
const med=(id,name,w,note,fx)=>item(id,name,'Care',w,'cross',{note,...fx})
med('wrap','Cloth wrap',.06,'Slows bleeding. Restores 6 health.',{heal:6,bleed:1,injury:24})
med('bandage','Sterile bandage',.09,'Stops bleeding. Restores 17 health.',{heal:17,bleed:5,injury:48})
med('kit','First aid kit',.46,'Stops bleeding and restores 45 health.',{heal:45,bleed:5,pain:42,injury:100})
med('tablets','Pain relief',.05,'Reduces pain and restores 4 health.',{heal:4,pain:60})
med('salve','Herbal salve',.09,'Eases pain and reduces infection.',{infection:11,pain:18})
med('serum','Inhibitor',.22,'Reduces the fever by 65 points.',{infection:65})
med('tonic','Electrolyte salts',.11,'Helps with sickness and fatigue.',{illness:48,energy:12})
provision('vaultRation','Thermal field ration',.42,72,48,
  'A self-heating meal from a deep reserve or military HQ. Restores 40 warmth and 35 energy.',
  {exclusive:'reserve32',value:20,warmth:40,energy:35,mood:20})
med('vaultSerum','Trauma capsule',.19,
  'Sealed in the lowest reserve. Restores 75 health, stops bleeding and clears infection.',
  {exclusive:'reserve40',value:28,heal:75,bleed:100,infection:100,pain:65,injury:100})
for(const [id,name,w,note,icon='box'] of [
  ['cloth','Spare cloth',.12,'A dry strip of cotton.'],['scrap','Scrap metal',.34,'Workshop salvage.'],['wood','Timber',.62,'Patch a broken window up close or build shelter and storage.','tree'],
  ['wire','Wire',.13,'Useful for repairs.'],['tape','Duct tape',.13,'Binds fragile materials.'],['cell','Battery',.18,'Recharges a torch or radio. Powers a fridge for 12 hours during an outage.','bolt'],
  ['fuse','Relay fuse',.08,'A spare part for the emergency relay.','bolt'],['radio','Handheld radio',.42,'Use it to check the emergency broadcast.','radio'],
  ['empty','Empty bottle',.06,'Refill near water or a collector.','drop'],['fuel','Fuel can',1.4,'Refuel a vehicle beside its door.','fuel'],
  ['seed','Vegetable seeds',.02,'Sow in a garden plot.','tree'],['herbs','Wild herbs',.05,'For tea and salve.','tree'],
  ['thread','Twine',.09,'A strong binding.'],['soap','Soap',.13,'For clean bandages and washing clothes.'],['book','Field manual',.29,'Learn a permanent lesson in Journal → Trades, choose a focus in Journal → Skills or read for a random skill. Focus earns 50% more for at least four hours.','book'],
  ['service','Vehicle repair kit',1.12,'Restore 45% condition and patch one puncture beside a stopped vehicle.','craft'],
  ['parts','Electronic parts',.21,'Components for a radio or an emergency fuse.','bolt'],
  ['lure','Noise lure',.25,'Throw to draw infected and raider scouts to the sound.','sound'],['worms','Bait',.04,'Attracts fish.','food'],
  ['line','Fishing line',.12,'Fish at a river, lake or coast with bait.','drop'],['compost','Compost',.25,'Speeds up a growing plot.','tree'],
  ['matches','Matches',.03,'For lighting a campfire.','fire'],['rag','Old shirt',.26,'Can be torn into cloth.'],
  ['token','Station log',.03,'A page left by a radio operator.','book']
])item(id,name,'Supplies',w,icon,{note})
item('roadTin','Reserve petrol tin','Supplies',1.05,'fuel',{action:'Add 1 L',value:2,
  note:'Exactly one litre. Fill beside a parked petrol vehicle using 1 scrap. On foot, use at a stopped petrol vehicle with room in its tank.'})
for(const [id,name,slot,note,carry=0] of [
  ['satchel','Canvas satchel','back','A light shoulder bag with pockets for small supplies.',30],
  ['pack','Trail pack','back','A sturdy walking pack with room for tools and food.',80],
  ['ruck','Expedition pack','back','A large framed pack for the long road.',120],
  ['cargo','Cargo trousers','legs','Room for tools in the thigh pockets.'],
  ['jacket','Field jacket','body','Four patch pockets and a windproof lining.'],['vest','Padded vest','armour','Reduces incoming damage.'],
  ['coat','Insulated coat','body','Protects against cold and rain.'],['gloves','Work gloves','hands','Stronger strikes and less fatigue.'],
  ['trainers','Quiet shoes','feet','Your footsteps carry less far.'],['boots','Walking boots','feet','Running costs less stamina.']
]){
  const {weight,storage:slots}=issued[id]
  item(id,name,'Equipment',weight,'pack',{slot,note,slots,carry})
}
for(const [id,name,w,note] of [
  ['wall','Barricade',2.1,'Block a path. Infected can break through.'],['board','Door boards',1.26,'Seal a closed door or patch a broken window.'],
  ...Object.entries(lamps).map(([id,l])=>[id,l.name,l.weight,
    'No new infected within '+l.radius+' m on this level. Stays lit without fuel. Infected can still walk in.']),
  ['fire','Campfire',1.25,'Burns for 7 hours. Cook, boil water and keep warm. While lit, prevents infected spawning within '+fireRadius+' m.'],
  ['coldFire','Cold fire ring',.59,'Place outdoors. Add one timber to cook and keep warm for 7 hours. No matches needed.'],
  ['bedroll','Bedroll',.94,'Sleep up to 4 hours without using food or water. Cold can wake you early.'],
  ['stash','Storage crate',1.45,'Leave supplies in a persistent container.'],['collector','Rain barrel',1.72,'Collect fresh water in rain.'],
  ['plot','Vegetable plot',.83,'Grow food and harvest seeds.'],['snare','Hindrance mat',1.13,'Slows the infected and wears down.']
])item(id,name,'Camp',w,'camp',{note,place:true})
item('powerStation','Battery station','Supplies',1.56,'bolt',{action:'Connect to floor',
  note:'Connect indoors during a power cut or up to 12 hours before it. Runs lights, hobs and fridges on this floor for 24 hours.'})
export const recipes=[]
function make(id,cost,n=1,fire=false,skill='craft',bench=false){
  recipes.push({id,cost,n,fire,skill,bench})
}
make('cell',{parts:2,wire:1,scrap:1},1,false,'craft',true)
make('powerStation',{cell:3,parts:2,wire:2,scrap:1},1,false,'craft',true)
make('ruck',{cloth:4,thread:3,tape:2,scrap:1},1,false,'craft',true)
make('jacket',{cloth:3,thread:2,rag:1},1,false,'craft',true)
provision('orchard','Dried orchard fruit',.16,24,-3,'Chewy slices of dried fruit. No fridge needed.',{mood:6})
provision('trailcakes','Trail oatcakes',.14,20,-4,'Oats and fruit pressed into a pocket ration.',{energy:6})
provision('driedfish','River flakes',.15,28,-8,'Fish dried with herbs or lemon. Keeps in a warm pack.',{})
provision('relish','Garden relish',.24,28,3,'A sharp onion preserve with tomato or carrot for the road.',{mood:7})
make('orchard',{apple:1,pear:1},1,true,'cook')
make('trailcakes',{berries:2,cereal:1},2,true,'cook')
make('driedfish',{freshfish:1,herbs:1},1,true,'cook')
make('relish',{tomato:2,onion:1,sugar:1},1,true,'cook')
make('cloth',{rag:1},3);make('thread',{cloth:2},2)
make('wrap',{cloth:1},1,false,'care')
make('bandage',{cloth:1,soap:1},2,false,'care')
make('kit',{bandage:2,tablets:1,tape:1},1,false,'care')
make('salve',{herbs:2,cloth:1},1,false,'care')
make('tonic',{herbs:1,water:1},1,false,'care')
make('service',{scrap:2,parts:1,tape:1},1,false,'drive')
make('lure',{scrap:1,empty:1},2)
make('line',{thread:1,wire:1})
make('fuse',{parts:1,wire:1})
make('radio',{parts:2,wire:1,cell:1})
make('satchel',{cloth:2,thread:1});make('cargo',{rag:2,thread:2})
make('pack',{cloth:4,thread:2,tape:1});make('vest',{cloth:3,scrap:2,tape:1})
make('coat',{rag:1,cloth:2,thread:1});make('gloves',{cloth:2,tape:1})
make('trainers',{cloth:2,thread:1,tape:1});make('boots',{trainers:1,scrap:1,tape:1})
make('bedroll',{cloth:3,thread:1});make('fire',{wood:2,matches:1})
make('lantern',{cell:1,wire:1,scrap:1})
make('markerLamp',{cell:1,wire:1,tape:1},3)
make('workLight',{lantern:2,parts:1,scrap:1},1,false,'craft',true)
make('lightMast',{workLight:1,powerStation:1,scrap:2},1,false,'craft',true)
make('wall',{wood:3,scrap:1});make('board',{wood:2,tape:1});make('stash',{wood:2,scrap:1})
make('collector',{scrap:3,tape:1,empty:1});make('plot',{wood:1,seed:1})
make('compost',{spoiled:1},2,false,'forage');make('snare',{wood:1,thread:1,wire:1})
make('water',{dirty:1},1,true,'cook')
make('stew',{beans:1,rice:1,water:1},2,true,'cook')
make('porridge',{cereal:1,water:1},1,true,'cook')
make('tea',{water:1,herbs:1},1,true,'cook')
make('jam',{berries:3},1,true,'cook')
make('cookedfish',{freshfish:1},1,true,'cook')
registerFood(provision,make)
registerGoods(item,make)
registerPapers(item)
registerSouvenirs(item)
registerMotoring(item,make)
registerTapes(item)
registerProducts(item,provision,make)
const workshops=registerTrades(item,provision,recipes)
registerPantry(provision,make)
registerMarkets(provision,make)
registerTearoom(provision,make)
registerKitchens(provision,make)
registerGarden(item,provision,make)
registerFields(item,provision,make)
registerWild(provision,make)
registerPreserves(items,provision,make)
registerCare(med,make)
registerSalvage(item)
registerDyestuff(item,make)
registerNotions(item,make)
registerPatterns(make)
export const preparations=prepareVariants(recipes,items,workshops)
export function recipesFor(g){
  const pack=g?.trailPack
  if(!pack?.enabled||!pack.data.recipes.length)return preparations
  return preparations.concat(pack.data.recipes.map((r,i)=>({
    id:r.product,key:'pack-'+i,edition:r.title,cost:r.cost,n:r.count,custom:true,
    fire:r.station==='heat',bench:r.station==='bench',skill:'craft'
  })))
}
export const recipeFor=(key,g)=>recipesFor(g).find(r=>(r.key??r.id)===key)
for(const [outfit,reward] of Object.entries(rewards)){
  const {id,weight,art,...props}=reward
  item(id,outfits[outfit].rare.name,props.slot?'Equipment':'Finds',weight,items[art]?.icon||'map',
    {...props,value:24,exclusive:outfit})
}
export const skills={fitness:'Fitness',craft:'Crafting',care:'First aid',cook:'Cooking',forage:'Foraging',stealth:'Stealth',fight:'Close combat',drive:'Driving'}
export const level=x=>Math.min(10,Math.floor(Math.sqrt((x||0)/8)))
export const weight=bag=>Object.entries(bag).reduce((sum,[k,n])=>sum+(items[k]?.weight??0)*n,0)
// A passenger receives the physical load, never the contents of a boot.
export const cargoWeight=(g,id)=>g.driveLoads?.get(id)??weight(g.cache[id]||{})
export const canMake=(bag,r)=>Object.entries(r.cost).every(([k,n])=>(bag[k]||0)>=n)
export function change(bag,k,n){
  if(!items[k]||!Number.isFinite(n))return
  const a=(bag[k]||0)+n
  if(a<=0)delete bag[k]
  else bag[k]=a
}
for(const id of gunIds){
  const {name,mass,note,familyName}=guns[id]
  item(id,name,'Equipment',mass,'bolt',{slot:'gun',note:starterIds.includes(id)?note:familyName+' · '+note})
}
item('ammo','Ammo pouch','Supplies',.009,'pack',{note:'A shared reserve for ranged equipment. Your pack total includes the units already loaded.'})
item('sword','Wayfarer sword','Equipment',.92,'bolt',{slot:'blade',note:'A chipped cavalry sword with a red silk knot. Chain sweeping cuts, guard and counter. Each swing costs stamina.'})
item('grenade','Orchard grenade','Supplies',.19,'lure',{note:'A battered green souvenir from the orchard depot. Assign to the action bar to throw one. It bounces, then explodes. Keep clear.'})
for(const {id,name,slot,existing} of recoverable.values()){
  if(existing){
    items[id].fieldWear=true
    continue
  }
  const {weight,storage:slots}=issued[id]
  const gear=issued[id],notes=[]
  if(gear.mitigation)notes.push('Reduces incoming damage by '+Math.round(gear.mitigation*100)+'%.')
  if(gear.rainShield)notes.push('Shields against rain and wind while in good condition.')
  if(gear.insulation)notes.push('Adds '+gear.insulation+'° of insulation.')
  if(slots)notes.push('Adds '+slots+' slots while worn.')
  if(gear.carry)notes.push('Carries an extra '+gear.carry+' kg.')
  if(slot==='suit')notes.push('Remove incompatible layers before fitting.')
  item(id,name,'Equipment',weight,'pack',{slot,slots,...gear.carry&&{carry:gear.carry},recovered:true,
    note:notes.join(' ')||'Wear this piece or keep it in your pack. The fabric retains its colour and print.'})
}
for(const {id,preset,name} of costumes){
  const mass=Math.round(stats(dress(preset)).weight*100)/100
  item(id,name,'Equipment',mass,'pack',{costume:preset,value:35,action:'Wear costume',
    note:'Super rare fancy dress from a fallen infected. Keep the set in your pack to wear it or mix its pieces in Journal → Condition → Wardrobe.'})
}
for(const [id,{name,mass,note,category}] of Object.entries(blades)){
  item(id,name,'Equipment',mass,'bolt',{slot:'blade',note:category+' · '+note})
}
for(const [id,{name,mass,note,category}] of Object.entries(ordnance)){
  item(id,name,'Supplies',mass,'lure',{throwable:true,note:category+' · '+note})
}
