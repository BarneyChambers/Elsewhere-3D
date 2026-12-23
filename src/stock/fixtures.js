import {cupboardStock} from '../food/preserves.js'
import {companies} from '../companies.js'
import {kitchenStock} from './kitchens.js'
import {lists,pools} from './supplies.js'

// Deliberate repeats give stock a weight without changing item IDs.
export const trades=lists({
  coffee:'coffee coffee sugar milk pastry latte brew chocolate blackTea honey cocoa',
  pub:'juice soda crackers juice cheese fish sandwich sausage lemonade nuts',
  restaurant:'rice onion soup skillet tomato carrot mushroom greens curry lentils splitPeas pasta oil spices stockCube paste',
  grocery:'apple pear tomato potato onion lemon milk eggs cheese carrot sugar flour water beans rice bread cereal fish pasta tuna sweetcorn peaches nutSpread chickpeas lentils cornmeal barley raisins nuts honey cabbage spinach cucumber radish broccoli',
  bakery:'bread pastry flour sugar eggs bread pie tart marmalade yeast flour raisins cornmeal cocoa',
  butcher:'steak sausage sausage fish eggs freshfish steak chicken bacon',
  medical:'firstbox soap tablets tonic bandage wrap salve kit serum serum gauze fieldPad wristSplint chestWrap ankleWrap',
  clothes:'sewing thread scarf rag cloth trainers boots jacket cargo satchel denim lining zipper buttons elastic',
  salon:'perfume soap cloth perfume sewing soap tonic salve breather',
  electronics:'cassette wire cell radio parts fuse camera tapeDeck tinSpeaker pagerShell retiredMeter wireCoil',
  auto:'wrench scrap fuel service parts fuel wire tape gloves dashboardClock loomBundle carHorn',
  hardware:'scrap gloves wood wood wire matches wrench tape thread parts mainsCord fuseBoard doorChime oldClamp trayHandle hingeSet safetyTape webbing buckle',
  office:'letter diary postcard tape cell token book watch coilPhone pagerShell deskFan',
  civic:'book diary postcard watch compass bandage letter token',
  books:'book book diary letter postcard token tape compass',
  school:'book diary apple diary crackers postcard letter',
  laboratory:'book diary soap wire cell gloves water parts',
  pavilion:'cloth soap gloves water trainers jacket boostGel fingerTape coldPack laces elastic',
  florist:'bouquet seed herbs compost thread bouquet greens strawberrySeeds pepperSeeds cucumberSeeds',
  gift:'postcard bouquet perfume watch scarf chocolate camera',
  farm:'carrot eggs milk potato seed apple compost worms thread onion leek parsnip runner pumpkin beetroot broccoli cauliflower cabbageSeeds runnerSeeds beetrootSeeds wheat rawBarley rye oats sugarBeet flax rapeseed '+cupboardStock.farm.join(' '),
  transit:'baggageTag travelDrops postcard compass book water radio cell',
  hotel:'soap cloth perfume postcard soda chocolate bandage breather',
  bank:'coins watch coins letter diary tape cell'
})
export const homes=lists({
  meal:'flour rice bread sugar beans soup apple cereal coffee matches water pasta chickpeas blackTea lentils',
  traveller:'compass ticket camera postcard water chocolate binoculars filmFlash oldGaiters',
  letters:'postcard book diary thread letter watch',
  radio:'cassette parts wire fuse radio cell book tapeDeck coilPhone',
  garden:'seed herbs compost onion greens carrot bouquet radishSeeds spinachSeeds',
  medic:'bandage firstbox tablets wrap bandage soap tonic plasters gauze',
  birdwatch:'book apple berries water boots tea binoculars compass',
  sewingRoom:'thread thread cloth gloves scarf jacket sewing rag satchel offcutBox darnKit goldDye amberDye linePrint checkPrint '+
    'woolYarn woolYarn denim hidePatch zipper elastic buttons batting lining duckCloth',
  clocks:'watch parts wire wire coins cell parts doorChime clockWorks twinBell',
  cards:'coins juice crackers chocolate letter coins',
  lateShow:'cassette parts cassette radio cell soda tape shortAerial oldHeadset deskFan slideProjector',
  bottling:'marmalade apple pear carrot sugar lemon sugar vinegar salt peaches honey crock '+cupboardStock.bottling.join(' '),
  pieDay:'flour apple eggs pear flour milk sugar tart butter yeast raisins',
  departure:'ticket postcard coins soap pack letter satchel',
  painter:'postcard rag postcard apple diary letter patchedApron paintFrame',
  seedlings:'seed seed water compost tomato potato onion mushroom parsnipSeeds aubergineSeeds leekSeeds'
})

