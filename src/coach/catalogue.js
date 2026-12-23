import {finishTags} from './history.js'
// A body style selects construction rules and compatible mechanical mounts.
// Never use the row number as a save key. New coachbuilders can be added in
// any order without changing a vehicle already built from a stamped code.
import {hash,roll} from '../../Elsewhere/src/math.js'
import {cycles,cycleIndex,bikeSlot,bikeChassis,bikeCode,readBikeCode} from '../cycles/catalogue.js'
import {range,series} from '../range.js'
import {schemes,paintRoll} from '../paint-range.js'
import {fittingCode,unpackFittings} from './fittings.js'

const sections={
  Street:[
    ['sedan','Sedan',0,'saloon','tour city','1 3 8 10 4 15 12 0 11'],
    ['executive','Executive saloon',0,'saloon','lux','1 10 14 5 7 15'],
    ['limousine','Stretch limousine',0,'saloon','lux','44 1 10 0 5'],
    ['estate','Estate',1,'estate','tour city lux','3 6 7 10 5 13 0'],
    ['woodie','Wood-panel wagon',1,'estate','trail','16 17 24 7 6'],
    ['liftback','Liftback',1,'hatch','sport tour','3 5 7 9 11 15'],
    ['taxi','City taxi',0,'saloon','city','20 29 2'],
    ['hatch','Hatchback',9,'hatch','tour city sport','4 5 6 8 9 10 12 16 28'],
    ['mpv','People carrier',1,'estate','tour','10 3 2 11 15 9'],
    ['brake','Shooting brake',4,'estate','lux sport','7 8 10 19 25 35'],
    ['lowrider','Boulevard lowrider',0,'saloon','lux','16 19 26 37 38 43 46 47'],
    ['cab','Black cab',8,'pontoon','city','1 10 44 5 16']
  ],
  Miniature:[
    ['kei','Kei car',9,'hatch','city','17 18 20 22 24 25 27 32'],
    ['micro','Bubble car',9,'bubble','city','17 20 22 27 32 33 37'],
    ['keivan','Kei van',2,'panel','city','17 18 20 24 25 32 37'],
    ['keitruck','Kei truck',3,'bed','city','0 11 17 25 32'],
    ['roadster','Pocket roadster',5,'sport','sport','17 22 29 32 36 37'],
    ['mini','City classic',9,'hatch','city','7 8 16 19 22 24 25'],
    ['trike','Three-wheeler',9,'bubble','city','0 8 17 20 24 27'],
    ['cart','Golf cart',9,'cart','tour city','0 2 16 17 22 24']
  ],
  Performance:[
    ['supercar','Wedge supercar',5,'sport','sport circuit','20 29 36 41 48'],
    ['hypercar','Hypercar',5,'sport','circuit flare','22 28 29 31 36 38 44 46 49'],
    ['speedster','Speedster',5,'sport','race','16 20 22 33 36 41'],
    ['targa','Targa',5,'sport','lux tour','3 8 13 16 20 29 39'],
    ['gt','Grand tourer',4,'coupe','lux','5 8 10 12 16 33 43'],
    ['fastback','Fastback',4,'coupe','sport race','8 16 20 24 28 30 34'],
    ['muscle','Muscle car',4,'coupe','muscle','1 8 18 19 20 22 36'],
    ['tuner','Street tuner',0,'saloon','sport race','28 29 33 36 38 41 45 50'],
    ['rally','Rally hatch',9,'hatch','raid race flare','0 8 20 28 33 36 41'],
    ['prototype','Endurance prototype',5,'sport','race circuit','0 19 20 22 28 33 34 36'],
    ['formula','Open-wheel racer',5,'formula','race circuit','8 16 20 22 28 33 36'],
    ['stock','Stock car',4,'coupe','race','28 29 33 34 36 41 43 45'],
    ['hillclimb','Hillclimb special',9,'hatch','race flare','28 29 33 36 41 45 50'],
    ['dragster','Dragster',5,'racer','circuit','19 20 22 30 38 41 43 47']
  ],
  Heritage:[
    ['brass','Brass-era tourer',8,'brass','city lux','1 5 10 12 16 19'],
    ['runabout','Veteran runabout',8,'brass','tour','1 5 7 16 19 22'],
    ['hotrod','Hot rod',8,'brass','muscle','1 8 18 19 20 22 38'],
    ['streamline','Streamline coupé',8,'pontoon','lux tour','1 5 10 16 17 25'],
    ['belair','Two-tone cruiser',8,'fins','tour lux','8 9 13 17 19 27 32'],
    ['convertible','Tailfin convertible',8,'fins','flare tour','8 17 19 27 32 36'],
    ['hearse','Landau hearse',1,'estate','lux','1 10 44'],
    ['surf','Split-screen camper',2,'panel','trail','6 9 16 17 20 22 27 32'],
    ['racer','Pre-war racer',5,'racer','race','7 8 16 17 24 28 33'],
    ['depot','Depot hack',8,'brass','tour','1 7 10 12 16 19 24']
  ],
  Utility:[
    ['pickup','Pickup',3,'bed','trade trail sport','3 5 6 7 8 10 11 12 19'],
    ['stepside','Stepside pickup',3,'bed','trail trade','8 12 16 17 19 24'],
    ['ute','Sport utility coupé',4,'bed','sport muscle','0 3 8 18 22 28'],
    ['dually','Heavy-duty pickup',3,'bed','trail guard','1 3 7 8 10 11'],
    ['suv','Sport utility',6,'estate','tour lux','0 5 7 10 11 14'],
    ['overland','Expedition 4×4',6,'offroad','raid trail','2 7 12 13 14 16 25'],
    ['scout','Short-wheelbase 4×4',7,'offroad','trail sport','3 7 9 16 18 20 22'],
    ['safari','Open safari jeep',7,'offroad','city trail','2 7 13 16 24'],
    ['crawler','Rock crawler',7,'offroad','crawl','1 8 16 18 20 22'],
    ['desert','Baja truck',3,'bed','raid','0 8 20 22 28 31 33 36'],
    ['buggy','Dune buggy',7,'buggy','city raid','8 9 17 18 20 22 27'],
    ['monster','Monster truck',3,'bed','raid','8 16 20 28 31 38 41 44 47'],
    ['motorhome','Coachbuilt motorhome',3,'box','trade trail','0 2 11 17 24 32'],
    ['farm','Farm tractor',7,'machine','crawl trail','7 8 16 18 20 22 23 28']
  ],
  Service:[
    ['police','Police cruiser',0,'saloon','guard','1 10 44'],
    ['pursuit','Highway interceptor',4,'coupe','race sport','1 10 44'],
    ['sheriff','Sheriff 4×4',6,'offroad','guard','2 7 10 14'],
    ['ambulance','Ambulance',2,'box','cold haul','0 2 33'],
    ['medic','Rapid response',1,'estate','guard','0 18 33'],
    ['fire','Fire engine',3,'rig','guard','8 19 36'],
    ['rescue','Mountain rescue',6,'offroad','guard','8 18 20 22'],
    ['military','Armoured utility',6,'military','trade raid','7 13 14 16'],
    ['field','Field jeep',7,'offroad','guard trail','7 13 14'],
    ['convoy','Troop carrier',3,'rig','guard trail','7 13 14'],
    ['patrol','Forestry patrol',7,'offroad','guard','7 13 16 25'],
    ['cash','Armoured cash van',2,'panel','haul trade','1 3 7 11 14 16'],
    ['ladder','Aerial ladder truck',3,'rig','guard','8 19 23 36'],
    ['plough','Snowplough',3,'rig','trail','8 11 20 22 23 29']
  ],
  Work:[
    ['panel','Panel van',2,'panel','trade haul','0 2 3 6 10 11 15'],
    ['minibus','Minibus',2,'panel','city sport','0 3 4 5 13 15'],
    ['camper','High-roof camper',2,'panel','trail','0 2 7 15 24'],
    ['plumber','Trades van',2,'panel','trade','0 2 3 5 11 16'],
    ['post','Parcel van',2,'panel','sport','19 0 20 28'],
    ['food','Food truck',2,'box','trade','17 20 22 24 27 32'],
    ['box','Box truck',3,'box','trade','0 2 3 7 11 15'],
    ['reefer','Refrigerated truck',2,'box','cold','0 2 3 11 15'],
    ['flatbed','Dropside truck',3,'rig','trade','0 2 3 7 8 10'],
    ['wrecker','Tow truck',3,'rig','guard','0 8 20 22 28'],
    ['linesman','Bucket truck',3,'rig','trade','0 2 20 22'],
    ['tipper','Tipper truck',3,'rig','trail','1 8 18 20 22'],
    ['tanker','Fuel tanker',3,'rig','trade','0 8 11 20 22'],
    ['mixer','Concrete mixer',3,'rig','trade','0 8 20 22 28'],
    ['refuse','Refuse truck',3,'rig','trade','0 7 16 18 22'],
    ['tractor','Tractor unit',3,'rig','trade','1 3 8 16 19 22'],
    ['logs','Log hauler',3,'rig','trail trade','3 7 8 16 20 22 26'],
    ['carrier','Rollback recovery',3,'rig','guard trade','0 8 11 20 22 28'],
    ['airport','Airport stairs',3,'rig','trade','0 11 20 24 33'],
    ['sweeper','Street sweeper',3,'rig','trade','0 7 11 20 22 23 33'],
    ['forklift','Forklift',7,'machine','city crawl','8 18 20 22 23 29']
  ],
  Transit:[
    ['citybus','City bus',3,'bus','trade','0 2 11 15'],
    ['school','School bus',3,'bus','trade','20 29'],
    ['tourbus','Touring coach',3,'bus','trade','0 3 10 11'],
    ['double','Double-decker',3,'bus','trade','8 19 36'],
    ['sightseeing','Open-top bus',3,'bus','trade','8 16 19 20 22 36'],
    ['trolley','Heritage trolley',3,'bus','trade','5 7 8 12 16 19'],
    ['jeepney','Jeepney',3,'bus','trail trade','8 9 17 19 20 22 28 32 38']
  ]
}
export const bodies=Object.entries(sections).flatMap(([group,rows])=>rows.map(
  ([key,name,model,form,styles,palette])=>({
    group,key,name,model,form,styles:styles.split(' '),palette:palette.split(' ').map(Number)
  })
))
export const bodyIndex=new Map(bodies.map(b=>[b.key,b]))
export const categories=Object.keys(sections)
export const collection=[...bodies,...cycles]
export const typeFor=key=>bodyIndex.get(key)??cycleIndex.get(key)
const models=bodies.map(b=>range.filter(m=>m.model===b.model&&b.styles.includes(m.style)))
export const compatibleSeries=type=>models[bodies.indexOf(type)]
const hex=n=>n.toString(16).padStart(8,'0')

