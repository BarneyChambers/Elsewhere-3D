import {preserveWeights} from '../food/preserves.js'
import {notionIds} from '../wardrobe/notions.js'
import {dyeIds,printIds} from '../wardrobe/dyestuff.js'
import {gatheringFor} from './gathering.js'
import {packets,cultivars} from '../food/garden.js'

const produce=Object.fromEntries(Object.keys(cultivars).map(id=>[id,2]))

// A shop's *work* determines what goes on its working shelves. The broad
// trade is still useful for its floor plan, tills, vehicles and staff.
// Keep weights separate from quantities. Each extra choice is a complete
// bundle, and at most one bundle can arrive per fixture.
const line=(name,stock,chance,choices,tools,draws=[1,2])=>({
  name,stock,draws,tools:tools??null,
  extra:{chance,choices:choices.map(([weight,items])=>({weight,items}))}
})
// Cargo markings win over the nearby shop. An abandoned pallet can be
// dismantled once. No produce or growth cycle belongs to a stack of timber.
export const freightLines={drums:'drums',reels:'reels',lumber:'lumber',skids:'skids',pallet:'pallet'}
export const specialties={
  drums:line('Oil drums',{scrap:8,fuel:5},.16,[[3,{rag:1}],[1,{gloves:1}]],null,[1,1]),
  reels:line('Cable reels',{wire:1},.28,[[3,{tape:1}],[1,{parts:1}]],null,[2,4]),
  lumber:line('Lumber stacks',{wood:1},.31,[[3,{thread:1}],[1,{gloves:1}]],null,[2,4]),
  skids:line('Freight skids',{parts:4,tape:2,cloth:2,scrap:3,gloves:1},.24,[[2,{wire:1}],[1,{wood:1}]]),
  pallet:line('Abandoned pallet',{wood:1},.26,[[3,{scrap:1}],[1,{thread:1}]],null,[1,2]),
  optician:line('Optical counter',{eyeChart:3,cloth:8,wire:3,parts:4,soap:2,book:1,lens:1},.16,[
    [5,{lens:1,cloth:1}],[2,{binoculars:1,cloth:1}]]),
  eyewear:line('Glasses display',{found_spectacles:4,found_readers:4,found_shades:3,found_aviators:1,cloth:5,lens:1},.12,[
    [5,{cloth:1,found_spectacles:1}],[1,{binoculars:1,cloth:1}]],null,[1,1]),
  jewellery:line('Jewellery case',{found_silverChain:4,found_pearls:2,found_cross:2,found_watch:3,watch:2},.15,[
    [3,{cloth:1}],[1,{coins:3}]],null,[1,1]),
  dentist:line('Dental supplies',{dentalCard:3,soap:6,cloth:4,wrap:3,gloves:3,tablets:2,bandage:2,gauze:6,coldPack:2},.19,[
    [4,{gloves:1,wrap:2}],[1,{kit:1,soap:1}]],'dispensary'),
  paediatric:line('Children’s ward',{shiftSheet:2,bandage:5,book:3,soap:4,cloth:4,tablets:2,water:3,comfortTin:5,plasters:4},.21,[
    [4,{bandage:2,wrap:1}],[1,{kit:1,firstbox:1}]],'dispensary'),
  ambulance:line('Ambulance bay',{shiftSheet:2,wrap:4,bandage:5,gloves:3,fieldPad:5,kit:2,tablets:2,rescueRoll:1,foilSheet:3,ribBrace:2,shinBrace:2},.32,[
    [4,{bandage:2,wrap:1,soap:1}],[2,{fieldPad:1,wristSplint:1}],[1,{kit:1,serum:1}]],'dispensary'),
  prescriptions:line('Dispensary',{rxSlip:3,tablets:7,salve:4,bandage:3,tonic:3,soap:2,serum:1,wrap:2,feverStrip:2,gauze:3,travelDrops:3,ankleWrap:2},.2,[
    [4,{salve:1,wrap:1}],[2,{tablets:2,bandage:1}],[1,{firstbox:1,kit:1}]],'dispensary'),
  veterinary:line('Veterinary practice',{petCard:3,bandage:6,wrap:4,cloth:3,gloves:3,soap:4,herbs:2,gauze:4},.22,[
    [3,{salve:1,bandage:1}],[1,{kit:1,gloves:1}]],'dispensary'),
  watches:line('Watchmaker’s case',{parts:7,wire:6,cloth:6,cell:4,watch:1,clockWorks:4,twinBell:2},.16,[
    [4,{parts:2,cell:1}],[1,{watch:1,cloth:1}]]),
  art:line('Artist’s supplies',{galleryGuide:3,postcard:6,cloth:4,diary:4,tape:3,slides:1,pane:2,paintFrame:3},.18,[
    [4,{postcard:2,diary:1}],[1,{camera:1,slides:1}]]),
  photography:line('Photographic supplies',{slides:3,parts:4,wire:3,cell:4,postcard:4,photoSlip:3,slideProjector:3,filmFlash:3},.18,[
    [4,{slides:1,cloth:1}],[1,{lens:1,camera:1}]]),
  cinema:line('Cinema concessions',{soda:6,chocolate:5,crackers:4,boxStub:5,juice:2},.21,[
    [5,{soda:2,boxStub:2}],[1,{slides:1,postcard:1}]]),
  theatre:line('Backstage wardrobe',{sewing:2,cloth:7,thread:5,scarf:2,perfume:1,playbill:3,tornCurtain:4,balletSkirt:2,buttons:3,elastic:2,batting:2},.19,[
    [4,{sewing:1,thread:2}],[1,{silk:1,perfume:1}]]),
  strings:line('Music room',{setList:4,wire:5,cassette:4,book:4,cloth:3,tape:4,parts:2,tinSpeaker:2,oldHeadset:2,stageMic:3},.2,[
    [4,{cassette:1,tape:1}],[1,{radio:1,cell:2}]]),
  jazz:line('Jazz club',{cassette:3,gigPass:5,juice:3,soda:4,lemon:2,crackers:3,stageMic:2},.2,[
    [4,{gigPass:2,soda:1}],[1,{cassette:1,postcard:1}]],'pub'),
  sanctuary:line('Community donations',{book:6,letter:4,cloth:3,water:4,beans:4,bouquet:1},.19,[
    [4,{beans:1,water:1}],[1,{bandage:2,wrap:1}]]),
  library:line('Lending shelves',{libraryCard:4,book:10,diary:3,letter:3,postcard:2,tape:2,token:1},.15,[
    [6,{book:1,diary:1}],[1,{slides:1,book:1}]]),
  sorting:line('Parcel sorting',{parcelSlip:3,waybill:2,letter:8,postcard:6,tape:4,thread:2,parcel:1},.15,[
    [6,{letter:2,postcard:1}],[1,{parcel:1,tape:1}]],'packing'),
  terminal:line('Railway ticket hall',{ticket:8,water:4,postcard:4,sandwich:2,roadbook:1},.13,[
    [4,{ticket:2,postcard:1}],[1,{compass:1,roadbook:1}]]),
  coachHall:line('Coach station',{coachPass:8,water:4,postcard:4,travelDrops:3,crackers:2},.13,[
    [4,{baggageTag:1,roadbook:1}],[1,{sandwich:2,water:1}]]),
  flightHall:line('Airport passenger hall',{boardingPass:8,water:4,postcard:4,baggageTag:4,travelDrops:2},.13,[
    [4,{travelDrops:1,water:1}],[1,{satchel:1,compass:1}]]),
  freight:line('Freight platform',{waybill:3,tape:6,wood:5,wire:4,gloves:2,parts:3,parcel:1,canvasRoll:2,packingCase:3,crateBands:2},.18,[
    [4,{tape:2,wood:2}],[1,{parcel:1,gloves:1}]],'packing'),
  ramp:line('Air cargo',{boardingPass:3,waybill:2,tape:5,gloves:2,parts:4,wire:3,radio:1,letter:3},.16,[
    [4,{gloves:1,tape:2}],[1,{radio:1,cell:2}]],'packing'),
  radar:line('Weather instruments',{weatherCard:4,cell:6,wire:5,parts:5,book:3,radio:2,compass:1,flashingBeacon:2,weatherVane:3},.21,[
    [5,{cell:2,parts:1}],[1,{binoculars:1,compass:1}]],'repair'),
  astronomy:line('Observatory equipment',{starChart:4,lens:2,book:5,slides:3,cloth:3,parts:4,wire:2,brokenScope:4},.18,[
    [3,{lens:1,cloth:1}],[1,{binoculars:1,book:1}]]),
  crossing:line('Ferry departure lounge',{ferryStub:8,tideTable:2,water:4,postcard:3,travelDrops:3,baggageTag:3},.17,[
    [4,{sandwich:1,juice:1}],[1,{tideTable:1,compass:1}]]),
  marine:line('Boat stores',{tideTable:4,line:6,braid:4,gloves:3,compass:1,water:4,radio:1,driedfish:3,shipLight:3,signalFlag:3,canvasRoll:3,markerLamp:1,duckCloth:2,webbing:2,oiledCloth:3},.24,[
    [5,{line:1,worms:2}],[1,{radio:1,cell:2}]]),
  aquarium:line('Aquarium stores',{fish:3,water:5,cloth:3,parts:3,wire:4,gloves:2,aerator:4},.2,[
    [5,{fish:1,gloves:1}],[1,{pane:2,parts:1}]]),
  alpine:line('Trail supplies',{trailMap:4,water:6,trailcakes:5,gloves:3,braid:3,matches:3,compass:1,heatPouch:4,fieldTonic:3,foilSheet:2,shinBrace:1,safetyTape:2,webbing:2,buckle:2},.24,[
    [4,{trailcakes:2,water:1}],[1,{bedroll:1,matches:1}]],'climbing'),
  sports:line('Sports equipment',{water:6,cloth:4,wrap:3,trainers:2,tape:3,bandage:1,coldPack:3,muscleRub:2,boostGel:4,ankleWrap:2},.19,[
    [5,{water:1,wrap:2}],[1,{trainers:1,cloth:1}]],'sport'),
  dance:line('Dance studio',{danceCard:4,water:6,cloth:5,tape:3,thread:2,trainers:2,wrap:2,ankleWrap:4,coldPack:3,balletSkirt:3},.17,[
    [4,{wrap:2,water:1}],[1,{sewing:1,thread:2}]]),
  boxing:line('Boxing club',{boutCard:4,wrap:6,tape:4,water:5,cloth:3,salve:2,gloves:1,fingerTape:6,wristSplint:1,chestWrap:2,coldPack:3},.21,[
    [5,{wrap:2,tape:1}],[1,{kit:1,salve:1}]]),
  pool:line('Pool changing room',{swimPass:4,soap:6,cloth:6,water:5,empty:3,salve:1,bandage:1,muscleRub:2},.16,[
    [4,{soap:1,cloth:2}],[1,{salve:1,bandage:2}]]),
  games:line('Games room',{coins:4,prizeStrip:5,soda:6,chocolate:3,crackers:3,dice:1},.2,[
    [5,{coins:3,prizeStrip:1}],[1,{dice:1,soda:1}]]),
  billiards:line('Billiard hall',{cloth:5,dice:1,coins:3,soda:5,crackers:3,eightball:1},.13,[
    [4,{coins:3,soda:1}],[1,{eightball:1,cloth:1}]],'pub'),
  bicycle:line('Cycle spares',{tyreTag:3,parts:7,wire:6,tape:3,gloves:2,wrench:2,bell:1,cycleLight:3,hubDynamo:2,spokeBundle:3},.2,[
    [5,{parts:2,wire:1}],[1,{toolroll:1,bell:1}]],'cycles'),
  paint:line('Paint workshop',{rag:7,cloth:5,gloves:3,soap:3,tape:4,scrap:2,patchedApron:3,rollerSet:4},.22,[
    [3,{gloves:1,rag:2}],[1,{soap:1,tape:2}]],'repair'),
  roadside:line('Service station',{fuelSlip:3,repairOrder:2,fuel:6,water:4,service:2,parts:4,rag:4,roadbook:1,dentedFlash:3,tailLight:2,loomBundle:3,flashingBeacon:2,markerLamp:3},.23,[
    [4,{fuel:1,rag:2}],[1,{jack:1,spare:1}]],'auto'),
  mill:line('Mill stores',{flourOrder:4,flour:9,barley:5,cornmeal:5,wheat:6,rye:3,oats:3,rawBarley:3,wood:4,cloth:3,thread:2,gloves:1,flourSacks:4},.23,[
    [5,{flour:2,cloth:1}],[3,{cornmeal:1,barley:1}],[1,{gloves:1,wood:2}]],'farm'),
  timber:line('Timber yard',{wood:10,gloves:2,wire:2,parts:3,braid:1,packingCase:2,palletEnds:4,oldClamp:3,workLight:1},.26,[
    [6,{wood:3}],[1,{gloves:1,wrench:1}]],'farm'),
  electrical:line('Electrical stores',{powerPermit:3,wire:7,fuse:4,cell:3,parts:6,gloves:2,tape:3,mainsCord:2,retiredMeter:3,fuseBoard:2,wireCoil:3,powerStation:1,workLight:1},.23,[
    [6,{wire:2,tape:1}],[2,{fuse:1,parts:2}],[1,{batterycase:1,cell:2}]],'repair'),
  pottery:line('Ceramics studio',{clay:9,sand:4,unfired:2,crock:1,cloth:3},.22,[
    [5,{clay:2,sand:1}],[1,{crock:1,linen:1}]]),
  haberdashery:line('Tailoring supplies',{patternBook:4,thread:7,cloth:6,linen:2,sewing:2,scarf:1,offcutBox:4,darnKit:3,
    ...Object.fromEntries(notionIds.map(id=>[id,2])),
    ...Object.fromEntries([...dyeIds,...printIds].map(id=>[id,1]))},.32,[
    [4,{thread:2,cloth:2}],[1,{silk:1,sewing:1}],[2,{indigoDye:1,linePrint:1}],[2,{beetDye:1,checkPrint:1}]]),
  laundry:line('Laundry supplies',{laundrySlip:3,soap:8,cloth:5,linen:2,thread:3,rag:2,coins:1,linenBundle:4,sootDye:2,indigoDye:2,nutDye:1,buttons:2,zipper:1,woolYarn:2,lining:1},.17,[
    [4,{soap:2,cloth:1}],[1,{sewing:1,thread:2}]]),
  footwear:line('Shoe shop',{trainers:6,boots:5,cloth:4,thread:2,rag:2,oldGaiters:4,laces:4,soles:3,hidePatch:4,rubberRoll:3,buckle:1},.16,[
    [4,{thread:1,cloth:1}],[1,{boots:1,sewing:1}],[2,{laces:1,soles:1,hidePatch:1}]]),
  produce:line('Fruit and vegetables',{...produce,apple:6,pear:4,lemon:3,plum:3,peach:3,fig:2,guava:2,raspberry:2,blueberry:2,tomato:5,onion:5,greens:4,carrot:5,potato:4,mushroom:2},.22,[
    [5,{apple:2,pear:1}],[3,{tomato:2,greens:1}],[2,{spinach:1,cucumber:1,lemon:1}],[1,{lemon:2,juice:1}]]),
  orchard:line('Orchard press',{...preserveWeights('orchard'),apple:8,pear:6,grapes:6,plum:4,peach:4,fig:2,guava:2,juice:4,empty:3,marmalade:1},.18,[
    [4,{apple:2,juice:1}],[1,{marmalade:1,pear:2}]]),
  dairy:line('Dairy shelves',{milk:8,cheese:6,eggs:4,butter:6,cream:4,cloth:2,empty:2},.19,[
    [4,{milk:2,cheese:1}],[2,{cream:1,butter:1}],[1,{cheese:2,cloth:1}]]),
  apiary:line('Apiary',{...preserveWeights('apiary'),honey:14,herbs:4,gloves:3,empty:6,crock:2,cloth:3,bouquet:2},.18,[
    [6,{honey:2,crock:1}],[4,{gloves:1,herbs:2}],[1,{crock:2,cloth:1}]]),
  greenhouse:line('Nursery',{seedList:4,...packets,seed:8,compost:6,herbs:5,bouquet:2,gloves:2,greens:3},.25,[
    [5,{seed:2,compost:1}],[3,{leekSeeds:1,radishSeeds:1,compost:1}],[2,{chilliSeeds:1,pepperSeeds:1}],[1,{gloves:1,herbs:2}]],'garden'),
  stables:line('Stable supplies',{petCard:3,carrot:6,braid:4,gloves:2,water:4,wood:2,cloth:3},.18,[
    [5,{carrot:2,water:1}],[1,{gloves:1,braid:2}]],'farm'),
  seafood:line('Fish counter',{tideTable:3,fish:4,freshfish:7,tuna:4,lemon:3,driedfish:2,cloth:2},.22,[
    [5,{freshfish:1,lemon:1}],[1,{driedfish:2,cloth:1}]],'butcher'),
  smokehouse:line('Smokehouse',{sausage:6,bacon:6,driedfish:5,wood:4,matches:2,cloth:2},.22,[
    [4,{sausage:1,driedfish:1}],[1,{wood:2,matches:1}]],'butcher'),
  cold:line('Cold storage',{steak:4,freshfish:4,cheese:5,milk:4,sausage:6,chicken:6,bacon:4,cream:3},.21,[
    [4,{steak:1,sausage:1}],[1,{milk:2,cheese:1}]],'packing'),
  cannery:line('Canning line',{...preserveWeights('cannery'),beans:7,fish:6,chickpeas:4,sweetcorn:5,peaches:4,tuna:4,empty:4,tomato:4,gloves:1},.26,[
    [5,{beans:2,fish:1}],[3,{sweetcorn:1,tuna:1}],[1,{gloves:1,empty:2}]],'packing'),
  deli:line('Delicatessen',{...preserveWeights('deli'),menuCard:2,cheese:6,sausage:6,bread:4,sandwich:3,tomato:4,greens:2,oil:2,vinegar:2,nuts:2,walnuts:2,hazelnuts:2,dates:2,pineNuts:1},.2,[
    [6,{bread:1,cheese:1}],[1,{sandwich:1,juice:1}]],'kitchen'),
  takeaway:line('Takeaway counter',{menuCard:4,bread:4,potato:5,sausage:4,soda:5,sandwich:3,tomato:2},.2,[
    [5,{sandwich:1,soda:1}],[1,{skillet:1,lemonade:1}]],'kitchen'),
  sweets:line('Confectioner',{sugar:6,chocolate:6,shortbread:2,pastry:4,tart:3,cocoa:4,honey:2,nuts:3},.19,[
    [4,{sugar:2,chocolate:1}],[1,{shortbread:1,pastry:1}]],'kitchen'),
  gelato:line('Ice cream counter',{milk:6,sugar:6,lemon:3,berries:4,chocolate:4,cream:5,cocoa:3},.19,[
    [5,{milk:1,sugar:1}],[1,{lemonade:1,berries:2}]])
}


