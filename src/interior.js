import {Batch,T} from './mesh.js'
import {add,sub,normal,dot,unit,dist,dist2,centroid,rect,area,inShape,basis,scale,at,random,hash,clamp,TAU} from './geo.js'

// Rooms are planned once in the generation worker. Only lightweight footprints,
// interactions and wall openings cross the worker boundary. Expensive fittings
// are built on approach, in a single batch per room.
const sizes={
  shelf:[1.62,.47,1.92],cabinet:[1.24,.56,.98],bed:[2.22,1.23,.73],
  couch:[2.48,.95,.91],kitchen:[2.85,.73,1.04],table:[1.83,1.22,.8],
  bench:[2.46,.74,.91],fridge:[.81,.76,1.93],plant:[.48,.48,.72],
  wardrobe:[1.57,.72,2.12],desk:[1.92,.82,1.12],pallet:[1.41,1.21,1.16],
  lamp:[.39,.39,1.61],rack:[2.08,.67,1.86]
}
const weights={
  home:['bed','kitchen','couch','table','cabinet','fridge','wardrobe','desk','lamp','plant'],
  medical:['bed','desk','cabinet','bed','rack','desk','plant','lamp','shelf'],
  tools:['bench','pallet','shelf','pallet','desk','bench','rack'],
  parts:['bench','desk','rack','shelf','bench','pallet','lamp'],
  library:['shelf','desk','shelf','table','shelf','lamp','plant'],
  food:['fridge','kitchen','shelf','table','rack','table','plant','cabinet'],
  clothes:['wardrobe','rack','bench','shelf','cabinet','desk','plant'],
  shop:['bench','rack','shelf','rack','pallet','shelf','plant','desk']
}
const wood=[0x8a674c,0x876d56,0x754e3d,0x705747,0x664c36],cloth=[0x8e5744,0x6d7974,0x6f7655,0x596976,0x636d5f,0x9d865f]
const jars=[0x6d866c,0xbb935f,0x793d35,0xcac4af,0x516661,0x927347,0xa75938]
export function planRoom(tile,f,room,e){
  const id=f.id,seed=hash(id+'/layout',tile.seed),r=random(seed),floor=room.y
  const ps=f.p,flip=area(ps)>0?1:-1
  const pieces=room.fittings=[],walls=room.walls=[],door=e.p
  room.salt=seed
  const center=centroid(ps)
  room.center=inShape(center,f)?center:add(door,e.out,-1.52)
  for(let k=0;k<ps.length;k++){
    const a=ps[k],b=ps[(k+1)%ps.length],u=unit(sub(b,a))
    walls.push({a,u,inward:normal(u).map(n=>n*flip),len:dist(a,b),holes:[]})
  }
  const shapeOK=(p,u,w,d)=>inShape(p,f)&&rect(p,u,w,d).every(q=>inShape(q,f))
  const place=(type,p,u)=>{
    const [w,d,h]=sizes[type]
    if(!shapeOK(p,u,w+.13,d+.14))return false
    const v=normal(u),local=q=>[Math.abs(dot(u,sub(q,p))),Math.abs(dot(v,sub(q,p)))]
    // Leave the threshold, the first three metres and a central aisle clear.
    for(const q of [door,add(door,e.out,-1.25),add(door,e.out,-2.48),room.center]){
      const [x,z]=local(q)
      if(x<w*.5+.84&&z<d*.5+.93)return false
    }
    for(const other of pieces){
      const [x,z]=local(other.p),r=other.w*.5,s=other.d*.5
      const a=Math.abs(dot(other.u,u)),b=Math.abs(dot(other.u,v))
      if(x<r*a+s*b+w*.5+.24&&z<r*b+s*a+d*.5+.24)return false
    }
    const piece={type,p,u,w,d,h}
    pieces.push(piece)
    tile.obstacle(p,u,w,d,floor,h)
    return piece
  }
  const tag=room.type==='home'&&room.store?'shop':room.type
  const plan=weights[tag]||weights.shop
  const limit=clamp(Math.floor(Math.abs(area(ps))/12),3,20)
  function along(type,front=false){
    const [w,d]=sizes[type]
    const start=front?e.wall:r.int(0,walls.length-1)
    for(let j=0;j<walls.length;j++){
      const wall=walls[(start+j)%walls.length]
      if(wall.len<w+.58)continue
      const u=wall.u.map(x=>x*flip)
      const offset=add(wall.a,wall.inward,d/2+.19)
      const spots=front?[.16,.84,.5,.35,.65]:[r(.23,.77),.19,.81,.5,.34,.66]
      for(const a of spots){
        const p=add(offset,wall.u,clamp(a*wall.len,w*.5+.24,wall.len-w*.5-.24))
        const item=place(type,p,u)
        if(item)return item
      }
    }
  }
  // An entrance-side container is guaranteed to have interaction space.
  const shelf=along('shelf',true)
  const atDoor=add(door,e.out,-.57)
  const first=shelf?.p||(inShape(atDoor,f)?atDoor:room.center)
  tile.loot(id+'/shelf',first,floor+(shelf?1.37:.54),room.type,room.name,id)
  if(!shelf)room.satchel=first
  for(let i=0;i<plan.length&&pieces.length<limit;i++)along(plan[i])
  if(limit>6){
    const cx=room.center,unitX=e.u
    const type=room.store?'rack':'table'
    for(const sign of [-1,1]){
      const p=add(cx,unitX,sign*2.31)
      const u=normal(unitX).map(v=>v*sign)
      if(shapeOK(p,u,sizes[type][0]+1.7,sizes[type][1]+1.72))place(type,p,u)
    }
  }
  let i=0
  for(const piece of pieces){
    const {type,p,h}=piece,key=id+'/interior/'+i++
    if(piece===shelf)continue
    if(type==='bed'){
      tile.fixtures.push({id:key,p,y:floor+h,type:'bed',name:'Rest in bed'})
    }else if(type==='kitchen'){
      tile.fixtures.push({id:key,p,y:floor+h,type:'water',name:'Fill a bottle at the sink'})
    }else if(['cabinet','fridge','pallet','desk','rack','wardrobe','bench'].includes(type)){
      const kind=({wardrobe:'clothes',fridge:'food',desk:'library',pallet:'crate',bench:'tools'})[type]||room.type
      const name=({wardrobe:'Wardrobe',fridge:'Refrigerator',desk:'Desk drawers',pallet:'Cargo',bench:'Workbench',rack:'Shelves',cabinet:'Drawers'})[type]
      tile.loot(key,p,floor+Math.min(h,1.29),kind,name,id)
    }
  }
}

