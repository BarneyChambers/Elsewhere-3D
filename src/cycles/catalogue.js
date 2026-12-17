import {schemes} from '../paint-range.js'

// Real dimensions in metres. Wheelbase, rear/front rolling radii, rear
// section width, seat, fork rake from vertical, and the road speed in km/h.
// A style is a collection of compatible parts, not a reference to a mesh.
const groups={
  Performance:[
    ['superbike','Superbike','sport',1.42,.319,.305,.19,.824,24,285,'four','aero twin vents'],
    ['gp','Grand prix racer','sport',1.397,.325,.307,.205,.856,23,315,'four','race slick aero fins underseat'],
    ['streetfighter','Streetfighter','road',1.429,.317,.302,.192,.814,24,242,'four','blade high belly'],
    ['naked','Naked twin','road',1.377,.311,.305,.154,.792,25,182,'twin','trellis'],
    ['hyperbike','Hypersport','sport',1.528,.332,.309,.205,.805,24,307,'four','long twin bubble low pipes'],
    ['electric','Electric sport','road',1.474,.319,.313,.18,.813,24,208,'battery','blade mono panel'],
    ['endurogp','Endurance racer','sport',1.423,.319,.308,.189,.811,24,273,'four','race twin pods endurance'],
    ['dragbike','Drag bike','sport',1.962,.345,.288,.266,.681,31,238,'four','drag long slick low'],
    ['retrogrid','Eighties superbike','sport',1.478,.325,.323,.152,.801,27,213,'four','box race classic twin'],
    ['trackday','Lightweight racer','sport',1.343,.298,.297,.141,.791,23,188,'single','race short vents']
  ],
  Custom:[
    ['chopper','Long-fork chopper','cruise',1.941,.341,.381,.207,.659,44,154,'vee','apes springer long sissy slash'],
    ['bobber','Bobber','cruise',1.515,.341,.341,.176,.682,29,171,'vee','short solo white'],
    ['lowbike','Lowrider','cruise',1.688,.33,.347,.186,.63,34,152,'vee','low disc long pipes'],
    ['powerbike','Power cruiser','cruise',1.658,.349,.333,.237,.729,31,226,'four','dragbar belly pipes wide'],
    ['club','Club cruiser','cruise',1.584,.336,.352,.162,.728,31,183,'vee','club high'],
    ['hardtail','Rigid custom','cruise',1.68,.32,.367,.167,.648,37,144,'vee','rigid springer solo peanut'],
    ['bagger','Custom bagger','cruise',1.798,.329,.404,.182,.683,36,168,'vee','bags bat skirt disc'],
    ['fatbike','Fat-tyre cruiser','cruise',1.637,.352,.35,.224,.667,31,169,'vee','wide disc skirt'],
    ['hillbike','Hill climber','dirt',1.942,.365,.365,.178,.882,28,142,'vee','long spikes race'],
    ['salt','Salt flats special','vintage',1.804,.351,.344,.142,.701,31,231,'twin','long low race stream']
  ],
  'Trail & sport':[
    ['mx','Motocross','dirt',1.485,.345,.377,.115,.922,27,132,'single','race high mx'],
    ['enduro','Enduro','dirt',1.473,.343,.371,.134,.901,27,151,'single','guard high'],
    ['adventure','Adventure twin','tour',1.554,.333,.366,.151,.867,27,214,'twin','beak adventure cases guard'],
    ['rallyraid','Desert rally','dirt',1.534,.35,.377,.136,.911,28,173,'single','race desert tower guard'],
    ['trials','Trials bike','dirt',1.326,.337,.346,.113,.638,24,79,'single','short trials'],
    ['supermoto','Supermoto','dirt',1.432,.302,.302,.16,.868,25,171,'single','slick race high'],
    ['scrambler','Scrambler','classic',1.454,.339,.352,.149,.817,27,181,'twin','gravel high exhaust'],
    ['dualsport','Dual sport','dirt',1.455,.341,.364,.133,.855,27,149,'single','gravel rack'],
    ['sand','Sand dune runner','dirt',1.488,.355,.365,.21,.795,29,112,'single','wide spikes guard'],
    ['pitbike','Pit bike','dirt',1.139,.244,.266,.104,.733,25,86,'single','short mx race']
  ],
  Touring:[
    ['tourer','Grand tourer','tour',1.672,.33,.322,.182,.758,29,218,'flat','trunk bags fair luxury'],
    ['sporttourer','Sport tourer','sport',1.503,.322,.309,.173,.798,26,246,'four','twin bags tall'],
    ['roadking','Highway cruiser','cruise',1.679,.339,.351,.174,.736,31,176,'vee','skirt white bags screen'],
    ['interceptor','Motor patrol','tour',1.552,.332,.325,.164,.781,28,218,'flat','patrol cases fair tall'],
    ['response','Rescue motorcycle','tour',1.566,.337,.351,.155,.831,27,195,'twin','medical trunk cases beak guard'],
    ['dispatch','Dispatch rider','classic',1.473,.331,.334,.132,.783,28,158,'single','army rack satchels guard'],
    ['outfit','Military sidecar','classic',1.503,.337,.345,.129,.766,29,127,'flat','army side spare guard'],
    ['sidecar','Touring sidecar','cruise',1.612,.339,.344,.15,.732,30,142,'vee','side screen white skirt'],
    ['expedition','Overland expedition','tour',1.582,.344,.377,.158,.873,29,186,'flat','adventure beak cases trunk cans'],
    ['highway','Interstate special','cruise',1.679,.328,.338,.179,.731,30,183,'vee','trunk bat bags luxury']
  ],
  Scooters:[
    ['scooter','Italian scooter','step',1.267,.239,.239,.105,.775,27,96,'swing','round vintage shield'],
    ['mod','Mod scooter','step',1.311,.25,.25,.119,.767,28,105,'swing','round vintage shield mirrors spare white'],
    ['maxiscooter','Maxi scooter','step',1.568,.279,.293,.152,.758,27,166,'swing','fair luxury tall'],
    ['cityscoot','City scooter','step',1.291,.245,.257,.114,.771,26,113,'swing','shield modern'],
    ['delivery','Courier scooter','step',1.308,.261,.273,.117,.761,26,106,'swing','courier shield trunk'],
    ['moped','Pedal moped','cub',1.147,.286,.286,.067,.763,26,57,'single','pedals thin vintage'],
    ['cub','Step-through','cub',1.231,.298,.303,.082,.772,27,99,'single','shield rack'],
    ['minimoto','Monkey bike','road',1.092,.236,.236,.126,.706,25,87,'single','short mini'],
    ['escooter','Battery scooter','step',1.3,.257,.259,.117,.781,26,98,'battery','shield blade mono'],
    ['postie','Postal motorcycle','cub',1.252,.303,.31,.087,.779,27,103,'single','post satchels basket']
  ],
  Heritage:[
    ['cafe','Café racer','classic',1.427,.324,.333,.131,.784,26,198,'twin','low solo club'],
    ['standard','Roadster','classic',1.439,.333,.339,.126,.791,28,169,'twin','classic'],
    ['oldtimer','Pioneer motorcycle','vintage',1.363,.357,.357,.071,.819,27,81,'single','rigid pioneer pedals brass'],
    ['boardtrack','Board-track racer','vintage',1.44,.356,.356,.089,.769,28,136,'vee','rigid race low brass'],
    ['speedway','Speedway','vintage',1.324,.332,.366,.111,.798,24,116,'single','rigid race high speedway'],
    ['flatbike','Flat tracker','classic',1.436,.343,.343,.14,.818,26,171,'vee','race high gravel'],
    ['dustbin','Dustbin racer','vintage',1.393,.331,.333,.116,.764,28,183,'twin','race low dustbin'],
    ['springer','Springer twin','cruise',1.59,.347,.351,.132,.714,30,138,'vee','springer vintage white skirt brass'],
    ['boxer','Boxer roadster','classic',1.49,.339,.351,.139,.786,28,174,'flat','vintage solo'],
    ['ratbike','Rat bike','classic',1.524,.346,.347,.159,.755,32,144,'twin','rat exhaust satchels cans']
  ],
  'Road cycles':[
    ['roadcycle','Road bicycle','diamond',.996,.339,.339,.027,.966,17,43,'drop','fine'],
    ['trackcycle','Velodrome racer','diamond',.983,.336,.336,.024,.957,16,48,'drop','fixed disc aero'],
    ['timetrial','Time trial','aero',1.026,.34,.34,.028,.961,18,49,'aero','disc aero blade'],
    ['gravel','Gravel bicycle','diamond',1.064,.353,.353,.043,.949,19,39,'drop','gravel'],
    ['tourcycle','Touring bicycle','diamond',1.116,.345,.345,.038,.939,19,33,'drop','satchels rack touring'],
    ['fixed','Fixed gear','diamond',.998,.338,.338,.028,.948,17,40,'flat','fixed colour'],
    ['cyclocross','Cyclocross','diamond',1.033,.347,.347,.034,.952,18,41,'drop','gravel race'],
    ['randonneur','Randonneur','diamond',1.078,.344,.344,.037,.934,20,35,'drop','vintage frontbag fenders'],
    ['pursuitbike','Pursuit bicycle','aero',1.011,.341,.321,.028,.957,17,47,'aero','aero race'],
    ['safety','Victorian safety','diamond',1.134,.374,.374,.036,.956,23,29,'sweep','vintage brass fenders']
  ],
  'Mountain & BMX':[
    ['mountain','Mountain bike','mtb',1.171,.367,.367,.061,.916,23,35,'flat','gravel shock'],
    ['downhill','Downhill bike','mtb',1.264,.355,.371,.069,.866,27,34,'rise','shock swing race'],
    ['trailcycle','Trail bicycle','mtb',1.219,.365,.365,.066,.911,24,35,'flat','swing shock'],
    ['snowbike','Fat bike','mtb',1.177,.385,.385,.119,.917,23,28,'flat','wide'],
    ['bmx','Freestyle BMX','bmx',.937,.261,.261,.055,.751,16,29,'rise','pegs short'],
    ['bmxrace','Racing BMX','bmx',1.006,.264,.264,.046,.787,16,33,'rise','race'],
    ['jump','Dirt jumper','mtb',1.114,.336,.336,.057,.803,22,30,'rise','shock short'],
    ['trialcycle','Trials bicycle','bmx',1.046,.301,.299,.063,.737,18,26,'flat','trials'],
    ['bikepack','Bikepacking rig','mtb',1.129,.36,.36,.056,.933,21,32,'drop','touring frontbag framebag rack'],
    ['klunker','Klunker','beach',1.144,.342,.342,.058,.872,23,32,'rise','vintage gravel']
  ],
  'City cycles':[
    ['citybike','City bicycle','stepbike',1.114,.351,.351,.043,.907,22,29,'sweep','basket fenders rack'],
    ['beach','Beach cruiser','beach',1.208,.338,.338,.058,.837,26,28,'sweep','white fenders'],
    ['folding','Folding bicycle','fold',1.049,.258,.258,.048,.908,21,28,'rise','rack hinge'],
    ['cargo','Front loader','cargo',1.859,.345,.261,.052,.917,22,27,'sweep','crate fenders'],
    ['longtail','Longtail cargo','longtail',1.451,.259,.31,.054,.904,21,28,'rise','rack satchels'],
    ['baker','Baker’s bicycle','diamond',1.186,.35,.257,.05,.91,23,28,'sweep','crate vintage fenders'],
    ['utility','Utility roadster','diamond',1.144,.352,.352,.041,.929,22,31,'sweep','rack fenders vintage'],
    ['mixte','Mixte bicycle','stepbike',1.087,.343,.343,.037,.927,19,34,'flat','mixte fenders'],
    ['banana','Banana-seat bike','beach',1.131,.28,.239,.061,.791,23,28,'rise','sissy white vintage'],
    ['commute','Hybrid bicycle','diamond',1.088,.352,.352,.042,.931,20,34,'flat','fenders rack']
  ]
}

