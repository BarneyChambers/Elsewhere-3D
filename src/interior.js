import {arrangeHall,hallPiece,hallSizes} from './halls.js'
import {poster} from './frontage.js'
import {Batch,T} from './mesh.js'
import {onStair,stairMesh,reserved,inWell} from './stairs.js'
import {furniture} from './furnishings.js'
import {add,sub,normal,dot,unit,dist,dist2,centroid,rect,area,inShape,basis,scale,at,random,hash,clamp,TAU} from './geo.js'

// Rooms are planned once in the generation worker. Only lightweight footprints,
// interactions and wall openings cross the worker boundary. Expensive fittings
// are built on approach, in a single batch per room.
const sizes={
  ...hallSizes,
  shelf:[1.62,.47,1.92],
  kitchen:[2.85,.73,1.04],table:[1.83,1.22,.8],
  bench:[2.46,.74,.91],fridge:[.81,.76,1.93],plant:[.48,.48,.72],
  desk:[1.92,.82,1.12],pallet:[1.41,1.21,1.16],
  rack:[2.08,.67,1.86],...Object.fromEntries(Object.entries(furniture).map(([key,[w,h,d]])=>[key,[w,d,h]]))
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
function layoutTheme(room,r){
  const shop=room.business
  if(shop==='hairdresser'||shop==='beauty')return ['barber','barber','cabinet','plant']
  if(['restaurant','cafe','pub','bar','fast_food'].includes(shop))return ['dining','dining','table','armchair']
  if(shop==='hospital'||shop==='doctors'||shop==='clinic')return ['bed','bed','cabinet','files']
  if(shop==='school'||room.type==='library')return ['bookcase','table','bookcase','desk']
  if(room.type==='clothes')return ['clothing','clothing','clothing','cabinet','armchair']
  if(room.type==='medical'||room.type==='food')return ['market','market','rack','market']
  if(room.type==='tools')return ['industrial','pallet','industrial','bench']
  if(room.store)return r.pick([
    ['market','market','pallet','industrial','rack'],
    ['desk','files','desk','armchair','bookcase'],
    ['industrial','pallet','industrial','rack','bench']
  ])
  return ['dining','armchair','bookcase','cabinet','plant','sofa']
}
const tones=[0xe7d9c7,0xddd5cc,0xb6bdc1,0xc3c59e,0xf1debb,0xe1e6e8]
export function planRoom(tile,f,room,e){
  const id=f.id,seed=hash(id+'/layout',tile.seed),r=random(seed),floor=room.y
  const ps=f.p,flip=area(ps)>0?1:-1
  const pieces=room.fittings=[],walls=room.walls=[],door=e.p
  const style=random(hash('furniture',seed)),theme=layoutTheme(room,style)
  room.bays=[];room.lamps=[]
  room.salt=seed
  const center=centroid(ps)
  room.center=inShape(center,f)?center:add(door,e.out,-1.52)
  if(room.stairs&&reserved(room.stairs,room.center,e.u,.57,.57)){
    const s=room.stairs
    room.center=onStair(s,-1.14,0)
  }
  for(let k=0;k<ps.length;k++){
    const a=ps[k],b=ps[(k+1)%ps.length],u=unit(sub(b,a))
    walls.push({a,u,inward:normal(u).map(n=>n*flip),len:dist(a,b),holes:[]})
  }
  const threshold=room.hall?1.41:e.w>5.2?1.06:.84
  const shapeOK=(p,u,w,d)=>inShape(p,f)&&!reserved(room.stairs,p,u,w,d)&&rect(p,u,w,d).every(q=>inShape(q,f))
  const place=(type,p,u)=>{
    const [w,d,h]=sizes[type]
    if(!shapeOK(p,u,w+.13,d+.14))return false
    const v=normal(u),local=q=>[Math.abs(dot(u,sub(q,p))),Math.abs(dot(v,sub(q,p)))]
    // Leave the threshold, the first three metres and a central aisle clear.
    for(const q of [door,add(door,e.out,-1.25),add(door,e.out,-2.48),room.center]){
      const [x,z]=local(q)
      if(x<w*.5+threshold&&z<d*.5+threshold+.09)return false
    }
    for(const other of pieces){
      const [x,z]=local(other.p),r=other.w*.5,s=other.d*.5
      const a=Math.abs(dot(other.u,u)),b=Math.abs(dot(other.u,v))
      if(x<r*a+s*b+w*.5+.24&&z<r*b+s*a+d*.5+.24)return false
    }
    const piece={type,p,u,w,d,h}
    if(furniture[type]){
      piece.model=type==='couch'&&style()<.52?'sofa':type
      piece.theta=-Math.atan2(u[1],u[0])
      piece.tone=type==='market'?0xb5ae9e:style.pick(tones)
    }
    pieces.push(piece)
    tile.obstacle(p,u,w,d,floor,h,type==='shelf'?id+'/shelf':id+'/interior/'+(pieces.length-1))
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
  if(room.hall)arrangeHall(room,e,place,shapeOK,along,style)
  else{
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
    // Add free-standing bays only after the legacy layout. Existing loot
    // identifiers stay tied to the original furniture in returning games.
    const space=Math.abs(area(ps))
    if(space>=85){
      const u=e.u,v=e.out.map(a=>-a)
      const depth=Math.max(...ps.map(q=>dot(sub(q,door),v)))
      const breadth=Math.max(...ps.map(q=>Math.abs(dot(sub(q,door),u))))
      const pt=(x,z)=>add(add(door,u,x),v,z)
      const cols=clamp(Math.floor((breadth-1.27)/3.26),1,7)
      const rows=clamp(Math.floor((depth-2.12)/3.85),1,12)
      const count=clamp(Math.round(space/(room.store?14:24)),2,40)
      const limit=pieces.length+count
      const cash=theme.includes('market')||theme.includes('clothing')
      // Keep a broad route along the entrance axis with cross aisles.
      for(let j=0;j<rows&&pieces.length<limit;j++){
        const z=(j+.85)*(depth-.83)/(rows+.37)
        for(let i=1;i<=cols&&pieces.length<limit;i++)for(const side of [-1,1]){
          const x=i*side*(room.store?3.19:3.66)
          const front=room.store&&j===0&&i===1
          const type=front?(side===1?(cash?'till':'counter'):'plant'):style.pick(theme)
          const axis=front?u.map(k=>k*-flip):v.map(k=>k*side*flip)
          const p=pt(x,z),[w,d]=sizes[type]
          if(!shapeOK(p,axis,w+1.52,d+1.76))continue
          const ok=place(type,p,axis)
          if(ok&&room.store&&type!=='plant')room.bays.push(p)
        }
      }
      if(room.store||space>178){
        // Overhead strips break up the ceiling and mark navigable aisles.
        for(let j=0;j<rows;j+=2){
          for(let i=-cols;i<=cols;i+=2){
            const p=pt(i*3.19,(j+1.24)*(depth-.83)/(rows+.37))
            if(dist2(p,room.center)>7&&shapeOK(p,u,3.45,1.14))room.lamps.push(p)
          }
        }
      }
    }
  }
  let i=0
  for(const piece of pieces){
    const {type,p,h}=piece,key=id+'/interior/'+i++
    if(piece===shelf)continue
    if(type==='pew'){
      tile.fixtures.push({id:key,p,y:floor+.503,floor,type:'seat',name:'Sit on pew',front:normal(piece.u),depth:piece.d,span:1.01,room:id})
    }else if(type==='bed'){
      tile.fixtures.push({id:key,p,y:floor+h,type:'bed',name:'Sleep 4 hours'})
    }else if(type==='couch'||type==='sofa'||type==='armchair'){
      const arm=type==='armchair'
      tile.fixtures.push({id:key,p,y:floor+(arm?.44:.546),floor,type:'seat',
        name:arm?'Sit in chair':'Sit on sofa',front:normal(piece.u),depth:piece.d,span:arm?0:.62,room:id})
    }else if(type==='kitchen'){
      tile.fixtures.push({id:key,p,y:floor+h,type:'water',name:'Fill a bottle at the sink'})
    }else if(['market','till','industrial','files','counter','clothing','bookcase'].includes(type)){
      const kind=({market:room.type==='medical'?'medical':'food',till:'parts',industrial:'tools',files:'library',counter:'parts',clothing:'clothes',bookcase:'library'})[type]
      const label=({market:'Shop shelf',till:'Till',industrial:'Stock rack',files:'Filing cabinet',counter:'Counter',clothing:'Clothing rail',bookcase:'Bookcase'})[type]
      tile.loot(key,p,floor+Math.min(h,1.29),kind,label,id)
    }else if(['cabinet','fridge','pallet','desk','rack','wardrobe','bench'].includes(type)){
      const kind=({wardrobe:'clothes',fridge:'food',desk:'library',pallet:'crate',bench:'tools'})[type]||room.type
      const name=({wardrobe:'Wardrobe',fridge:'Refrigerator',desk:'Desk drawers',pallet:'Cargo',bench:'Workbench',rack:'Shelves',cabinet:'Drawers'})[type]
      tile.loot(key,p,floor+Math.min(h,1.29),kind,name,id)
    }
  }
}

// Emit complete panels between sorted openings. UVs remain continuous from
// one side of a window or door to the next, including the band above it.
export function wallPanels(wall,emit,ceiling=2.92){
  let edge=0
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
  const ceiling=room.stairs?.ceiling||2.92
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
      if(t===ceiling)panel(ceiling-.12,ceiling,.11,trim,T.wood,2)
    },ceiling)
    for(const cut of wall.holes){
      const {x,w,h,b,door}=cut,L=x-w*.5,R=x+w*.5
      m.box(p(x,.057),y+b+h,w+.185,.099,.171,trim,T.wood,u,true)
      for(const x0 of [L,R])m.box(p(x0,.052),y+b,.088,h+.065,.167,trim,T.wood,u,true)
      if(door)continue
      m.box(p(x,.082),y+b-.078,w+.194,.085,.33,trim,T.wood,u,true)
      m.box(p(x,.046),y+b,.04,h,.061,trim,T.wood,u)
      m.box(p(x,.042),y+b+h*.61,w,.044,.061,trim,T.wood,u,true)
      if(!room.store&&!room.hall&&r()<.64){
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
      const theme=hash(room.id+'/'+a.join('/'))%9
      if(theme<4){
        m.box(point,y+.831,.92,1.335,.09,0x532d1d,T.wood,u)
        m.box(point,y+.863,.856,1.266,.103,0xd59250,T.metal,u)
        poster(m,p(len*.5,.22),u,y+.893,.804,theme,dot(inward,normal(u))>0?1:-1,0xead0b4)
      }else{
        m.box(point,y+1.08,1.12,.82,.09,0x584330,T.wood,u)
        m.panel(p(len*.5,.212),u,y+1.13,1.02,.72,0xe1cfaa,T.paper)
      }
    }
  }
}
function fitting(m,f,y,r,kind,store){
  const {u,w,d,h,type}=f,pt=basis(f.p,u),timber=r.pick(wood),iron=0x414444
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
  if(hallSizes[type]){hallPiece(m,f,y);return}
  if(type==='plant'){pot(0,0,0,1.13);return}
  if(f.model){
    if(type==='bookcase'||type==='industrial'){
      const metal=type==='industrial',step=metal?.446:.42
      for(let j=0;j<4;j++){
        const base=(metal?.135:.121)+j*step
        if(metal){
          for(const side of [-1,1])if(r()<.78){
            const x=side*r(.334,.624)
            const ht=r(.213,.361)
            box(x,.037,base,.551,ht,.501,r.pick([0x977753,0x8d795f,0x827361]),T.slab)
            box(x,.037,base,.075,ht+.005,.51,0x655340)
          }
        }else for(let x=-.39;x<.43;x+=.08)if(r()<.86){
          const h=r(.234,.34)
          box(x,.066,base,.077,h,.232,r.pick(jars),T.cloth)
          box(x,.183,base+.041,.07,.012,.01,0xc5af82,T.metal)
        }
      }
    }
    if(type==='till'||type==='counter'||type==='cabinet')m.flat(pt(.17,.019),u,y+h+.005,.23,.27,0xceb98e,T.paper)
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
  if(type==='fridge'){
    box(0,-.033,.065,w,h-.065,d-.052,0xb9bfb9,T.metal)
    for(const k of [0,1]){
      box(0,d/2-.011,k?1.39:.086,w-.015,k?.51:1.26,.073,0xb9bfb9,T.metal)
      box(-.331,d/2+.059,k?1.49:.99,.027,.29,.048,iron,T.metal)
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
// Upstairs interiors are deterministic, but only allocate objects and
// collision segments for visited buildings. Windows use the worker's cuts.
export function upperRoom(base,level){
  const s=base.stairs,y=s.y+level*s.rise
  const id=base.id+'/level/'+level
  const shop=base.store&&['medical','library','tools'].includes(base.type)
  const p=onStair(s,-.955,0),out=s.u
  const room={...base,runner:null,id,level,y,store:shop,name:base.name+' · Floor '+(level+1),door:p,
    type:shop?base.type:'home',business:shop?base.business:'apartment',satchel:null,
    fixtures:[],containers:[],solids:[]}
  const tile={seed:s.seed,fixtures:room.fixtures,
    obstacle(p,u,w,d,y,h,entity){
      const ps=rect(p,u,w,d)
      for(let i=0;i<4;i++)room.solids.push({a:ps[i],b:ps[(i+1)%4],y,h,r:.055,level,entity})
    },
    loot(id,p,y,kind,name,roomId){room.containers.push({id,p,y,kind,name,room:roomId})}
  }
  planRoom(tile,room,room,{p,out,u:s.v,wall:s.wall})
  room.walls.forEach((wall,i)=>{wall.holes=s.windows[level]?.[i]||[]})
  return room
}
export function roomBatch(room){
  const m=new Batch(room.center),r=random(room.salt)
  if(room.stairs)stairMesh(m,room)
  lining(m,room,r)
  const light=room.center,y=room.y
  const excess=(room.stairs?.ceiling||2.92)-2.92
  m.pole(light,y+2.52,.39+excess,.013,0x332d29,T.metal,6)
  m.pole(light,y+2.417,.172,.24,0x795b37,T.metal,14,.082)
  m.pole(light,y+2.412,.015,.223,0xffcf79,T.light,14)
  for(const [i,p] of room.lamps.entries()){
    const u=room.u,pt=basis(p,u)
    m.box(p,y+2.719,2.34,.081,.343,0x444542,T.metal,u,true)
    for(const side of [-1,1]){
      m.pole(pt(.94*side,0),y+2.789,.133+excess,.017,0x393939,T.metal)
      m.box(pt(0,side*.077),y+2.678,2.18,.055,.079,i%3?0xffe7b4:0x959a92,i%3?T.light:T.metal,u,true)
    }
    m.beam(at(pt(-1.56,0),y+2.89),at(pt(1.56,0),y+2.89),.041,0x515453,T.metal)
  }
  if(room.runner){
    const {p,u,length}=room.runner
    m.flat(p,u,y+.012,1.653,length,0xae8b4e,T.cloth)
    m.flat(p,u,y+.014,1.57,length-.074,0x772b24,T.plaid,2,length*.7)
  }
  if(!room.store&&!room.hall&&!reserved(room.stairs,light,room.u,2.38,3.12)&&rect(light,room.u,2.38,3.12).every(p=>inShape(p,room))){
    m.flat(light,room.u,y+.012,2.34,3.08,0x574035,T.cloth)
    m.flat(light,room.u,y+.014,2.21,2.97,r.pick(cloth),T.plaid,3,4)
  }
  for(const f of room.fittings)fitting(m,f,y,r,room.type,room.store||room.hall==='gallery')
  if(room.satchel)m.box(room.satchel,y+.025,.38,.28,.26,0x716245,T.cloth,room.u)
  for(let j=0;j<11+room.bays.length*2;j++){
    const p=add(j<11?light:room.bays[(j-11)>>1],[r(-3.7,3.7),r(-2.71,2.71)])
    if(inShape(p,room)&&(!room.stairs||!inWell(room.stairs,p,.21)))m.flat(p,[Math.cos(j),Math.sin(j)],y+.019,r(.14,.34),r(.21,.43),0xc0ad86,T.paper)
  }
  return m.bake()
}