// A two-word stamp keeps text seeds portable across file URLs, save files
// and peers. Each subassembly uses a named stream, never the world RNG.
export function fingerprint(seed){
  return hex(hash('body/'+seed))+hex(hash('trim/'+seed,0x27d4eb2d))
}
// The stamp is authoritative. Carry the editable spelling of a named seed
// only when it generates this exact build, including on a return trip.
export function seedLabel(order,text){
  return typeof text==='string'&&text.length<=96&&order?.stamp===fingerprint(text)?text:''
}
const randomAt=(stamp,key)=>roll(hash(key,parseInt(stamp.slice(0,8),16)),parseInt(stamp.slice(8),16))
export function buildOrder(seed,key,paint){
  const stamp=fingerprint(seed)
  const type=typeFor(key)??bodies[Math.floor(randomAt(stamp,'body')*bodies.length)]
  const pool=compatibleSeries(type)
  const variant=type.kind?bikeSlot:pool[Math.floor(randomAt(stamp,'line/'+type.key)*pool.length)].number
  const scheme=Number.isInteger(paint)&&schemes[paint]?paint:
    type.palette[Math.floor(randomAt(stamp,'enamel/'+type.key)*type.palette.length)]
  return {key:type.key,stamp,variant,scheme}
}
// The six optional nibbles are profile, wheels, ride height, headlights,
// radiator and spoiler. Two RGB values and a mask allow hand-mixed enamel.
// A base code is unchanged when all the options are left at Factory.
const fields=['profile','rim','stance','lamp','grille','wing']
// Six optional signed controls, encoded with 100 as their neutral point.
// This leaves the original EM1 form untouched for unmodified builds.
export const adjustments=['length','width','roof','rake','base','tyre']
const colour=n=>n.toString(16).padStart(6,'0')
export function orderCode({key,stamp,variant,scheme,spec,fit=0}){
  if(cycleIndex.has(key))return bikeCode({key,stamp,scheme,spec})
  const parts=['EM1',key,stamp,variant,scheme]
  if(spec||fit){
    spec??={}
    // The profile digit also records street or old-save mount dimensions
    // when a player takes an existing car from My cars into the studio.
    // Ride height uses two bits. The upper two select the door hinges.
    const flags=fields.map(k=>{
      const extra=k==='profile'?fit*5:k==='stance'?(spec.hinge||0)*4:0
      return ((spec[k]||0)+extra).toString(16)
    }).join('')
    const ink=spec.paint==null?'':colour(spec.paint)+colour(spec.accent)+spec.mask
    const shape=adjustments.some(k=>spec[k])
    // The tag shares the fitting prefix. A maximum-size build still uses 80 characters.
    const fittings=fittingCode(spec)
    const extra=spec.history?finishTags[spec.history]+(fittings.slice(1)||'000000'):fittings
    if(ink||flags!=='000000'||shape||extra)parts.push(flags+ink)
    if(shape)parts.push(adjustments.map(k=>(100+(spec[k]||0)).toString(16).padStart(2,'0')).join(''))
    if(extra)parts.push(extra)
  }
  return parts.join('-')
}
export function readOrder(text){
  if(typeof text!=='string'||text.length>80)return
  if(/^eb1-/i.test(text.trim()))return readBikeCode(text.trim(),schemes)
  const m=/^em1-([a-z]+)-([0-9a-f]{16})-(\d{1,3})-(\d{1,2})(?:-([0-9a-e][0-9ab][0-9a-f][0-9ab][0-7][0-4])(?:([0-9a-f]{6})([0-9a-f]{6})([0-9]))?(?:-([0-9a-f]{12}))?(?:-([xnrpcbtfw])([0-9a-f]{6}))?)?$/i.exec(text.trim())
  if(!m)return
  const key=m[1].toLowerCase(),variant=+m[3],scheme=+m[4],type=bodyIndex.get(key)
  if(!type||range[variant]?.model!==type.model||!schemes[scheme])return
  const order={key,stamp:m[2].toLowerCase(),variant,scheme}
  if(m[5]){
    const spec=order.spec={}
    const fit=Math.floor(parseInt(m[5][0],16)/5)
    if(fit){
      if(!streetKeys.has(key))return
      order.fit=fit
    }
    fields.forEach((k,i)=>{
      let value=parseInt(m[5][i],16)-(i===0?fit*5:0)
      if(k==='stance'&&value>=4){spec.hinge=value>>2;value&=3}
      if(value)spec[k]=value
    })
    if(m[9])for(const [i,k] of adjustments.entries()){
      const value=parseInt(m[9].slice(i*2,i*2+2),16)-100
      if(value>100)return
      if(value)spec[k]=value
    }
    if(m[6])Object.assign(spec,{paint:parseInt(m[6],16),accent:parseInt(m[7],16),mask:+m[8]})
    if(m[10]){
      const history=finishTags.indexOf(m[10].toLowerCase())
      if(history<0||!unpackFittings(m[11],spec))return
      if(history)spec.history=history
    }
    if(!Object.keys(spec).length)delete order.spec
  }
  return order
}
export function orderVehicle(order,id='book'){
  const {variant,scheme}=order
  return {id:id+'~'+orderCode(order),model:range[variant].model,variant,scheme,trail:range[variant].trail}
}

