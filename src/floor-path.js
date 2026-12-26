import {add,dist2,dot,sub,inShape,clamp,segDist2} from './geo.js'
import {local,stairHeight,storey} from './stairs.js'
import {onFlight,route as stairRoute} from './stair-frame.js'
import {routePastPanels} from './pocket-doors.js'

// One small, lazy cost field per occupied storey. This is separate from the
// town-scale flood so objects on other floors can't stamp the street grid.
const inf=65535
class Field{
  constructor(g,room){
    this.version=g.navVersion
    this.room=room
    const [a,b,c,d]=room.box
    // Resolve the clear width between the pull and the far jamb even
    // for oblique walls. Retain the same memory cap on large halls.
    const step=this.step=room.pockets&&(c-a)*(d-b)<4100?.312:.435
    this.x=a-step;this.z=b-step
    const w=this.width=Math.ceil((c-a)/step)+3,h=this.height=Math.ceil((d-b)/step)+3
    if(w*h>46000)return
    this.cost=new Uint16Array(w*h)
    this.wall=new Uint8Array(w*h).fill(1)
    this.queue=new Uint16Array(w*h)
    this.neighbors=[-1,1,-w,w]
    const route=room.pockets?routePastPanels:null
    for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
      const p=this.point(i+j*w)
      if(inShape(p,room)&&!onFlight(room.stairs,p,room.y,.09)&&!g.space.solidVolume(p,room.y,.319,1.56,route))this.wall[i+j*w]=0
    }
    g.space.floorWalls(this,room.y,.319,1.56,route)
  }
  point(i){return [this.x+i%this.width*this.step,this.z+Math.floor(i/this.width)*this.step]}
  cell(p){
    return Math.round((p[0]-this.x)/this.step)+Math.round((p[1]-this.z)/this.step)*this.width
  }
  flood(target){
    const {wall,cost,queue,width}=this
    const seed=this.cell(target)
    if(this.target===seed)return
    this.target=seed
    cost.fill(inf)
    let closest=-1,min=Infinity
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      const k=seed+i+j*width
      if(wall[k]!==0)continue
      const d=dist2(this.point(k),target)
      if(d<min){closest=k;min=d}
    }
    if(closest<0)return
    cost[closest]=0;queue[0]=closest
    let end=1
    for(let i=0;i<end;i++){
      const k=queue[i]
      for(const offset of this.neighbors){
        const p=k+offset
        if(!wall[p]&&cost[p]===inf){
          cost[p]=cost[k]+1
          queue[end++]=p
        }
      }
    }
  }
  steer(p,dest,clear){
    if(!this.cost)return null
    this.flood(dest)
    const k=this.cell(p)
    let best=inf,q=null
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      const n=k+i+j*this.width
      if(this.wall[n]!==0||this.cost[n]>=best)continue
      const t=this.point(n),score=this.cost[n]+Math.sqrt(dist2(p,t))*.82
      if(score<best&&dist2(p,t)>.0012&&clear(t)){best=score;q=t}
    }
    return q
  }
}
const fields=new WeakMap(),paths=new WeakMap()
// Only pursuers need waypoints. Players steer both flights themselves.
function lanes(s,side=-1){
  let set=paths.get(s)
  if(!set){set=[];paths.set(s,set)}
  return set[side+1]??=[stairRoute(s,-1,side),stairRoute(s,1,side)]
}
function nearerBranch(s,p){
  return s.kind==='fork'&&local(s,p)[1]>0?1:-1
}
export function streetGoal(g){
  const s=g.room?.stairs
  return s&&g.y>s.y+.326?lanes(s)[1][0]:g.p
}
export function visitBuilding(g,z,here){
  let base
  if(here&&inShape(z.p,here))base=here
  else if(z.floorY!==undefined)base=g.space.room(z.p)
  if(z.resident&&base?.id!==z.resident.id)delete z.resident
  if(!base?.stairs){
    if(z.resident||base?.pockets){z.floorY=base.y;return base}
    if(z.floorY!==undefined){delete z.floorY;delete z.flight}
    return null
  }
  const s=base.stairs
  z.floorY=stairHeight(s,z.p,z.floorY??s.y)
  return base
}
function followFlight(s,z,delta){
  if(!z.flight||z.flight.sign*delta<-.316){
    const [x,lane]=local(s,z.p),sign=Math.sign(delta)||Math.sign(lane)||1
    const side=nearerBranch(s,z.p)
    let i=0
    if(s.kind==='dogleg'||s.kind==='well'||!s.kind){
      if(x>-.404)i=lane*sign>=0?2:7
      if(x>s.run+.19)i=lane*sign>=0?3:6
    }else{
      // Rejoining mid-flight after a save or a reversal needs the
      // nearest segment. A spiral can have twenty waypoints.
      const path=lanes(s,side)[sign===1?1:0]
      let best=Infinity
      for(let j=1;j<path.length;j++){
        const d=segDist2(z.p,path[j-1],path[j])
        if(d<best){best=d;i=j}
      }
    }
    z.flight={id:s.id,sign,i,side}
  }
  const a=z.flight,points=lanes(s,a.side)[a.sign===1?1:0]
  // Two or more abreast on a straight run can pass the first marker
  // well outside its radius. Once on the treads, continue up or down.
  if(s.kind==='straight'&&a.i<2){
    const [x,w]=local(s,z.p)
    if(Math.abs(w)<=s.half-.32&&(a.sign===1?x>-.05:x<s.run+.05))a.i=2
  }
  // A neighbour can push someone past their next corner. Re-project onto
  // the local lane so a missed waypoint cannot turn the whole queue around.
  for(let j=a.i;j<Math.min(points.length-1,a.i+3);j++){
    if(segDist2(z.p,points[j],points[j+1])<.338**2)a.i=j+1
  }
  while(a.i<points.length&&dist2(z.p,points[a.i])<.287**2)a.i++
  if(a.i>=points.length){delete z.flight;return null}
  return points[a.i]
}
export function floorDestination(g,z,base,here,aim,aimY=g.y){
  const s=base.stairs
  // The outdoor flood cannot start inside a closed building. When a
  // noise draws a resident out, approach the threshold from the room,
  // then cross it or push against the leaf until the latch gives way.
  if(z.resident&&(!s||!z.flight&&z.floorY<=base.y+.1&&!onFlight(s,z.p,z.floorY))&&!inShape(aim,base)){
    const out=z.resident.out
    if(dist2(z.p,base.door)<.95**2)return add(base.door,out,.85)
    return steerInside(g,z,base,add(base.door,out,-.74))
  }
  if(!s)return steerInside(g,z,base,aim)
  const inside=onFlight(s,z.p,z.floorY)
  const desired=(aim===g.p?base===here:inShape(aim,base))?aimY:s.y
  const delta=desired-z.floorY
  // A neighbour can push someone around the far guard of a straight
  // run before the last marker. Use the floor path around the rail.
  // Turning flights still need their return lane to clear the well.
  if(s.kind==='straight'&&!inside&&z.flight&&Math.abs(delta)<.1)delete z.flight
  if(inside||z.flight){
    const q=followFlight(s,z,delta)
    if(q)return q
  }
  const level=storey(s,z.floorY)
  let target=aim
  if(Math.abs(delta)>.39){
    const sign=Math.sign(delta)
    if(level+sign!==clamp(level+sign,0,s.levels-1))return null
    target=lanes(s,nearerBranch(s,z.p))[sign===1?1:0][0]
    // Let pursuers approaching from either side queue on that side.
    // Leave room for the rail, the capsule and a turn onto the tread.
    if(s.kind==='straight'&&s.half>.68&&dist2(z.p,target)<3.7**2){
      const lane=local(s,z.p)[1],limit=s.half-.68
      target=add(target,s.v,clamp(lane,-limit,limit))
    }
    // Three shoulders can balance just outside the central waypoint.
    // On a broad straight flight the first riser accepts them abreast.
    const entry=s.kind==='straight'?clamp(s.half-.4,.343,.58):.343
    if(dist2(z.p,target)<entry**2)return followFlight(s,z,delta)
  }else if(!level&&here!==base)return null
  const room=g.space.level(base,level)
  return steerInside(g,z,room,target)
}
function steerInside(g,z,room,target){
  // Query the same walkable aperture at every instant of the slide.
  // Stay just inside the movement radius when starting against a jamb.
  const route=room.pockets?routePastPanels:null
  // Match the street capsule at railings. A wider cast can start inside
  // a guard after a legal slide and reject even a path away from it.
  const clear=q=>g.space.cast(z.p,z.floorY+.82,q,z.floorY+.82,route?.286:.291,route)>.995
  let next=target
  if(!clear(target)){
    let field=fields.get(room)
    if(!field||field.version!==g.navVersion)fields.set(room,field=new Field(g,room))
    next=field.steer(z.p,target,clear)
  }
  // A diagonal cost gradient can alternate between two cells on the
  // far side. Approach the middle of the clear span squarely so the
  // usual contact timer counts sustained pressure on a closed door.
  if(next&&room.pockets)for(const f of room.pockets){
    if(dist2(z.p,f.p)>.88**2||g.space.open.has(f.id))continue
    const side=dot(sub(z.p,f.p),f.out)
    if(side*dot(sub(next,f.p),f.out)>=0)continue
    const middle=add(f.p,f.u,(f.w-f.travel)/2)
    if(clear(middle))return middle
  }
  return next
}
