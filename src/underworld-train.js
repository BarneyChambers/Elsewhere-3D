import {add,at,basis,hash,normal,rect,roll,scale,unit} from './geo.js'
import {T} from './mesh.js'

const steel=0x586365,coal=0x232627,ivory=0xded9bb
const track=7.7,half=7.91
const paired=8.2

// Stock belongs to a platform, never to the tile that happened to load first.
// A displaced front carriage pivots at its coupler, keeping the gangway open.
export function stockAt(s,level){
  const {line,u,y}=level,q=basis(s.centre,u)
  const seed=hash(s.id+'/stock/'+line.id)
  if(!['evacuation','checkpoint','derailment','fire'].includes(s.history)&&
    s.platforms.length===1&&level.open.every(Boolean)&&roll(seed)>.62)return
  const side=roll(seed,1)<.5?1:-1
  const short=line.type==='tram'||s.capacity<800
  const cargo=['checkpoint','disused'].includes(s.history)
  const scorched=s.history==='fire',vintage=line.year<1950
  const band=scorched?0x614338:cargo?0xe1b84b:parseInt(line.colour.slice(1),16)
  const body=scorched?0x45423e:cargo?0x586455:vintage?ivory:0xc0c9c7
  const cars=(short?[0]:[-1,1]).map(end=>{
    const damaged=end>=0&&s.history==='derailment'
    const axis=damaged?unit(add(u,normal(u),.105*side)):u
    const p=add(q(0,side*track),axis,end*paired)
    return {p,u:axis,q:basis(p,axis),end}
  })
  return {side,cars,band,body,scorched,cargo,vintage,y:y+.3}
}

function passengerBay(kit,stock,car,a,b,z){
  const {m,n,tile}=kit,{u,q}=car
  const {y,band,body,cargo,scorched,vintage}=stock
  const x=(a+b)/2,w=b-a,p=q(x,z*1.36)
  const finish=scorched?T.rust:vintage?T.enamel:T.metal
  const sill=(h,height,c,material)=>m.box(p,y+h,w,height,.093,c,material,u,true)
  sill(0,.85,body,finish)
  sill(.76,.16,band,T.enamel)
  sill(1.88,.55,body,finish)
  const cells=Math.ceil(w/(vintage?1.18:1.61)),pitch=w/cells
  for(let j=0;j<cells;j++){
    const d=a+(j+.5)*pitch
    const pane=q(d,z*1.36)
    m.box(pane,y+.92,pitch-.12,.96,.042,scorched?0x3d322b:0x617b80,
      cargo?T.louver:scorched?T.broken:T.frosted,u)
    m.box(q(d-pitch*.5,z*1.36),y+.91,.13,.98,.091,body,finish,u)
    n.box(q(d,z*1.36),y+1.69,pitch-.08,.05,.079,steel,T.metal,u)
  }
  tile.solid(q(a,z*1.36),q(b,z*1.36),y,2.4,null,.057)
  const bench=q(x,z*1.106)
  if(cargo){
    m.box(bench,y,w-.43,.73,.42,0x846c47,T.boards,u)
    for(let j=0;j<cells;j++)n.box(q(a+(j+.5)*pitch,z*1.1),y+.72,pitch-.47,.44,.39,body,T.metal,u)
  }else{
    m.box(bench,y+.22,w-.08,.24,.47,band,vintage?T.wood:T.cloth,u)
    m.box(q(x,z*1.24),y+.42,w-.08,.45,.12,band,T.cloth,u)
    for(let j=0;j<cells;j++){
      const d=a+(j+.5)*pitch
      n.box(q(d,z*1.08),y+.44,pitch-.08,.08,.45,scale(band,.8+.09*(j%3)),T.cloth,u)
    }
    if(car.end<0&&a<0&&z===1)n.box(bench,y+.5,.58,.36,.34,0x875e40,T.cloth,u)
  }
  tile.obstacle(bench,u,w-.12,.47,y,cargo?1.12:.53)
  for(const d of [a+.14,b-.14])n.pole(q(d,z*.846),y,2.4,.042,steel,T.metal)
}

