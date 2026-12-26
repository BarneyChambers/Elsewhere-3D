import {berryTones} from './food/wild.js'
import {clamp} from './geo.js'
import {items} from './items.js'
import {weaponCues} from './audio-fire.js'
import {blades} from './melee-kit.js'
import {footSurface} from './action-noise.js'
import {occupiedVehicle} from './audio-space.js'

// Family, dry gain, admission priority, minimum spacing in seconds,
// base speed and relative pitch variation. Levels refer to the edited banks.
// A cue that cannot get a voice is skipped rather than played late.
const effects={
  step:['pave',.291,4,.062,1,.044],floor:['floor',.292,4,.063,1,.058],
  grass:['grass',.217,4,.062,1,.075],splash:['wet',.265,4,.069,1,.075],
  snow:['snow',.25,4,.062,1,.062],roof:['roof',.284,4,.064,1,.056],
  swim:['swim',.338,4,.129,1,.067],climb:['climb',.288,4,.102,1,.077],
  jump:['grass',.25,4,.2,1.086,.063],
  landing:['fall',.364,5,.152,.95,.069],dodge:['cloth',.249,4,.14,.785,.047],
  swing:['swing',.41,6,.109,1,.109],strike:['strike',.698,8,.061,1,.062],
  heavy:['heavy',.78,8,.061,.947,.051],shove:['shove',.644,8,.067,1,.061],
  guard:['guard',.527,8,.083,.979,.073],parry:['guard',.679,9,.105,1.114,.051],
  groan:['groan',.412,3,.186,.924,.119],warning:['warning',.542,9,.211,.936,.091],
  investigate:['groan',.384,3,.44,.753,.037],spotted:['groan',.506,5,.4,1.19,.034],
  packCall:['warning',.523,5,.48,.718,.03],
  hit:['hit',.498,6,.064,.947,.069],hurt:['hurt',.541,10,.116,1,.029],
  bodyFall:['fall',.429,4,.102,1,.074],bash:['boards',.526,6,.127,.878,.056],
  windowKnock:['knock',.451,6,.079,1,.065],shatter:['glass',.598,8,.123,1,.047],
  boardKnock:['panel',.463,6,.109,1,.063],doorBreak:['breach',.698,9,.243,1,.064],
  flatBeat:['jolt',.517,5,.068,.698,.064],suspension:['jolt',.512,6,.176,1,.103],scrape:['scrape',.48,6,.293,1,.117],
  relayOn:['switch',.095,3,.19,1.135,.023],relayOff:['switch',.081,3,.19,.798,.025],
  chargeSet:['switch',.132,5,.12,.94,.024],chargeTick:['switch',.122,5,.19,1.135,.023],
  squeegee:['cloth',.131,2,.306,.623,.041],
  shift:['shift',.299,5,.11,1,.036],
  tumbling:['parts',.455,5,.162,.654,.1],gush:['swim',.317,4,.617,1.08,.11],
  snapFence:['breach',.64,7,.102,1.068,.11],brush:['leaves',.526,6,.098,.656,.14],
  splinter:['boards',.557,6,.082,1.29,.15],
  crash:['crash',.688,8,.284,.877,.046],runover:['body',.806,7,.099,1,.108],
  ...weaponCues,
  meleeSwing:['swing',.49,6,.081,1,.073],meleeHit:['strike',.72,8,.064,1,.079],
  airRelease:['pour',.39,6,.22,1.25,.05],boltStrike:['knock',.57,7,.085,.84,.07],
  flashPop:['burst',.72,8,.098,1.17,.063],
  throw:['throw',.37,6,.163,1,.097],
  boom:['boom',.916,9,.107,1,.046],sword:['sword',.463,7,.118,1,.085],
  postBend:['scrape',.551,6,.132,.63,.071],
  clang:['clang',.592,8,.082,1,.063],
  aimIn:['cloth',.183,5,.143,.981,.064],
  aimOut:['cloth',.163,5,.151,.828,.081],reload:['draw',.328,6,.246,.942,.044],
  refill:['rack',.391,6,.162,1,.026],reloadDone:['snap',.363,6,.182,.92,.039],
  empty:['deny',.295,6,.306,.91,.036],radio:['radio',.334,7,.398,1,.009],
  lure:['lure',.534,5,.422,1,.051],call:['call',.351,6,.726,1,.042],
  raidWarning:['call',.504,9,.68,.956,.015],raidHostile:['rack',.557,9,.56,.867,.035],
  raidInvestigate:['call',.32,5,1.4,1.085,.03],raidSearch:['call',.307,5,1.4,.946,.021],
  raidReturn:['call',.259,4,1.4,.921,.026],
  raiderHit:['hit',.479,6,.09,.963,.047],getawayHorn:['horn',.565,8,.97,1.044,.009],
  craft:['craft',.407,5,.217,1,.062],build:['build',.481,5,.432,.972,.071],
  mountBike:['buckle',.183,4,.124,1.168,.063],derailleur:['fastener',.079,3,.079,1.4,.093],
  bikeHorn:['horn',.399,6,.473,1.367,.038],bikeStart:['engineStart',.297,5,.616,1.382,.032],
  bikeDrop:['parts',.391,5,.263,.856,.089],cycleDrop:['clang',.241,5,.221,1.344,.11],
  bikeLift:['cloth',.239,3,.179,.848,.059],
  bikeShift:['shift',.153,4,.078,1.295,.061],
  cycleBell:['cycleBell',.247,6,.74,1,.021],winder:['winder',.229,5,1.29,1,.047],
  airhorn:['horn',.624,7,.571,.636,.012],horn:['horn',.517,7,.571,1,.009],door:['open',.38,5,.089,1,.073],
  doorShut:['close',.392,5,.096,1,.073],carOpen:['carOpen',.39,5,.119,1,.058],
  carClose:['carClose',.461,6,.105,1,.057],boot:['carOpen',.347,5,.148,.859,.064],
  death:['loss',.691,10,1.6,1,0],drink:['drink',.329,5,.24,1,.073],
  eat:['eat',.279,5,.268,.937,.062],bandage:['bandage',.311,5,.291,1,.043],
  sleep:['breath',.194,5,.42,.784,.058],light:['switch',.193,5,.063,.883,.088],
  equip:['draw',.272,5,.107,.937,.059],wear:['buckle',.236,5,.109,.869,.067],
  drop:['drop',.312,5,.089,1,.087],pour:['pour',.312,5,.23,1,.054],
  kindle:['kindle',.391,5,.253,1,.035],
  // Additional events emitted by the sound director, never by the simulation.
  engineStart:['engineStart',.432,6,.575,.963,.031],engineStop:['engineStop',.366,6,.258,1,.061],
  skid:['skid',.288,5,.674,1,.079],breath:['breath',.181,5,.358,1,.071],
  heart:['pulse',.392,8,.418,1,.023],pursuit:['pave',.241,2,.113,.918,.129],
  swarm:['groan',.388,2,.394,.912,.104]
}
const interfaceCues={
  duskBell:['cycleBell',.241,6,1.8,.403,.008],duskTick:['switch',.134,4,.57,.766,.024],
  nightfall:['cycleBell',.308,7,3,.289,.005],daybreak:['cycleBell',.202,6,3,.664,.008],
  clock:['switch',.187,5,.56,1.114,.021],mixtape:['switch',.214,5,.77,.88,.017],
  ui:['ui',.172,6,.062,1,.064],back:['back',.158,6,.062,1,.054],
  page:['paper',.205,6,.128,1,.078],shutter:['shutter',.218,6,.122,1,.043],
  take:['take',.241,6,.083,1,.098],stow:['stow',.247,6,.083,1,.066],
  pack:['unzip',.233,6,.139,1,.074],packClose:['unzip',.182,6,.124,1.26,.053],
  deny:['deny',.192,7,.161,1,.032],moveItem:['drop',.145,6,.076,1.23,.079]
}
const world={
  crow:['crow',.279,3,2.9,.986,.107],bleat:['bleat',.368,3,3,.948,.089],
  moo:['low',.433,3,5,.993,.077],oink:['oink',.311,3,.77,1,.119],
  bird:['bird',.116,1,1,.932,.129],wood:['wood',.086,1,1,.811,.142],
  answer:['answer',.091,1,1,.976,.137],wings:['wings',.154,3,3,.972,.108],
  waterbird:['waterbird',.121,1,8,.947,.075],reeds:['reeds',.081,1,1,.893,.083],
  yard:['yard',.143,2,8,.861,.094],leaves:['leaves',.105,1,2,.927,.157],
  dial:['dial',.106,2,9,1,.028],paperDraft:['paper',.097,1,6,.684,.073],
  looseMetal:['fastener',.093,1,7,.638,.134],bottles:['bottle',.091,1,8,.841,.158],
  drip:['drip',.071,1,2,.871,.139],
  thunder:['thunder',.626,7,.894,.941,.069]
}
export const cues={...effects,...interfaceCues,...world}
export const contactEvents=new Set(['step','roof','grass','splash','snow','floor'])
export const wallEvents=new Set(['windowKnock','shatter','boardKnock','doorBreak','bash'])
export const channelOf=id=>Object.hasOwn(interfaceCues,id)?'interface':Object.hasOwn(world,id)?'ambience':'effects'

