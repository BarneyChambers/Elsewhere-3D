import {T,Batch} from './mesh.js'
import {add,at,hash,scale} from './geo.js'
import {garageDrop,shutterHeight} from './garage-space.js'
import {courtyardHome,courtyardShutter,shutterFrieze} from './arabian-gates.js'

// One shared mesh per finish. The roller winds into its housing, keeping
// the lower rail parallel to the ground and the whole driveway unobstructed.
export const shutterWidth=3.7
const doors=[0x7d8375,0x537267,0xa48e70,0xa3a8a3,0x7f898e,0x516675,0x774531,0x35403e,0xdbc9a9]
export function shutter(index){
  if(index>=doors.length)return courtyardShutter(index-doors.length,shutterWidth,shutterHeight)
  const m=new Batch(),u=[1,0],w=shutterWidth,h=shutterHeight
  const premium=index>=6,worn=index<3,style=index%3
  const c=doors[index]
  m.box([w*.5,0],-.078,w,h+.078,.091,0x302e2a,T.metal,u,true)
  for(const sign of [-1,1]){
    const z=sign*.048,front=sign===1
    const mat=front&&premium?style===0?T.wood:T.enamel:T.shutter
    m.panel([w*.5,z],u,0,w,h,c,mat,1.5,.918,0,.051)
    const rows=worn?6+style*2:5
    for(let i=1;i<rows;i++){
      m.panel([w*.5,z*1.24],u,h*i/rows,w,.026,scale(c,.51),T.metal)
      m.panel([w*.5,z*1.24],u,h*i/rows+.026,w,.016,scale(c,1.25),T.metal)
    }
    const columns=4+style
    for(let i=0;i<columns&&!worn;i++){
      const x=w*(i+.5)/columns,pane=w/columns*.741
      m.panel([x,z*1.21],u,h-.376,pane,.234,0x383633,T.metal)
      m.panel([x,z*1.28],u,h-.349,pane-.054,.179,0x637172,T.frosted)
      if(!premium||!front)continue
      for(let j=0;j<4;j++){
        const b=h*j/rows
        m.panel([x,z*1.17],u,b+.102,pane,.311,scale(c,.437),T.solid)
        m.panel([x,z*1.259],u,b+.128,pane-.059,.265,scale(c,1.078),mat,.228,.103)
      }
    }
    m.panel([w*.5,z*1.23],u,-.038,w,.096,0x383630,T.metal)
    if(worn)m.panel([w*.5,z*1.31],u,.063,w,.42,0x5d4126,T.grime)
    m.box([w*.5,z*1.49],.625,.46,.044,.09,0x26292a,T.metal,u,true)
  }
  return m.bake()
}

// Both controls remain visible after the shutter opens. Inside the garage
// the second one faces across the bay, clear of the partition and switchback.
function control(n,p,u,out,y){
  const atDepth=d=>add(p,out,d)
  n.box(atDepth(.134),y+.947,.286,.481,.151,0x303539,T.metal,u)
  n.box(atDepth(.218),y+.973,.248,.435,.035,0xe59724,T.enamel,u)
  for(const s of [-1,1]){
    const h=y+1.193+s*.096,q=atDepth(.259)
    n.box(atDepth(.241),h-.088,.199,.174,.026,0x32393a,T.metal,u,true)
    for(const side of [-1,1])n.beam(at(add(q,u,side*.062),h-s*.026),at(q,h+s*.041),.015,0xffce73,T.light,4)
  }
  return atDepth(.17)
}

export function garageWalls(g,wall){
  const {door,u,out,width,d}=g
  const q=(a,b)=>add(add(door,u,a),out,-b)
  const side=Math.sign(g.offset)*(width*.5-.069)
  wall(q(0,d-.065),u,width)
  wall(q(side,d*.5),out,d)
  // A 1.38 m walk-through to the house. Its approach and both sides of
  // the parking aisle are held clear by the floor planner.
  wall(q(-side,.414),out,.828)
  wall(q(-side,(d+2.208)*.5),out,d-2.208)
  return side
}