// Prefer an installed venue. A working upper floor carries its own
// business and no venue. Company contracts own their designated bays.
export const venueLines={
  children:'paediatric',emergency:'ambulance',dental:'dentist',practice:'prescriptions',
  jeweller:'watches',ateliers:'art','art-house':'photography',theatre:'theatre',studio:'theatre',
  conservatoire:'strings','jazz-bar':'jazz',basilica:'sanctuary','bell-gable':'sanctuary',stave:'sanctuary',
  parish:'sanctuary',onion:'sanctuary','square-minaret':'sanctuary',friday:'sanctuary',pagoda:'sanctuary',
  'carved-temple':'sanctuary',folded:'sanctuary',reading:'library',sorting:'sorting','post-office':'sorting',
  tickets:'terminal',freight:'freight','air-cargo':'ramp','weather-station':'radar',
  observatory:'astronomy',planetarium:'astronomy',ferry:'crossing',keeper:'marine',aquarium:'aquarium',
  refuge:'alpine',climbing:'alpine',fitness:'sports',gymnasium:'sports',skate:'sports',dance:'dance',
  boxing:'boxing',swimming:'pool',bath:'pool',arcade:'games',bowling:'games',billiards:'billiards',
  'cycle-depot':'bicycle','cycle-shop':'bicycle','frame-shop':'bicycle','paint-works':'paint',
  'service-station':'roadside',mill:'mill',elevator:'mill',sawmill:'timber','coil-shop':'electrical',
  'solar-power':'electrical','wind-power':'electrical','signal-depot':'electrical',pottery:'pottery',tailor:'haberdashery',
  laundry:'laundry',press:'orchard',dairy:'dairy',honey:'apiary',botanical:'greenhouse',nursery:'greenhouse',
  'seed-bank':'greenhouse',stable:'stables',smokehouse:'smokehouse','cold-store':'cold',cannery:'cannery',
  gelato:'gelato'
}
export const businessLines={
  optician:'optician',dentist:'dentist',veterinary:'veterinary',chemist:'prescriptions',pharmacy:'prescriptions',
  jewelry:'watches',jewellery:'watches',art:'art',cinema:'cinema',theatre:'theatre',arts_centre:'theatre',
  church:'sanctuary',chapel:'sanctuary',cathedral:'sanctuary',place_of_worship:'sanctuary',
  library:'library',books:'library',bookshop:'library',post_office:'sorting',station:'terminal',
  train_station:'terminal',bus_station:'coachHall',terminal:'flightHall',ferry_terminal:'crossing',aquarium:'aquarium',
  sports_centre:'sports',sports_hall:'sports',public_bath:'pool',bicycle:'bicycle',fuel:'roadside',
  tailor:'haberdashery',laundry:'laundry',laundrette:'laundry',shoes:'footwear',greengrocer:'produce',
  greenhouse:'greenhouse',garden_centre:'greenhouse',stable:'stables',seafood:'seafood',
  deli:'deli',fast_food:'takeaway',confectionery:'sweets',ice_cream:'gelato'
}
// A specific department within a shop can keep different goods. These
// assignments are deliberately narrow. The equipment roll still needs
// an eligible shelf or bench, even if a case holds tools for the trade.
export const fittingsByLine={
  gelato:{displayCase:'sweets',bench:'sweets',cabinet:'sweets'},stables:{bench:'veterinary'},cannery:{market:'seafood'},
  optician:{cabinet:'optician',rack:'eyewear',displayCase:'eyewear'},watches:{cabinet:'watches',displayCase:'jewellery'},art:{cabinet:'art'},
  bicycle:{cabinet:'bicycle'},haberdashery:{cabinet:'haberdashery'},laundry:{cabinet:'laundry'},
  electrical:{cabinet:'electrical'},dentist:{cabinet:'dentist'},prescriptions:{cabinet:'prescriptions'}
}
export const salesFittings=['shelf','bench','rack','market','industrial','pallet','displayCase','dispatch']
const working=new Set(salesFittings)
const look=(table,key)=>Object.hasOwn(table,key)?table[key]:undefined
export function specialtyFor(f){
  if(f.post||f.issue||f.metro||f.vehicle||f.storage||f.reserve||f.pickup||f.stall||
    f.type==='stash'||f.company!=null||f.workwear&&f.fitting==='cabinet')return
  if(f.fitting==='pallet'&&Object.hasOwn(freightLines,f.stock))return freightLines[f.stock]
  const key=look(venueLines,f.venue)??look(businessLines,f.business)
  const detail=look(fittingsByLine,key)
  if(detail&&Object.hasOwn(detail,f.fitting))return detail[f.fitting]
  if(working.has(f.fitting))return key
}

// Preserve the address on a front counter and every signed issue point.
// Descriptive labels on individual cases tell the player what to search
// without looking at (or generating) the contents of that particular case.
export function stockName(f){
  if(f.issueName)return f.issueName
  if(f.gathering)return gatheringFor(f)?.name??f.name
  if(f.fitting!=='shelf')return specialties[specialtyFor(f)]?.name??f.name
  return f.name
}