const paints={
  racing:[36,33,29,42,28,45,20,48,50],road:[8,10,22,3,18,33,26,35,46,49],
  old:[1,16,23,5,15,34,10,8,44],scooter:[17,24,32,23,20,41,11,27],
  field:[7,13,14,16,15],service:[0,33,10,11],rescue:[0,36,29,22],
  cycle:[17,22,25,26,28,29,34,37,38,39,40,43,46,51]
}
export const bikeGroups=Object.keys(groups)
export const cycles=Object.entries(groups).flatMap(([group,rows])=>rows.map(
  ([key,name,form,base,rr,fr,width,seat,rake,max,unit,tags])=>{
    const pedal=['drop','flat','rise','aero','sweep'].includes(unit)&&!['classic','tour'].includes(form)
    const kind=pedal?'bicycle':'motorbike'
    const flags=tags.split(' '),has=k=>flags.includes(k)
    const palette=has('army')?paints.field:has('patrol')?paints.service:has('medical')?paints.rescue:
      has('post')||has('courier')?[23,8,20,22,28,33]:pedal?paints.cycle:has('race')||form==='sport'?paints.racing:
        form==='step'||form==='cub'?paints.scooter:['classic','vintage','cruise'].includes(form)?paints.old:paints.road
    return {group,key,name,form,base,rr,fr,width,seat,rake,max,unit,flags,pedal,kind,palette}
  }))
