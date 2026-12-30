import {roofHeight,roofClear} from './roof-height.js'
import {metroFloor,castMetro} from './underworld-space.js'
import {rotorWalls} from './rotorcraft.js'
import {bikeBounds} from './cycles/balance.js'
import {tile,SIZE,HALF,clamp,dist,dist2,add,sub,unit,normal,segDist2,inShape,water,nearest,rect,lerp,surface,street,width,centerBox,inside,random,hash,dir,contains} from './geo.js'
import {rockHeight,rockSolid,rockCeiling,passageFloor,indexVault,castRock} from './rock-space.js'
import {insideCaravan} from './caravan.js'
import {wreckShipment} from './delivery.js'
import {upperRoom} from './interior.js'
import {routePastPanels} from './pocket-doors.js'
import {garageDrop,inGarage} from './garage-space.js'
import {openPane} from './windows.js'
import {platform} from './vehicle-surface.js'
import {aboveGuard,stairTrace,throughBrace} from './stair-sections.js'
import {stairHeight,storey,inWell} from './stairs.js'
import {surveyBand,updateShore} from './waterscapes.js'
import {shoreMask,inBrook,openChannel} from './shore.js'
import {marineBed,castSeafloor} from './seafloor.js'
import {riverDepth} from './riverbed.js'
import {fallSection} from '../Elsewhere/src/falls.js'
import {walkHeight,publicFloor,quayHeight,supportPoint,coveredBridgeSupport} from './levels.js'
import {roadLayers,roadCeiling,castRoad} from './road-clearance.js'
function updateWall(s,a,b,y){
  s.a=a;s.b=b;s.y=y
  s.x0=Math.min(a[0],b[0])-.05;s.x1=Math.max(a[0],b[0])+.05
  s.z0=Math.min(a[1],b[1])-.05;s.z1=Math.max(a[1],b[1])+.05
}
export function suppressWrecks(d,moved){
  if(!d.wrecks.some(v=>moved[v.id]))return
  d.wrecks=d.wrecks.filter(v=>!moved[v.id])
  d.solids=d.solids.filter(s=>!moved[s.entity])
  d.containers=d.containers.filter(f=>!moved[f.id])
}

const cellSize=8
// Numeric keys fit the complete projected world even at 8 m resolution.
// Persisted sector IDs and the public sectors map still use atlas addresses.
const key=(x,z)=>x*2**25+z
const vehicleRange=2.75
function blocksCapsule(s,y,h,ignore){
  return !(ignore&&(s.entity===ignore||s.shape===ignore||ignore===routePastPanels&&s.pocket)||s.y>=y+h||s.y+s.h<=y+.02)
}
// Dense interiors put many small wall segments in the same 8 m cell.
// Build a contiguous list of their extents only when the cell is visited.
// The endpoint test in cast() admits a radius along both local axes.
function extents(cell){
  if(cell.boxes?.length===cell.length*4)return cell.boxes
  const boxes=cell.boxes=new Float64Array(cell.length*4)
  for(let i=0,k=0;i<cell.length;i++,k+=4){
    const {a,b,r}=cell[i],pad=r*Math.SQRT2+.00001
    boxes[k]=Math.min(a[0],b[0])-pad;boxes[k+2]=Math.max(a[0],b[0])+pad
    boxes[k+1]=Math.min(a[1],b[1])-pad;boxes[k+3]=Math.max(a[1],b[1])+pad
  }
  return boxes
}
function cacheVehicleWall(index,s,move=false){
  const x0=Math.floor((s.x0-vehicleRange)/cellSize),x1=Math.floor((s.x1+vehicleRange)/cellSize)
  const z0=Math.floor((s.z0-vehicleRange)/cellSize),z1=Math.floor((s.z1+vehicleRange)/cellSize)
  if(move){
    if(s.left===x0&&s.right===x1&&s.near===z0&&s.far===z1)return
    for(let i=s.left;i<=s.right;i++)for(let j=s.near;j<=s.far;j++){
      const k=key(i,j),cell=index.get(k)
      cell.splice(cell.indexOf(s),1)
      if(!cell.length)index.delete(k)
    }
  }
  s.left=x0;s.right=x1;s.near=z0;s.far=z1
  for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
    const k=key(i,j),cell=index.get(k)
    if(!cell)index.set(k,[s])
    else if(!move||cell.at(-1).order<s.order)cell.push(s)
    else cell.splice(cell.findIndex(other=>other.order>s.order),0,s)
  }
}
// Vehicle walls are already indexed with vehicleRange of padding. A longer
// sweep only has to visit the cells covered by its remaining radius. Return
// walls in resolution order even when a long side spans several cells.
function vehicleWalls(space,p,r){
  const cells=space.vehicleCells
  if(r<=vehicleRange)return cells.get(key(Math.floor(p[0]/cellSize),Math.floor(p[1]/cellSize)))
  const pad=r-vehicleRange+.00001
  const left=Math.floor((p[0]-pad)/cellSize),right=Math.floor((p[0]+pad)/cellSize)
  const near=Math.floor((p[1]-pad)/cellSize),far=Math.floor((p[1]+pad)/cellSize)
  if(left===right&&near===far)return cells.get(key(left,near))
  // For wide searches or a small fleet, a linear sweep costs less.
  if((right-left+1)*(far-near+1)*12>=space.dynamic.length)return space.dynamic
  const found=[]
  for(let x=left;x<=right;x++)for(let z=near;z<=far;z++){
    const cell=cells.get(key(x,z))
    if(!cell)continue
    for(const s of cell){
      // Visit each wall in its first shared cell. No stamps to invalidate
      // when a collision callback does another query.
      if(x===Math.max(left,s.left)&&z===Math.max(near,s.near))found.push(s)
    }
  }
  return found.length>1?found.sort((a,b)=>a.order-b.order):found
}
export function stepUnder(f,x,z,pad=0){
  const dx=x-f.p[0],dz=z-f.p[1]
  const along=dx*f.u[0]+dz*f.u[1],out=dx*f.out[0]+dz*f.out[1]
  return Math.abs(along)<f.w*.5+.16+pad&&out>-.03-pad&&out<.51+pad
}
// Tall Sector.obstacle boxes arrive as four consecutive faces. The worker
// preserves corner identity even in a packed sector. Independent walls
// meeting at the same coordinates must never fill the room between them.
function tallFootprint(walls,i){
  const s=walls[i]
  if(s.r!==.055||i+3>=walls.length||s.b!==walls[i+1].a||s.a!==walls[i+3].b)return
  for(let j=0;j<4;j++){
    const side=walls[i+j]
    if(side.door||side.glazing||side.fence||side.shape||side.r!==s.r||side.entity!==s.entity||
      side.h!==s.h||side.y!==s.y||side.b!==walls[i+((j+1)&3)].a)return
  }
  const a=s.a,b=s.b,c=walls[i+2].a,d=walls[i+3].a
  const x=b[0]-a[0],z=b[1]-a[1],u=d[0]-a[0],v=d[1]-a[1]
  if(Math.abs(x*u+z*v)>1e-5||Math.abs(c[0]-d[0]-x)>1e-6||Math.abs(c[1]-d[1]-z)>1e-6)return
  return [a,b,c,d]
}
// Older worker packets have a single machine. A new packet may carry more.
const noTerminals=Object.freeze([])
export function sectorTerminals(d){
  return d?.depositMachines??(d?.depositMachine?[d.depositMachine]:noTerminals)
}