// The inventory can identify the actual item or fixture without waiting for
// the view to refresh. A single transfer emits at most one material accent.
const opening={medical:'wrapper',library:'paper',clothes:'cloth',car:'carOpen',crate:'open',
  home:'open',tools:'fastener',parts:'parts',woodland:'grass',crops:'grass',berry:'grass',
  food:'wrapper',scrap:'parts',garden:'grass',infected:'cloth'}
export function handling(meta){
  if(!meta)return
  if(meta.container)return Object.hasOwn(opening,meta.container)?opening[meta.container]:undefined
  const id=meta.item
  if(!Object.hasOwn(items,id))return
  const it=items[id]
  if(it.icon==='book'||['postcard','letter','diary','ticket'].includes(id))return 'paper'
  if(['camera','wrench','sewing','firstbox','dynamo','toolbox','toolroll','bell','valve','lens','shortbread','flask'].includes(id))return 'fastener'
  if(['coins','watch','compass','cassette','binoculars'].includes(id))return 'buckle'
  if(it.icon==='pack'||['cloth','thread','rag','wrap','bandage','scarf'].includes(id))return 'cloth'
  if(['water','soda','dirty','empty','jam','tea','fuel','serum','perfume','milk','brew','latte','lemonade','juice'].includes(id))return 'bottle'
  if(['beans','fish','fuse','wire','cell','scrap','parts','radio','service','lure'].includes(id)||
    it.icon==='bolt')return 'parts'
  if(['wood','wall','board','stash'].includes(id))return 'panel'
  if(Object.hasOwn(berryTones,id)||['greens','herbs','worms','compost'].includes(id))return 'grass'
  if(it.group==='Provisions'||it.group==='Care'||id==='seed')return 'wrapper'
}