export const cycleIndex=new Map(cycles.map(t=>[t.key,t]))
export const motorbikes=cycles.filter(t=>!t.pedal)
export const bicycles=cycles.filter(t=>t.pedal)

// Reuse the existing short-vehicle slot for saved records and the room
// envelope. The bike code supplies geometry, handling, storage and power.
// No entries are added to the car range, classifieds or achievements.
export const bikeSlot=9
const known=new WeakMap()
export const bikeChassis=v=>v?.model===bikeSlot&&(v.variant==null||v.variant===bikeSlot)
export function cycleKey(v){
  if(!bikeChassis(v))return
  const id=typeof v.source==='string'?v.source:v.id
  if(typeof id!=='string')return
  const cached=known.get(v)
  if(cached?.id===id)return cached.key
  const i=id.lastIndexOf('~')
  // Only recognise a complete order, exactly as in factoryOrder. Bad
  // saves and peer descriptions must never send a car rig to a bike IK.
  const key=i>=0?readBikeCode(id.slice(i+1),schemes)?.key:undefined
  known.set(v,{id,key})
  return key
}
export const bikeType=v=>cycleIndex.get(cycleKey(v))
export const isBike=v=>!!bikeType(v)
export const hasSidecar=v=>!!bikeType(v)?.flags.includes('side')
export const isPedal=v=>!!bikeType(v)?.pedal
export const profileNames={
  sport:['Works','Sprint','Endurance','Homologation'],
  road:['Street','Minimal','Muscle','Sport'],
  cruise:['Custom','Chopped','Deluxe','Long & low'],
  vintage:['Works','Stripped','Special','Land speed'],
  classic:['Factory','Clubman','Continental','Café'],
  dirt:['Factory','Sprint','Raid','Works team'],
  tour:['Road','Patrol','Expedition','Cross-country'],
  step:['Classic','City','Deluxe','Sport'],
  cub:['Town','Courier','Touring','Street'],
  mtb:['Trail','Cross-country','Alpine','Downhill'],
  bmx:['Park','Flatland','Street','Race'],
  beach:['Promenade','Boardwalk','Deluxe','Custom'],
  cargo:['Urban','Compact','Freight','Express'],
  diamond:['Club','Lightweight','Touring','Competition'],
  aero:['Hour record','Sprint','Time trial','Pursuit'],
  stepbike:['Classic','City','Touring','Commuter'],
  fold:['Traveller','Compact','City','Sport'],
  longtail:['Delivery','Compact','Hauler','Express']
}
export function bikeProfiles(type){
  return profileNames[type.form]||profileNames.diamond
}
export const wheels=['Wire','Cast','Split','Deep rim','Disc','Turbo','Laced','Blades']
export const bars=['Straight','Riser','Swept','Drop','Clip-on','Tall','Aero']
export const lamps=['Round','Twins','Rectangle','Blade','Stacked','Rally']
// The first fourteen nibbles retain the original EB1 layout. Body and fork
// are a paired optional extension so a saved code never loses its seed.
const silhouettes={
  sport:['Split vent','Quarter fairing','Endurance','Winglets'],
  road:['Street','Open trellis','Muscle','Chin spoiler'],
  classic:['Teardrop','Slab tank','Knee pads','Café racer'],
  vintage:['Tin tank','Torpedo','Saddle tank','Board track'],
  cruise:['Teardrop','Peanut','Split tank','Stretched'],
  tour:['Road','Compact','Expedition','Grand tour'],
  dirt:['Motocross','Minimal','Desert','Rally'],
  step:['Round','Cut down','Deluxe','Sports'],
  cub:['Apron','Stripped','Pressed steel','Street'],
  diamond:['Diamond','Compact','Double top tube','Aerofoil'],
  aero:['Pursuit','Beam','Monocoque','Flying V'],
  mtb:['Trail','Sloping','Hydroformed','Y frame'],
  bmx:['Classic','Low slung','Twin top tube','Monocoque'],
  beach:['Cantilever','Twin bar','Tank','Arched'],
  stepbike:['Step through','Swan neck','Twin loop','Mixte'],
  fold:['Monotube','Z frame','Twin spar','Step through'],
  cargo:['Timber box','Open bed','Panel van','Canopy'],
  longtail:['Rear deck','Slatted rack','Guard rails','Utility box']
}
const forks={
  motor:['Telescopic','Inverted','Gaiters','Springer','Girder','Leading link'],
  pedal:['Straight','Curved','Suspension','Dual crown','Truss']
}
export const cycleFittings=[
  ['profile','Profile',null],['rim','Wheels',wheels],['bars','Bars',bars],
  ['lamp','Headlight',lamps],['saddle','Saddle',['Black','Tan','Oxide','Ivory','Contrast']],
  ['rubber','Tyres',['Road','Off road','Whitewall','Tan wall','Slick']],
  ['cargo','Luggage',['None','Roll','Panniers','Top case','Touring set','Front basket']],
  ['screen','Windscreen',['None','Flyscreen','Touring']],
  ['mirrors','Mirrors',['None','Stalk','Bar end']],
  ['exhaust','Exhaust',['Low','High','Twin','Short']],
  ['metal','Hardware',['Satin','Black','Brass','Copper']],
  ['number','Race plate',['None','Numbered']],
  ['guard','Mudguards',['Bare','Short','Full length']],
  ['colourRim','Rim finish',['Silver','Black','Gold','Body','Contrast']],
  ['bodywork','Bodywork',null],['fork','Fork',null]
]
export const bikeDims=['length','width','roof','rake','base','tyre']
export function compatible(t,k){
  if(k==='exhaust')return !t.pedal&&t.unit!=='battery'&&t.unit!=='swing'
  if(k==='screen')return !t.pedal&&!t.flags.includes('dustbin')
  if(k==='cargo')return !(t.form==='cargo'||t.flags.includes('crate'))
  return true
}
export function bikeParts(type){
  const choices={
    profile:bikeProfiles(type),bodywork:type.flags.includes('stream')?['Torpedo','Dolphin','Jet fin','Twin pods']:
      type.flags.includes('dustbin')?['Full shell','Dolphin','Flat front','Cutaway']:
      type.flags.includes('side')?['Round tub','Skiff','All weather','Boat tail']:silhouettes[type.form],fork:type.pedal?forks.pedal:forks.motor,
    bars:bars.slice(0,3).concat(type.pedal?['Drop','Aero']:['Clip-on','Tall'])
  }
  return cycleFittings.filter(([k])=>compatible(type,k)).map(([k,label,values])=>
    [k,k==='bodywork'&&type.pedal?type.form==='cargo'?'Carrier':'Frame':label,choices[k]||values])
}

