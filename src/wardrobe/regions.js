import {pick} from '../geo.js'

// Uniform supply contracts for fictional towns. The language narrows the
// pool of contracts, never a person's civilian outfit or body. Save codes
// stay stable even when a new pack is inserted or an old pack is renamed.
export const regions={
  british:{
    code:1,languages:['en'],patrol:'custodian',shirt:0xe5edf1,trousers:0x1e2a40,
    medic:0x145443,fire:0xb59359,work:0xe7d73a,mail:0xad2629,
    camo:'woodland',field:'tacticalGoggles',boots:'workBoots',ceremony:90,fireKit:'rescueHarness',medicKit:'radio'
  },
  american:{
    code:2,languages:['en','es'],patrol:'patrolCap',shirt:0x283653,trousers:0x1c2639,
    medic:0x274365,fire:0x443e37,work:0xf58230,mail:0x6587a8,
    camo:'digital',field:'kneePads',boots:'combatBoots',ceremony:88,fireKit:'torch',medicKit:'dutyBelt'
  },
  european:{
    code:3,languages:['de','fr','it','pt','es','tr'],patrol:'kepi',shirt:0x5989af,trousers:0x223654,
    medic:0xda4d28,fire:0x303846,work:0xf26728,mail:0xebc336,
    camo:'woodland',field:'radio',boots:'workBoots',ceremony:86,fireKit:'kneePads',medicKit:'safetyGlasses'
  },
  pacific:{
    code:4,languages:['ja','zh','id'],patrol:'policeCap',shirt:0x93aec5,trousers:0x26354b,
    medic:0xc9dad7,fire:0x415062,work:0xdde260,mail:0x274b71,
    camo:'digital',field:'elbowPads',boots:'wellies',ceremony:87,fireKit:'dutyBelt',medicKit:'surgicalMask'
  },
  nordic:{
    code:5,languages:['sv','ru'],patrol:'ushanka',shirt:0x284661,trousers:0x182e45,
    medic:0xc8cf39,fire:0x655540,work:0xdbe230,mail:0x2d679b,
    camo:'arctic',field:'balaclava',boots:'combatBoots',ceremony:89,fireKit:'ropeCoil',medicKit:'beanie'
  },
  tropical:{
    code:6,languages:['id','hi','bn','pt','es'],patrol:'beret',shirt:0x60878b,trousers:0x213c3c,
    medic:0x057f82,fire:0xe59f28,work:0xddee4d,mail:0x485583,
    camo:'jungle',field:'camoWrap',boots:'wellies',fireKit:'pouches',medicKit:'visorCap'
  },
  desert:{
    code:7,languages:['ar','ur','hi','tr'],patrol:'campaignHat',shirt:0xc7ae84,trousers:0x685946,
    medic:0x5c8060,fire:0xa16834,work:0xe67f39,mail:0x235c49,
    camo:'desert',field:'tacticalGoggles',boots:'workBoots',fireKit:'elbowPads',medicKit:'shades'
  }
}

const codes=new Map(),contracts=new Map()
for(const [id,pack] of Object.entries(regions)){
  if(!Number.isInteger(pack.code)||pack.code<1||pack.code>31||codes.has(pack.code))
    throw Error('Invalid regional clothing code for '+id)
  codes.set(pack.code,id)
  for(const lang of pack.languages){
    if(!contracts.has(lang))contracts.set(lang,[])
    contracts.get(lang).push(id)
  }
}
export const regionName=code=>codes.get(code)
export function regionFor({region,language,town},key){
  if(region!==undefined){
    if(!Object.hasOwn(regions,region))throw Error('Unknown clothing region '+region)
    return region
  }
  // Use the same contract across the city, independent of actor ID.
  return pick(contracts.get(language)||contracts.get('en'),town??key,623)
}