// Secondary contacts, including pursuit and landings, use the same thresholds
// as the foot plant. Probe only a sounding actor, never the entire crowd.
export function material(g,actor){
  const source=actor||g
  if(source?.support)return 'roof'
  const p=source?.p
  if(!p)return g?.packSnow>.54?'snow':g?.room?'floor':g?.wet>.61?'wet':'pave'
  return footSurface(g,p,undefined,source).material
}

// See building() for the material assigned to a room by the tile worker.
const flooring=room=>room?.store||room?.hall==='gallery'?'pave':'floor'

// Prioritise feedback from the player's feet and hands over a nearby
// companion using the same surface, including in first-person view.
const starter=[1,1.056,.826,.94,.913,1.225,.91,.856,.88,1.173]
const blows={
  stab:['swing','strike',1.34],cut:['sword','clang',1.18],chop:['sword','heavy',.74],
  bash:['swing','heavy',.91],sweep:['swing','boards',.83],thrust:['swing','knock',1.12],
  fist:['swing','strike',.96],chain:['parts','clang',.79],saw:['scrape','breach',1.31],
  stun:['switch','snap',1.23]
}
export function planCue(event,g,relative,amplitude,random=Math.random,actor){
  if(!Object.hasOwn(cues,event))return null
  if(event==='splash'&&(actor?actor.immersion>.28:g?.swimming||g?.helm))event='swim'
  const [base,level,priority,spacing,rate,variation]=cues[event]
  let family=base,speed=rate,levelScale=amplitude
  if(event==='meleeSwing'||event==='meleeHit'){
    const item=blades[g?.equip?.blade]
    if(item){
      const sound=blows[item.family]
      family=sound[Number(event==='meleeHit')]
      speed*=sound[2]*clamp(1.06-item.mass*.063,.73,1.05)
    }
  }
  if(event==='engineStart'||event==='engineStop'){
    const car=actor||g&&occupiedVehicle(g)
    speed*=(starter[car?.model]||1)*(car?.hp<34?.887:1)
    levelScale*=.74
  }
  if(event==='pack'&&actor?.container)family=handling(actor)||family
  if(event==='take'&&actor?.item)family=handling(actor)||family
  const contact=contactEvents.has(event),localFoot=contact&&!actor&&relative.distance<.94
  if(contact){
    if(event==='floor'&&!localFoot&&actor)family=material(g,actor)
    if(localFoot){
      if(event==='floor')family=flooring(g?.room)
      speed*=g?.crouch?.944:g?.speed>4?1.067:1
      levelScale*=g?.equip?.feet==='trainers'?.813:g?.equip?.feet==='boots'?1.075:1
    }
    if(event==='splash'&&g?.wet<.49)family='pave'
  }
  if(event==='hurt'&&g?.outfit==='female-mechanic')family='hurtF'
  if(event==='breath')speed*=g?.outfit==='female-mechanic'?1.199:g?.outfit==='fisherman'?.946:1.04
  if(event==='jump'||event==='pursuit')family=material(g,actor)
  const channel=channelOf(event)
  const pursuit=event==='pursuit'&&relative.distance<6&&!relative.obstructed
  const rank=contact&&!localFoot?2:pursuit?5:priority
  const plan={event,channel,family,priority:rank,spacing,localFoot,
    key:contact?(localFoot?'foot':'follower'):event,
    gain:clamp(levelScale,0,1.75)*level,rate:speed*(1+variation*(random()*2-1))}
  if(event==='raidWarning')plan.clip=.27
  // 'call' contains two separately shaped notes. A short rise, a double
  // chirp and the second falling note remain distinct through a closed door.
  if(event==='raidInvestigate')plan.clip=.237
  if(event==='raidSearch')plan.clip=.136
  if(event==='raidReturn'){plan.inset=.32;plan.clip=.481}
  if(event==='getawayHorn')plan.clip=.196
  if(event==='skid'&&actor?.loose){
    plan.family='gravel';plan.clip=.31;plan.rate*=1.14
  }
  return plan
}

export function variation(count,previous,random=Math.random){
  if(count<2)return 0
  if(previous==null)return Math.floor(random()*count)
  return (previous+1+Math.floor(random()*(count-1)))%count
}

export const minimumCueGain=.003
export const actionLimit=20
export const loopLimit=11

// The score for a source is stable within a mix tick. Reserve high priority
// admission for warnings, damage, death, and direct player inputs.
export function victim(active,rank,level=Infinity,t=0){
  let lowest=rank,faintest=Infinity,oldest=Infinity,result=null
  for(const v of active){
    if(v.priority>lowest)continue
    // Protect a fresh, close attack against a much quieter voice of
    // equal rank. Age out this protection as the attack turns into a tail.
    const strength=(v.level??0)*clamp(1-1.9*(t-v.start-.2),.1,1)
    if(v.priority===rank&&strength>level*1.25)continue
    if(v.priority<lowest||strength<faintest||strength===faintest&&v.start<oldest){
      lowest=v.priority;faintest=strength;oldest=v.start;result=v
    }
  }
  return result
}
