import {dist2,tileAt} from '../src/geo.js'
import {animalLimit} from '../src/wildlife.js'
import {prepareHorde} from '../src/horde.js'

// Rebuild the moving index once per interest pass, never per recipient.
// Keys use strings so coordinates outside the signed 32-bit range stay unique.
export class Grid{
  cells=new Map()
  constructor(width=128){this.width=width}
  add(p,value){
    const key=Math.floor(p[0]/this.width)+':'+Math.floor(p[1]/this.width)
    let bucket=this.cells.get(key)
    if(!bucket)this.cells.set(key,bucket=[])
    bucket.push(value)
  }
  *buckets([x,z],r){
    const size=this.width
    for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)
      for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++){
        const bucket=this.cells.get(i+':'+j)
        if(bucket)yield bucket
      }
  }
  near(p,r,visit){
    for(const group of this.buckets(p,r))for(const item of group)visit(item)
  }
}

// Capture hot fields once per actor. Street and station populations can
// have very different optional state, shared by hundreds of observers.
function candidate(a,source,animals){
  return {a,source,d:Infinity,owner:null,sector:0,x:a.p[0],z:a.p[1],y:a.floorY,
    active:!animals&&a.hp>0,metro:!!a.metro,alert:!!(a.alert>0||a.force),attacking:a.attack>0}
}
function distribute(games,animals){
  const field=new Grid(),ids=new Map(),radius=animals?210:180
  const list=g=>animals?g.wildlife.animals:g.enemies
  let last=[]
  for(const g of games){
    const actors=list(g)
    for(let i=0;i<actors.length;i++){
      const a=actors[i]
      // Consecutive seats in one town often share identical views.
      // Disagreements still take the complete damage-resolution path.
      if(a===last[i])continue
      const current=ids.get(a.id)
      if(!current||current.a!==a&&a.hp<current.a.hp&&(!animals||a.hp<=0))ids.set(a.id,candidate(a,g,animals))
    }
    last=actors
  }
  // Overlapping checkpoints can arrive with distinct objects for one id.
  // Resolve damage first and index only the surviving canonical position.
  const sectors=new Map()
  for(const entry of ids.values()){
    const {a,source}=entry
    if(!animals&&a.hp>0&&Object.hasOwn(source.killed,a.id))continue
    const key=tileAt(a.p)
    if(!sectors.has(key))sectors.set(key,sectors.size)
    entry.sector=sectors.get(key)
    field.add(a.p,entry)
  }
  // Sector residency changes between passes, never during a pass. Share
  // the lookup across actors in a tile while preserving per-seat eviction.
  const loaded=new Uint8Array(sectors.size)
  for(const g of games){
    loaded.fill(0)
    const view=[]
    const underground=!animals&&!!g.space.metro?.(g.p,g.y)
    const elevated=g.room||g.support||g.vault||g.pilot
    let count=0,pressure=0,alerted=0,nearest=Infinity
    const [x,z]=g.p
    for(const group of field.buckets(g.p,radius))for(const entry of group){
      const a=entry.a,d=(x-entry.x)**2+(z-entry.z)**2
      if(d>radius**2)continue
      if(!loaded[entry.sector])loaded[entry.sector]=g.space.get(a.p)?1:2
      if(loaded[entry.sector]!==1)continue
      view.push(a)
      let rank=d
      if(entry.active){
        // A closer seat on the road overhead cannot take the pursuit from
        // the player in the station. Keep both views for shaft sight lines.
        if(entry.metro!==underground){
          if(g.mode==='horde')count++
          continue
        }
        const dy=entry.y!=null?entry.y-g.y:elevated?(entry.ground??=g.space.height(a.p))-g.y:0
        rank+=dy*dy
        if(entry.metro&&Math.abs(dy)>2.4)rank+=28**2
        count++
        if(rank<nearest)nearest=rank
        if(rank<25)pressure++
        if(entry.alert)alerted++
        // A bite in progress stays aimed at the original survivor. A
        // bystander cannot inherit a swing by stepping slightly closer.
        if(rank<2.4**2&&entry.attacking&&a.targetSeat===g.seatId)rank=-1
      }
      if(!g.passenger&&(animals||!g.flight)&&rank<entry.d){
        entry.owner=g
        entry.d=rank
      }
    }
    if(animals)g.wildlife.animals=view
    else{
      g.enemies=view
      g.horde.observed={count,nearest:Math.sqrt(nearest),alerted,pressure}
    }
  }
  if(!animals){
    prepareHorde(games,ids.values())
    return
  }
  for(const g of games){
    const view=list(g)
    for(const a of view){
      const owner=ids.get(a.id).owner
      if(owner!==g)g.otherSimulation.add(a)
    }
    if(view.length>animalLimit){
      view.sort((a,b)=>Number(g.otherSimulation.has(a))-Number(g.otherSimulation.has(b))||dist2(g.p,a.p)-dist2(g.p,b.p))
      view.length=animalLimit
    }
  }
}

// Resolve each shared identity to a single live object and one simulator.
// Every observer can still raycast it, including riders in the same vehicle.
export function partition(games){
  if(!games.length)return
  for(const g of games){
    g.otherSimulation=g.skipSimulation??=new Set()
    g.otherSimulation.clear()
  }
  for(const obj of games[0].structures){
    let owner=null,d=Infinity
    for(const g of games){
      const range=dist2(g.p,obj.p)
      if(!g.passenger&&range<d){d=range;owner=g}
    }
    for(const g of games)if(owner!==g)g.otherSimulation.add(obj)
  }
  distribute(games,false)
  distribute(games,true)
}
