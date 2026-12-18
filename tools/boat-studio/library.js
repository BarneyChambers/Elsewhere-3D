import {boatCode,boatIndex,boatOrder,boatTypes,readBoatCode} from '../../src/boats/catalogue.js'
import {boatEquipment} from '../../src/boats/equipment.js'
import {boatColours} from '../../src/boats/finish.js'

export const hullNames={
  skiff:'Skiff',flat:'Flat bottom',round:'Round bilge',rib:'Inflatable',dory:'Dory',pram:'Pram bow',vee:'V hull',
  barge:'Barge',pontoon:'Pontoon',deep:'Deep V',pad:'Pad hull',classic:'Classic',tug:'Tug',cat:'Catamaran',
  tunnel:'Tunnel hull',hydro:'Hydroplane'
}
export const drives={outboard:'Outboard',electric:'Electric',inboard:'Inboard',stern:'Sterndrive',jet:'Waterjet',surface:'Surface drive'}
export const knots=mps=>(mps*3600/1852).toFixed(1)+' kn'
export const metres=n=>n.toFixed(2)+' m'
export const title=s=>s[0].toUpperCase()+s.slice(1)
export const hex=n=>'#'+n.toString(16).padStart(6,'0')

// Ordinary production orders, each with a fixed seed. Inserting a new hull
// in the catalogue shouldn't change someone else's starting example.
const examples={
  skiff:2873,jon:2874,punt:2875,dinghy:2876,rubber:2877,dory:2878,pram:2879,bass:2880,
  open:2881,lobster:2882,canal:2883,runabout:2884,taxi:2885,pontoon:2886,netter:2887,creek:2888,
  rib:2889,work:2890,tow:2891,lake:2892,day:2893,cuddy:2894,sportfish:2895,crab:2896,pilot:2897,
  sprint:2898,launch:2899,ski:2900,schooner:2901,jetboat:2902,lifeboat:2903,fisher:2904,classic:2905,
  narrow:2906,tug:2907,cabin:2908,race:2909,patrol:2910,catfish:2911,cutter:2912,riverbus:2913,
  offshore:2914,flybridge:2915,heritage:2916,rapid:2917,tunnel:2918,salvage:2919,cruiser:2920,
  record:2921,trimaran:2922,bluewater:2923,pursuit:2924,rescue:2925
}
export const samples=boatTypes.map(({key})=>boatOrder(examples[key]??key,{key}))
export const sampleFor=new Map(samples.map(order=>[order.key,order]))
const featured='skiff heritage tug record lake bluewater race lifeboat work tow patrol cutter pursuit dory'.split(' ')
export const strip=[...featured.map(key=>sampleFor.get(key)),...samples.filter(o=>!featured.includes(o.key))]

// Both the standalone folder and the local server have this sibling.
// Do not forward gallery filters or stale game launch options.
export function trialLink(order,search=''){
  const code=boatCode(order)
  if(!code)return
  const query=new URLSearchParams()
  if(new URLSearchParams(search).get('capture')==='off')query.set('capture','off')
  query.set('boat',code)
  return './Elsewhere%203D.html?'+query
}

export function linkedOrder(fragment){
  const values=new URLSearchParams(fragment.replace(/^#/,'')).getAll('boat')
  if(values.length===1)return readBoatCode(values[0])
}

export function bySeed(order,text){
  const s=text.trim()
  if(!/^\d{1,10}$/.test(s)||Number(s)>0xffffffff)return
  return {...order,stamp:Number(s)}
}

// An outfit is selected by the production seed. Find a nearby real seed
// for each option so the code builds the same hull in the game and here.
export function outfits(order){
  const result=[]
  let found=0
  for(let offset=0;offset<512&&found<4;offset++){
    const candidate={...order,stamp:(order.stamp+offset)>>>0}
    const {variant,fit}=boatEquipment(candidate)
    if(!result[variant]){
      result[variant]={variant,fit,order:candidate}
      found++
    }
  }
  return result.filter(Boolean)
}

export function selectOrders(orders,{search='',tier='',water='',drive='',sort=''}={}){
  const terms=search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const selected=orders.filter(o=>{
    const t=boatIndex.get(o.key)
    if(tier&&t.tier!==tier||drive&&t.drive!==drive)return false
    if(water&&(water==='offshore'?!t.offshore:!t.waters.includes(water)))return false
    if(!terms.length)return true
    const text=[t.name,t.key,t.layout,t.hull,hullNames[t.hull],drives[t.drive],t.tier,...t.details,...t.sites,...t.waters,
      t.offshore?'offshore':'',boatColours[o.scheme].name,boatEquipment(o).fit,boatCode(o)].join(' ').toLowerCase()
    return terms.every(term=>text.includes(term))
  })
  const compare={name:(a,b)=>a.name.localeCompare(b.name,'en'),speed:(a,b)=>b.speed-a.speed,length:(a,b)=>a.length-b.length}
  if(Object.hasOwn(compare,sort))selected.sort((a,b)=>compare[sort](boatIndex.get(a.key),boatIndex.get(b.key)))
  return selected
}

export const savedKey='elsewhere/boat-yard/1'
export const savedLimit=128

export function readSaved(text,existing=[]){
  if(typeof text!=='string'||text.length>65536)throw Error('Choose a Boat Yard file under 64 KB.')
  let data
  try{data=JSON.parse(text)}catch{throw Error('This is not a Boat Yard JSON file.')}
  if(!data||data.format!==savedKey||!Array.isArray(data.codes))throw Error('Choose a Boat Yard JSON file.')
  const entries=new Map(existing.map(o=>[boatCode(o),o]))
  for(const code of data.codes){
    const order=readBoatCode(code)
    if(!order)throw Error('A boat code is invalid. Your saved fleet is unchanged.')
    entries.set(boatCode(order),order)
    if(entries.size>savedLimit)throw Error('A saved fleet can hold up to '+savedLimit+' boats.')
  }
  return [...entries.values()]
}
export const writeSaved=orders=>JSON.stringify({format:savedKey,codes:orders.map(boatCode)},null,2)
