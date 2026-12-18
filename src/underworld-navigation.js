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
  find(x,z,y){
    for(let cell=this.cells.get(key(x,z));cell;cell=cell.below)
      if(Math.abs(y-cell.y)<.56)return cell
  }
  add(x,z,from){
    if(Math.abs(x)>extent||Math.abs(z)>extent||this.queue.length>=stationRouteLimit)return
    const {space,origin}=this
    if(this.find(x,z,from.y))return
    const p=[origin[0]+x*step,origin[1]+z*step]
    const floor=space.metro(p,from.y)
    if(!floor||Math.abs(floor.y-from.y)>=.56||floor.clearance<1.7||
       space.solid(p,floor.y,.313,1.6))return
    const k=key(x,z)
    const cell={p,x,z,y:floor.y,next:from,below:this.cells.get(k)}
    this.cells.set(k,cell)
    this.queue.push(cell)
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
      this.front=0
    }
    const end=this.front+budget
    while(this.front<this.queue.length&&this.front<end){
      const cell=this.queue[this.front++]
      for(const [dx,dz] of neighbours)this.add(cell.x+dx,cell.z+dz,cell)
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
    const target=dist2(p,cell.p)<.01||
      this.space.cast(p,y+.78,next.p,next.y+.78,.28)>.99?next:cell
    return unit(sub(target.p,p))
  }
}
