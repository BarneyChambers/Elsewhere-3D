import {coachID,factoryOrder} from '../coach/catalogue.js'
import {bikeType,cycles} from '../cycles/catalogue.js'

// A row describes the loose contents and an optional packed kit. These
// travel alongside a consignment, the classic owner's item or a recording.
// Even a skilled extra draw must fit the smallest boot in the line.
const shelf=(kind,draws)=>(name,stock,chance,...offers)=>({
  kind,name,draws,stock,extra:{chance,choices:offers.map(([weight,items])=>({weight,items}))}
})
const car=shelf('car',[2,3]),bike=shelf('bag',[1,2])
export const vehicleStock={
  commute:car('Commuter cars',{water:6,coins:5,tape:2,apple:4,cell:3,travelDrops:2,crackers:4,roadbook:3},.24,
    [3,{pine:1,cloth:1}],[4,{plasters:1,bandage:1}],[2,{service:1,fuse:1}]),
  family:car('Family wagons',{water:6,juice:4,travelDrops:3,crackers:4,apple:3,bandage:2,book:2,cloth:3},.41,
    [4,{flask:1,sandwich:2}],[4,{plasters:1,wrap:1}],[2,{spare:1,jack:1}],[1,{camera:1,slides:1}]),
  executive:car('Executive cars',{water:5,diary:4,coins:3,book:2,roadbook:5,coffee:2,cell:2,letter:4},.26,
    [3,{watch:1,coins:3}],[4,{handbook:1,wax:1}],[3,{silk:1,perfume:1}]),
  taxi:car('Vintage taxis',{coins:12,water:3,roadbook:7,pine:4,letter:1,cell:3,cassette:2},.45,
    [5,{coins:5,flask:1}],[2,{dice:1,handbook:1}],[1,{parcel:1}]),
  touring:car('Touring cars',{diary:1,roadbook:7,water:6,juice:2,camera:1,travelDrops:3,crackers:3,postcard:4,coins:2},.34,
    [3,{shortbread:1,tea:1}],[5,{flask:1,coffee:1}],[2,{handbook:1,service:1}]),
  patrol:car('Road patrol cars',{bandage:5,fieldPad:3,fuse:4,radio:3,cell:6,water:5,gloves:3,roadbook:3},.44,
    [4,{kit:1,foilSheet:1}],[4,{airhorn:1,fuse:2}],[2,{binoculars:1,diary:1}]),
  survey:car('Survey and forestry vehicles',{compass:4,roadbook:5,diary:5,cell:4,tape:4,boots:2,water:6,gloves:3},.43,
    [3,{camera:1,slides:1}],[3,{radio:1,cell:1}],[2,{binoculars:1}],[2,{chains:1}]),
  rescue:car('Mountain rescue vehicles',{rescueRoll:2,fieldPad:6,heatPouch:5,bandage:4,foilSheet:6,water:5,radio:2,cell:4},.57,
    [3,{ankleWrap:1,shinBrace:1}],[4,{kit:1,heatPouch:2}],[1,{chains:1,gloves:1}]),
  overland:car('Expedition and off-road vehicles',{water:7,matches:4,fuel:3,compass:2,beans:4,kit:2,gloves:3,roadbook:5},.52,
    [4,{chains:1,wrench:1}],[3,{line:1,worms:3}],[3,{jack:1,spare:1}],[2,{binoculars:1,camera:1}]),
  cargoVan:car('Panel vans and work trucks',{wire:6,tape:6,gloves:3,parts:4,fuse:3,cloth:4,scrap:5,wrench:1},.45,
    [3,{toolroll:1}],[5,{gloves:1,tape:2}],[2,{toolbox:1}],[2,{service:1,fuel:1}]),
  ranch:car('Farm pickups',{seed:5,gloves:4,wire:5,apple:3,fuel:3,wrench:2,carrot:3,water:4},.43,
    [4,{wheat:2,seed:2}],[3,{potato:2,onion:2}],[2,{spare:1,jack:1}]),
  salvage:car('Recovery trucks',{gloves:4,scrap:6,parts:6,wire:5,tape:4,fuel:3,service:2,wrench:3},.53,
    [5,{jack:1,spare:1}],[3,{toolbox:1}],[3,{service:1,fuse:2}]),
  refrigerated:car('Refrigerated vans',{milk:7,cheese:5,freshfish:4,eggs:3,cream:5,butter:4,water:3,juice:3},.46,
    [4,{milk:2,butter:1}],[3,{cheese:1,eggs:2}],[3,{cream:2,strawberry:1}]),
  freight:car('High-roof and express vans',{parcel:6,tape:7,letter:4,water:4,gloves:3,diary:3,roadbook:3,cell:2},.39,
    [4,{parcel:1,postbag:1}],[2,{toolbox:1}],[4,{flask:1,crackers:1}]),
  track:car('Racing and rally cars',{water:5,boostGel:4,gloves:3,rag:3,tape:5,parts:5,wrench:2,cell:2},.43,
    [4,{toolroll:1,service:1}],[2,{jack:1,spare:1}],[4,{handbook:1,gloves:1}]),
  custom:car('Sports cars and customs',{cloth:4,cassette:4,coins:3,soda:5,wax:3,roadbook:2,tape:4,fuse:3},.36,
    [3,{dice:1}],[3,{eightball:1}],[4,{handbook:1,wax:1}],[2,{airhorn:1,wire:1}]),

  // Branded drivers carry the company's freight in a separate, guaranteed
  // position. These are the supplies used by the people making the run.
  partsRun:car('Motor spares deliveries',{parts:6,gloves:3,fuse:5,rag:4,tape:3,handbook:1,wrench:2},.4,
    [4,{service:1}],[3,{jack:1,spare:1}],[3,{wax:1,cloth:1}]),
  flightRun:car('Airport transfers',{boardingPass:5,book:4,water:6,travelDrops:5,letter:2,postcard:3,coins:3},.3,
    [5,{diary:1,postcard:1}],[3,{compass:1,roadbook:1}],[2,{watch:1}]),
  cycleRun:car('Cycle parts deliveries',{wire:6,tape:4,cloth:2,gloves:4,wrench:2,parts:5},.43,
    [4,{service:1,rag:1}],[3,{toolroll:1,wire:1}],[3,{bell:1}]),
  roastRun:car('Coffee deliveries',{coffee:8,sugar:4,milk:3,water:6,pastry:3,blackTea:2},.37,
    [4,{flask:1}],[3,{chocolate:1,cocoa:1}],[2,{coffee:2,sugar:1}]),
  printRun:car('Photographic deliveries',{slides:6,tape:4,cell:5,cloth:3,wire:2,diary:2,postcard:3},.39,
    [3,{camera:1}],[4,{lens:1,cloth:1}],[3,{slides:2,letter:1}]),
  mailRun:car('Post and parcel deliveries',{waybill:3,letter:4,postcard:6,parcel:4,tape:4,diary:2,roadbook:2},.44,
    [4,{postbag:1}],[4,{letter:2,parcel:1}],[2,{coffee:1,flask:1}]),
  fruitRun:car('Orchard deliveries',{apple:7,pear:7,lemon:5,orange:5,strawberry:3,juice:4},.49,
    [4,{apple:2,pear:2}],[3,{lemon:2,orange:2}],[3,{juice:2}]),
  radioRun:car('Studio equipment deliveries',{wire:6,cell:5,parts:4,fuse:5,tape:4,cassette:5},.43,
    [3,{radio:1,cell:2}],[4,{valve:1,wire:1}],[3,{cassette:2}]),

  ambulance:car('Ambulances and rapid response cars',{gauze:7,bandage:6,fieldPad:6,wrap:5,kit:3,coldPack:4,foilSheet:4,water:4},.58,
    [4,{wristSplint:1,wrap:1}],[4,{ankleWrap:1,shinBrace:1}],[3,{chestWrap:1,ribBrace:1}],[3,{rescueRoll:1,foilSheet:1}]),
  brigade:car('Fire engines and ladder trucks',{gloves:5,boots:3,radio:4,cell:6,water:6,fieldPad:4,foilSheet:3,bandage:4},.57,
    [4,{rescueRoll:1,foilSheet:1}],[4,{heatPouch:1,kit:1}],[2,{airhorn:1,wire:1}]),
  security:car('Armoured cash vans',{coins:6,radio:4,gloves:3,cell:5,roadbook:3,letter:3,fuse:4,water:4},.4,
    [4,{coins:6}],[2,{coins:12}],[4,{radio:1,cell:1}]),
  field:car('Field jeeps and troop carriers',{gloves:4,water:5,bandage:4,beans:6,cell:4,compass:2,boots:2,radio:2},.51,
    [4,{kit:1,fieldPad:1}],[4,{binoculars:1,roadbook:1}],[3,{flask:1,heatPouch:1}]),
  serviceBus:car('City buses and minibuses',{coachPass:4,coins:5,book:4,water:4,postcard:4,gloves:2,diary:3,letter:2},.33,
    [3,{roadbook:1,radio:1}],[3,{coins:5}],[4,{bandage:1,plasters:1}]),
  schoolBus:car('School buses',{apple:6,juice:4,crackers:5,book:6,diary:5,water:4,plasters:4},.38,
    [4,{sandwich:1,apple:1}],[3,{coldPack:1,wrap:1}],[3,{book:1,letter:1}]),
  coach:car('Tour coaches and sightseeing buses',{coachPass:5,postcard:6,book:4,water:5,travelDrops:5,roadbook:3,coins:4,diary:2},.41,
    [3,{camera:1,slides:1}],[4,{flask:1,tea:1}],[2,{letter:1,postcard:2}]),
  camper:car('Campers and motorhomes',{water:6,beans:6,rice:5,matches:6,coffee:4,soap:3,book:2,line:2},.5,
    [4,{flask:1,tea:2}],[4,{matches:1,wood:2}],[3,{compass:1,roadbook:1}],[2,{lantern:1,cell:1}]),
  catering:car('Food trucks',{bread:6,potato:5,onion:6,tomato:4,water:5,salt:3,soda:4,oil:4},.43,
    [4,{sausage:2,bread:1}],[3,{chicken:1,spices:1}],[3,{cheese:1,eggs:1}]),
  sanitation:car('Refuse trucks and sweepers',{gloves:5,rag:6,soap:5,boots:2,scrap:4,wire:3,tape:3,empty:4},.33,
    [4,{soap:2,cloth:1}],[3,{gloves:1,boots:1}],[2,{toolroll:1}]),
  machine:car('Hauliers and plant machinery',{gloves:5,parts:5,fuse:4,wire:3,rag:4,water:5,fuel:4},.42,
    [3,{toolroll:1,gloves:1}],[4,{service:1,parts:1}],[2,{fuel:2}]),
  lines:car('Utility bucket trucks',{wire:9,cell:5,gloves:4,tape:6,fuse:6,parts:4,radio:3},.48,
    [5,{wire:2,tape:1}],[3,{toolbox:1}],[2,{lantern:1,cell:1}]),
  flowers:car('Landau hearses',{bouquet:6,letter:4,cloth:5,gloves:3,diary:3,book:3,water:3},.29,
    [4,{bouquet:2}],[3,{perfume:1,cloth:1}],[2,{watch:1}]),

  errands:bike('Shopping baskets',{apple:6,water:4,bread:5,cheese:4,coins:6,letter:3,pear:4},.31,
    [4,{milk:1,eggs:1}],[4,{apple:1,pastry:1}],[2,{bell:1,wire:1}]),
  roadRace:bike('Racing bicycles',{water:6,boostGel:8,plasters:4,tape:3,raisins:4,nuts:3},.42,
    [4,{muscleRub:1}],[3,{fingerTape:1,wrap:1}],[3,{bell:1,wire:1}]),
  trailRide:bike('Mountain bicycles',{water:7,bandage:5,matches:2,boostGel:4,tape:4,nuts:4},.49,
    [4,{toolroll:1}],[4,{ankleWrap:1,coldPack:1}],[3,{compass:1,heatPouch:1}]),
  bikeTour:bike('Touring bicycles',{water:6,crackers:5,nuts:5,matches:3,roadbook:4,compass:2,postcard:3},.43,
    [4,{flask:1,coffee:1}],[3,{line:1,worms:2}],[3,{toolroll:1}]),
  cargoCycle:bike('Carrier bicycles',{parcel:3,tape:5,letter:6,coins:2,water:3,apple:4},.4,
    [3,{parcel:1}],[4,{postcard:1,letter:1}],[2,{bell:1}]),
  bakerCycle:bike('Baker’s bicycles',{bread:9,pastry:6,flour:3,sugar:4,coins:5},.42,
    [4,{bread:2}],[4,{pastry:2}],[2,{butter:1,yeast:1}]),
  dispatchBike:bike('Dispatch motorcycles',{parcel:3,letter:7,postcard:4,tape:5,water:4,roadbook:3},.46,
    [4,{postbag:1}],[3,{parcel:1,letter:1}],[3,{flask:1,coffee:1}]),
  bikeResponse:bike('Response motorcycles',{fieldPad:6,gauze:5,bandage:4,heatPouch:4,cell:3,radio:2},.55,
    [4,{kit:1}],[3,{wristSplint:1,wrap:1}],[3,{foilSheet:1,coldPack:1}]),
  scooter:bike('Scooters and mopeds',{coins:5,apple:4,postcard:3,letter:4,soda:4,sandwich:4,water:4},.26,
    [4,{tape:1,wire:1}],[4,{gloves:1}],[2,{coffee:1,shortbread:1}]),
  dirtBike:bike('Off-road motorcycles',{gloves:4,tape:6,rag:6,parts:3,water:5,bandage:4},.42,
    [3,{toolroll:1}],[3,{compass:1,foilSheet:1}],[3,{ankleWrap:1,boostGel:2}]),
  tourBike:bike('Touring motorcycles',{water:5,roadbook:5,compass:2,matches:5,crackers:5,tape:2,gloves:2},.4,
    [4,{flask:1,coffee:1}],[4,{toolroll:1}],[2,{camera:1,postcard:2}]),
  roadBike:bike('Road motorcycles',{gloves:3,water:5,rag:3,tape:3,cell:2,parts:3,soda:4},.34,
    [3,{toolroll:1}],[3,{bandage:1,plasters:1}],[2,{wax:1,cloth:1}])
}