function workshop(tile,room,g,color){
  const {door,u,out,width,d}=g
  const q=(a,b)=>add(add(door,u,a),out,-b)
  const y=room.y-garageDrop,m=tile.base,n=tile.near
  // The garage slab sits at ground height. Keep the steps and the existing
  // main entrance datum on the living side of the partition.
  m.flat(g.p,u,y,width,d,0x898278,T.concrete,1.8,2.8)
  const wall=(p,u0,length)=>{
    m.box(p,y-.065,length,3.066,.13,0xada699,T.limewash,u0)
    n.box(p,y+.665,length,.133,.151,color,T.enamel,u0,true)
    n.box(p,y,length,.153,.166,0x4b4945,T.slab,u0,true)
    tile.solid(add(p,u0,-length*.5),add(p,u0,length*.5),y,3.011,null,.072)
  }
  const side=garageWalls(g,wall)
  m.box(q(-side,1.518),y+2.284,1.38,.71,.131,0xada699,T.limewash,out)
  n.box(q(-side,1.518),y+2.221,1.566,.093,.171,color,T.wood,out,true)
  for(const z of [.831,2.207])n.box(q(-side,z),y,.097,2.237,.168,color,T.wood,out,true)
  const bench=q(0,d-.438)
  n.box(bench,y,2.29,.942,.559,color,T.metal,u)
  n.box(bench,y+.938,2.4,.108,.642,0x9d734a,T.wood,u)
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const h=y+.115+.194*i
      n.box(q(.558*side,d-.733),h,1.047,.172,.032,scale(color,.74),T.metal,u,true)
      n.box(q(.558*side,d-.764),h+.083,.361,.038,.043,0xb3aa94,T.metal,u,true)
    }
    n.box(q(.761*side,d-.24),y+1.066,.442,.274,.304,side<0?0x923726:0x365864,T.metal,u)
    n.flat(q(side*1.31,3.163),u,y+.008,.052,5.37,0xcab580,T.mark)
    n.box(q(.893*side,2.06),y+2.632,4.037,.064,.062,0x3c4142,T.metal,out,true)
  }
  const parts=hash(room.id+'/tools',tile.seed)
  for(let i=0;i<6;i++){
    const t=(i+parts)%3
    n.box(q(-.439+i*.176,d-.191),y+1.51,.133,.212+.106*t,.132,[0xa06239,0xa79f7f,0x67543c][t],T.metal,u,true)
  }
  n.box(q(0,d-.244),y+1.439,2.203,.073,.277,0x67503b,T.wood,u,true)
  n.box(q(0,4.89),y+2.799,2.014,.086,.21,0xffe3b8,T.light,u,true)
  tile.obstacle(bench,u,2.4,.65,y,1.046,room.id+'/workbench')
  tile.loot(room.id+'/workbench',q(0,d-.771),y+1.054,'tools','Garage workbench',room.id,{fitting:'bench',place:'workshop'})
}

export function openGarage(tile,room,g,style){
  const {door:p,w,u,out}=g
  const {y,tier}=room
  const h=shutterHeight,n=tile.near,m=tile.base
  const a=add(p,u,-.5*w),b=add(p,u,.5*w),id=room.id+'/garage'
  const side=-Math.sign(g.offset)
  const button=control(n,add(p,u,side*(.5*w+.268)),u,out,y)
  const post=add(add(p,u,side*(g.width*.5-.069)),out,-.478)
  const inner=control(n,post,out,u.map(v=>-v*side),y)
  const local=courtyardHome(room.district)
  const shutters=tile.shutters??=[],finish=(tier+1)*3+hash(id,tile.seed)%3+(local?doors.length:0)
  shutters.push({p,u,out,w,y,a,b,id,room:room.id,finish,roller:true,button,inner,kind:'home',name:'Garage'})
  tile.solid(a,b,y-.08,h+.08,id)
  tile.solid(a,b,y+h,room.top-y-h)
  const metal=tier>0?0x423e39:tier<0?0x443e37:0x5b6465
  for(const s of [-1,1]){
    const pos=add(p,u,s*(w*.5+.056))
    m.box(pos,y-.077,.122,h+.121,.289,metal,T.metal,u)
    n.box(add(pos,out,.159),y,.043,h,.052,style.trim,T.slab,u,true)
  }
  m.box(add(p,out,.072),y+h,w+.41,.219,.412,metal,T.metal,u)
  m.box(add(p,out,.096),y+h+.18,w+.593,.08,.513,style.trim,T.slab,u,true)
  n.box(add(p,out,.208),y+h-.038,1.208,.036,.106,0xfad389,T.light,u,true)
  if(local)shutterFrieze(tile,g,style,y+h)
  workshop(tile,room,g,metal)
}