const hex=(n,d=1)=>n.toString(16).padStart(d,'0')
export function bikeCode({key,stamp,scheme,spec={}}){
  const fields=cycleFittings.slice(0,spec.bodywork||spec.fork||spec.history?16:14).map(([k])=>hex(spec[k]||0)).join('')+
    (spec.history?hex(spec.history):'')
  const dimensions=bikeDims.map(k=>hex(100+(spec[k]||0),2)).join('')
  const colour=spec.paint==null?'':hex(spec.paint,6)+hex(spec.accent,6)+spec.mask
  const extra=/[1-9a-f]/.test(fields)||colour||bikeDims.some(k=>spec[k])
  return ['EB1',key,stamp,scheme,...(extra?[fields+dimensions+colour]:[])].join('-')
}
export function readBikeCode(code,schemes){
  const m=/^eb1-([a-z]+)-([0-9a-f]{16})-(\d{1,2})(?:-([0-9a-f]{14}(?:[0-9a-f]{2}[1-8]?)?)([0-9a-f]{12})(?:([0-9a-f]{6})([0-9a-f]{6})([0-9]))?)?$/i.exec(code)
  if(!m)return
  const key=m[1].toLowerCase(),type=cycleIndex.get(key)
  if(!type||!schemes[+m[3]])return
  const order={key,stamp:m[2].toLowerCase(),variant:bikeSlot,scheme:+m[3]}
  if(!m[4])return order
  const spec={},choices=new Map(bikeParts(type).map(([k,,values])=>[k,values.length]))
  for(const [i,[k]] of cycleFittings.slice(0,m[4].length).entries()){
    const value=parseInt(m[4][i],16)
    if(value>(choices.get(k)||0))return
    if(value)spec[k]=value
  }
  if(m[4].length===17)spec.history=+m[4][16]
  for(const [i,k] of bikeDims.entries()){
    const n=parseInt(m[5].slice(i*2,i*2+2),16)-100
    if(n>100)return
    if(n)spec[k]=n
  }
  if(m[6])Object.assign(spec,{paint:parseInt(m[6],16),accent:parseInt(m[7],16),mask:+m[8]})
  if(Object.keys(spec).length)order.spec=spec
  return order
}
