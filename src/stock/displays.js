import {dyeIds,printIds} from '../wardrobe/dyestuff.js'
import {hash,random} from '../geo.js'
import {specialties,specialtyFor} from './specialties.js'
import {stockVenue} from './workwear.js'
import {regionalTables,tableChance,menuLine,supplyRegion} from './regional-food.js'

// One loose item on a real work surface. Use the same departments as
// the surrounding stock, but only the small things that fit on a table.
// Each listed item has an equal share of that department's displays.
const shown={
  optician:'lens eyeChart book cloth',dentist:'dentalCard gauze coldPack wrap soap',
  paediatric:'shiftSheet book bandage comfortTin plasters water',ambulance:'shiftSheet fieldPad rescueRoll ribBrace shinBrace foilSheet',
  prescriptions:'rxSlip tonic salve gauze bandage feverStrip tablets travelDrops ankleWrap',
  veterinary:'petCard gauze herbs wrap soap',watches:'watch cell clockWorks twinBell parts',
  art:'postcard slides galleryGuide diary paintFrame',photography:'slides photoSlip slideProjector filmFlash postcard',
  cinema:'soda chocolate crackers boxStub juice',theatre:'thread sewing playbill perfume tornCurtain balletSkirt',
  strings:'setList cassette tinSpeaker oldHeadset stageMic',jazz:'cassette soda gigPass juice lemon stageMic',
  sanctuary:'book letter bouquet water',library:'libraryCard book diary letter postcard',
  sorting:'letter parcel parcelSlip waybill postcard tape',terminal:'ticket postcard sandwich water roadbook',
  coachHall:'coachPass postcard travelDrops crackers',flightHall:'boardingPass postcard travelDrops baggageTag',
  crossing:'ferryStub tideTable water postcard baggageTag',freight:'parcel tape waybill packingCase canvasRoll',
  ramp:'tape letter waybill radio',radar:'cell compass radio weatherCard weatherVane',
  astronomy:'lens slides starChart book brokenScope',marine:'compass line tideTable shipLight markerLamp radio braid',
  aquarium:'water aerator parts',alpine:'heatPouch fieldTonic trailMap trailcakes compass foilSheet',
  sports:'boostGel coldPack muscleRub water ankleWrap wrap',dance:'danceCard ankleWrap coldPack balletSkirt thread',
  boxing:'boutCard fingerTape coldPack chestWrap wristSplint water',pool:'swimPass soap muscleRub cloth water',
  games:'dice soda prizeStrip coins chocolate',billiards:'eightball dice soda coins crackers',
  bicycle:'bell tyreTag wrench cycleLight hubDynamo parts',paint:'tape rag patchedApron rollerSet',
  roadside:'roadbook water fuelSlip repairOrder dentedFlash tailLight flashingBeacon',
  mill:'flourOrder flour cornmeal wheat barley rye oats rawBarley flourSacks',timber:'braid oldClamp palletEnds',
  electrical:'cell fuse wire powerPermit mainsCord retiredMeter fuseBoard wireCoil',
  pottery:'clay sand unfired crock',haberdashery:'patternBook sewing thread cloth linen offcutBox darnKit '+[...dyeIds,...printIds].join(' '),
  laundry:'laundrySlip soap cloth coins linenBundle indigoDye sootDye',footwear:'thread rag oldGaiters',
  produce:'apple tomato lemon beetroot radish parsnip leek cabbage spinach cauliflower broccoli cucumber aubergine courgette pepper chilli pumpkin runner strawberry pear plum peach fig guava onion greens carrot potato mushroom',
  orchard:'apple pear marmalade grapes plum peach fig guava juice',dairy:'milk cheese eggs butter cream',
  apiary:'honey crock empty herbs',greenhouse:'seedList seed herbs compost beetrootSeeds radishSeeds parsnipSeeds leekSeeds cabbageSeeds spinachSeeds cauliflowerSeeds broccoliSeeds cucumberSeeds aubergineSeeds courgetteSeeds pepperSeeds chilliSeeds pumpkinSeeds strawberrySeeds',
  stables:'petCard carrot braid water',seafood:'tuna lemon freshfish fish driedfish tideTable',
  smokehouse:'sausage matches bacon driedfish',cold:'milk cheese steak freshfish chicken cream',
  cannery:'beans tuna sweetcorn chickpeas peaches empty tomato',deli:'menuCard cheese sandwich bread tomato oil vinegar nuts walnuts hazelnuts dates pineNuts',
  takeaway:'menuCard soda sandwich potato sausage',sweets:'chocolate honey shortbread sugar cocoa pastry tart nuts',
  gelato:'milk chocolate lemon berries sugar cream cocoa'
}
const stand=(label,ids)=>({label,ids:ids.split(' ')})
// These addresses already have an author-placed scene. Keep the tools,
// furniture and activity. Only the thing that can be taken varies.
export const activities={
  bottling:stand('Preserving day','marmalade jam pickles chutney jamBerry beetPickle peaches relish'),
  sewingRoom:stand('Home sewing table','sewing thread cloth linen darnKit patternBook roseDye berryDye checkPrint linePrint'),
  birdwatch:stand('Birdwatcher’s desk','binoculars trailMap compass lens camera fieldTonic'),
  clocks:stand('Home clock repair','watch clockWorks twinBell parts wire'),
  cards:stand('Home card game','coins dice chocolate crackers'),
  lateShow:stand('Home cassette player','cassette tape cell soda'),
  medic:stand('Home first aid','firstbox bandage feverStrip kit tablets plasters gauze'),
  pieDay:stand('Home baking','pie pastry tart brownie crumble courgetteCake pumpkinPie raisinLoaf'),
  departure:stand('Packed for a trip','ticket coachPass baggageTag postcard travelDrops roadbook boardingPass ferryStub'),
  painter:stand('Home painting table','postcard galleryGuide slides rag diary'),
  seedlings:stand('Seed trays at home','seed seedList radishSeeds spinachSeeds pepperSeeds cabbageSeeds strawberrySeeds')
}
export const displays={
  ...activities,...regionalTables,
  ...Object.fromEntries(Object.entries(shown).map(([key,ids])=>[key,stand(specialties[key].name,ids)])),
  reception:stand('Public desks','letter book coilPhone pagerShell'),
  mall:stand('Shopping centre','letter tape tillRoll postcard'),
  patrol:stand('Police station','radio cell pagerShell dentedFlash'),
  rescue:stand('Fire station','fieldPad foilSheet rescueRoll breather'),
  garage:stand('Repair garage','wire fuse dashboardClock carHorn tailLight toolbox service repairOrder'),
  guest:stand('Hotel','soap travelDrops postcard water'),
  barber:stand('Barber and salon','soap perfume cloth'),
  grain:stand('Grain stores and drying houses','oats braid barley flourOrder wheat cornmeal'),
  breakfast:stand('Coffee shop','latte teaBrew coffee milkTea hotCocoa honeyTea pastry shortbread oatBar peachOats berryCream brew honeySandwich crumble'),
  bakehouse:stand('Bakery','bread yeast flatbread ryeBread cornbread raisinLoaf crispbread pastry tart pie brownie courgetteCake pumpkinPie rolls'),
  butcher:stand('Butcher','steak bacon chicken sausage'),
  pantry:stand('Grocery','apple orange coconut chestnuts cereal oats rice pasta lentils splitPeas nutSpread blackTea spices salt paste yeast stockCube raisins honey pickles rapeseed'),
  bar:stand('Pub','juice brew lemonade milk water soda grapeJuice nuts crackers baconRoll sausage pie'),
  diner:stand('Restaurant','sandwich menuCard toast omelette skillet stew soup roast chickenSoup curry peaSoup polenta roastRoots ratatouille skewers stuffedPeppers slaw bread gardenSalad soupPumpkin pastaBake pudding'),
  parts:stand('Hardware shop','trayHandle hingeSet wrench parts oldClamp repairOrder tape wire'),
  audio:stand('Electronics','tapeDeck stageMic filmFlash deskFan cell doorChime coilPhone pagerShell oldHeadset fuseBoard radio'),
  offices:stand('Office','letter diary coilPhone book tape deskFan'),
  letterDesk:stand('Home writing desk','letter diary postcard tape parcel parcelSlip'),
  musicDesk:stand('Home stereo','radio tapeDeck cassette tinSpeaker oldHeadset cell wire'),
  laboratory:stand('Laboratory','diary lens slides wire cell'),
  travel:stand('Traveller’s home','roadbook postcard camera baggageTag water travelDrops'),
  growers:stand('Home potting table','seed radishSeeds bouquet seedList compost pumpkinSeeds chilliSeeds herbs')
}

