import {Heap} from '../Elsewhere/src/path.js'
import {add,dist,dist2,dot,lerp,middle,normal,segDist2,sub} from './geo.js'
import {onFlight} from './stair-frame.js'
import {claimedHome} from './raider-sites.js'

// A small local search in physical metres. Keep the same capsule for
// planning and walking. Stair flights have their own continuous lane.
const height=1.76,step=.4
const radius=.33
export function raiderFooting(g,p,y){
  const s=g.space
  if(!s.get(p))return
  const h=s.ground(p,y)
  if(Number.isFinite(h)&&Math.abs(h-y)<=.42&&!s.metro(p,h)&&!s.water(p,h)&&!s.solid(p,h,radius,height))return h
}

// Check short approaches and shortcuts against the entire body, including
// low counters, parked vehicles and water that a chest ray would miss.
function sample(s,p,ref,r,field){
  if(!s.get(p))return
  const y=s.ground(p,ref)
  if(!Number.isFinite(y)||s.metro(p,y)||s.water(p,y)||s.solid(p,y,r,height))return
  const room=s.room(p,y)
  if(onFlight(room?.stairs,p,y))return
  if(room?.pockets)field?.panelsIn(room)
  return y
}
export function clearLeg(s,a,b){
  const count=Math.max(1,Math.ceil(dist(a.p,b.p)/.18))
  let y=a.y
  for(let i=1;i<=count;i++){
    const p=i===count?b.p:lerp(a.p,b.p,i/count)
    const h=sample(s,p,y,.343)
    if(h==null||Math.abs(h-y)>.42)return false
    y=h
  }
  return Math.abs(y-b.y)<=.35
}

export function canOpen(g,f){
  if(!f||g.space.blocked.has(f.id)||f.roller||f.metro||f.locked||f.restricted||f.gate)return false
  if(f.kind==='metro'||['no','private','restricted'].includes(f.tags?.access)||f.tags?.locked==='yes')return false
  if(f.pocket)return true
  const room=g.space.room(add(f.p,f.out,-.5),f.y)
  return !room||!claimedHome(g,{room,door:f,p:f.p,y:f.y})
}

// The lane through a door is an explicit edge with a stop on either
// side. This resolves an oblique narrow aperture without lowering the
// body radius, and avoids ever changing Space to plan through a door.
const key=(x,z)=>x+z*1024
const adjacent=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]
class Field{
  constructor(g,site,upper){
    this.space=g.space
    this.origin=site.p
    this.u=site.door?.u??[1,0]
    this.v=normal(this.u)
    this.cells=new Map()
    this.portals=new Map()
    this.panels=new Set()
    if(upper)this.panelsIn(upper)
    else this.regions=new Set()
    this.exteriors=new Set()
  }
  index(p){
    const d=sub(p,this.origin)
    return [Math.round(dot(d,this.u)/step),Math.round(dot(d,this.v)/step)]
  }
  panelsIn(room){
    if(!room?.pockets||this.panels.has(room))return
    this.panels.add(room)
    for(const f of room.pockets)this.door(f)
  }
  entrances(n){
    // Visit 16-cell blocks lazily. The diagonal is 9.1 m, so a 12 m
    // query from any cell includes both landing pads at a block edge.
    const k=key(n.x>>4,n.z>>4)
    if(this.regions.has(k))return
    this.regions.add(k)
    for(const f of this.space.nearby(n.p,'doors',12))if(!this.exteriors.has(f)){
      this.exteriors.add(f)
      this.door(f)
    }
  }
  door(f){
    if(!f.out||!f.u||f.metro||f.roller||this.space.blocked.has(f.id)||dist2(f.p,this.origin)>79**2)return
    const centre=f.pocket?add(f.b,f.u,-f.travel*.5):f.p
    const pair=[-1,1].map(side=>{
      const p=add(centre,f.out,side*.56),[x,z]=this.index(p)
      const node={p,x,z,door:f,centre}
      for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
        const k=key(i,j)
        let list=this.portals.get(k)
        if(!list)this.portals.set(k,list=[])
        list.push(node)
      }
      return node
    })
    pair[0].other=pair[1];pair[1].other=pair[0]
  }
  get(x,z,y){
    if(x*x+z*z>(80/step)**2)return
    const k=key(x,z)
    if(this.cells.has(k))return this.cells.get(k)
    const p=add(add(this.origin,this.u,x*step),this.v,z*step)
    // The longest grid link is .566 m. One midpoint and this clearance
    // leave >.33 m even where a diagonal just grazes a wall end.
    const h=sample(this.space,p,y,.365,this)
    const n=h==null?null:{x,z,p,y:h}
    this.cells.set(k,n)
    return n
  }
  anchor(n){
    if(!n.checked){
      n.checked=true
      n.y=sample(this.space,n.p,n.door.y,.345)
    }
    return n.y!=null&&Math.abs(n.y-n.door.y)<.45
  }
  neighbours(n){
    if(n.links)return n.links
    const links=n.links=[],s=this.space
    if(this.regions&&!n.door)this.entrances(n)
    const connect=b=>{
      if(!b||Math.abs(n.y-b.y)>.42)return
      if((!n.start&&b.links)?b.links.includes(n):clearLeg(s,n,b))links.push(b)
    }
    if(n.door||n.start){
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)connect(this.get(n.x+i,n.z+j,n.y))
    }else for(const [i,j] of adjacent){
      const b=this.get(n.x+i,n.z+j,n.y)
      if(!b||Math.abs(b.y-n.y)>.42)continue
      if(b.links){
        if(b.links.includes(n))links.push(b)
        continue
      }
      const y=sample(s,middle(n.p,b.p),n.y,.365)
      if(y!=null&&Math.abs(y-n.y)<=.42&&Math.abs(y-b.y)<=.42)links.push(b)
    }
    if(!n.door)for(const b of this.portals.get(key(n.x,n.z))??[]){
      if(this.anchor(b))connect(b)
    }
    // A legal post between a table and the stair well can be narrower
    // than a grid cell. Reach out from that exact point, still sampling
    // the full capsule. Ordinary aligned starts never pay this cost.
    if(n.start)for(let r=2;!links.length&&r<=4;r++){
      for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
        if(Math.max(Math.abs(i),Math.abs(j))===r)connect(this.get(n.x+i,n.z+j,n.y))
      }
    }
    if(n.door&&this.anchor(n.other)){
      const f=n.door,ignore=f.pocket?f.id:f
      // The opening leaf is the only permissible gap. A second wall or
      // barricade behind it is not an entrance.
      if([.35,1.4].every(h=>s.cast(n.p,n.y+h,n.other.p,n.other.y+h,.334,ignore)>.999))
        links.push(n.other)
    }
    return links
  }
}

