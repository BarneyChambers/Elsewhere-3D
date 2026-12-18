// Original pilotable craft. The catalogue and plans are pure data modules,
// shared by site sampling, save validation, motion and the studio.
import {hash,roll} from '../../Elsewhere/src/math.js'

export const boatTiers=Object.freeze(['common','uncommon','rare','epic','legendary'])
const weights=[7300,2000,580,110,10]
const sites={m:'marina',h:'harbour',p:'pier',f:'fishing',a:'mooring'}
const waters={r:'river',l:'lake',s:'sea'}

// Hull, layout, drive, overall LOA / beam / draught in m, loaded kg,
// installed kW, speed in m/s, fuel in litres, seats, site and water
// affinities. Upper case S also qualifies for an offshore berth.
const rows=[
  [
    ['skiff','Reed Skiff','skiff','bench','outboard',3.82,1.56,.31,338,11,7.9,24,2,'mhpfa','rls','timber'],
    ['jon','Marsh Runner','flat','bench','outboard',4.26,1.67,.26,402,18,9.4,30,3,'hpfa','rl','alloy bowbox'],
    ['punt','Orchard Punt','flat','bench','electric',3.46,1.49,.22,314,4,3.7,18,2,'mpfa','rl','timber rail'],
    ['dinghy','Harbour Tender','round','bench','outboard',3.33,1.45,.29,287,7,6.2,18,2,'mhpfa','rls','clinker'],
    ['rubber','Shorebird','rib','bench','outboard',3.64,1.76,.27,316,15,9.2,24,2,'mhpfa','rls','rubber'],
    ['dory','Bream Dory','dory','bench','outboard',4.91,1.81,.38,515,18,8.5,32,3,'hpfa','rls','timber pots'],
    ['pram','Ferry Pram','pram','bench','electric',3.19,1.51,.23,264,3,3.3,14,2,'mpfa','rl','clinker bowbox'],
    ['bass','Perch Flats','flat','side','outboard',4.92,1.94,.33,592,52,14.3,61,2,'mpfa','rl','casting rods'],
    ['open','Sandpiper','vee','centre','outboard',5.14,2.04,.41,790,56,14.7,76,3,'mhpfa','rls','rail anchor'],
    ['lobster','Cobbler','round','house','inboard',6.52,2.41,.63,1850,55,6.4,124,3,'hpfa','ls','pots mast timber'],
    ['canal','Towpath','barge','aft','inboard',7.12,2.04,.5,3140,23,4.2,82,3,'mhpa','rl','roof windows'],
    ['runabout','Saltwater Six','vee','bowrider','stern',5.38,2.13,.48,1020,104,17.4,99,4,'mhpa','rls','glass lounge'],
    ['taxi','Market Launch','round','forward','inboard',6.21,2.16,.57,1670,52,7.1,108,5,'hpa','rls','roof rail'],
    ['pontoon','Picnic Float','pontoon','side','outboard',5.41,2.42,.39,1310,45,9.8,80,4,'mpa','rl','lounge canopy'],
    ['netter','Seine Boat','dory','side','outboard',5.72,2.07,.44,884,41,11.8,79,3,'hpfa','rls','nets mast alloy'],
    ['creek','Creek Jet','flat','side','jet',4.69,1.92,.21,620,85,17.8,65,2,'mpfa','rl','alloy glass']
  ],
  [
    ['rib','Cross Sound','rib','centre','outboard',5.82,2.36,.44,1030,112,19.8,141,4,'mhpfa','ls','rubber arch'],
    ['work','Quarry Mule','barge','house','inboard',7.48,2.67,.67,3800,90,7.8,210,3,'hpfa','rls','crane fenders'],
    ['tow','Wake Finch','vee','bowrider','inboard',6.47,2.47,.53,1830,240,19.3,191,5,'mpa','rl','tower boards lounge'],
    ['lake','Hearthside','pontoon','side','outboard',7.22,2.67,.49,2160,108,13.6,154,6,'mpa','rl','roof lounge rail'],
    ['day','Aster Day Boat','round','forward','electric',5.48,2.13,.45,985,26,7.4,62,4,'mhpa','rls','clinker canopy'],
    ['cuddy','Bluegill','vee','cuddy','stern',6.79,2.38,.55,1900,176,18.9,187,4,'mhpa','ls','glass hatch'],
    ['sportfish','King Mackerel','deep','centre','outboard',6.91,2.43,.54,1890,165,19.2,204,4,'mhpfa','lS','rods top flare'],
    ['crab','Rookery','round','house','inboard',7.73,2.76,.75,3460,93,8.1,238,3,'hfa','S','winch pots mast'],
    ['pilot','Dawn Pilot','deep','house','inboard',8.25,2.83,.72,4230,297,16.3,384,4,'hpa','S','rail fenders mast'],
    ['sprint','Flying Pike','pad','side','outboard',5.78,2.19,.43,977,162,24.9,112,3,'mpfa','rl','casting rods foil'],
    ['launch','Willow Slipper','classic','cuddy','inboard',6.86,2.09,.51,1260,133,17.9,130,3,'mpa','rls','mahogany split'],
    ['ski','Mirror Ski','classic','side','inboard',5.86,2.15,.46,1230,205,21.7,113,3,'mpa','rl','glass pylon'],
    ['schooner','Little Packet','round','aft','inboard',8.04,2.79,.82,3920,54,5.9,158,4,'mhpa','lS','gaff timber furled'],
    ['jetboat','White Water','pram','bowrider','jet',5.18,2.14,.24,814,145,22.3,86,4,'mpa','rl','alloy cage']
  ],
  [
    ['lifeboat','Breakwater','rib','house','jet',8.41,2.97,.53,3370,398,20.7,427,4,'hpa','S','twin rubber mast rescue'],
    ['fisher','Albacore','deep','house','outboard',8.16,2.76,.65,3440,336,21.6,406,4,'mhfa','S','twin rods outriggers'],
    ['classic','Copperfin','classic','double','inboard',7.61,2.42,.56,1910,239,21.3,209,4,'mhpa','ls','mahogany split fins'],
    ['narrow','Lock Keeper','barge','aft','inboard',10.82,2.09,.59,7920,39,4.8,165,4,'mhpa','rl','roof windows stove'],
    ['tug','Little Giant','tug','house','inboard',8.22,3.05,.97,8630,192,6.3,470,3,'hpa','rlS','fenders stack bollard'],
    ['cabin','Tern Cruiser','vee','cuddy','stern',8.68,2.87,.72,3910,294,17.4,367,4,'mha','lS','glass arch teak'],
    ['race','Night Current','pad','race','outboard',6.02,2.03,.44,956,236,32,109,2,'mpa','rls','canopy race foil'],
    ['patrol','Blue Watch','deep','centre','outboard',7.73,2.76,.63,2790,321,24.5,381,5,'hpa','S','twin top mast rescue'],
    ['catfish','Twin Shoal','cat','centre','outboard',7.92,2.85,.52,3020,266,20.1,397,4,'mhfa','lS','twin top rods'],
    ['cutter','Winter Star','round','aft','inboard',9.11,2.98,.93,4820,69,6.6,212,4,'mha','S','mast teak furled'],
    ['riverbus','Glass Minnow','cat','forward','electric',8.78,3.03,.48,3940,145,10.4,280,6,'mhpa','rls','twin roof solar']
  ],
  [
    ['offshore','Red Meridian','deep','race','surface',10.58,2.74,.71,4340,894,38.6,693,4,'mha','S','twin race fairing'],
    ['flybridge','Halcyon Bay','deep','bridge','inboard',11.28,3.65,.88,7940,554,18.1,912,5,'mhfa','S','twin radar outriggers rods'],
    ['heritage','Silver Boat','classic','double','inboard',8.26,2.59,.64,2260,374,25.1,292,4,'mha','ls','mahogany split torpedo'],
    ['rapid','Torch Runner','rib','centre','outboard',9.72,3.17,.71,3560,513,28.7,570,5,'mha','S','twin top rubber radar'],
    ['tunnel','Kestrel R','tunnel','race','outboard',5.96,2.21,.41,836,279,39.8,116,1,'mpa','rl','canopy race fins'],
    ['salvage','North Hook','tug','house','inboard',10.89,3.76,1.08,11700,356,9.6,830,4,'hfa','S','stack crane winch mast fenders'],
    ['cruiser','Sundial','vee','cuddy','stern',10.34,3.22,.82,5360,449,20.6,628,5,'mha','lS','twin arch teak lounge']
  ],
  [
    ['record','Tempest V12','hydro','race','surface',8.23,3.37,.46,2310,1010,49.4,268,1,'mha','ls','canopy race aero fins'],
    ['trimaran','Glacier Wing','tunnel','race','surface',11.92,3.69,.74,5430,1370,45.7,920,4,'mha','S','twin canopy race aero'],
    ['bluewater','Far Lantern','cat','bridge','inboard',12.38,4.17,.95,9980,614,17.5,1210,6,'mha','S','twin radar solar tender'],
    ['pursuit','White Squall','deep','centre','outboard',11.62,3.46,.79,6400,1085,36.2,1050,6,'mhfa','S','triple top radar flare'],
    ['rescue','Vigilant','deep','house','jet',12.12,3.88,.82,11600,1060,22.4,1350,5,'hpa','S','twin selfright mast rescue fenders']
  ]
]