// Emit complete panels between sorted openings. UVs remain continuous from
// one side of a window or door to the next, including the band above it.
export function wallPanels(wall,emit){
  let edge=0
  const ceiling=2.92
  for(const cut of wall.holes){
    const l=cut.x-cut.w*.5,r=cut.x+cut.w*.5
    if(l-edge>.001)emit(edge,l,0,ceiling)
    if(cut.b>0)emit(l,r,0,cut.b)
    if(cut.b+cut.h<ceiling)emit(l,r,cut.b+cut.h,ceiling)
    edge=r
  }
  if(wall.len-edge>.001)emit(edge,wall.len,0,ceiling)
}
function lining(m,room,r){
  const y=room.y,paint=r.pick([0xc3b99f,0xa4b2a8,0xc5baab,0xc7b299,0xc5c1af,0xa6adaa,0x92a9a2])
  const trim=r.pick([0x634c3b,0x534838,0xcdc3aa,0x776353]),drape=r.pick(cloth)
  for(const wall of room.walls){
    const {a,u,len,inward}=wall
    const p=(x,z)=>add(add(a,u,x),inward,z)
    wallPanels(wall,(l,h,b,t)=>{
      const panel=(b,t,z,c,tex,repeat)=>m.wall(p(l,z),p(h,z),y+b,t-b,c,tex,(h-l)/repeat,(t-b)/2.92,l/repeat,b/2.92)
      panel(b,t,.087,paint,T.paperwall,2.4)
      if(b===0){
        panel(.01,.14,.102,trim,T.wood,2)
        if(t>.96&&room.store)panel(.88,.94,.101,0x456964,T.metal,1)
      }
      if(t===2.92)panel(2.8,2.92,.11,trim,T.wood,2)
    })
    for(const cut of wall.holes){
      const {x,w,h,b,door}=cut,L=x-w*.5,R=x+w*.5
      m.box(p(x,.057),y+b+h,w+.185,.099,.171,trim,T.wood,u,true)
      for(const x0 of [L,R])m.box(p(x0,.052),y+b,.088,h+.065,.167,trim,T.wood,u,true)
      if(door)continue
      m.box(p(x,.082),y+b-.078,w+.194,.085,.33,trim,T.wood,u,true)
      m.box(p(x,.046),y+b,.04,h,.061,trim,T.wood,u)
      m.box(p(x,.042),y+b+h*.61,w,.044,.061,trim,T.wood,u,true)
      if(!room.store&&r()<.64){
        m.beam(at(p(L-.18,.204),y+b+h+.14),at(p(R+.18,.204),y+b+h+.14),.021,0x534334,T.metal,6)
        for(const s of [-1,1]){
          const width=r(.13,.35)*w,lo=s>0?R-width+.09:L-.09
          const base=room.y+r(.18,.64)
          for(let j=0;j<9;j++)m.wall(p(lo+j*width/9,.235+j%2*.052),p(lo+(j+1)*width/9,.235+(j+1)%2*.052),base,b+h+.11+y-base,scale(drape,j%2?.77:1.28),T.cloth,.2,1.7)
        }
      }
    }
    if(len>1.7&&wall.holes.length===0){
      const point=p(len*.5,.162)
      m.box(point,y+1.08,1.12,.82,.09,0x584330,T.wood,u)
      m.panel(p(len*.5,.212),u,y+1.13,1.02,.72,0xe1cfaa,T.paper)
    }
  }
}
function fitting(m,f,y,r,kind,store){
  const {u,w,d,h,type}=f,pt=basis(f.p,u),timber=r.pick(wood),hue=r.pick(cloth),iron=0x414444
  const box=(x,z,a,b,c,e,color,tex=T.wood)=>m.box(pt(x,z),y+a,b,c,e,color,tex,u,true)
  const pot=(x,z,base,size)=>{
    const p=pt(x,z)
    m.pole(p,y+base,.31*size,.15*size,0x8b5341,T.slab,9,.19*size)
    for(let j=0;j<9;j++){
      const a=r()*TAU
      m.panel(p,[Math.cos(a),Math.sin(a)],y+base+.23*size,.57*size,r(.39,.83)*size,r.pick([0x5b6941,0x74804b,0x696538,0x43482b]),T.weeds)
    }
  }
  const legs=(top,color=timber)=>{for(const s of [-1,1])for(const t of [-1,1])box(s*(w*.5-.09),t*(d*.5-.09),0,.083,top,.083,color)}
  const can=(x,z,l)=>{
    const ht=r(.113,.195),p=pt(x,z)
    m.pole(p,y+l,ht,.061,r.pick(jars),T.metal,8)
    m.pole(p,y+l+ht,.014,.064,0xaca282,T.metal,8)
    m.pole(p,y+l+ht*.23,ht*.51,.062,r.pick(jars),T.plaster,8)
  }
  // Furniture contact shadows are baked into the same small room batch.
  m.flat(f.p,u,y+.006,w+.48,d+.48,store?0x968d7d:0x806951,store?T.shopShadow:T.shadow)
  if(type==='plant'){pot(0,0,0,1.13);return}
  if(type==='lamp'){
    m.pole(f.p,y,.045,.172,iron,T.metal,10)
    m.pole(f.p,y,.18+h*.77,.024,iron,T.metal)
    m.pole(f.p,y+1.31,.31,.204,0xe7c58f,T.cloth,12,.137)
    return
  }
  if(type==='shelf'||type==='rack'){
    const steel=type==='rack',c=steel?iron:timber,t=steel?T.metal:T.wood
    if(!steel)box(0,-d*.46,.08,w,h-.09,.031,scale(c,.54))
    for(const s of [-1,1])box(s*(w*.5-.027),0,0,.054,h,d,c,t)
    for(let i=0;i<5;i++){
      const top=.14+i*.424
      box(0,0,top-.044,w,.044,d,c,t)
      for(let x=-w*.5+.145;x<w*.5-.14;x+=.191){
        if(r()<.38)continue
        const base=pt(x,r(-.03,.034))
        const books=kind==='library'||!steel&&i===2
        if(!books&&r()<.44)can(x,.03,top)
        else{
          const width=r(.083,.18),len=r(.127,.34)
          m.box(base,y+top,width,len,.189,r.pick(jars),books?T.cloth:T.slab,u)
          if(books||r()<.51)m.box(add(base,normal(u),.096),y+top+len*.61,width*.8,.037,.005,0xd3b57f,T.solid,u)
        }
      }
    }
    box(0,0,h-.056,w+.04,.059,d+.048,c,t)
    return
  }
  if(type==='pallet'){
    for(let k=0;k<7;k++)box(-.59+k*.193,0,.09,.167,.049,d,timber)
    for(const i of [-1,0,1])box(i*.56,0,0,.108,.095,d,timber)
    for(let i=0;i<2;i++)for(const s of [-1,1])for(const t of [-1,1]){
      if(i&&r()<.48)continue
      box(s*.312,t*.257,.14+i*.45,.593,.45,.48,0xb48a54,T.slab)
      box(s*.312,t*.257,.14+i*.45,.068,.451,.485,0x806444,T.solid)
    }
    return
  }
  if(type==='bed'){
    legs(.4);box(0,0,.17,w,.24,d,timber)
    box(-w*.47,0,.16,.09,.88,d+.04,timber)
    box(0,0,.41,w-.13,.18,d-.03,0xd3c9b2,T.cloth)
    box(-.76,0,.59,.44,.12,d-.29,0xcfc7ad,T.cloth)
    box(.314,0,.51,1.42,.152,d+.03,hue,T.plaid)
    box(-.31,0,.658,.24,.046,d+.053,0xbcae95,T.cloth)
    return
  }
  if(type==='couch'){
    legs(.29);box(0,0,.14,w,.24,d,hue,T.cloth)
    box(0,-d*.41,.31,w,.55,.19,hue,T.cloth)
    for(const side of [-1,1])box(side*1.148,0,.326,.19,.33,d,scale(hue,.88),T.cloth)
    for(let i=-1;i<=1;i++){
      box(.69*i,.074,.35,.678,.158,.72,scale(hue,1.17),T.cloth)
      box(.69*i,-.236,.5,.678,.371,.175,scale(hue,1.08),T.cloth)
    }
    box(.735,.01,.51,.39,.29,.19,r.pick(cloth),T.plaid);return
  }
  if(type==='table'||type==='desk'||type==='bench'){
    legs(.77,type==='bench'?iron:timber)
    box(0,0,.731,w,.074,d,timber)
    if(type==='desk'){
      box(-.53,0,.09,.63,.652,.71,timber)
      for(let j=0;j<3;j++)box(-.53,.356,.17+j*.2,.35,.04,.052,iron,T.metal)
      box(.27,-.135,.79,.158,.28,.136,iron,T.metal)
      box(.27,-.153,.94,.71,.418,.093,0x242828,T.solid)
      box(.27,-.101,.97,.651,.36,.018,0x313938,T.glass)
      box(.27,.196,.805,.49,.034,.147,iron,T.metal)
    }else{
      m.flat(pt(-.18,.073),u,y+.809,.292,.41,0xcfc1a3,T.paper)
      can(-.45,.116,.806);can(-.35,-.137,.806)
      if(type==='bench')box(.53,0,.81,.59,.23,.356,0x903725,T.metal)
      else pot(.38,.034,.806,.64)
    }
    return
  }
  if(type==='fridge'||type==='wardrobe'){
    const c=type==='fridge'?0xb9bfb9:timber,tex=type==='fridge'?T.metal:T.wood
    box(0,-.033,.065,w,h-.065,d-.052,c,tex)
    for(const k of [0,1]){
      if(type==='fridge'){
        box(0,d/2-.011,k?1.39:.086,w-.015,k?.51:1.26,.073,c,tex)
        box(-.331,d/2+.059,k?1.49:.99,.027,.29,.048,iron,T.metal)
      }else{
        box(k?.39:-.39,d/2-.011,.12,.764,h-.15,.075,scale(c,1.18),tex)
        box(k?.064:-.064,d/2+.037,.92,.04,.22,.051,iron,T.metal)
      }
    }
    return
  }
  const count=type==='kitchen'?4:2
  box(0,0,.054,w-.07,.861,d-.079,timber)
  box(0,0,.915,w,.067,d,0xb0a693,T.slab)
  for(let j=0;j<count;j++){
    const x=w*((j+.5)/count-.5)
    box(x,d*.472,.149,w/count-.023,.732,.052,scale(timber,1.32))
    box(x,d*.544,.741,.187,.034,.056,iron,T.metal)
  }
  if(type==='kitchen'){
    box(.48,0,.975,.68,.026,.49,iron,T.metal)
    box(.48,0,.995,.59,.01,.395,0x313a3a,T.glass)
    m.pole(pt(.48,-.26),y+.981,.36,.029,0x828682,T.metal)
    box(.48,-.176,1.3,.053,.055,.186,0x969994,T.metal)
    can(-.5,.051,.982);can(-.71,.118,.982);can(-.81,-.062,.982)
  }else pot(.273,0,.982,.62)
}
export function roomBatch(room){
  const m=new Batch(room.center),r=random(room.salt)
  lining(m,room,r)
  const light=room.center,y=room.y
  m.pole(light,y+2.52,.39,.013,0x332d29,T.metal,6)
  m.pole(light,y+2.417,.172,.24,0x795b37,T.metal,14,.082)
  m.pole(light,y+2.412,.015,.223,0xffcf79,T.light,14)
  if(rect(light,room.u,2.38,3.12).every(p=>inShape(p,room))){
    m.flat(light,room.u,y+.012,2.34,3.08,0x574035,T.cloth)
    m.flat(light,room.u,y+.014,2.21,2.97,r.pick(cloth),T.plaid,3,4)
  }
  for(const f of room.fittings)fitting(m,f,y,r,room.type,room.store)
  if(room.satchel)m.box(room.satchel,y+.025,.38,.28,.26,0x716245,T.cloth,room.u)
  for(let j=0;j<11;j++){
    const p=add(light,[r(-3.7,3.7),r(-2.71,2.71)])
    if(inShape(p,room))m.flat(p,[Math.cos(j),Math.sin(j)],y+.019,r(.14,.34),r(.21,.43),0xc0ad86,T.paper)
  }
  return m.bake()
}

