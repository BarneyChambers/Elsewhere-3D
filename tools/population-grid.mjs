import {dist2} from '../src/geo.js'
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
  near([x,z],r,visit){
    const size=this.width
    for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)
      for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++){
        const bucket=this.cells.get(i+':'+j)
        if(bucket)for(const item of bucket)visit(item)
      }
  }
}

function distribute(games,animals){
  const field=new Grid(),ids=new Map(),radius=animals?210:180
  const list=g=>animals?g.wildlife.animals:g.enemies
  for(const g of games)for(const a of list(g)){
    const current=ids.get(a.id)
    if(!current)ids.set(a.id,{a,d:Infinity,owner:null,source:g})
    else if(current.a!==a&&a.hp<current.a.hp&&(!animals||a.hp<=0)){
      current.a=a
      current.source=g
    }
  }
  // Overlapping checkpoints can arrive with distinct objects for one id.
  // Resolve damage first and index only the surviving canonical position.
  for(const entry of ids.values()){
    const {a,source}=entry
    if(!animals&&a.hp>0&&Object.hasOwn(source.killed,a.id))continue
    field.add(a.p,entry)
  }
  for(const g of games){
    const view=[]
    const underground=!animals&&!!g.space.metro?.(g.p,g.y)
    let count=0,pressure=0,alerted=0,nearest=Infinity
    field.near(g.p,radius,entry=>{
      const a=entry.a,d=dist2(g.p,a.p)
      if(d>radius**2||!g.space.get(a.p))return
      view.push(a)
      let rank=d
      if(!animals&&a.hp>0){
        // A closer seat on the road overhead cannot take the pursuit from
        // the player in the station. Keep both views for shaft sight lines.
        if(!!a.metro!==underground){
          if(g.mode==='horde')count++
          return
        }
        const elevated=g.room||g.support||g.vault||g.pilot
        const dy=a.floorY!=null?a.floorY-g.y:elevated?(entry.ground??=g.space.height(a.p))-g.y:0
        rank+=dy*dy
        if(a.metro&&Math.abs(dy)>2.4)rank+=28**2
        count++
        if(rank<nearest)nearest=rank
        if(rank<25)pressure++
        if(a.alert>0||a.force)alerted++
        // A bite in progress stays aimed at the original survivor. A
        // bystander cannot inherit a swing by stepping slightly closer.
        if(a.attack>0&&rank<2.4**2&&a.targetSeat===g.seatId)rank=-1
      }
      if(!g.passenger&&(animals||!g.flight)&&rank<entry.d){
        entry.owner=g
        entry.d=rank
      }
    })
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