function decode(dictionary,code){
  return Object.freeze([...code.toLowerCase()].map(c=>dictionary[c]))
}
export const boatTypes=Object.freeze(rows.flatMap((row,i)=>row.map(
  ([key,name,hull,layout,drive,length,beam,draft,kg,kw,speed,fuel,seats,s,w,details])=>Object.freeze({
    key,name,tier:boatTiers[i],hull,layout,drive,length,beam,draft,kg,kw,speed,fuel,seats,
    sites:decode(sites,s),waters:decode(waters,w),offshore:w.includes('S'),details:Object.freeze(details.split(' '))
  })
)))
export const boatIndex=new Map(boatTypes.map(b=>[b.key,b]))

// Select a tier before a model. Adding another design to the yard
// cannot make that tier more common. Absolute limits include the drive.
export function boatOrder(seed,{key,tier,site,water,offshore,minLength=0,maxLength=Infinity,
  maxBeam=Infinity,maxDraft=Infinity}={}){
  const eligible=boatTypes.filter(b=>(key==null||b.key===key)&&(tier==null||b.tier===tier)&&
    (site==null||b.sites.includes(site))&&(water==null||b.waters.includes(water))&&
    (offshore==null||b.offshore===offshore)&&b.length>=minLength&&b.length<=maxLength&&
    b.beam<=maxBeam&&b.draft<=maxDraft)
  if(!eligible.length)return
  const available=boatTiers.map((t,i)=>eligible.some(b=>b.tier===t)?weights[i]:0)
  const n=hash('yard/'+seed)
  let draw=roll(n,1)*available.reduce((a,b)=>a+b)
  const selected=boatTiers.find((t,i)=>(draw-=available[i])<0)
  const models=eligible.filter(b=>b.tier===selected)
  return {key:models[Math.floor(roll(n,2)*models.length)].key,stamp:hash('keel/'+seed),scheme:Math.floor(roll(n,3)*32)}
}

export function validBoatOrder(order){
  if(!order||typeof order!=='object'||Array.isArray(order))return false
  const {key,stamp,scheme}=order
  return Object.hasOwn(order,'key')&&Object.hasOwn(order,'stamp')&&Object.hasOwn(order,'scheme')&&
    boatIndex.has(key)&&Number.isInteger(stamp)&&stamp>=0&&stamp<=0xffffffff&&
    Number.isInteger(scheme)&&scheme>=0&&scheme<32
}

export function boatCode(order){
  if(!validBoatOrder(order))return
  return ['EW1',order.key,order.stamp.toString(16).padStart(8,'0'),order.scheme.toString(16).padStart(2,'0')].join('-')
}
export function readBoatCode(code){
  if(typeof code!=='string'||code.length>40)return
  const m=/^ew1-([a-z]+)-([0-9a-f]{8})-([0-9a-f]{2})$/i.exec(code)
  if(!m)return
  const order={key:m[1].toLowerCase(),stamp:parseInt(m[2],16),scheme:parseInt(m[3],16)}
  if(validBoatOrder(order))return order
}