export const fittings=lists({
  kitchen:'matches matches cloth rag soap sugar flour rice salt spices oil vinegar stockCube paste blackTea yeast',
  larder:'beans beans cereal rice matches bread crackers fish water pasta splitPeas barley lentils cornmeal nutSpread tuna chickpeas sweetcorn peaches',
  kitchenPrep:'cloth milk flour sugar apple carrot eggs water rice oil paste stockCube salt spices nuts raisins honey',
  cold:'milk milk eggs cheese tomato steak juice sausage onion carrot mushroom pear greens apple butter cream bacon chicken',
  pantry:'milk eggs cheese apple sausage pear greens juice water water butter cream bacon',
  dairy:'milk eggs eggs milk cheese milk juice cream butter',
  chilledMeat:'steak sausage sausage steak freshfish chicken bacon chicken',
  drinks:'soda juice soda lemonade juice cheese water',
  dispensary:'serum tonic serum salve feverStrip coldPack',paper:'diary book token tape letter postcard cell',
  mail:'letter letter postcard postcard parcelSlip',books:'book book book diary token',
  boxOffice:'boxStub boxStub boxStub tillRoll coins',quay:'ferryStub ferryStub tideTable',
  till:'coins coins coins tillRoll tillRoll',drawers:'sewing rag scarf cloth thread gloves soap matches cell tape',
  counter:'diary letter tape cell coins coins',rescue:'kit water bandage gloves radio cell boots foilSheet fieldPad rescueRoll ribBrace',
  uniform:'vest gloves radio cell bandage boots',outdoors:'matches gloves boots compass binoculars heatPouch boostGel webbing oiledCloth safetyTape',
  cargo:'scrap wire tape cloth parts gloves palletEnds crateBands',
  garage:'fuel service parts tape rag gloves wrench scrap dentedFlash dashboardClock tailLight trayHandle',luggage:'water crackers baggageTag soap sewing scarf cloth travelDrops'
})
export const wild=lists({
  woodland:'mushroom herbs mushroom apple worms bouquet',
  berry:'berries berries apple pear',
  crops:'carrot potato onion tomato carrot potato cabbage parsnip leek courgette beetroot radish pumpkin',
  garden:'seed herbs bouquet compost tomato carrot cauliflowerSeeds broccoliSeeds courgetteSeeds',
  car:'wrench coins fuel cassette tape apple',
  library:'diary book token tape letter postcard cell',bag:'diary letter apple sandwich postcard scarf watch',
  scrap:'wire coins cassette wrench'
})
export const shopChances={shelf:1,dispatch:1,market:.9,rack:.8,bench:.76,fridge:1,files:.74,desk:.73,bookcase:.62,
  till:1,industrial:.65,clothing:.86,counter:.74,pallet:.41,cabinet:.72,wardrobe:.69}
export const relief=lists({
  medical:'kit serum',food:'tonic juice cell water',clothes:'boots vest ruck trainers',
  tools:'service wrench gloves tape',parts:'cell radio fuse wire',crate:'vest radio bandage',
  bag:'book book kit ruck vest'
})
export const motoring=lists({
  motor:'wax airhorn handbook chains spare jack chains spare dice',
  car:'dice pine eightball jack spare handbook wax airhorn chains',hardware:'jack chains'
})
export const chillers={
  coffee:'dairy',bakery:'dairy',pub:'drinks',butcher:'chilledMeat',medical:'dispensary',
  laboratory:'dispensary',grocery:'cold',restaurant:'cold',farm:'cold'
}
const specialty={police:'uniform',rescue:'rescue',sporting:'outdoors'}
const written={desk:'paper',files:'paper',bookcase:'books',till:'till',counter:'counter'}
const drawerTrades=new Set(['hardware','electronics','auto','clothes','medical','salon','gift','florist','laboratory','bank'])
const kitchens=new Set(['coffee','bakery','butcher','pub','restaurant','grocery'])
const workTrades=new Set(['auto','electronics','hardware','medical','laboratory','farm','florist','clothes'])
const homeDrawer=new Set(['letters','medic','sewingRoom','clocks','cards','painter','radio'])
const lookup=(table,key)=>Object.hasOwn(table,key)?table[key]:undefined

// Exactly one primary stock source, in physical order. A fridge in a
// hardware store is still a fridge. A working upper floor or subtenant
// gets its own place. Company goods stay on sales and freight fittings.
export function fixtureStock(f){
  const {fitting:part,place}=f
  const main=part==='shelf'||part==='dispatch'
  const home=lookup(homes,place),shop=lookup(trades,place)
  const company=main&&lookup(companies,f.company)
  const line=company?.stock||home||shop
  if(f.post)return fittings.mail
  const signed=f.cuisine&&kitchenStock(f)
  if(signed)return signed
  if(part==='fridge'&&f.business==='optician')return fittings.drinks
  if(part==='fridge')return fittings[lookup(chillers,place)||(home?'pantry':'cold')]
  if(part==='washbasin')return pools.wash
  if(part==='wardrobe'||part==='clothing')return place==='clothes'?shop:pools.clothes
  if(part==='trunk')return fittings.luggage
  if(part==='locker')return f.kind==='medical'?pools.medical:fittings.luggage
  if(part==='counter'){
    if(f.venue==='cinema'||f.business==='cinema')return fittings.boxOffice
    if(['greengrocer','electronics','car_repair'].includes(place))return fittings.till
  }
  if(part==='desk'&&(f.venue==='ferry'||f.business==='ferry_terminal'))return fittings.quay
  if(Object.hasOwn(written,part))return fittings[written[part]]
  if(part==='shelf'&&Object.hasOwn(specialty,f.issue))return fittings[specialty[f.issue]]
  if(main)return line
  if(kitchens.has(place)){
    if(part==='cabinet')return place==='grocery'?fittings.larder:fittings.kitchen
    if(part==='bench')return place==='butcher'||place==='coffee'?shop:fittings.kitchenPrep
  }
  if(part==='bench')return workTrades.has(place)?shop:place==='workshop'?fittings.garage:pools.tools
  if(part==='cabinet')return homeDrawer.has(place)?home:drawerTrades.has(place)?shop:fittings.drawers
  if(part==='pallet'||part==='industrial')return shop||fittings.cargo
  if(part==='rack'&&home)return fittings.larder
  if(part==='market'||part==='displayCase'||part==='rack')return line
}
