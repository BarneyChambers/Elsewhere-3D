import {addRecording} from './recordings.js'
import {standStock} from './yard-stock.js'
import {hash,random} from './geo.js'
import {deliveryStock} from './delivery.js'
import {armory} from './armory.js'
import {companies} from './companies.js'
import {placeKind,homeStory} from './places.js'

// A shop is stocked by what it sells, then by the piece of furniture.
// Primary shelves carry at least one local speciality. A second stream
// never changes the location of the original survival supplies.
const trades={
  coffee:'coffee coffee sugar milk pastry latte brew chocolate',
  pub:'juice soda crackers juice cheese fish sandwich sausage lemonade',
  restaurant:'rice onion soup skillet tomato carrot mushroom greens curry',
  grocery:'apple pear apple tomato potato onion lemon milk eggs cheese carrot sugar flour',
  bakery:'bread pastry flour sugar eggs bread pie tart marmalade',
  butcher:'steak sausage sausage fish eggs freshfish steak',
  medical:'firstbox soap tablets tonic bandage wrap salve kit',
  clothes:'sewing thread scarf rag cloth trainers boots jacket cargo satchel',
  salon:'perfume soap cloth perfume sewing soap tonic salve',
  electronics:'cassette wire cell radio parts fuse camera',
  auto:'wrench scrap fuel service parts fuel wire tape gloves',
  hardware:'scrap gloves wood wire matches wrench tape thread parts',
  office:'letter diary postcard tape cell token book watch',
  civic:'book diary postcard watch compass bandage letter token',
  books:'book book diary letter postcard token tape compass',
  school:'book diary apple diary crackers postcard letter',
  laboratory:'book diary soap wire cell gloves water parts',
  pavilion:'cloth soap gloves water trainers jacket',
  florist:'bouquet seed herbs compost thread bouquet greens',
  gift:'postcard bouquet perfume watch scarf chocolate camera',
  farm:'carrot eggs milk potato seed apple compost worms thread onion',
  transit:'ticket ticket postcard compass book water radio cell',
  hotel:'soap cloth perfume postcard soda chocolate bandage',
  bank:'coins watch coins letter diary tape cell'
}
const homes={
  meal:'flour rice bread sugar beans soup apple cereal coffee',
  traveller:'compass ticket camera postcard water chocolate binoculars',
  letters:'postcard book diary thread letter watch',
  radio:'cassette parts wire fuse radio cell book',
  garden:'seed herbs compost onion greens carrot bouquet',
  medic:'bandage firstbox tablets wrap bandage soap tonic',
  birdwatch:'book apple berries water boots tea binoculars compass',
  sewingRoom:'thread thread cloth gloves scarf jacket sewing rag satchel',
  clocks:'watch parts wire wire coins cell parts',
  cards:'coins juice crackers chocolate letter coins',
  lateShow:'cassette parts cassette radio cell soda tape',
  bottling:'marmalade apple pear carrot sugar lemon sugar',
  pieDay:'flour apple eggs pear flour milk sugar tart',
  departure:'ticket postcard coins soap pack letter satchel',
  painter:'postcard rag postcard apple diary letter',
  seedlings:'seed seed water compost tomato potato onion mushroom'
}
const fridge='milk milk eggs cheese tomato steak juice sausage onion carrot mushroom pear greens apple'
const drawers='sewing rag scarf cloth thread gloves soap'
const office='diary book token tape letter postcard cell'
const wild={
  woodland:'mushroom herbs mushroom apple worms bouquet',
  berry:'berries berries apple pear',
  crops:'carrot potato onion tomato carrot potato',
  garden:'seed herbs bouquet compost tomato carrot',
  car:'wrench coins fuel cassette tape apple',
  library:office,bag:'diary letter apple sandwich postcard scarf watch',
  scrap:'wire coins cassette wrench'
}
const shopChances={shelf:1,market:.9,rack:.8,bench:.76,fridge:1,files:.74,desk:.73,bookcase:.62,
  till:1,industrial:.65,clothing:.86,counter:.74,pallet:.41,cabinet:.72,wardrobe:.69}