// Room objects denote separate upper levels. At street level a single
// graph spans several buildings and both sides of the sector boundary.
// Cache cells across squad members but never on a saved actor or site.
const districts=new WeakMap()
export function fieldFor(g,group,site,upper){
  const s=g.space
  let d=districts.get(group)
  if(!d||d.site!==site||d.space!==s||d.nav!==g.navVersion||d.open!==s.open.size||
    d.blocked!==s.blocked.size||d.sectors!==s.sectors.size){
    d={site,space:s,nav:g.navVersion,open:s.open.size,blocked:s.blocked.size,sectors:s.sectors.size,levels:new Map()}
    districts.set(group,d)
  }
  let field=d.levels.get(upper)
  if(!field||field.stale||field.cells.size>14000){
    field=new Field(g,site,upper)
    d.levels.set(upper,field)
  }
  return field
}

export function avoids(crowd,a,p){
  if(crowd)for(const other of crowd){
    if(Math.abs(a.y-other.y)>1.52)continue
    if(segDist2(other.p,a.p,p)<Math.min(other.gap,dist2(a.p,other.p))-1e-8)return false
  }
  return true
}

// One weighted A* per changed goal. Step it over several frames; a
// blocked doorway must not trigger a whole district flood in one update.
export class RaiderPath{
  constructor(field,a,dest,crowd){
    this.field=field
    this.crowd=crowd
    this.dest=dest
    const [x,z]=field.index(a.p)
    const node={p:a.p.slice(),y:a.y,x,z,start:true}
    this.front=new Heap()
    this.best={node,cost:0,d:dist(a.p,dest.p)}
    this.front.put(this.best,0)
    this.costs=new Map()
    this.visits=0
    this.limit=Math.min(3200,520+Math.ceil(this.best.d*80))
  }
  found(end,exact){
    const steps=[]
    if(exact)steps.push(this.dest)
    for(let e=end;e.prev;e=e.prev){
      const n=e.node
      steps.push({p:n.p,y:n.y,door:e.prev.node.other===n?n.door:undefined})
    }
    return {steps:steps.reverse(),partial:!exact}
  }
  advance(g,budget){
    const {dest,field,crowd}=this
    while(this.front.items.length&&this.visits<this.limit){
      if(--budget<0)return
      const e=this.front.pop(),n=e.node
      if(this.costs.get(n)<e.cost)continue
      this.visits++
      if(e.d<1.84&&Math.abs(n.y-dest.y)<.42&&avoids(crowd,n,dest.p)&&
        (e.d<1||field.space.cast(n.p,n.y+.36,dest.p,dest.y+.36,.33)>.999)&&clearLeg(field.space,n,dest))
        return this.found(e,true)
      if(e.d<this.best.d-.005)this.best=e
      // The requested floor point may be under a player or a table.
      // Prefer a clear approach next to it over circling the same object.
      if(this.best.d<.95&&this.visits>50+this.best.cost*5&&
        field.space.cast(this.best.node.p,this.best.node.y+1.14,dest.p,dest.y+1.14,.1)>.99)break
      for(const b of field.neighbours(n)){
        const gate=n.other===b
        const cost=e.cost+dist(n.p,b.p)+(gate?.25:0)
        if(this.costs.get(b)<=cost+1e-6||!avoids(crowd,n,b.p))continue
        if(gate&&!g.space.open.has(b.door.id)&&(!dest.open||!canOpen(g,b.door)))continue
        const d=dist(b.p,dest.p)
        this.costs.set(b,cost)
        this.front.put({node:b,prev:e,d,cost},cost+1.56*d)
      }
    }
    return this.found(this.best,false)
  }
}
