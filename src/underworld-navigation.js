import {dist2,sub,unit} from './geo.js'

// The street field is single-valued at each x,z. A station needs several
// independent values at that address, including two halves of a stair.
// Flood only the walkable component starting at a sound or sighting. All
// enemies following that clue share the result and the final capsule sweep.
export const stationRouteBudget=192,stationRouteLimit=16384
const step=.6,extent=144
const neighbours=[[1,0],[0,1],[-1,0],[0,-1]]
const key=(x,z)=>x*512+z

export class UndergroundFlow{
  cells=new Map()
  queue=[]
  later=[]
  get count(){return this.queue.length+this.later.length}
  find(x,z,y){
    if(Math.abs(x)>extent||Math.abs(z)>extent)return
    for(let cell=this.cells.get(key(x,z));cell;cell=cell.below)
      if(Math.abs(y-cell.y)<.56)return cell
  }
  add(x,z,from){
    if(Math.abs(x)>extent||Math.abs(z)>extent||this.count>=stationRouteLimit)return
    const {space,origin}=this
    if(this.find(x,z,from.y))return
    const p=[origin[0]+x*step,origin[1]+z*step]
    const floor=space.metro(p,from.y)
    if(!floor||Math.abs(floor.y-from.y)>=.56||floor.clearance<1.7||
       space.solid(p,floor.y,.313,1.6))return
    const k=key(x,z)
    const cell={p,x,z,y:floor.y,next:from,below:this.cells.get(k)}
    this.cells.set(k,cell)
    // A long approach tunnel can consume most of a field before a stair
    // reaches the next deck. Visit its mouth, but queue the distant part
    // behind the interchange. A target in that tunnel keeps priority.
    const depth=floor.tunnel?(from.depth||0)+1:0
    if(depth)cell.depth=depth
    if(!this.draining&&depth>4&&floor.id!==this.seedFloor&&
        (dist2(p,this.origin)>24**2||Math.abs(floor.y-this.queue[0].y)>4))this.later.push(cell)
    else this.queue.push(cell)
  }
  update(g,p=g.p,y=g.y,budget=stationRouteBudget){
    // The budget is per simulation step, not per pursuer. Reset the local
    // search when a link disappears, the target turns up a flight, or the
    // noise source moves several metres away.
    if(this.space!==g.space||this.version!==g.navVersion||
       dist2(p,this.origin)>3.6**2||Math.abs(y-this.queue[0].y)>1.3){
      this.space=g.space;this.version=g.navVersion;this.origin=p.slice()
      const seed={p:this.origin,x:0,z:0,y}
      this.cells.clear();this.cells.set(0,seed)
      this.queue.length=0;this.queue.push(seed)
      this.front=0;this.later.length=0;this.draining=false
      this.seedFloor=g.space.metro(p,y)?.id
    }
    const end=this.front+budget
    while(this.front<this.queue.length&&this.front<end){
      const cell=this.queue[this.front++]
      for(const [dx,dz] of neighbours)this.add(cell.x+dx,cell.z+dz,cell)
      if(this.front===this.queue.length&&this.later.length){
        this.draining=true;this.queue.push(...this.later);this.later.length=0
      }
    }
  }
  toward(p,y){
    const x=Math.round((p[0]-this.origin[0])/step),z=Math.round((p[1]-this.origin[1])/step)
    let cell=this.find(x,z,y)
    // The capsule may be brushing a jamb whose centre cell is obstructed.
    // Never borrow a link through the wall or from another floor.
    if(!cell){
      let best=.82**2
      for(const [dx,dz] of neighbours){
        const other=this.find(x+dx,z+dz,y)
        if(!other)continue
        const d=dist2(p,other.p)
        if(d<best&&this.space.cast(p,y+.78,other.p,other.y+.78,.28)>.99){
          cell=other;best=d
        }
      }
    }
    if(!cell?.next)return
    const next=cell.next
    const dx=next.x-cell.x,dz=next.z-cell.z
    const x0=p[0]-cell.p[0],z0=p[1]-cell.p[1]
    // A stair edge can graze the waist ray. At a jamb the capsule sweep
    // can also slide a few centimetres sideways. If the actor has made
    // more forward than sideways progress along this link, don't turn
    // back to its start. The final sweep still resolves every step.
    const along=dx*x0+dz*z0,across=Math.abs(dz*x0-dx*z0)
    const forward=along>=0&&across<Math.max(.05,along*.8)
    const target=forward||dist2(p,cell.p)<.01||
      this.space.cast(p,y+.78,next.p,next.y+.78,.28)>.99?next:cell
    return unit(sub(target.p,p))
  }
}