// Manufacturer IDs paid for the load. Repainting the body never changes
// that contract. For other vehicles use the physical production series.
export const companyRuns=['partsRun','flightRun','cycleRun','roastRun','printRun','mailRun','fruitRun','radioRun']
// These are the body codes used to build the visible vehicle. Two vans
// on the same chassis may be a camper and an ambulance.
const bodiesByLoad={
  commute:'sedan liftback hatch kei micro mini trike cart',
  family:'estate woodie mpv suv',
  executive:'executive limousine',
  taxi:'taxi cab',
  touring:'brake roadster targa gt brass runabout streamline belair convertible depot',
  patrol:'police pursuit sheriff',
  survey:'patrol',
  rescue:'rescue',
  overland:'overland scout safari crawler desert buggy',
  cargoVan:'panel keivan keitruck pickup plumber flatbed',
  ranch:'farm stepside dually',
  salvage:'wrecker carrier',
  refrigerated:'reefer',
  freight:'post box',
  track:'speedster rally prototype formula stock hillclimb dragster racer',
  custom:'lowrider supercar hypercar fastback muscle tuner hotrod ute monster',
  ambulance:'ambulance medic',
  brigade:'fire ladder',
  security:'cash',
  field:'military convoy field',
  serviceBus:'citybus minibus double trolley jeepney',
  schoolBus:'school',
  coach:'tourbus sightseeing',
  camper:'motorhome surf camper',
  catering:'food',
  sanitation:'refuse sweeper',
  machine:'plough tipper tanker mixer tractor logs airport forklift',
  lines:'linesman',
  flowers:'hearse'
}
const rides={
  bikeTour:'randonneur bikepack tourcycle gravel',
  trailRide:'mountain downhill trailcycle snowbike bmx bmxrace jump trialcycle klunker cyclocross',
  roadRace:'roadcycle trackcycle timetrial pursuitbike fixed',
  cargoCycle:'cargo longtail utility',
  bakerCycle:'baker',
  dispatchBike:'dispatch postie delivery',
  bikeResponse:'interceptor response',
  tourBike:'adventure tourer sporttourer roadking outfit sidecar expedition highway bagger',
  dirtBike:'mx enduro rallyraid trials supermoto dualsport sand pitbike hillbike scrambler'
}
const designated=assign(rides)
const rider=type=>designated[type.key]??(type.pedal?'errands':['cub','step'].includes(type.form)?'scooter':'roadBike')
function assign(groups){
  const loads={}
  for(const [line,keys] of Object.entries(groups))for(const key of keys.split(' ')){
    if(Object.hasOwn(loads,key))throw Error('Duplicate cargo assignment '+key)
    loads[key]=line
  }
  return loads
}
export const bodyLoads=assign(bodiesByLoad)
export const cycleLoads=Object.fromEntries(cycles.map(type=>[type.key,rider(type)]))

// The identity is independent of paint, position and the current driver.
// Use the same generator and original wreck numbering as the mesh.
const known=new WeakMap()
export function vehicleLine(v,wreck=false){
  if(!Number.isInteger(v.model)||v.model<0||v.model>9)return
  const id=coachID(v),{model,variant,operator,fleet}=v
  const was=known.get(v)
  if(was&&was.id===id&&was.model===model&&was.variant===variant&&was.operator===operator&&was.fleet===fleet&&was.wreck===wreck)
    return was.line
  const type=!wreck&&bikeType(v)
  const line=type?cycleLoads[type.key]:bodyLoads[factoryOrder(v,wreck).key]
  known.set(v,{id,model,variant,operator,fleet,wreck,line})
  return line
}

export function transportFor(f){
  if(!f.roadStock||f.fitting||f.metro||f.reserve||f.pickup||f.type==='stash')return
  const key=f.kind==='car'&&Number.isInteger(f.operator)&&companyRuns[f.operator]||f.roadStock
  if(Object.hasOwn(vehicleStock,key)&&vehicleStock[key].kind===f.kind)return key
}