function carriage(kit,level,stock,car){
  const {m,n,tile,light,sign,spot}=kit
  const {p,u,q,end}=car,v=normal(u)
  const {side,band,body,cargo,scorched,vintage,y}=stock
  const roof=scorched?0x34312f:vintage?0x5c635e:0x84989d
  m.box(p,y-.14,half*2,.14,2.83,steel,T.treadPlate,u,true)
  m.box(p,y+2.4,half*2,.2,2.84,roof,T.metal,u,true)
  if(vintage)m.box(p,y+2.59,half*2,.18,2.13,roof,T.seam,u,true)
  else for(const x of [-4.98,4.98])m.box(q(x,0),y+2.6,2.63,.31,1.43,steel,T.louver,u)
  for(const z of [-1,1]){
    for(const [a,b] of [[-half,-5],[-3,3],[5,half]])passengerBay(kit,stock,car,a,b,z)
    for(const x of [-4,4]){
      // Stalled leaf mechanisms preserve the full street-side opening.
      const door=q(x,1.36*z)
      m.box(door,y+2.05,2,.37,.11,band,T.enamel,u,true)
      if(z===side){
        m.box(door,y,2,2.05,.11,body,T.door,u)
        tile.solid(q(x-1,z*1.36),q(x+1,z*1.36),y,2.4)
      }else{
        m.flat(door,u,y+.012,1.95,.22,0xeac247,T.mark)
        for(const k of [-1,1])m.box(q(x+k*.97,z*1.36),y,.093,2.11,.16,band,T.enamel,u)
      }
    }
    n.beam(at(q(-7.78,z*.69),y+2.19),at(q(7.78,z*.69),y+2.19),.034,steel,T.metal)
    if(!cargo)for(let j=-6;j<=6;j+=2){
      n.pole(q(j,z*.69),y+1.87,.32,.018,band,T.cloth)
      n.box(q(j,z*.69),y+1.83,.184,.05,.046,body,T.metal,u)
    }
    for(const x of [-5.91,5.91])n.box(q(x,1.19*z),y-.21,1.73,.24,.23,coal,T.metal,u)
  }
  for(const dir of [-1,1]){
    const x=half*dir
    if(end===-dir){
      for(const z of [-1,1])kit.barrier(q(x,z*.68),q(x,z*1.38),y,2.38,coal,T.rust)
    }else{
      kit.barrier(q(x,-1.39),q(x,1.39),y,2.44,body,T.enamel)
      m.box(q(x+.092*dir,0),y+1.05,.09,.84,2.26,coal,T.screen,u)
      for(const z of [-1,1])n.box(q(x+.102*dir,z*.89),y+.53,.11,.19,.43,scorched?coal:0xe89b54,T.signal,u)
      const destination=level.next[dir<0?0:1]||kit.s.name
      sign(q(x+.09*dir,0),v,y+1.98,2.42,.34,cargo?'WORKS':destination,-dir,coal)
    }
  }
  for(const d of [-5.8,-1.9,1.9,5.8])spot(q(d,0),y,'train')
  if(!scorched)for(const x of [-4.7,4.7])light(q(x,0),u,y+2.27,2.54,x>0)
  sign(q(0,-side*1.462),u,y+2.014,4.25,.36,level.line.ref+'   '+level.line.name,-side,band)
}

export function rollingStock(kit,level,cuts){
  const stock=stockAt(kit.s,level)
  if(!stock)return
  const {y,cars,side}=stock
  const deck=p=>{
    cuts.push(p)
    kit.surface(p,y,2.39)
  }
  for(const car of cars){
    deck(rect(car.p,car.u,half*2+.02,2.83))
    for(const x of [-4,4]){
      const p=car.q(x,-side*1.5)
      deck(rect(p,car.u,1.97,.34))
      if(kit.owner)kit.m.box(p,y-.045,1.97,.044,.34,steel,T.treadPlate,car.u)
    }
    if(kit.owner)carriage(kit,level,stock,car)
  }
  if(cars.length>1){
    const q=basis(kit.s.centre,level.u),p=q(0,side*track)
    deck(rect(p,level.u,.96,1.39))
    if(!kit.owner)return
    kit.m.box(p,y-.13,.96,.13,1.42,coal,T.treadPlate,level.u,true)
    kit.m.box(p,y+2.34,.96,.09,1.42,coal,T.treadPlate,level.u,true)
    for(const z of [-1,1]){
      const off=side*track+z*.688
      kit.barrier(q(-.44,off),q(.44,off),y,2.39,coal,T.louver)
    }
  }
}
