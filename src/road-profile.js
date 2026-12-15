import {hash} from '../Elsewhere/src/math.js'

// Full travelled widths in metres. Private drives and mapped widths retain
// their own dimensions. The top tier fits the 9 m half-bench on hillsides.
export const roadWidths=[18,14.8,10.5,9,8,7.1,6.6,5.7,4,3.4]
const widths={motorway:18,trunk:10.5,primary:9,secondary:8,tertiary:7.1,
  unclassified:6.6,residential:6.6,living_street:5.7,motorway_link:5.7,service:4,track:3.4}
export function roadWidth(t){
  if(+t.width>0)return +t.width
  const h=t.highway,n=+t.lanes
  if(h==='service'&&t.service==='driveway')return 2.8
  if(n>=4)return h==='motorway'?18:14.8
  if(n===3)return 10.5
  if(h==='motorway_link')return n===2?7.1:5.7
  if(n===1)return 4
  if(h==='motorway'&&n===2)return 10.5
  if(h==='service'&&t.service==='alley')return 3.4
  if(h==='residential'&&t.oneway==='yes')return 5.7
  return widths[h]??(n===2?7.1:undefined)
}

// The first two share existing terrain inks. Material IDs 20–31 occupy
// the remaining red-channel slots. Green and blue keep AO and road paint.
export const roadMaterials={asphalt:4,concrete:13,fresh_asphalt:20,worn_asphalt:21,patched_asphalt:22,
  chipseal:23,brick:24,cobblestone:25,paving_stones:26,gravel:27,compacted:28,dirt:29,clay:30,sand:31}
export const roadSurfaces=Object.keys(roadMaterials)
const aliases={ground:'dirt',earth:'dirt',grass:'dirt',unpaved:'dirt',fine_gravel:'gravel',sett:'cobblestone',
  bricks:'brick',concrete_plates:'concrete','concrete:plates':'concrete'}
export function roadSurface(t){
  const s=t.roadSurface||t.surface
  return Object.hasOwn(roadMaterials,s)?s:Object.hasOwn(aliases,s)?aliases[s]:t.highway==='track'?'dirt':'asphalt'
}
export const isLooseRoad=(t,surface)=>roadMaterials[surface||roadSurface(t)]>=27
export const canStripe=t=>roadMaterials[roadSurface(t)]<24

// Weight by street role. Even minor town streets get distinct finishes.
// A bridge, its approaches and sections split by speed limits stay together.
const express=['asphalt','asphalt','fresh_asphalt','fresh_asphalt','concrete','worn_asphalt']
const arterial=['asphalt','fresh_asphalt','concrete','asphalt','patched_asphalt','worn_asphalt','chipseal']
const local=['asphalt','worn_asphalt','patched_asphalt','asphalt','concrete','brick','fresh_asphalt','paving_stones','chipseal','cobblestone']
const shared=['paving_stones','paving_stones','brick','cobblestone']
const minor=['worn_asphalt','concrete','brick','cobblestone','paving_stones','gravel','compacted','patched_asphalt']
const country=['asphalt','worn_asphalt','chipseal','chipseal','patched_asphalt','compacted','gravel','fresh_asphalt']
const farm=['gravel','compacted','dirt','dirt','clay','sand']
function finish(t){
  const h=t.highway
  if(h==='track'&&(!t.surface||['ground','earth','unpaved'].includes(t.surface)))return farm
  if(h==='living_street'&&t.surface==='paving_stones')return shared
  if(t.surface&&t.surface!=='asphalt'&&t.surface!=='paved')return
  if(h==='motorway'||h==='trunk'||h==='motorway_link')return express
  if(h==='primary'||h==='secondary'||h==='tertiary')return arterial
  if(h==='unclassified')return country
  if(h==='residential')return local
  if(h==='living_street')return shared
  if(h==='service'&&!['driveway','parking_aisle'].includes(t.service))return minor
}

export function surfaceRoads(fs,seed){
  let result=fs
  for(let i=0;i<fs.length;i++){
    const f=fs[i],t=f.tags
    if(f.kind!=='line'||!t.highway||t.tunnel||f.roadSurface||t.roadSurface||f.ghost||f.port||f.hydro||f.polder||f.abbey||f.campus)continue
    const choices=finish(t)
    if(!choices)continue
    const id=(f.source||f.id).replace(/(?:\/limit\/\d+|\/part\/\d+|\/bridge\/\d+|:\d+)+$/,'')
    const surface=choices[hash(id+'/pavement',seed)%choices.length]
    if(surface===roadSurface(t))continue
    // World.query caches ways and their tags. Never write to either.
    if(result===fs)result=fs.slice()
    result[i]={...f,roadSurface:surface}
  }
  return result
}