// Selection for street traffic and existing saves. Specialist bodies are
// intentionally less frequent than private or fleet cars. A compact garage
// still gets cars which fit its original bay. Never consult mutable paint.
const streets=[
  {tour:'sedan sedan executive taxi sedan',city:'sedan taxi sedan',lux:'executive executive sedan executive lowrider',sport:'sedan tuner sedan',guard:'police police sedan',race:'tuner tuner sedan'},
  {tour:'estate estate mpv woodie',city:'liftback estate mpv',trail:'estate woodie estate',lux:'estate hearse estate',sport:'liftback estate',guard:'medic estate'},
  {trade:'panel panel plumber post food',city:'keivan panel minibus',cold:'reefer ambulance panel',trail:'camper surf panel',haul:'panel ambulance camper cash',sport:'minibus panel post'},
  {trade:'pickup pickup box flatbed linesman tractor',city:'keitruck stepside pickup',trail:'stepside dually pickup tipper convoy',guard:'wrecker wrecker fire pickup',sport:'pickup dually',raid:'desert pickup'},
  {sport:'fastback gt pursuit',lux:'gt fastback brake',race:'fastback pursuit gt stock',muscle:'muscle muscle ute',raid:'ute fastback',flare:'muscle gt'},
  {sport:'supercar targa roadster',lux:'targa supercar',race:'speedster supercar prototype',flare:'hypercar supercar',tour:'roadster targa',circuit:'hypercar supercar prototype'},
  {trail:'overland overland suv',tour:'suv suv overland',raid:'military overland',trade:'military suv overland',lux:'suv suv',guard:'rescue sheriff overland'},
  {trail:'scout scout field',city:'buggy safari scout',raid:'buggy scout crawler',crawl:'crawler scout',guard:'patrol field',sport:'scout safari'},
  {lux:'belair streamline brass',tour:'convertible belair runabout depot',flare:'convertible belair hotrod',muscle:'hotrod belair',city:'brass runabout belair cab cab',raid:'streamline hotrod'},
  {sport:'hatch hatch rally',city:'kei mini micro hatch trike hatch',raid:'rally hatch',race:'rally hatch hillclimb',tour:'hatch kei mini',flare:'rally hatch hillclimb'}
]
const business=['sedan','estate','panel panel plumber post','pickup box flatbed']
export const streetPool=line=>streets[line.model][line.style]
const streetKeys=new Set([...streets.flatMap(s=>Object.values(s)),...business].join(' ').split(' '))
const salvage=['sedan hatch fastback','suv overland scout','pickup stepside','panel surf']
export const coachID=v=>typeof v.source==='string'?v.source:String(v.id??'')
export function customOrder(v){
  const id=coachID(v)
  const at=id.lastIndexOf('~')
  if(at<0)return
  const order=readOrder(id.slice(at+1))
  if(order&&(cycleIndex.has(order.key)?bikeChassis(v):order.variant===series(v).number))return order
}
export function factoryOrder(v,wreck=false){
  const id=coachID(v),line=series(v),k=line.model
  const order=!wreck&&customOrder(v)
  if(order)return order
  const stamp=fingerprint(id+'/'+line.number+(wreck?'/salvage':''))
  const garage=id.endsWith('/garage-car')&&!wreck
  const pool=(wreck?salvage[(v.model||0)%4]:garage&&k===3?'pickup stepside pickup':
    (v.operator!=null||v.fleet)&&business[k]||streetPool(line)).split(' ')
  const key=pool[Math.floor(randomAt(stamp,'body')*pool.length)]
  const {palette}=bodyIndex.get(key)
  const scheme=schemes[v.scheme]?v.scheme:
    palette[Math.floor(randomAt(stamp,'enamel')*palette.length)]??paintRoll(id,0)
  const stock={key,stamp,variant:line.number,scheme}
  if(garage)stock.spec={carrier:1}
  return stock
}
