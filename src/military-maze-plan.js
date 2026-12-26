import {add,hash,middle,random,sub,unit} from './geo.js'
import {commandWings} from './military-wings.js'

// Egress is part of the generated plan. The same graph drives the walls,
// floor arrows and the map. The four low bits are N, E, S and W openings.
export const mazeAxes=[[0,-1],[1,0],[0,1],[-1,0]]
const step=5

export function mazePoint(maze,i){
  return add(maze.origin,[i%maze.cols,Math.floor(i/maze.cols)],maze.step)
}
export function mazeCell(maze,p){
  const {origin,step,cols,rows,cells}=maze
  const x=Math.round((p[0]-origin[0])/step),z=Math.round((p[1]-origin[1])/step)
  const i=x+z*cols
  return x>=0&&x<cols&&z>=0&&z<rows&&cells[i]?i:-1
}
function paths({cells,cols},source){
  const route=Array(cells.length).fill(-1),queue=[source],stride=[-cols,1,cols,-1]
  route[source]=source
  for(let k=0;k<queue.length;k++){
    const i=queue[k]
    for(let d=0;d<4;d++){
      const j=i+stride[d]
      if(!(cells[i]&(1<<d))||route[j]!==-1)continue
      route[j]=i
      queue.push(j)
    }
  }
  return route
}
export function mazeRoute(maze,from=maze.entry,to=maze.vault){
  if(!maze.cells[from]||!maze.cells[to])return []
  const route=paths(maze,to)
  if(route[from]===-1)return []
  const result=[from]
  while(from!==to)result.push(from=route[from])
  return result
}

// Walk exposed bay edges with the floor on the right. The topmost
// edge belongs to the outside ring. Subsequent rings enclose rock.
// Collapse straight runs so capsule and level queries see only corners.
export function reserveOutline({cols,rows,cells,step,origin}){
  const stride=cols+1,next=new Int32Array(stride*(rows+1)).fill(-1)
  for(let i=0;i<cells.length;i++)if(cells[i]){
    const x=i%cols,a=i+Math.floor(i/cols),b=a+stride
    if(!cells[i-cols])next[a]=a+1
    if(x===cols-1||!cells[i+1])next[a+1]=b+1
    if(!cells[i+cols])next[b+1]=b
    if(!x||!cells[i-1])next[b]=a
  }
  const rings=[]
  for(let start=0;start<next.length;start++)if(next[start]>=0){
    const ring=[]
    let i=start
    do{
      const j=next[i]
      if(j<0)throw Error('Open B-40 perimeter')
      if(j===start||next[j]-j!==j-i)
        ring.push(add(origin,[j%stride-.5,Math.floor(j/stride)-.5],step))
      next[i]=-1;i=j
    }while(i!==start)
    rings.push(ring)
  }
  return rings
}

const reserve=['clinic','generator','stores','vault']
const names={clinic:'Clinic',generator:'Generator',stores:'Quartermaster',vault:'Vault',
  quarters:'Barracks',mess:'Mess hall',office:'Intake',wash:'Washroom',workshop:'Workshop',security:'Guard room',
  briefing:'Briefing',control:'Operations',radio:'Signals',air:'Air handling',archives:'Records',ready:'Ready room',
  lobby:'Lift lobby',front:'Personnel',rear:'Logistics',gallery:'Concourse',link:'Link hall',cross:'Cross hall'}

// Lay out whole rooms first. The five-metre bays are a structural grid,
// not partitions. Continuous galleries serve separate public and secure
// wings. All support rooms have a door directly onto a circulation space.
export function mazePlan(seed,centre,p,y){
  const r=random(seed),transpose=r()<.5
  const {layout,blocks}=commandWings(r)
  const x0=Math.min(...blocks.map(b=>b.x)),x1=Math.max(...blocks.map(b=>b.x+b.w))-1
  const z1=Math.max(...blocks.map(b=>b.z+b.h))-1
  const cols=transpose?z1+1:x1-x0+1,rows=transpose?x1-x0+1:z1+1
  const flipX=p[0]>centre[0],flipZ=p[1]>centre[1]
  const bay=(a,b)=>{
    const x=transpose?b:a-x0,z=transpose?a-x0:b
    return (flipX?cols-1-x:x)+cols*(flipZ?rows-1-z:z)
  }
  const entry=bay(0,0),origin=add(p,[-(entry%cols),-Math.floor(entry/cols)],step)
  const cells=Array(cols*rows).fill(0),owner=[],stride=[-cols,1,cols,-1]
  const maze={seed,layout,origin,cols,rows,step,cells,p,y,entry,rooms:[],suites:[],halls:[],fittings:[]}
  const join=(i,d)=>{
    cells[i]|=1<<d
    cells[i+stride[d]]|=1<<(d^2)
  }
  for(const {kind,x,z,w,h,side,door} of blocks){
    const first=bay(x,z),last=bay(x+w-1,z+h-1)
    const room={kind,name:names[kind],p:middle(mazePoint(maze,first),mazePoint(maze,last)),
      w:(transpose?h:w)*step,h:(transpose?w:h)*step,cells:[]}
    for(let b=z;b<z+h;b++)for(let a=x;a<x+w;a++){
      const i=bay(a,b)
      room.cells.push(i);owner[i]=room
    }
    if(side===undefined){
      room.hall=true
      maze.halls.push(room)
      continue
    }
    const [dx,dz]=mazeAxes[side]
    const a=x+(dx===0?door:dx>0?w-1:0),b=z+(dz===0?door:dz>0?h-1:0)
    room.cell=bay(a,b)
    room.approach=bay(a+dx,b+dz)
    room.d=stride.indexOf(room.approach-room.cell)
    join(room.cell,room.d)
    if(reserve.includes(kind))maze.rooms.push(room)
    else maze.suites.push(room)
  }
  // A zero mask is unexcavated ground, including the core of a loop.
  // Join only real neighbours. Never wrap between the ends of two rows.
  for(let i=0;i<cells.length;i++)if(owner[i]){
    for(const d of [1,2]){
      if(d===1&&i%cols===cols-1)continue
      const other=owner[i+stride[d]]
      if(other&&(other===owner[i]||other.hall&&owner[i].hall))join(i,d)
    }
  }
  maze.rooms.sort((a,b)=>reserve.indexOf(a.kind)-reserve.indexOf(b.kind))
  maze.vault=maze.rooms.at(-1).cell
  // A removable louvre in an actual service room conceals the sixth
  // case. Keep its position out of the public room key and floor plan.
  const room=r.pick(maze.suites.filter(s=>['air','workshop','archives'].includes(s.kind)))
  const inward=maze.secretDir=room.d^2
  const v=mazeAxes[inward],u=[v[1],-v[0]]
  const w=v[0]?room.h:room.w,h=v[0]?room.w:room.h
  maze.secret=mazeCell(maze,add(add(room.p,u,(w-step)/2),v,(h-step)/2))
  maze.u=unit(sub(mazePoint(maze,bay(0,1)),p))
  maze.back=paths(maze,entry)
  return maze
}
export function mazeSeed(tile,f){
  return hash(f.id+'/B-40/'+tile.key+'/'+(tile.mazeNonce??0),tile.seed)
}
