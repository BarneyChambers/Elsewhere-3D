import {hash,random,dist2} from './geo.js'
import {regionalGoods} from './stock/regional-food.js'
import {packetNames} from './food/garden.js'
import {withinReach} from './vicinity.js'
import {transcribe} from './finds.js'
import {companies} from './companies.js'
import {items} from './items.js'
import {storedCount,roomFor} from './packing.js'
import {dyeLots,dyeKey,withDye} from './wardrobe/fabric-stack.js'

// Neighbourhood exchanges have a fixed opening float, a request and a few
// lines of stock. The machine can't restock by unloading a tile or a save.
const staple='water bread bandage soap coffee flour tea gloves matches chocolate seed thread cell'
const catalogue={
  coffee:'coffee milk latte sugar juice lemonade pastry cocoa blackTea honey',pub:'cheese crackers soda sausage sandwich juice bread',
  restaurant:'pie soup omelette curry tomato onion rice pasta salt spices oil stockCube paste lentils splitPeas pepper chilli aubergine courgette',grocery:'potato apple tomato sugar eggs milk carrot flour pasta tuna nutSpread chickpeas sweetcorn peaches vinegar nuts barley cucumber broccoli cauliflower spinach',
  bakery:'flour bread pastry tart pie sugar eggs butter yeast cream raisins cornmeal',butcher:'sausage steak fish skewers eggs roast chicken bacon',
  medical:'tablets tonic soap bandage firstbox salve wrap kit gauze ankleWrap wristSplint plasters coldPack travelDrops',clothes:'cargo scarf gloves jacket satchel coat boots sewing',
  salon:'perfume soap salve sewing cloth scarf',electronics:'radio cell camera cassette parts wire fuse',
  auto:'service fuel wrench scrap wire parts gloves jack spare chains wax airhorn handbook',hardware:'wrench tape gloves scrap matches wood wire',
  office:'watch book cassette tape compass camera',books:'book camera cassette binoculars compass',
  florist:'bouquet compost seed herbs greens apple '+packetNames.join(' '),gift:'watch camera perfume scarf bouquet chocolate',
  farm:'potato eggs milk sugar compost seed worms carrot cabbage leek pumpkin radish strawberry runner beetroot parsnip',transit:'binoculars compass satchel watch book water',
  hotel:'soap perfume water coffee chocolate bandage',bank:'watch binoculars compass book satchel'
}
const requests=['scrap','coffee','soap','herbs','book','radio','seed','berries','cloth','wire','ticket','bouquet','fish','thread','apple','cassette','freshfish','soup','lemonade']
const price={camera:22,watch:14,compass:11,binoculars:17,wrench:8,cell:6,soap:3,radio:8,kit:12,service:15,
  plasters:2,gauze:3,fieldPad:5,wristSplint:8,shinBrace:9,ribBrace:9,foilSheet:7,fingerTape:2,breather:3,
  fuel:11,coat:14,boots:9,gloves:6,vest:13,trainers:7,pack:18,ruck:25,cargo:11,jacket:12,satchel:7,book:6,
  yeast:2,salt:2,stockCube:2,honey:5,chicken:6,bacon:5,tuna:4,cream:4,nuts:4,nutSpread:5,oil:4,
  satay:8,panChicken:8,chickenSoup:7,baconEggs:7,dal:7,pastaBake:8,barleyStew:7,pilaf:7,chowder:7,
  steak:6,sausage:5,omelette:6,curry:9,soup:6,pie:7,tart:7,bandage:3,water:2,berries:2,wire:2,scrap:2,rag:1,cloth:2,seed:2,wood:2}
const ordinary=staple.split(' ')
export const tradable=k=>Object.hasOwn(items,k)&&!items[k].throwable&&!items[k].place&&k!=='coins'&&!['gun','blade'].includes(items[k].slot)&&
  !['fuse','ammo','grenade','token','dirty','empty','lure','board'].includes(k)
export const costOf=k=>price[k]||(items[k].value?Math.max(2,Math.round(1.4*items[k].value)):items[k].group==='Care'?5:3)
export const bidFor=(ticket,k)=>Math.max(1,Math.floor(costOf(k)*.48))+(ticket.wanted===k?2:0)