// Nearby-walls lookup is independent of total map area. Segments are shared
// by locomotion, interaction reach, camera obstruction and infected sight.
export class Space{
  constructor(minutes=0,panelPhase){
    this.panelPhase=panelPhase
    this.waterClock=minutes
    this.wetlands=new Set()
    this.depositMachines=new Set()
    this.sectors=new Map()
    this.slots=new Map()
    this.buildings=new Map()
    this.vicinity=new WeakMap()
    this.vehicleCells=new Map()
    this.cells=new Map()
    this.tops=new Map()
    this.dynamic=[]
    this.hulls=new Map()
    this.rotors=new Map()
    this.hullRange=0
    this.decks=new Map()
    this.rockSectors=new Set()
    this.seas=new Set()
    this.metroSectors=new Set()
    this.roadLayers=new Map()
    this.dynamicDecks=[]
    this.wreckBoots=[]
    this.coaches=new Map()
    this.floors=new WeakMap()
    this.open=new Set()
    this.blocked=new Set()
    this.patches=new Map()
    this.serial=0;this.endPad=.00001
  }
  get(p){return this.slots.get(key(tile(p[0]),tile(p[1])))}
  add(d){
    if(this.sectors.has(d.key))this.remove(d.key)
    this.sectors.set(d.key,d)
    for(const machine of sectorTerminals(d))this.depositMachines.add(machine)
    if(d.seafloor)this.seas.add(d)
    if(d.underground?.length)this.metroSectors.add(d)
    const layers=roadLayers(d)
    if(layers)this.roadLayers.set(d,layers)
    if(d.formations?.length&&indexVault(d))this.rockSectors.add(d)
    this.slots.set(key(tile(d.origin[0]),tile(d.origin[1])),d)
    this.buildings.clear()
    for(const v of d.wrecks)this.decks.set(v.id,platform(v,true))
    d.cells=new Set()
    for(const base of d.rooms)base.owner=d.key
    this.index(d,d.solids)
    this.hydrology(d)
  }
  // Remove the four generated sides from their original tile once. Later
  // loads suppress these by stable ID before they reach the spatial grid.
  detachWreck(v){
    for(const d of this.sectors.values())if(d.wrecks.includes(v)){
      const removed={[v.id]:true}
      suppressWrecks(d,removed)
      for(const k of d.cells){
        const a=this.cells.get(k)
        if(a.some(s=>s.entity===v.id))this.cells.set(k,a.filter(s=>s.entity!==v.id))
      }
      break
    }
  }
  index(d,solids){
    // A blocker may extend outside its owning sector. Keep conservative
    // bounds while visiting it here so navigation can skip distant walls.
    const bounds=d.wallBounds??=[Infinity,Infinity,-Infinity,-Infinity]
    for(let i=0;i<solids.length;i++){
      const s=solids[i]
      s.owner=d.key
      if(s.shape){
        if(s.a===s.shape[0]&&!this.decks.has(s.entity))this.indexTop(d,s)
      }else if(s.h>1.25){
        const footprint=tallFootprint(solids,i)
        if(footprint&&!this.decks.has(s.entity)){
          // Retain the original face for entity ignores, breakage and
          // eviction. Only low props expose a climbable shape to traversal.
          s.footprint=footprint
          this.indexTop(d,s)
        }
      }
      if(s.door&&!s.pocket)s.step=d.doors.find(f=>f.id===s.door)
      const m=s.step?1.72:s.r+.1
      this.endPad=Math.max(this.endPad,s.r*Math.SQRT2-m+.00001)
      const x0=Math.min(s.a[0],s.b[0]),x1=Math.max(s.a[0],s.b[0])
      const z0=Math.min(s.a[1],s.b[1]),z1=Math.max(s.a[1],s.b[1])
      bounds[0]=Math.min(bounds[0],x0-s.r);bounds[1]=Math.min(bounds[1],z0-s.r)
      bounds[2]=Math.max(bounds[2],x1+s.r);bounds[3]=Math.max(bounds[3],z1+s.r)
      for(let x=Math.floor((x0-m)/cellSize);x<=Math.floor((x1+m)/cellSize);x++)
      for(let z=Math.floor((z0-m)/cellSize);z<=Math.floor((z1+m)/cellSize);z++){
        const k=key(x,z)
        d.cells.add(k)
        let cell=this.cells.get(k)
        if(!cell)this.cells.set(k,cell=[])
        else if(cell.boxes)cell.boxes=null
        cell.push(s)
      }
    }
  }
  // One face per rectangular obstacle, including cells entirely inside it.
  // Worker packets and upper floors share the four corners by identity.
  indexTop(d,s){
    const [a,b,c,e]=s.shape||s.footprint,pad=.34+s.r
    const x0=Math.floor((Math.min(a[0],b[0],c[0],e[0])-pad)/cellSize)
    const x1=Math.floor((Math.max(a[0],b[0],c[0],e[0])+pad)/cellSize)
    const z0=Math.floor((Math.min(a[1],b[1],c[1],e[1])-pad)/cellSize)
    const z1=Math.floor((Math.max(a[1],b[1],c[1],e[1])+pad)/cellSize)
    d.topCells??=new Set()
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const id=key(x,z)
      d.topCells.add(id)
      const cell=this.tops.get(id)
      if(cell)cell.push(s)
      else this.tops.set(id,[s])
    }
  }
  topAt(p,limit,r=.33,ignore){
    const cell=this.tops.get(key(Math.floor(p[0]/cellSize),Math.floor(p[1]/cellSize)))
    let top=-Infinity
    if(this.rockSectors.size){
      const d=this.get(p)
      const roof=rockHeight(d,p,undefined,-Infinity)
      if(roof<=limit)top=roof
    }
    if(cell)for(const s of cell){
      if(!s.shape)continue
      const y=s.y+s.h
      if(s.snapped||y>limit||y<=top||ignore&&(ignore===s.entity||ignore===s.shape))continue
      if(contains(p,s.shape))top=y
      else if(r)for(let i=0;i<4;i++){
        if(segDist2(p,s.shape[i],s.shape[(i+1)%4])<(r+s.r)**2){top=y;break}
      }
    }
    return top
  }
  setWaterClock(minutes){
    this.waterClock=minutes
    let changed=false
    for(const d of this.wetlands)if(updateShore(d,minutes))changed=true
    return changed
  }
  shallow(p){
    return surveyBand(this.get(p),p)>2
  }
  hydrology(d){
    if(d.shore===undefined)d.shore=shoreMask(d)
    if(d.stages?.length){
      this.wetlands.add(d)
      updateShore(d,this.waterClock)
    }
    d.rivers=d.features.filter(f=>f.kind==='area'&&water(f.tags))
    d.channels=d.features.filter(f=>f.tags.intermittent!=='yes'&&openChannel(f))
    d.falls=d.features.filter(f=>f.fall)
    d.roads=d.features.filter(f=>!f.transit&&!f.boardingPath&&f.kind==='line'&&(f.tags.highway||f.tags.aeroway||f.tags.man_made==='pier'))
    d.waterAccess=d.roads.filter(f=>!f.isle&&!f.pass&&(f.tags.bridge||f.tags.man_made==='pier'))
  }
  remove(k){
    const old=this.sectors.get(k)
    if(!old)return
    if(old.topCells)for(const id of old.topCells){
      const keep=this.tops.get(id)?.filter(s=>s.owner!==k)
      if(keep?.length)this.tops.set(id,keep)
      else this.tops.delete(id)
    }
    for(const id of old.cells){
      const cell=this.cells.get(id)
      if(!cell)continue
      // Preserve the order of surviving walls at shared edges. Most cells
      // are empty after this step and need no replacement array.
      let n=0
      for(const s of cell)if(s.owner!==k)cell[n++]=s
      if(!n)this.cells.delete(id)
      else if(n<cell.length){
        cell.length=n
        if(cell.boxes)cell.boxes=null
      }
    }
    for(const v of old.wrecks)this.decks.delete(v.id)
    this.wetlands.delete(old)
    this.rockSectors.delete(old)
    this.seas.delete(old)
    this.metroSectors.delete(old)
    this.roadLayers.delete(old)
    for(const machine of sectorTerminals(old))this.depositMachines.delete(machine)
    this.sectors.delete(k)
    this.slots.delete(key(tile(old.origin[0]),tile(old.origin[1])))
    this.buildings.clear()
  }
  metro(p,ref,volume=false){
    if(this.metroSectors.size)return metroFloor(this.get(p),p,ref,volume)
  }
  bedHeight(p){
    return marineBed(this.get(p),p)
  }
  height(p,ref){
    const d=this.get(p)
    if(d&&ref!=null){
      const lane=metroFloor(d,p,ref)??publicFloor(d.surfaces,p,ref,true)
      if(lane)return lane.y
    }
    // The terrain triangles under a ledge are deliberately cut low.
    // Wet contacts follow the surveyed step, not the spray above it.
    if(d?.falls?.length)for(const {fall} of d.falls){
      const s=fallSection(fall,...p)
      if(s?.bankDistance<=0&&this.water(p,ref))return s.level
    }
    if(!d)return 0
    const deck=quayHeight(d.quays,p,ref)??quayHeight(d.crossings,p,ref)
    const floor=deck??surface(d.heights,d.origin,p[0],p[1])+Math.max(0,riverDepth(d,p))
    return this.rockSectors.has(d)?rockHeight(d,p,ref,floor):floor
  }
  ceiling(p,ref,r=0){
    const floor=this.metro(p,ref)
    if(floor)return floor.y+floor.clearance
    const rock=this.rockSectors.size?rockCeiling(this.get(p),p,ref,r):Infinity
    if(!this.roadLayers.size)return rock
    return Math.min(rock,roadCeiling(this.roadLayers.get(this.get(p)),p,ref,r))
  }
  // An explicit map visit can name a road far below the player's last
  // elevation. Ordinary movement and resume still require the saved level.
  passArrival(p){
    const d=this.get(p)
    if(!d?.pass)return
    let best,closest=Infinity
    for(const f of d.surfaces)if(f.pass){
      const y=supportPoint(f,p)
      if(y==null)continue
      for(let i=1;i<f.p.length;i++){
        const delta=segDist2(p,f.p[i-1],f.p[i])
        if(delta<closest&&delta<(f.r-.83)**2){
          closest=delta;best={id:f.id,y,kind:f.kind}
        }
      }
    }
    return best
  }
  rooftop(p,ref){
    if(!Number.isFinite(ref))return
    const base=this.room(p)
    if(!base||ref<base.top-.55)return
    const y=roofHeight(base,p)
    if(y!=null&&ref>=y-.55)return {id:base.id+'/roof',kind:'roof',y,base}
  }
  publicFloor(p,ref){
    const d=this.get(p)
    return metroFloor(d,p,ref)??publicFloor(d?.surfaces,p,ref)??(this.rockSectors.has(d)?passageFloor(d,p,ref):undefined)??this.rooftop(p,ref)
  }
  level(base,index){
    if(!base?.stairs||!index||index>=base.stairs.levels||index<0)return index===0?base:null
    let floors=this.floors.get(base)
    if(!floors)this.floors.set(base,floors=[])
    if(!floors[index]){
      const floor=floors[index]=upperRoom(base,index)
      const sector=this.sectors.get(base.owner)
      if(sector)this.index(sector,floor.solids)
    }
    return floors[index]
  }
  room(p,ref){
    if(this.metro(p,ref))return null
    // Sample the surrounding sectors once per occupied grid cell. Keep the
    // original sector and floor order at shared walls and tile boundaries.
    const a=Math.floor(p[0]/cellSize),b=Math.floor(p[1]/cellSize),k=key(a,b)
    let candidates=this.buildings.get(k)
    if(!candidates){
      const i=tile(p[0]),j=tile(p[1]),x0=a*cellSize,z0=b*cellSize
      candidates=[]
      for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++){
        const d=this.slots.get(key(x,z))
        if(!d)continue
        for(const f of d.rooms){
          const box=f.box
          if(box&&box[0]<=x0+cellSize&&box[1]<=z0+cellSize&&box[2]>=x0&&box[3]>=z0)candidates.push(f)
        }
      }
      // Do not accumulate cells from unmapped areas during high flights.
      if(this.slots.size>1&&this.slots.has(key(i,j)))this.buildings.set(k,candidates)
    }
    for(const f of candidates)if(inShape(p,f)){
      if(ref>=f.top-.55&&roofHeight(f,p)<=ref+.55)return null
      if(f.island){
        const level=ref??this.height(p)
        if(level<f.y-.5||level>=f.top-.16)continue
      }
      return !f.stairs||ref===undefined?f:this.level(f,storey(f.stairs,ref))
    }
    return null
  }
  stepAt(p,pad=0){
    const list=this.cells.get(key(Math.floor(p[0]/cellSize),Math.floor(p[1]/cellSize)))
    if(list)for(const s of list)if(s.step&&stepUnder(s.step,p[0],p[1],pad))return s.step
  }
  ground(p,ref){
    const hasLevel=Number.isFinite(ref)
    if(hasLevel){
      const floor=this.publicFloor(p,ref)
      if(floor)return floor.y
      const room=this.room(p,ref)
      if(room?.garage&&ref<room.y+1.4&&inGarage(room,p))return room.y-garageDrop
      if(room?.gallery?.deck&&contains(p,room.gallery.ring))return room.y-room.stairs.rise
      if(room?.stairs)return stairHeight(room.stairs,p,ref)
      if(room)return room.y
    }
    const step=this.stepAt(p)
    if(step&&!step.roller)return Math.max(this.height(p),step.y+.01)
    if(!hasLevel){
      const room=this.room(p,ref)
      if(room?.garage&&inGarage(room,p))return room.y-garageDrop
      if(room?.y!=null)return room.y
    }
    return walkHeight(this.get(p)?.surfaces,p,ref,this.height(p,ref))
  }
  water(p,ref){
    const d=this.get(p)
    if(!d?.shore||metroFloor(d,p,ref))return false
    if(quayHeight(d.quays,p,ref)!==undefined)return false
    if((d.isles||d.pass)&&ref!=null){
      const floor=publicFloor(d.surfaces,p,ref)
      if(floor&&!floor.floodable)return false
    }
    if(d.crossings&&quayHeight(d.crossings,p,ref)!==undefined)return false
    const within=f=>f.p.some((q,i)=>i>0&&(f.widths?inBrook(f,p,i):segDist2(p,f.p[i-1],q)<(width(f.tags)*.5)**2))
    const band=surveyBand(d,p)
    const depth=riverDepth(d,p)
    if(!band&&depth!==0)return depth>0
    if(band){
      if(band===1||band>d.wetLimit)return false
    }else if(!d.rivers.some(f=>inShape(p,f))&&!d.channels.some(within)&&
      !d.falls.some(({fall})=>dist2(p,fall.pool)<fall.radius**2))return false
    for(const f of d.waterAccess){
      if(f.polder?.kind==='bridge'&&ref!=null&&ref<3.6)continue
      for(let k=1;k<f.p.length;k++)if(segDist2(p,f.p[k-1],f.p[k])<(width(f.tags)/2)**2)return false
    }
    return true
  }
  road(p){
    const d=this.get(p)
    if(!d)return null
    let best=1e8,road=null
    for(const f of d.roads){
      if(!street(f.tags)&&!f.tags.aeroway)continue
      for(let i=1;i<f.p.length;i++){
        const q=segDist2(p,f.p[i-1],f.p[i])
        if(q<best){road=f;best=q}
      }
    }
    // Keep private aprons out of the address/map records. They provide
    // traction only under the vehicle, never overriding its actual street.
    if(d.drives&&(!road||best>(width(road.tags)*.5)**2))for(const f of d.drives){
      const q=segDist2(p,f.p[0],f.p[1])
      if(q<(width(f.tags)*.5)**2&&q<best){road=f;best=q}
    }
    return road?{feature:road,d:Math.sqrt(best),name:road.tags.name||road.tags.ref}:null
  }
  // HUD, interactions and pursuit repeatedly look for the same few points.
  // Keep a short list in sector order, then apply the exact radius every time.
  // Replacing an array invalidates it automatically. In-place moves (e.g.
  // a knocked-over bin) explicitly discard the list.
  localItems(list,p,radius){
    if(list.length<24||radius>56)return list
    // Stove and interaction queries touch a much smaller neighbourhood
    // than observer door snapshots. Both keep their exact final range.
    const band=radius<=4?0:radius<=8?1:radius<=20?2:3
    const size=band===0?8:band===3?32:16
    const x=Math.floor(p[0]/size),z=Math.floor(p[1]/size)
    let cache=this.vicinity.get(list)
    if(!cache||cache.length!==list.length){
      cache={length:list.length,areas:new Map()}
      this.vicinity.set(list,cache)
    }
    const k=key(x,z)*4+band
    let subset=cache.areas.get(k)
    if(!subset){
      const midX=(x+.5)*size,midZ=(z+.5)*size,reach=band===0?8:band===1?16:band===2?28:72
      subset=list.filter(f=>Math.abs(f.p[0]-midX)<=reach&&Math.abs(f.p[1]-midZ)<=reach)
      cache.areas.set(k,subset)
    }
    return subset
  }
  nearby(p,field,radius=100,room=null){
    if(room?.level)return (room[field]||[]).filter(f=>dist2(f.p,p)<=radius*radius)
    const result=[]
    for(let i=tile(p[0]-radius-55);i<=tile(p[0]+radius+55);i++)
    for(let j=tile(p[1]-radius-55);j<=tile(p[1]+radius+55);j++){
      const d=this.slots.get(key(i,j))
      if(!d)continue
      for(const f of this.localItems(d[field],p,radius))if(dist2(f.p,p)<=radius*radius)result.push(f)
    }
    if(field==='containers')for(const boot of this.wreckBoots)if(dist2(boot.p,p)<=radius*radius)result.push(boot)
    return result
  }
  each(p,r,fn,query,ray,cover){
    let a=Math.floor((p[0]-r)/cellSize),b=Math.floor((p[0]+r)/cellSize)
    const c=Math.floor((p[1]-r)/cellSize),d=Math.floor((p[1]+r)/cellSize),id=++this.serial
    const stamp=!query||a!==b||c!==d
    // On long sight lines, skip cells outside the swept segment while
    // retaining column order for windows and other interactive surfaces.
    if(ray){
      a=Math.max(a,Math.floor((query[0]-this.endPad)/cellSize))
      b=Math.min(b,Math.floor((query[2]+this.endPad)/cellSize))
    }
    for(let i=a;i<=b;i++){
      let first=c,last=d
      if(ray){
        const lo=ray.dx?clamp((i*cellSize-ray.pad-ray.x)/ray.dx):0
        const hi=ray.dx?clamp(((i+1)*cellSize+ray.pad-ray.x)/ray.dx):1
        const z0=ray.z+ray.dz*lo,z1=ray.z+ray.dz*hi
        first=Math.max(first,Math.floor((Math.min(z0,z1)-ray.pad)/cellSize))
        last=Math.min(last,Math.floor((Math.max(z0,z1)+ray.pad)/cellSize))
      }
      for(let j=first;j<=last;j++){
        const list=this.cells.get(key(i,j))
        if(!list)continue
        const boxes=query&&list.length>2?extents(list):null
        for(let k=0;k<list.length;k++){
          const s=list[k]
          // Movement can change the query after each contact. A segment on
          // two cell lists must retain its original position in that order.
          if(stamp){
            if(s.pass===id)continue
            s.pass=id
          }
          if(boxes&&(boxes[4*k]>query[2]||boxes[4*k+2]<query[0]||boxes[4*k+1]>query[3]||boxes[4*k+3]<query[1]))continue
          if(s.snapped)continue
          if(s.door){
            const state=cover||this
            const open=state.open.has(s.door)&&!state.blocked.has(s.door)
            if(s.pocket&&state.panelPhase){
              const lift=state.panelPhase(s.door,open)
              if(lift===1)continue
              // Keep the full span indexed. The partial segment only
              // exists for this query and shares the rendered easing.
              if(lift>0){
                if(fn({...s,b:lerp(s.b,s.a,lift)}))return true
                continue
              }
            }else if(open)continue
          }
          if(fn(s))return true
        }
      }
    }
    const nearby=cover?cover.dynamic:vehicleWalls(this,p,r)
    if(!nearby)return false
    for(let k=0;k<nearby.length;k++){
      const s=nearby[k]
      if(s.x0>p[0]+r||s.x1<p[0]-r||s.z0>p[1]+r||s.z1<p[1]-r)continue
      if(fn(s))return true
    }
    return false
  }
  insideObstacle(p,y,h,ignore){
    const cell=this.tops.get(key(Math.floor(p[0]/cellSize),Math.floor(p[1]/cellSize)))
    if(cell)for(const s of cell){
      if(s.snapped||s.y>=y+h||s.y+s.h<=y+.02||ignore&&(s.entity===ignore||s.shape===ignore))continue
      if(contains(p,s.shape||s.footprint))return true
    }
    return false
  }
  solidVolume(p,y,r,h,ignore){
    if(y<0&&this.seas.size&&y+.02<this.bedHeight(p)&&!this.metro(p,y))return true
    if(this.rockSectors.size&&rockSolid(this.get(p),p,y,r,h))return true
    if(this.roadLayers.size&&roadCeiling(this.roadLayers.get(this.get(p)),p,y,r)<y+h)return true
    return this.insideObstacle(p,y,h,ignore)
  }
  insideVehicle(s,p){
    if(s.hull){
      const {p:q,u,w,d}=s.hull,x=p[0]-q[0],z=p[1]-q[1]
      return Math.abs(x*u[0]+z*u[1])<w*.5&&Math.abs(z*u[0]-x*u[1])<d*.5
    }
    if(s.coach)return insideCaravan(s.coach,p)
    const deck=s.entity&&this.decks.get(s.entity)
    if(!deck)return false
    const {v}=deck,dx=p[0]-v.p[0],dz=p[1]-v.p[1]
    return Math.abs(dx*v.u[0]+dz*v.u[1])<(deck.w||4.46)*.5&&Math.abs(dz*v.u[0]-dx*v.u[1]-(deck.offset||0))<(deck.d||1.93)*.5
  }
  hullSearch(r){return Math.max(this.hullRange||0,r,this.coaches.size?1.06:this.decks.size?1:0)}
  solid(p,y,r=.32,h=1.68,ignore,vehicleCentre){
    if(this.solidVolume(p,y,r,h,ignore))return true
    // Four thin sides enclose a car. A spawn, noclip landing or save
    // recovery can lie inside the box without touching any of its sides.
    const search=this.hullSearch(r)
    return this.each(p,search,s=>{
      if(!blocksCapsule(s,y,h,ignore))return false
      if(vehicleCentre&&coveredBridgeSupport(this,s,vehicleCentre,y,p))return false
      return segDist2(p,s.a,s.b)<(r+s.r)**2||this.insideVehicle(s,p)
    })
  }
  // A storey can have thousands of samples in the same few spatial cells.
  // Visit the wall index once, clipping each capsule to the affected rows.
  // Use the same world-space segment test as solid(), including at large
  // atlas coordinates where rounding the cell centre can change a jamb.
  floorWalls(grid,y,r,h,ignore){
    const {x,z,width:w,height:d,wall,step}=grid
    const cx=(w-1)*step*.5,cz=(d-1)*step*.5
    const search=this.hullSearch(r)
    this.each([x+cx,z+cz],Math.max(cx,cz)+search,s=>{
      if(!blocksCapsule(s,y,h,ignore))return
      const vehicle=s.hull||s.coach||s.entity&&this.decks.has(s.entity)
      const pad=(vehicle?search:r)+s.r+.000001
      const i0=Math.max(1,Math.ceil((Math.min(s.a[0],s.b[0])-x-pad)/step))
      const i1=Math.min(w-2,Math.floor((Math.max(s.a[0],s.b[0])-x+pad)/step))
      if(i1<i0)return
      const j0=Math.max(1,Math.ceil((Math.min(s.a[1],s.b[1])-z-pad)/step))
      const j1=Math.min(d-2,Math.floor((Math.max(s.a[1],s.b[1])-z+pad)/step))
      const limit=(r+s.r)**2
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        const k=i+j*w
        if(wall[k])continue
        const p=grid.point(k)
        if(segDist2(p,s.a,s.b)<limit||vehicle&&this.insideVehicle(s,p))wall[k]=1
      }
    })
  }
  // Discrete sweeps with a step smaller than the radius prevent tunnelling
  // at low FPS. Resolve against closest points, retaining tangential velocity.
  move(p,delta,y,r=.32,h=1.66,ignore,player){
    const steps=Math.max(1,Math.ceil(Math.hypot(...delta)/(r*.59)))
    let q=p.slice()
    for(let i=0;i<steps;i++){
      const old=q
      q=add(q,delta,1/steps)
      if(!this.get(q)){
        if(player&&(delta[0]||delta[1]))player.waitingTerrain=q
        return old
      }
      if(this.rockSectors.size&&this.rockSectors.has(this.get(q))){
        const obstructed=p=>{
          const d=this.get(p)
          if(!d)return true
          const grade=this.height(p,y)
          return grade>y+.44||rockSolid(d,p,Math.max(y,grade),r,h)
        }
        if(obstructed(q)){
          const along=[q[0],old[1]],across=[old[0],q[1]]
          if(!obstructed(along))q=along
          else if(!obstructed(across))q=across
          else return old
        }
      }
      // Keep skylights and plant solid while allowing an actual step off
      // the edge. Collision on the street beneath remains independent.
      if(player){
        const roof=this.rooftop(old,y)
        if(roof){
          const h=roofHeight(roof.base,q)
          if(h!=null&&(h>y+.54||!roofClear(roof.base,q,0)))return old
        }
      }
      const proposed=q
      for(let k=0;k<3;k++){
        let changed=false
        const bounds=centerBox(q,r)
        this.each(q,r+.08,s=>{
          if(ignore&&s.entity===ignore||s.y>=y+h||s.y+s.h<=y+.024)return
          const rr=r+s.r
          if(segDist2(q,s.a,s.b)>=rr*rr)return
          const c=nearest(q,s.a,s.b),d=dist(q,c)
          const dir=d>.00001?[(q[0]-c[0])/d,(q[1]-c[1])/d]:unit(sub(old,c))
          q=add(c,dir,rr+.0005);changed=true
          bounds[0]=q[0]-r;bounds[1]=q[1]-r;bounds[2]=q[0]+r;bounds[3]=q[1]+r
        },bounds)
        if(!changed)break
      }
      // Never fall out of an unloaded passage or snap through the ground
      // if a wall correction pushes a foot into the rock at a joint.
      if(this.metroSectors.size&&this.metro(old,y)&&!this.metro(q,y)&&this.height(q)>y+.8)return old
      if(this.roadLayers.size){
        const clear=roadCeiling(this.roadLayers.get(this.get(q)),q,y,r)
        // A restored actor beneath a low lip can back out or move along
        // the edge, but cannot advance into a narrower space.
        if(clear<y+h&&clear+.0001<roadCeiling(this.roadLayers.get(this.get(old)),old,y,r))return old
      }
      // A wall along a sector seam can push the corrected position over
      // the edge even when the requested movement stayed on known ground.
      if(q!==proposed&&!this.get(q)){
        if(player&&(delta[0]||delta[1]))player.waitingTerrain=q
        return old
      }
    }
    return q
  }
  // This query is reserved for the game's ranged actions. Movement,
  // looting, melee, camera and ordinary pathfinding retain solid walls.
  project(p,y,q,z,r=.025,panes=true,cover){
    return this.cast(p,y,q,z,r,null,false,panes,null,cover)
  }
  cast(p,y,q,z,r=.11,ignore,acrossFences=false,windows=false,alsoIgnore,cover,probe){
    // Segment vs a capsule, with vertical interpolation of sight line height.
    const dx=q[0]-p[0],dz=q[1]-p[1],len=Math.hypot(dx,dz)
    let slab=this.rockSectors.size?castRock(this.rockSectors,p,y,q,z,r):1
    if(this.metroSectors.size)slab=castMetro(this.metroSectors,p,y,q,z,r,slab)
    if(this.roadLayers.size)slab=castRoad(this.roadLayers,p,y,q,z,r,slab)
    if(this.seas.size&&Math.min(y,z)<r)slab=castSeafloor(this.seas,p,y,q,z,r,slab)
    if(Math.abs(y-z)>1.36||r<.2){
      const room=this.room(p)||this.room(q)
      const s=room?.stairs
      if(s){
        if(r<.2&&s.kind)slab=stairTrace(s,p,y,q,z,r,slab)
        if(Math.abs(y-z)>1.36)for(let i=1;i<s.levels;i++){
          const t=(s.y+s.rise*i-.121-y)/(z-y)
          if(t<=0||t>=slab)continue
          const point=lerp(p,q,t)
          if(!inShape(point,room)||inWell(s,point))continue
          if(i===s.levels-1||i===1&&room.gallery){
            const bay=this.level(room,i)?.gallery
            if(bay?.deck&&contains(point,bay.ring))continue
          }
          slab=t
        }
      }
    }
    if(len<.001||probe&&!probe.nearest&&slab<.999){
      if(probe)probe.wall=undefined
      return slab
    }
    if(probe?.nearest)probe.wall=undefined
    const ux=dx/len,uz=dz/len
    const pad=r*Math.SQRT2
    const bounds=[Math.min(p[0],q[0])-pad,Math.min(p[1],q[1])-pad,Math.max(p[0],q[0])+pad,Math.max(p[1],q[1])+pad]
    let hit=len*slab
    const test=(s,t)=>{
      if(t<0||t>=hit)return
      const h=y+(z-y)*t/len
      if(h<=s.y-r||h>=s.y+s.h+r)return
      if(s.guard&&aboveGuard(s,lerp(p,q,t/len),h,r))return
      if(s.brace&&throughBrace(s,lerp(p,q,t/len),h,r))return
      hit=t
    }
    const check=s=>{
      // A latch sight line ends on its own closed door. Keep the rest of
      // the wall, its lintel and all other doors solid.
      if(ignore&&(s.entity===ignore||s.step===ignore||ignore===routePastPanels&&s.pocket)||alsoIgnore&&s.entity===alsoIgnore||acrossFences&&s.fence)return
      // An acoustic probe may already have counted this exact partition.
      if(probe&&s===probe.skip)return
      if(Math.max(y,z)<s.y-r||Math.min(y,z)>s.y+s.h+r)return
      const radius=s.r+r
      const ax=s.a[0]-p[0],az=s.a[1]-p[1],bx=s.b[0]-p[0],bz=s.b[1]-p[1]
      const va=ax*uz-az*ux,vb=bx*uz-bz*ux
      if(Math.min(va,vb)>radius||Math.max(va,vb)<-radius)return
      const ta=ax*ux+az*uz,tb=bx*ux+bz*uz
      if(Math.max(ta,tb)<-radius||Math.min(ta,tb)>hit+radius)return
      const before=hit
      if(va*vb<=0&&Math.abs(va-vb)>1e-7){
        const k=va/(va-vb),t=ta+(tb-ta)*k
        if(windows&&s.glazing&&t>=0&&t<=hit&&
          openPane(s.glazing,lerp(s.a,s.b,k),y+(z-y)*t/len,r,windows,t/len,cover?.patches??this.patches))return
        if(t>=0)test(s,Math.max(0,t-radius))
      }
      if(Math.abs(va)<radius&&ta>-radius)test(s,Math.max(0,ta-Math.sqrt(radius*radius-va*va)))
      if(Math.abs(vb)<radius&&tb>-radius)test(s,Math.max(0,tb-Math.sqrt(radius*radius-vb*vb)))
      // An attenuation test needs any obstruction. A clue placed at a
      // wall needs the nearest one, irrespective of grid insertion order.
      if(probe&&hit<before&&hit/len<.999){
        probe.wall=s
        return !probe.nearest||!hit
      }
      return !windows&&hit===0
    }
    if(probe?.wall&&check(probe.wall))return hit/len
    this.each(lerp(p,q,.5),len*.5+r+.02,check,bounds,len>12?{x:p[0],z:p[1],dx,dz,pad:pad+this.endPad}:null,cover)
    return hit/len
  }
  // A patch can add a cabinet to a room in a previous save. An object
  // centre can be clear of its four edge segments and still be inside it.
  resolveFurnishings(p,ref){
    const room=this.room(p,ref)
    if(!room?.fittings)return p
    const overlaps=q=>room.fittings.some(f=>{
      const dx=q[0]-f.p[0],dz=q[1]-f.p[1]
      return Math.abs(dx*f.u[0]+dz*f.u[1])<f.w/2+.32&&Math.abs(dz*f.u[0]-dx*f.u[1])<f.d/2+.32
    })
    // Old coordinates can be over air or just outside the opening with
    // the player's shoulders in a new guard. Use the saved height on
    // stairs and keep the stair lobby as a last resort on the same floor.
    const unsafeDeck=room.gallery?.deck&&(!inShape(p,room)||this.solid(p,ref??room.y,.33))
    if(!unsafeDeck&&!overlaps(p)&&(!room.stairs||!inWell(room.stairs,p)||Number.isFinite(ref)&&!this.solid(p,ref,.32))&&
      (!room.pockets||!this.solid(p,room.y,.34)))return p
    for(let i=1;i<260;i++){
      const q=add(p,dir(i*2.39996),.32+.025*i)
      if(!overlaps(q)&&inShape(q,room)&&(!room.stairs||!inWell(room.stairs,q))&&!this.solid(q,room.y,.35))return q
    }
    return unsafeDeck?room.door.slice():p
  }
  safeSpot(p,r=.45,dry=true,max=38,parking=null,ref){
    for(let i=0;i<450;i++){
      const q=add(p,dir(i*2.39996),i===0?0:max*i/450)
      if(!this.get(q)||dry&&this.water(q,ref))continue
      const room=this.room(q,ref)
      // A parked car may be inches from an exterior wall. Never eject
      // the driver through it by accepting an outdoor point first.
      if(parking?room!==parking||!inGarage(room,q):room)continue
      const y=room?.y??this.height(q,ref)
      if(ref!=null&&Math.abs(y-ref)>1)continue
      if(!this.solid(q,y,r,1.84))return q
    }
    return null
  }
  // Only the four bounds that actually moved need rewriting. A parked
  // fleet, base walls and the relay are untouched by the physics substeps.
  reposition(v){
    const deck=v.caravan?this.coaches.get(v.id):this.decks.get(v.id)??this.hulls?.get(v.id)
    if(deck?.start===undefined)return
    if(deck.plan?.cycle){
      const bounds=bikeBounds(deck.plan,v.tip,v.crank)
      deck.d=bounds.d;deck.h=bounds.h;deck.offset=bounds.offset
    }
    const ps=rect(deck.offset?add(v.p,normal(v.u),deck.offset):v.p,v.u,deck.w,v.tumble?v.tumble.width*2:deck.d)
    const y=deck.hull?v.waterY-v.plan.draft-.35:v.y
    if(deck.hull){deck.p=v.p;deck.u=v.u}
    for(let j=0;j<4;j++){
      const wall=this.dynamic[deck.start+j]
      if(deck.h)wall.h=v.tumble?.height||deck.h
      updateWall(wall,ps[j],ps[(j+1)%4],y)
      // Isolated vehicle replays sweep their private wall array directly.
      if(this.vehicleCells)cacheVehicleWall(this.vehicleCells,wall,true)
    }
    if(deck.boot){deck.boot.p=add(v.p,v.u,-2.02);deck.boot.y=v.y+.9}
  }
  // The pilot has no local hull. Other players need the cabin and tail
  // to leave the pad together, including on a purely vertical takeoff.
  // Only crossing a streaming boundary changes the number of walls.
  repositionRotor(v){
    const hull=this.rotors.get(v.id)
    if(!this.get(v.p))return !hull
    if(!hull)return false
    if(hull.x===v.p[0]&&hull.z===v.p[1]&&hull.y===v.y&&hull.yaw===v.yaw)return true
    hull.x=v.p[0];hull.z=v.p[1];hull.y=v.y;hull.yaw=v.yaw
    const parts=[]
    rotorWalls(v,parts)
    hull.p=parts[0].p;hull.u=v.u
    for(const [i,part] of parts.entries()){
      const ps=rect(part.p,part.u,part.w,part.d)
      for(let j=0;j<4;j++){
        const wall=this.dynamic[hull.start+i*4+j]
        updateWall(wall,ps[j],ps[(j+1)%4],part.y)
        cacheVehicleWall(this.vehicleCells,wall,true)
      }
    }
    return true
  }
  setDynamic(list){
    this.vehicleCells.clear()
    this.dynamic=[]
    for(const id of this.dynamicDecks)this.decks.delete(id)
    this.dynamicDecks.length=0
    this.wreckBoots.length=0
    this.coaches.clear()
    this.hulls.clear()
    this.rotors.clear()
    this.hullRange=0
    const hulls=this.boatContacts?.()
    if(hulls?.length)list=list.concat(hulls)
    for(const item of list){
      const {p,u,w,d,y,h,id}=item
      let hull
      if(item.hull){
        hull={p,u,w,d,hull:true,start:this.dynamic.length}
        this.hullRange=Math.max(this.hullRange,d*.5)
        if(item.underway)this.hulls.set(id,hull)
        if(item.rotor)this.rotors.set(id,hull)
      }
      if(item.coach)this.coaches.set(id,{w,d,start:this.dynamic.length})
      if(item.vehicle){
        const deck=platform(item.vehicle,!!item.vehicle.wreck)
        if(item.offset)deck.offset=item.offset
        deck.start=this.dynamic.length;deck.w=w;deck.d=d;deck.h=h
        if(item.vehicle.wreck){
          deck.boot={id,p:add(p,u,-2.02),y:y+.9,kind:'car',...wreckShipment(item.vehicle)}
          this.wreckBoots.push(deck.boot)
        }
        this.decks.set(id,deck)
        this.dynamicDecks.push(id)
      }
      const roll=item.vehicle?.tumble
      const ps=rect(item.offset?add(p,normal(u),item.offset):p,u,w,roll?roll.width*2:d)
      for(let j=0;j<4;j++){
        const s={r:.05,h:roll?.height||h,entity:id}
        if(hull)s.hull=hull
        if(item.coach)s.coach=item.coach
        updateWall(s,ps[j],ps[(j+1)%4],y)
        s.order=this.dynamic.length
        this.dynamic.push(s)
        cacheVehicleWall(this.vehicleCells,s)
      }
    }
  }
}