const asList=pool=>pool.split(' ')
for(const table of [trades,homes,wild])for(const k in table)table[k]=asList(table[k])
const cold=asList(fridge),wardrobe=asList(drawers),paper=asList(office)
const pantry=asList('milk eggs cheese apple sausage pear greens')
const till=asList('coins coins ticket letter cell')
const food=new Set(['grocery','pub','restaurant','butcher','coffee','bakery','farm'])

// Underground reserves supplement the normal bag, never reroll it.
// Curate from the playable roster so vaults cannot roll a starter pistol.
const responseGear=['fw030','fw060','fw069','fw091','fw094','fw099','fw190']
// Ordinary surface loot still spans the whole collection. Underground, swap
// the four heavy pieces in both the base roll and the civil defence draw.
const stationIssue={fw100:'fw099',fw180:'fw179',fw186:'fw185',fw187:'fw096'}
const serviceKits={
  bunker:{radio:1,trailcakes:2,book:1},power:{fuse:2,parts:3,wire:2},
  lab:{serum:1,tonic:2,kit:1},depot:{service:1,tape:2,gloves:1},
  drain:{boots:1,water:2,tonic:2},military:{grenade:1,lure:2,vest:1}
}

// A sealed case has one manifest for everyone. A survivor's forage skill
// and luck with the generic crate roll cannot change it before first use.
function reserveStock({stock,depth,reserve,id},seed){
  const r=random(hash(id+'/manifest',seed))
  if(stock==='aid')return {kit:1,bandage:2,water:1,[r.pick(['tonic','salve','tablets'])]:1}
  if(stock==='supply')return {ammo:r.int(26,38),cell:2,...serviceKits[reserve]}
  const rank=depth/8-2
  if(stock==='relic'){
    const bag={}
    if(depth===40)bag.vaultSerum=2
    if(depth>=32)bag.vaultRation=rank
    return {...bag,ruck:1,book:rank+1,kit:rank+1,serum:rank+1,coins:r.int(6,12)+rank*14}
  }
  const arms={}
  if(depth===40)arms[r.pick(['fw100','fw180'])]=1
  if(depth>=32)arms[r.pick(['fw186','fw187'])]=1
  arms[r.pick(responseGear)]=1
  return {...arms,ammo:[72,120,192,270][rank]+r.int(0,22),grenade:rank+2,vest:1,kit:1}
}
const relief={
  medical:['kit','serum'],food:['tonic','kit','cell','lure'],
  clothes:['boots','vest','ruck','trainers'],tools:['service','sword','gloves','lure'],
  parts:['cell','radio','fuse','lure'],crate:['vest','grenade','serum'],
  bag:['serum','kit','ruck','vest','book','lure']
}
export {trades,homes,wild,shopChances,cold,wardrobe,paper,pantry,till,food,responseGear,stationIssue,serviceKits,relief}

function metroStock(f,stock,seed){
  const r=random(hash(f.id+'/relief',seed))
  if(f.stock==='vaultArms'){
    stock(r.pick(responseGear));stock('ammo',r.int(76,110))
    stock('vest');stock('grenade',r.int(2,4));stock('kit')
  }else if(f.stock==='vaultRescue'){
    stock('ruck');stock('sword');stock('serum',2);stock('kit',2)
    stock('cell',r.int(2,4));stock('ammo',r.int(28,44))
  }else if(f.stock==='response'){
    stock(r.pick(responseGear));stock('ammo',r.int(24,42))
    stock(r.pick(['vest','ruck','kit','serum']))
  }else if(f.stock==='civilDefence'){
    stock('ammo',r.int(28,42));stock('kit');stock('serum')
  }else if(f.stock==='metro'){
    const extra=r.pick(relief[f.kind]??relief.bag)
    stock(extra,extra==='cell'?2:1)
    if(r()<.35)stock('ammo',r.int(8,17))
  }
}