export function localCounter(g){
  if(g.room&&(!g.room.counter||g.room.level))return null
  return g.space.nearby(g.p,'containers',2.75,g.room).find(f=>f.counter&&(g.room||f.court)&&withinReach(g,f,g.room))||null
}
export function countersNearby(g){
  return g.space.nearby(g.p,'containers',580).filter(f=>f.counter).sort((a,b)=>dist2(g.p,a.p)-dist2(g.p,b.p)).slice(0,6)
}
export function marketDay(g,counter){
  const day=g.day,prior=g.trades[counter.id]
  if(prior?.day===day)return prior
  const r=random(hash(counter.id+'/exchange/'+day,g.seedInt))
  const shelf={}
  const draw=(pool,count)=>{
    const available=pool.filter(k=>tradable(k)&&!shelf[k])
    for(let i=0;i<count&&available.length;i++){
      const [key]=available.splice(Math.floor(r()*available.length),1)
      shelf[key]=costOf(key)>=7?1:r.int(2,4)
    }
  }
  const regional=counter.region&&regionalGoods(counter)
  // One slot in the ordinary assortment rotates through nearby staples.
  // Do not grow the till, change the number of offers or refill a sale.
  if(regional)draw(regional.local,1)
  draw((catalogue[counter.place]||staple).split(' '),regional?3:4)
  const shop=companies[counter.company]
  if(shop)draw(shop.products,1)
  draw(ordinary,shop?1:2)
  const wanted=r.pick(requests.filter(k=>!shelf[k]&&tradable(k)))
  return {day,wanted,shelf,float:r.int(12,22)}
}
const spares=(g,k)=>storedCount(k,g.bag,g.equip,g.testKit,g.loan,g.loanCount)
export function saleList(g){
  return Object.keys(g.bag).filter(k=>tradable(k)&&spares(g,k)>0)
}

// Only the copies in pocket cells may be traded. The first dye describes
// the worn copy. The exchange must never change it to reach a spare.
export function saleLots(g,k){
  if(!tradable(k))return []
  let count=spares(g,k)
  if(!count)return []
  const f=g.fabrics?.[k]
  if(!f)return [{count}]
  const rows=[]
  let worn=g.equip[items[k].slot]===k
  for(const dye of dyeLots(f,g.bag[k])){
    const n=Math.min(count,dye.n-Number(worn))
    if(n>0)rows.push({dye,key:dyeKey(dye),count:n})
    count-=n
    worn=false
    if(!count)break
  }
  return rows
}

export function quote(g,ticket,k,selling=false,dye){
  if(!tradable(k))return {error:'Unavailable'}
  const amount=selling?bidFor(ticket,k):costOf(k)
  const delta=selling?{[k]:-1,coins:amount}:{coins:-amount,[k]:1}
  let error='',lot
  if(selling){
    const lots=saleLots(g,k)
    lot=dye===undefined?lots[0]:lots.find(row=>row.key===dye)
    if(!lot)error=dye===undefined?'Not in pack':'Fabric no longer available'
    else if(amount>ticket.float)error='Till empty'
  }else if(dye!==undefined)error='Unavailable'
  else if(!(ticket.shelf[k]>0))error='Sold out'
  else if(!(g.bag.coins>=amount))error='Need '+(amount-(g.bag.coins||0))+' more'
  return {amount,delta,error:error||roomFor(g,delta),...lot?.key&&{key:lot.key}}
}
export function exchange(g,k,selling=false,dye){
  const counter=localCounter(g)
  if(!counter)return false
  const current=marketDay(g,counter),{amount,delta,error,key}=quote(g,current,k,selling,dye)
  if(error){g.message(error);return false}
  if(!withDye(g,k,key,()=>g.exchange(delta)))return false
  if(!selling){
    current.shelf[k]--
    // Buying a letter from a counter earns the same lead as picking one up.
    transcribe(g,counter,k)
  }
  current.float-=delta.coins
  g.trades[counter.id]=current
  g.stats.traded=(g.stats.traded||0)+1
  g.sound(selling?'stow':'take',null,1,undefined,{item:k})
  g.message((selling?'Sold ':'Bought ')+items[k].name+'  ·  '+amount+(amount===1?' coin':' coins'))
  g.checkMission()
  return true
}
