import {islandSample,islandsIn} from '../Elsewhere/src/isles.js'
import {boatShelfSea as sea} from '../Elsewhere/src/boat-water.js'
import {HALF,SIZE,add,clamp,hash,heading,hits,normal,pad,street} from './geo.js'
import {supportPoint,walkSurface} from './levels.js'
import {paintBanks,packColumn} from './waterscapes.js'
import {T} from './mesh.js'
import {range} from './range.js'
import {paintRoll,schemes} from './paint-range.js'
import {mats} from './ground.js'
import {islandRoad,islandWall,islandDeck,islandCrown} from './isle-roads.js'
import {islandHouse} from './isle-buildings.js'
import {islandRocks,islandCover} from './isle-landforms.js'
import {islandIndustry} from './isle-industry.js'
import {marketGate,square} from './isle-squares.js'
import {islandRail} from './isle-transit.js'

const material={...mats,grassland:1,water:5,bare_rock:6,basalt:6,scree:27,gravel:27,sinter:6,glacier:8,
  tundra:0,farmland:10,dirt:29,clay:30,meadow:1,stone:6,ice:8}
const rockInk={basalt:1,sinter:2,glacier:3,tundra:4}
const underground=f=>f.tags.location==='underground'||+f.tags.layer<0

// Sample the same one-metre land and tide bands as the other water surveys.
// Use the GPU's existing material, depth, rock and tide encodings. Raised
// roads and roofs are separate meshes, so the water below stays visible.
export function islandMask(tile,res){
  const [a,b]=tile.origin,bands=new Uint8Array(SIZE*SIZE),ink=new Uint8Array(bands.length*4)
  const stages=new Set(),w=tile.world,empty=!islandsIn(w,tile.box).length
  // Survey-free stretches of the same shelf have a uniform sea column.
  let waterColumns=empty?new Uint16Array([packColumn(sea)]):undefined
  const surfaces=tile.islandFloors??[]
  for(let z=0,i=0;z<SIZE;z++)for(let x=0;x<SIZE;x++,i++){
    const t=empty?sea:islandSample(w,a+x+.5-HALF,b+z+.5-HALF)??sea
    const band=t.inundation!=null?3+Math.round(100*t.inundation):t.water?2:1
    if(band>2)stages.add(band)
    bands[i]=band
    if(!empty&&band===2&&t.depth>0){
      waterColumns??=new Uint16Array(bands.length)
      waterColumns[i]=packColumn(t)
    }
    const k=i*4
    ink[k]=(t.water?5:material[t.cover]??1)*8+4
    ink[k+1]=t.cover==='glacier'?161:t.cover==='basalt'?107:t.cover==='sinter'?246:t.cover==='tundra'?159:195
    // Band 1 distinguishes rock pigment from ordinary blue-channel road markings.
    const kind=t.slide?(t.slide==='runout'?9:8):rockInk[t.cover]??(t.bedrock==='sandstone'?(t.cover==='sand'?5:
      t.cover==='scree'||t.cover==='bare_rock'?6:0):t.bedrock==='gneiss'&&t.cover==='bare_rock'?7:0)
    // The cell containing a breaking wave can straddle a near-vertical
    // rock face on the terrain grid. Keep the rock above the waterline dry.
    ink[k+2]=kind||(t.water==='sea'||t.bedrock==='basalt'&&t.cover==='bare_rock'?129:128)
    ink[k+3]=band>2?band:t.water?211+Math.round(43*clamp(Math.log1p(t.depth||1)/4)):kind?1:255
    // Cut the grass down under floors, landings and at-grade paths. The
    // same footprint that carries feet clears the roots, while planting
    // can continue below elevated spans and over buried structures.
    if(res&&band===1&&[1,2,10,12,17,18,19].includes(ink[k]>>3)){
      const p=[a+x+.5-HALF,b+z+.5-HALF]
      for(const s of surfaces){
        const h=supportPoint(s,p)
        if(h==null||Math.abs(h-t.h)>1.25)continue
        ink[k]=(s.kind==='viaduct'?mats.asphalt:mats.paving)*8+4
        break
      }
    }
  }
  tile.banks={bands,ink,waterColumns,stages:[...stages].sort((a,b)=>a-b)}
  if(!res)return null
  const mask=new Uint8Array(res*res*4)
  paintBanks(mask,res,tile.banks)
  return mask
}

// Support tables travel with every overlapped tile. Solids, furnishings
// and visible elements instead each have a single world-space owner.
function floors(tile){
  const floors=tile.islandFloors=[]
  for(const f of tile.fs){
    const k=f.isle
    if(!k||!f.structure||!f.tags.highway&&!k.lid&&k.role!=='deck'&&k.role!=='hall')continue
    const s=walkSurface(f,true)
    if(!hits(pad(tile.box,1),s.box))continue
    s.kind=street(f.tags)||k.lid?'viaduct':k.role
    s.isle=true
    s.round=f.kind==='line'&&!k.lid
    s.floodable=k.inundation!=null
    floors.push(s)
    // Unqualified visits use the top of a buried road or the clear street
    // below an open viaduct. A swimmer and a driver carry a height hint.
    if(!s.floodable&&(k.lid||!underground(f)&&(
      !f.tags.layer&&k.role!=='hall'||k.timber||k.floating||k.role==='arch'||k.role==='causeway'
    )))tile.quays.push({...s,overWater:true})
  }
}

const fleets=[['city','tour','sport'],['trail','trade']].map(styles=>range.filter(v=>styles.includes(v.style)))
function layBy(tile,f){
  const p=f.p[0]
  if(!tile.owns(p))return
  const {u,trail}=f.isle,id=f.id+'/car',pool=fleets[+trail],y=f.structure.start
  const series=pool[hash(id,tile.seed)%pool.length],scheme=paintRoll(id,tile.seed)
  tile.vehicles.push({id,model:series.model,variant:series.number,trail:series.trail,layby:true,parked:true,
    p,y,yaw:heading(u),scheme,paint:schemes[scheme].body})
  const v=normal(u),m=tile.near
  m.box(p,y-.12,6.61,.15,3.49,0x908e82,T.asphalt,u)
  for(const sign of [-1,1]){
    m.flat(add(p,v,1.55*sign),u,y+.036,6.28,.094,0xf1e3be,T.mark)
    m.flat(add(p,u,3.13*sign),v,y+.036,3.12,.094,0xf1e3be,T.mark)
  }
}

export function buildIsles(tile,detail){
  tile.lines=[]
  floors(tile)
  const mask=islandMask(tile,detail)
  for(const f of tile.fs){
    const k=f.isle
    if(!k)continue
    if(f.tags.highway&&f.kind==='line'){
      islandRoad(tile,f)
      if(f.tags.highway==='steps'&&+f.tags.layer<0)marketGate(tile,f)
    }
    else if(k.role==='plaza')square(tile,f)
    else if(k.role==='parking')layBy(tile,f)
    else if(k.role==='crown')islandCrown(tile,f)
    else if(k.role==='wall')islandWall(tile,f)
    else if(k.role==='deck')islandDeck(tile,f)
    else if(k.role==='hall')islandHouse(tile,f)
    else if(k.role==='service'||k.role==='station'||k.role==='siding')islandRail(tile,f)
    else if(k.role!=='door'&&k.role!=='island'&&k.role!=='visit'){
      islandRocks(tile,f)
      islandIndustry(tile,f)
    }
  }
  if(tile.fs.some(f=>f.isle)||islandsIn(tile.world,tile.box).length)islandCover(tile)
  return mask
}