const local={police:'patrol',fire_station:'rescue'}
const venues={mall:'mall',oast:'grain',gambrel:'grain',spares:'garage'}
const services={
  civic:'reception',salon:'barber',hotel:'guest',coffee:'breakfast',bakery:'bakehouse',butcher:'butcher',
  grocery:'pantry',pub:'bar',restaurant:'diner',hardware:'parts',auto:'garage',electronics:'audio',radio:'musicDesk',
  office:'offices',letters:'letterDesk',laboratory:'laboratory',traveller:'travel',garden:'growers'
}
const lookup=(table,key)=>Object.hasOwn(table,key)?table[key]:null

export function displayFor(room,place){
  // The ground-floor tenant does not own an apartment or office upstairs.
  const venue=stockVenue(room)
  const tenant=room.level?null:lookup(venues,venue)??lookup(local,room.business)??
    specialtyFor({venue,business:room.business,fitting:'shelf'})
  const region=!tenant&&!room.level&&room.company==null&&supplyRegion(room,place)
  const menu=region&&menuLine(place,region,room.cuisine)
  const localLine=menu&&(menu.startsWith('menu_')||random(hash(room.id+'/local-service',room.salt))()<tableChance)?menu:null
  const line=tenant??localLine??(Object.hasOwn(activities,place)?place:lookup(services,place))
  const stand=lookup(displays,line)
  if(!stand)return
  const item=random(hash(room.id+'/worktop',room.salt)).pick(stand.ids)
  return {item,line}
}

// A previously revealed surface belongs to the save, even across a
// catalogue change. Never replace an old pickup, or refill an empty one.
export function visiblePickup(item,bag){
  if(!bag||bag[item])return item
  if(bag.spoiled)return 'spoiled'
  return Object.keys(bag).find(key=>bag[key]>0)
}
