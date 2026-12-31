import {hash} from '../Elsewhere/src/math.js'

export {roadWidths,roadWidth} from '../Elsewhere/src/traffic-rules.js'

// The concrete barrel continues past the survey knot on both approaches.
export const portalLength=4.55

// Dimensions shared by the mesh and vertical clearance queries. Heights
// are relative to the surveyed lane. The vault abscissae are half widths.
export const upperDeck={surface:.035,drop:.065,width:3.99,depth:.42}
export const passDeck={edge:.44,extra:.46,surface:.018,drop:.13,depth:.85}
export const boreProfile=Array.from({length:11},(_,i)=>{
  const t=Math.PI*i/10
  return [-Math.cos(t),3.58+2.68*Math.sin(t)]
})

// The first two share existing terrain inks. Material IDs 20–31 occupy
// the remaining red-channel slots. Green and blue keep AO and road paint.
export const roadMaterials={asphalt:4,concrete:13,fresh_asphalt:20,worn_asphalt:21,patched_asphalt:22,
  chipseal:23,brick:24,cobblestone:25,paving_stones:26,gravel:27,compacted:28,dirt:29,clay:30,sand:31}
export const roadSurfaces=Object.keys(roadMaterials)
// The worker and the terrain shader must agree on the two sides of a
// dry ground joint. Keep kerbs, water, crops and sports courts distinct.
const materialBits=(...ids)=>ids.reduce((bits,id)=>bits|(1<<id),0)>>>0
export const groundJoint={
  loose:materialBits(0,1,2,7,9,19,27,28,29,30,31),
  sealed:materialBits(3,4,13,20,21,22,23,24,25,26)
}
const aliases={ground:'dirt',earth:'dirt',grass:'dirt',unpaved:'dirt',fine_gravel:'gravel',sett:'cobblestone',
  bricks:'brick',concrete_plates:'concrete','concrete:plates':'concrete'}
export function roadSurface(t){
  const s=t.roadSurface||t.surface
  return Object.hasOwn(roadMaterials,s)?s:Object.hasOwn(aliases,s)?aliases[s]:t.highway==='track'?'dirt':'asphalt'
}
export const isLooseRoad=(t,surface)=>roadMaterials[surface||roadSurface(t)]>=27
export const canStripe=t=>roadMaterials[roadSurface(t)]<24
// Blue stores line coverage on marked roads. On an unmarked village
// surface leave room either side of the code for canvas rounding.
export const villageTarBlue=122
export const villageLane=t=>t['elsewhere:village']==='english'&&
  ['primary','secondary','tertiary','unclassified','residential','living_street','service'].includes(t.highway)

// Weight by street role. Even minor town streets get distinct finishes.
// A bridge, its approaches and sections split by speed limits stay together.
const express=['asphalt','asphalt','fresh_asphalt','fresh_asphalt','concrete','worn_asphalt']
const arterial=['asphalt','fresh_asphalt','concrete','asphalt','patched_asphalt','worn_asphalt','chipseal']
const local=['asphalt','worn_asphalt','patched_asphalt','asphalt','concrete','brick','fresh_asphalt','paving_stones','chipseal','cobblestone']
const shared=['paving_stones','paving_stones','brick','cobblestone']
const minor=['worn_asphalt','concrete','brick','cobblestone','paving_stones','gravel','compacted','patched_asphalt']
const country=['asphalt','worn_asphalt','chipseal','chipseal','patched_asphalt','compacted','gravel','fresh_asphalt']
const farm=['gravel','compacted','dirt','dirt','clay','sand']
const village=['worn_asphalt']
function finish(t){
  const h=t.highway
  // Follow the weathered macadam over each survey cut and bridge deck.
  // Leave mapped setts, gravel paths and compacted drives as specified.
  if(villageLane(t))return roadSurface(t)==='asphalt'?village:undefined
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
    if(f.kind!=='line'||!t.highway||t.tunnel||f.roadSurface||t.roadSurface||f.ghost||f.port||f.hydro||f.polder||f.abbey||f.campus||f.rotary)continue
    const choices=finish(t)
    if(!choices)continue
    const id=(f.source||f.id).replace(/(?:\/circle\/\d+|\/limit\/\d+|\/part\/\d+|\/bridge\/\d+|:\d+)+$/,'')
    const surface=choices[hash(id+'/pavement',seed)%choices.length]
    if(surface===roadSurface(t))continue
    // World.query caches ways and their tags. Never write to either.
    if(result===fs)result=fs.slice()
    result[i]={...f,roadSurface:surface}
  }
  return result
}
