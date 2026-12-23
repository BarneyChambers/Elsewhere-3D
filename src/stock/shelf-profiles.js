import {companies} from '../companies.js'
import {pools} from './supplies.js'
import {trades,homes,fittings,fixtureStock} from './fixtures.js'
import {tradeNames,fittingNames} from './sources.js'
import {stockChance} from './extras.js'
import {restaurants} from './kitchens.js'

// A stock profile describes the main handful and the extra picked from
// that very same bin. Company products, workwear and separate deliveries
// are stocked by other rules. Keep the fitting's identity for the till.
const compiled=new WeakMap()
export function shelfProfile(pool,fitting){
  let entries=compiled.get(pool)
  if(!entries)compiled.set(pool,entries=new Map())
  const chance=stockChance(fitting),till=fitting==='till'
  const key=till?'till':chance
  if(!entries.has(key)){
    const stock=Object.create(null)
    for(const id of pool)stock[id]=(stock[id]||0)+1
    entries.set(key,{stock,draws:[1,2],chance,till})
  }
  return entries.get(key)
}

const activities={
  meal:'Home pantry',traveller:'Traveller’s flat',letters:'Letter writer’s flat',radio:'Radio room',
  garden:'Gardener’s home',medic:'Home first aid',birdwatch:'Birdwatcher’s home',sewingRoom:'Sewing room',
  clocks:'Clock repair room',cards:'Card player’s home',lateShow:'Home cinema',bottling:'Preserving kitchen',
  pieDay:'Home baking',departure:'Packing for a trip',painter:'Painter’s studio',seedlings:'Home nursery'
}
const fitting={
  kitchen:['cabinet','restaurant'],larder:['cabinet','grocery'],kitchenPrep:['bench','restaurant'],
  cold:['fridge','restaurant'],pantry:['fridge','meal'],dairy:['fridge','bakery'],chilledMeat:['fridge','butcher'],
  drinks:['fridge','pub'],paper:['desk'],mail:[undefined,null,{post:true}],
  books:['bookcase'],boxOffice:['counter',null,{venue:'cinema'}],quay:['desk',null,{venue:'ferry'}],
  till:['counter','greengrocer'],drawers:['cabinet'],counter:['counter'],rescue:['shelf',null,{issue:'rescue'}],
  uniform:['shelf',null,{issue:'police'}],outdoors:['shelf',null,{issue:'sporting'}],
  garage:['bench','workshop'],luggage:['trunk']
}
const positions={
  shelf:'Shelf',fridge:'Fridge',bench:'Worktop',cabinet:'Cabinet',rack:'Rack',
  pallet:'Pallet',industrial:'Industrial crate',displayCase:'Display case',market:'Market stall'
}
const otherFittings={
  rack:'bakery bank books butcher civic clothes coffee electronics farm florist gift grocery hotel medical pub restaurant salon school',
  cabinet:'auto bank clothes electronics florist gift hardware medical salon',
  bench:'auto butcher coffee electronics farm florist hardware',
  pallet:'auto farm grocery hardware',industrial:'auto electronics farm hardware',
  displayCase:'bakery butcher gift',market:'coffee grocery'
}
const homeCabinets=new Set(['cards','clocks','letters','medic','painter','radio','sewingRoom'])

// Only identify the named fittings here. The stock itself comes from
// the same lookup used by a real search.
export const shelfProfiles=[]
function register(type,key,name,source,expected){
  const pool=fixtureStock(source)
  if(pool!==expected)throw Error('Check fitting choice for '+type+'/'+key)
  const profile=shelfProfile(pool,source.fitting)
  shelfProfiles.push({type,key,name,source,profile})
}
function line(type,place,name,pool,part){
  register(type,place+'_'+part,name+' · '+positions[part],{place,fitting:part},pool)
}
// Specialist stock replaces the general lab, sports hall and station pools.
// List only fittings used by generated rooms, leaving old fallbacks playable.
for(const [place,pool] of Object.entries(trades)){
  if(!['laboratory','pavilion','transit'].includes(place))line('Shop',place,tradeNames[place],pool,'shelf')
}
for(const [part,places] of Object.entries(otherFittings)){
  for(const place of places.split(' '))line('Shop',place,tradeNames[place],trades[place],part)
}
for(const [place,pool] of Object.entries(homes)){
  line('Home',place,activities[place],pool,'shelf')
  if(homeCabinets.has(place))line('Home',place,activities[place],pool,'cabinet')
}
for(const [key,[part,place,detail]] of Object.entries(fitting)){
  const name={till:'Sales counters with tills',paper:'Desks',luggage:'Travel trunks and hall lockers'}[key]
  register('Fitting',key,name||fittingNames[key],{fitting:part,place,...detail},fittings[key])
}
register('Fitting','files','Filing cabinets',{fitting:'files'},fittings.paper)
register('Fitting','post','Mail shelves',{fitting:'shelf',post:true},fittings.mail)
register('Fitting','wash','Washstands',{fitting:'washbasin'},pools.wash)
register('Fitting','medical','First aid lockers',{fitting:'locker',kind:'medical'},pools.medical)
register('Fitting','tools','Tool benches',{fitting:'bench'},pools.tools)
register('Fitting','clothes','Hall wardrobes',{fitting:'wardrobe'},pools.clothes)
for(const {index,name,stock} of companies){
  register('Company',String(index),name+' · Shelf or dispatch',{fitting:'shelf',company:index},stock)
}
for(const [cuisine,menu] of Object.entries(restaurants))for(const [part,bin] of Object.entries({
  shelf:'shelf',rack:'shelf',fridge:'chilled',bench:'bench'
})){
  const name=menu.seller.label+' · '+positions[part]
  register('Kitchen',cuisine+'_'+part,name,{place:'restaurant',cuisine,fitting:part},menu[bin])
}
