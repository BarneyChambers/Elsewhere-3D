import {items,preparations} from '../items.js'
import {issued} from '../wardrobe/ratings.js'
import {canTrade} from './merchants.js'

// A price buys one portion, packet or piece of gear. Choose the shelf
// price of raw goods deliberately. A new raw material without a price
// fails the catalogue check instead of inheriting a generic price.
const stock={}
function band(coins,ids){
  for(const id of ids.split(' ')){
    if(!Object.hasOwn(items,id)||Object.hasOwn(stock,id))throw Error('Check the price of '+id)
    stock[id]=coins
  }
}

band(1,'worms rush gravel sand clay')
band(2,'cloth scrap wood wire seed herbs thread compost matches flax')
band(3,'rag tape soap line unfired brick')
band(4,'braid parts linen')
band(5,'crock pane batterycase')
band(6,'cell book')
band(8,'radio')
band(11,'fuel')
band(15,'service')
band(23,'powerStation')

band(2,'plasters yeast salt stockCube sugar flour barley')
band(3,'bandage gauze fingerTape tablets')
band(4,'wrap tonic salve ankleWrap coldPack heatPouch muscleRub breather boostGel feverStrip travelDrops')
band(5,'fieldPad comfortTin')
band(6,'chestWrap fieldTonic')
band(7,'rescueRoll')
band(8,'wristSplint')
band(9,'shinBrace ribBrace foilSheet')
band(12,'kit')
band(18,'serum')

band(2,'water berries greens apple pear lemon tomato onion potato carrot mushroom beetroot radish parsnip leek cabbage spinach cucumber courgette runner')
band(2,'wheat rawBarley rye oats rapeseed sugarBeet raspberry blackberry currant plum')
band(3,'soda cereal crackers rice lentils cornmeal splitPeas sweetcorn pasta chickpeas vinegar paste spices raisins')
band(3,'cauliflower broccoli aubergine pepper chilli pumpkin strawberry grapes blueberry mulberry peach guava fig')
band(3,'tarragon caraway maltVinegar dill nori ginger turmeric sumac basil semolina')
band(4,'beans fish chocolate freshfish eggs milk cheese coffee cocoa blackTea butter cream peaches tuna nuts')
band(4,'coconut cloudberry dates chestnuts walnuts hazelnuts dijon kraut yeastSpread paprika greenOlives soySauce')
band(4,'mustardOil jaggery piriPiri sweetSoy tamarind basmati cardamom buckwheat bulgur pepperPaste')
band(5,'sausage nutSpread honey oil pineNuts chanterelle lingonberryJam miso ghee tahini pickledMushrooms')
band(6,'steak chicken saltCod')
band(5,'bacon')
band(8,'waterjar')

band(6,'gloves')
band(7,'trainers satchel')
band(8,'wrench')
band(9,'boots')
band(11,'cargo compass')
band(12,'jacket')
band(13,'vest')
band(14,'coat watch')
band(17,'binoculars')
band(18,'pack')
band(22,'camera')
band(25,'ruck')

// Base prices for named recipes with established counter prices.
band(6,'omelette soup tart')
band(7,'pie chickenSoup baconEggs dal barleyStew pilaf chowder')
band(8,'satay panChicken pastaBake')
band(9,'curry')

export const specialOrder=2
export const floatRange={shop:[16,26],supplier:[23,32]}
const prepared=new Set(preparations.filter(r=>r.skill==='cook').map(r=>r.id))

// These are the same dry, unworn ratings used by the inventory. Dye,
// arrangement, repeated transfers and the survivor's own body cannot
// turn one copy into a premium version of the same cut.
function clothingPrice(gear){
  const protection=(gear.mitigation||0)*18+gear.chemical*6+gear.fireResistance*5
  const capacity=gear.storage*.12+(gear.carry||0)*.07
  const fabric=gear.durability*2+gear.weight*1.8+gear.waterproofing*4+(gear.insulation||0)*.55
  return Math.min(45,Math.round(3+fabric+protection+capacity))
}
function mealPrice(item){
  const portion=Math.max(0,item.food)/11+Math.max(0,item.water)/28
  const comfort=(item.warmth||0)/18+(item.energy||0)/10+(item.mood||0)/14
  const jar=item.returns==='crock'?stock.crock:0
  return jar+Math.min(11,Math.round(2+portion+comfort))
}
function price(item){
  const {id,value}=item
  if(stock[id])return stock[id]
  if(value)return Math.max(2,Math.round(1.4*value))
  if(issued[id])return clothingPrice(issued[id])
  if(item.sows)return 3
  if(item.group==='Provisions'&&prepared.has(id))return mealPrice(item)
}
const goods=Object.values(items).filter(canTrade)
export const prices=Object.fromEntries(goods.map(item=>[item.id,price(item)]))
export const costOf=id=>Object.hasOwn(prices,id)?prices[id]:0
export function bidFor(ticket,id){
  const cost=costOf(id)
  return cost?Math.max(1,Math.floor(cost*.48))+(ticket.wanted===id?specialOrder:0):0
}