export function identity(room){
  const place=placeKind(room)
  return place==='home'?homeStory(room):place
}
export function addStock(f,base,seed){
  if(f.stall)return standStock(f,seed)
  if(f.storage&&!f.vehicle&&f.fitting!=='fridge')return base
  if(f.pickup)return {[f.pickup]:1}
  if(f.metro&&f.reserve)return reserveStock(f,seed)
  const r=random(hash(f.id+'/stock',seed))
  const {place,fitting}=f
  const company=companies[f.company]
  const house=homes[place]
  const source=company?.stock||house||trades[place]
  const result={}
  const stock=(k,n=1)=>{
    if(f.metro&&Object.hasOwn(stationIssue,k))k=stationIssue[k]
    result[k]=(result[k]||0)+n
  }
  if(source){
    const main=fitting==='shelf'||fitting==='dispatch'
    let pool=source
    if(fitting==='fridge')pool=food.has(place)&&r()<.53?source:house?pantry:cold
    else if(fitting==='till')pool=till
    else if(fitting==='wardrobe'&&place!=='clothes')pool=wardrobe
    else if(['desk','bookcase','files'].includes(fitting)&&r()<.63)pool=paper
    if(r()<(main?1:shopChances[fitting]??.52)*(!house||main?1:.67)){
      const choice=r.pick(pool)
      stock(choice,choice==='coins'?r.int(2,6):1)
      if((main||fitting==='fridge'||fitting==='market')&&r()<(house?.32:.64)){
        const extra=r.pick(pool)
        if(extra!==choice)stock(extra)
      }
    }
    if(fitting==='till'&&!result.coins)stock('coins',r.int(1,4))
    if(main&&r()<(house?.014:.063))stock(r.pick(['watch','binoculars','camera','compass']))
  }else if(wild[f.kind]&&r()<.41){
    const id=r.pick(wild[f.kind]);stock(id,id==='coins'?r.int(1,4):1)
  }
  // Keep the established contents intact for existing seeds. Rear freight
  // and shop floor show different lines of the same business.
  if(company&&(fitting==='dispatch'||fitting==='shelf')){
    const line=hash((f.room||f.id.replace(/\/(dispatch|shelf)$/,''))+'/line',seed)&1
    stock(company.products[fitting==='dispatch'?1-line:line])
  }else if(f.kind==='car'&&r()<.18)stock(r.pick(['roadbook','toolroll','toolbox','flask','roadbook']))
  else if(f.kind==='bag'&&r()<.14)stock(r.pick(['postbag','bell','parcel','slides','silk']))
  else if(!company&&fitting==='shelf'&&r()<.079){
    const delivery={clothes:1,office:5,coffee:3,auto:0,electronics:7,hardware:2,gift:4,grocery:6}
    const seller=companies[delivery[place]]
    if(seller)stock(r.pick(seller.products))
    else if(house)stock(r.pick(['slides','shortbread','bell','orange','roadbook','parcel']))
  }
  if(f.stock==='drums')stock(r()<.36?'fuel':'scrap')
  if(f.stock==='reels')stock('wire',r.int(2,4))
  if(f.stock==='lumber')stock('wood',r.int(2,4))
  if(f.stock==='skids')stock(r.pick(['parts','tape','cloth','scrap','gloves']))
  if(f.stock==='civilDefence'){
    const reserve=random(hash(f.id+'/reserve',seed))
    stock(reserve.pick(Object.keys(armory)))
    stock('ammo',reserve.int(16,28))
    stock(reserve.pick(['vest','ruck','kit','serum']))
  }
  if(f.metro)metroStock(f,stock,seed)
  // An independent roll leaves the original shelf and delivery draws intact.
  const motor=f.company===0||place==='auto',car=f.kind==='car'
  if(motor||car||place==='hardware'){
    const roll=random(hash(f.id+'/motor',seed))
    if(roll()<(motor?.7:car?f.vehicle?.38:.21:.23)){
      const shelf=motor?'wax airhorn handbook chains spare jack chains spare dice':
        car?'dice pine eightball jack spare handbook wax airhorn chains':'jack chains'
      stock(roll.pick(asList(shelf)))
    }
  }
  deliveryStock(f,stock,seed)
  addRecording(f,seed,stock)
  for(const [id,n] of Object.entries(base))stock(id,n)
  return result
}
