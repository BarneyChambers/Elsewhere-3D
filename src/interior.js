import {roomFinish,roomTrim,floorShadow,ceilingLamp,floorTextiles} from './room-style.js'
import {paneKey} from './windows.js'
import {livingSpace,inBay} from './garage-space.js'
import {arrangeHall,hallPiece,hallSizes} from './halls.js'
import {interiorStyle,hangPictures,furnishingHeight} from './interior-art.js'
import {insideFloor,walkingGrid,openRoutes,needsApproach,servicePiece} from './floor-space.js'
import {planFor,arrangeWorkplace,clearApproach,planSizes,upstairsUse} from './floor-plans.js'
import {expandRooms,enclose,bathroomParts,drawFitting,bathFloor} from './interior-fixtures.js'
import {identity} from './local-stock.js'
import {household} from './outbreak.js'
import {dressFurniture,placeFind} from './interior-props.js'
import {shelves} from './interior-stock.js'
import {Batch,STRIDE,T} from './mesh.js'
import {weatherFacade} from './facade-age.js'
import {onStair,stairMesh,reserved} from './stairs.js'
import {furniture} from './furnishings.js'
import {floorBrief} from './interior-space.js'
import {domesticPlan} from './domestic-plan.js'
import {fittingFrame,streetFitting} from './fitting-tools.js'
import {bedchamber,radialCeiling} from './bedchamber.js'
import {lightingPlan,interiorLights} from './interior-services.js'
import {kitchen} from './kitchen.js'
import {sittingRoom} from './sitting-room.js'
import {workstation} from './workstations.js'
import {officePlan} from './office-plan.js'
import {partitions} from './partitions.js'
import {officeCeiling,studioCeiling} from './ceiling.js'
import {roomPalette,occupiedFinish} from './room-palette.js'
import {add,sub,normal,dot,unit,dist,centroid,rect,area,inShape,basis,scale,at,random,hash,clamp,TAU} from './geo.js'

// Rooms are planned once in the generation worker. Only lightweight footprints,
// interactions and wall openings cross the worker boundary. Expensive fittings
// are built on approach, in a single batch per room.
const sizes={
  ...hallSizes,...planSizes,
  shelf:[1.62,.47,1.92],
  kitchen:[2.85,.73,1.04],table:[1.83,1.22,.8],
  bench:[2.46,.74,.91],fridge:[.81,.76,1.93],plant:[.48,.48,.72],
  desk:[1.92,.82,1.12],pallet:[1.41,1.21,1.16],
  rack:[2.08,.67,1.86],...Object.fromEntries(Object.entries(furniture).map(([key,[w,h,d]])=>[key,[w,d,h]]))
}
const wood=[0x8a674c,0x876d56,0x754e3d,0x705747,0x664c36]

// Keep the main stash and the common home storage keys from existing saves.
// Extra pieces use named keys so a missing chair cannot renumber a fridge.
const previous={bed:1,cot:1,kitchen:2,kitchenette:2,sinkUnit:2,couch:3,table:4,cabinet:5,fridge:6,wardrobe:7,desk:8,lamp:9,plant:10}

export function roomWalls(f,windows=[]){
  const ps=f.p,flip=area(ps)>0?1:-1
  return ps.map((a,k)=>{
    const b=ps[(k+1)%ps.length],u=unit(sub(b,a))
    return {a,u,inward:normal(u).map(n=>n*flip),len:dist(a,b),holes:windows[k]||[]}
  })
}
const tones=[0xe7d9c7,0xddd5cc,0xb6bdc1,0xc3c59e,0xf1debb,0xe1e6e8]
// Use a low linen press under a window. Keep the plan, approach, loot
// key and horizontal footprint. Derive the obstacle and pickup from the
// actual top, leaving room for the projecting 78 mm sill.
function fitStorage(f,walls){
  for(const {a,u,inward,holes} of walls){
    if(Math.abs(dot(f.u,u))<.99)continue
    const d=sub(f.p,a),gap=dot(d,inward)-f.d*.5
    if(gap<0||gap>.47)continue
    const x=dot(d,u)
    for(const cut of holes){
      if(cut.door||cut.b<.72||cut.b>=f.h||Math.abs(x-cut.x)>(cut.w+f.w)*.5)continue
      f.model=null
      f.h=Math.min(.91,cut.b-.104)
      return
    }
  }
}

export function planRoom(tile,f,room,e,outline=roomWalls(f)){
  const id=f.id,seed=hash(id+'/layout',tile.seed),r=random(seed),floor=room.y
  const ps=f.p,flip=area(ps)>0?1:-1
  const pieces=room.fittings=[],walls=room.walls=outline,door=e.p
  const style=random(hash('furniture',seed))
  room.bays=[];room.lamps=[];room.stockKeys=[]
  room.salt=seed
  const placeType=identity(room)
  const center=centroid(ps)
  room.center=inShape(center,f)?center:add(door,e.out,-1.52)
  if(room.stairs&&reserved(room.stairs,room.center,e.u,.57,.57)){
    const s=room.stairs
    room.center=onStair(s,-1.14,0)
  }
  const bay=room.garage
  if(bay&&inBay(bay,room.center,e.u,.6,.6))room.center=add(door,e.out,-1.52)
  const areaM=Math.abs(area(ps))-(bay?bay.width*bay.d:0),plan=planFor(room,placeType,areaM)
  room.brief=floorBrief(room,f)
  room.zones=null
  room.office=null
  room.luminaires=null
  room.switch=null
  room.primary=null
  room.bath=null
  room.layout=plan.name;room.variant=plan.variant||0
  room.finish=roomFinish(room)
  const threshold=room.hall?1.41:areaM<70?.64:e.w>5.2?1.06:.84
  const shapeOK=(p,u,w,d)=>!reserved(room.stairs,p,u,w,d)&&!inBay(bay,p,u,w,d)&&insideFloor(f,p,u,w,d)
  const entry=room.level?door:add(door,e.out,-.87)
  const grid=room.hall?null:walkingGrid(livingSpace(room,bay),entry)
  const clear=[door,add(door,e.out,-1.25),add(door,e.out,-2.48)]
  if(f.wing)for(let i=.4;i<f.wing.depth;i+=.55)clear.push(add(door,e.out,-i))
  if(areaM>=70||room.hall)clear.push(room.center)
  if(bay)clear.push(add(add(bay.door,bay.out,-1.52),bay.u,-Math.sign(bay.offset)*(bay.width*.5+.41)))
  const place=(type,p,u,dimensions,zone)=>{
    const [w,d,h]=dimensions||sizes[type]
    if(!shapeOK(p,u,w+.13,d+.14))return false
    const v=normal(u),local=q=>[Math.abs(dot(u,sub(q,p))),Math.abs(dot(v,sub(q,p)))]
    // Reserve the threshold and a clear approach. Small flats can turn
    // into an aisle beside the stair rather than crossing the centroid.
    for(const q of clear){
      const [x,z]=local(q)
      if(x<w*.5+threshold&&z<d*.5+threshold+.09)return false
    }
    for(const other of pieces){
      const [x,z]=local(other.p),r=other.w*.5,s=other.d*.5
      const a=Math.abs(dot(other.u,u)),b=Math.abs(dot(other.u,v))
      if(x<r*a+s*b+w*.5+.24&&z<r*b+s*a+d*.5+.24)return false
    }
    const piece={type,p,u,w,d,h}
    if(type==='washroom'||type==='bathroom')piece.entrance=basis(p,u)(w/2-.7,d/2+.62)
    if(zone){
      enclose(piece,zone,sizes[type],room.stairs?.ceiling||2.92)
      // The flood can turn sharply into an opening. Reserve a straight
      // approach too, clear of the stair rail, garage and outside corners.
      if(!shapeOK(add(piece.entrance,v,-.32),u,1.08,1.66))return false
    }
    if(!room.hall&&(!clearApproach(piece,pieces)||pieces.some(f=>!clearApproach(f,[piece]))))return false
    if(piece.entrance&&!zone)piece.parts=bathroomParts(piece)
    if(grid&&(!pieces.length||servicePiece(piece))){
      const proposed=[...pieces,piece]
      if(!grid.walk(proposed)||proposed.some(f=>needsApproach(f)&&!grid.approach(f)))return false
    }
    if(furniture[type]){
      const item=zone?piece.parts[0]:piece
      item.model=type==='couch'&&style()<.52?'sofa':type
      item.theta=-Math.atan2(u[1],u[0])
      item.tone=type==='market'?0xb5ae9e:style.pick(tones)
    }
    pieces.push(piece)

    return piece
  }
  // Halls retain the long central runner and their own seating rules.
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
  const shelf=plan.home?domesticPlan(room,e,grid):plan.name==='office'?officePlan(room,e,grid):along(plan.entry,true)
  const atDoor=add(door,e.out,-.57)
  const first=shelf?.p||(inShape(atDoor,f)?atDoor:room.center)
  room.counter=!!(shelf&&room.store&&!room.level&&!room.hall&&(placeType!=='office'||seed%4===0))
  if(room.counter)shelf.counter=true
  tile.loot(id+'/shelf',first,floor+(shelf?Math.min(1.37,shelf.h):.54),room.type,room.name,id,{place:placeType,fitting:'shelf',counter:room.counter,company:room.level?undefined:room.company})
  if(!shelf)room.satchel=first
  if(room.hall)arrangeHall(room,e,place,shapeOK,along,style)
  else if(plan.home||room.office){
    room.finish=occupiedFinish(room)
    lightingPlan(room,grid)
    if(room.switch){
      const {p,u,h}=room.switch
      tile.fixtures.push({p,u,y:floor+h,id:id+'/lighting',room:id,type:'switch',name:'Light switch'})
    }
    if(plan.home&&!room.level&&tile.spawns)household(tile,room,grid,e.out)
  }
  else{
    arrangeWorkplace(room,e,plan,areaM,place,sizes)

    openRoutes(room,grid,shelf)
    expandRooms(room)
    room.lamps=room.lamps.filter(p=>shapeOK(p,room.u,3.14,.76)&&furnishingHeight(room,p,room.u,3.14,.76)<2.64)
  }
  const counts={}
  for(const piece of pieces){
    if(plan.home&&piece.type==='wardrobe')fitStorage(piece,walls)
    const {type,p,h}=piece
    const n=counts[type]=(counts[type]||0)+1
    const key=piece===shelf?id+'/shelf':id+'/interior/'+(plan.home&&n===1&&previous[type]||type+'/'+n)
    tile.obstacle(p,piece.u,piece.w,piece.d,floor,h,key)
    if(type==='displayCase'||type==='shelf'||type==='bookcase'||type==='industrial'||type==='rack'){
      piece.stock=room.stockKeys.length
      room.stockKeys.push(key)
    }
    if(piece===shelf)continue
    if(room.store&&type!=='plant'&&type!=='divider'&&type!=='screen')room.bays.push(p)
    if(type==='pew'){
      const name=piece.lecture?'Take a lecture seat':'Sit on pew'
      tile.fixtures.push({id:key,p,y:floor+.503,floor,type:'seat',name,front:normal(piece.u),depth:piece.d,span:1.01,room:id})
    }else if(type==='bed'||type==='cot'){
      tile.fixtures.push({id:key,p,y:floor+h,type:'bed',name:'Sleep 4 hours',room:id})
    }else if(type==='couch'||type==='sofa'||type==='armchair'){
      const arm=type==='armchair'
      tile.fixtures.push({id:key,p,y:floor+(piece.seat??(arm?.44:.546)),floor,type:'seat',
        name:arm?'Sit in chair':'Sit on sofa',front:normal(piece.u),depth:piece.d,span:arm?0:.62,room:id})
    }else if(type==='washbasin'||type==='bath'||type==='cloakroom'){
      const q=add(p,piece.u,piece.w*.25)
      tile.loot(key,q,floor+.98,'wash','Washstand',id,{place:'wash',fitting:'washbasin'})
    }else if(type==='trunk'||type==='displayCase'||type==='shelf'){
      const name=type==='trunk'?'Travel trunk':type==='shelf'?'Wall shelves':'Display case'
      tile.loot(key,p,floor+Math.min(h,1.1),type==='trunk'?'bag':room.type,name,id,{place:placeType,fitting:type==='shelf'?'rack':type})
    }else if(type==='kitchen'||type==='kitchenette'||type==='sinkUnit'){
      const tap=piece.sink==null?p:add(p,piece.u,piece.sink)
      tile.fixtures.push({id:key,p:tap,y:floor+h,type:'water',name:piece.waterJar?'Fill a bottle from the water jar':'Fill a bottle at the sink',room:id})
      if(piece.hob!=null&&!piece.waterJar)tile.fixtures.push({id:key+'/hob',unit:key,
        p:add(p,piece.u,piece.hob),y:floor+h+.035,type:'stove',name:'Cook at the hob',room:id})
    }else if(type==='hearth'){
      tile.fixtures.push({id:key,p,y:floor+h,type:'stove',hearth:true,name:'Cook at the hearth',room:id})
    }else if(['market','till','industrial','files','counter','clothing','bookcase'].includes(type)){
      const kind=({market:room.type==='medical'?'medical':'food',till:'parts',industrial:'tools',files:'library',counter:'parts',clothing:'clothes',bookcase:'library'})[type]
      const label=({market:'Shop shelf',till:'Till',industrial:'Stock rack',files:'Filing cabinet',counter:'Counter',clothing:'Clothing rail',bookcase:'Bookcase'})[type]
      tile.loot(key,p,floor+Math.min(h,1.29),kind,label,id,{place:placeType,fitting:type})
    }else if(['cabinet','fridge','pallet','desk','rack','wardrobe','bench'].includes(type)){
      const kind=({wardrobe:'clothes',fridge:'food',desk:'library',pallet:'crate',bench:'tools'})[type]||room.type
      const name=({wardrobe:piece.model?'Wardrobe':'Clothes drawers',fridge:'Refrigerator',desk:'Desk drawers',pallet:'Cargo',bench:'Workbench',rack:'Shelves',cabinet:'Drawers'})[type]
      tile.loot(key,p,floor+Math.min(h,1.29),kind,name,id,{place:placeType,fitting:type,
        ...type==='fridge'&&{storage:true,capacity:24}})
    }
  }
  if(!room.ghost)placeFind(tile,room,placeType)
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
function lining(m,room,r,style,brokenPanes){
  const ceiling=room.stairs?.ceiling||2.92
  const y=room.y,{wall:paint,trim,ink:drape}=style
  const {frame=T.wood,post=.088,rail=.61,mullions=[0],sill=frame,cornice=frame,band=.12}=roomTrim(room)
  const patterned=cornice===T.fret||cornice===T.lace||cornice===T.screen||cornice===T.azulejo
  for(const [index,wall] of room.walls.entries()){
    const {a,u,inward}=wall
    const p=(x,z)=>add(add(a,u,x),inward,z)
    wallPanels(wall,(l,h,b,t)=>{
      const panel=(b,t,z,c,tex,repeat)=>m.wall(p(l,z),p(h,z),y+b,t-b,c,tex,(h-l)/repeat,(t-b)/2.92,l/repeat,b/2.92)
      panel(b,t,.087,paint,room.finish.wall,2.4)
      if(b===0){
        panel(.01,.14,.102,trim,T.wood,2)
        if(t>.96&&room.store)panel(.88,.94,.101,drape,T.metal,1)
      }
      if(t===ceiling){
        const height=Math.min(band,t-b)
        m.wall(p(l,.11),p(h,.11),y+t-height,height,patterned?drape:trim,cornice,
          (h-l)/(patterned?.45:2),patterned?1:height/2.92,l/(patterned?.45:2))
      }
    },ceiling)
    for(const cut of wall.holes){
      const {x,w,h,b,door}=cut,L=x-w*.5,R=x+w*.5
      m.box(p(x,.057),y+b+h,w+post*2.1,.099,.171,trim,frame,u,true)
      for(const x0 of [L,R])m.box(p(x0,.052),y+b,door?.088:post,h+.065,.167,trim,frame,u,true)
      if(door)continue
      m.box(p(x,.082),y+b-.078,w+post*2.2,.085,.33,trim,sill,u,true)
      const broken=brokenPanes?.[paneKey({room:room.stairs?.id||room.id,wall:index},cut,room.level||0)]
      if(!broken){
        for(const t of mullions)m.box(p(x+t*w,.046),y+b,.04,h,.061,trim,frame,u)
        if(rail)m.box(p(x,.042),y+b+h*rail,w,.044,.061,trim,frame,u,true)
      }
      if(!room.store&&!room.hall&&r()<.64){
        const bar=y+b+h+.131
        m.beam(at(p(L-.18,.28),bar),at(p(R+.18,.28),bar),.021,0x534334,T.metal,6)
        for(const s of [-1,1]){
          const width=r(.13,.35)*w,lo=s>0?R-width+.09:L-.09
          const limit=furnishingHeight(room,p(lo+width*.5,.28),u,width+.024,.126)
          const base=room.y+Math.max(r(.18,.64),limit+.094)
          if(bar-base<.32)continue
          for(let j=0;j<9;j++)m.wall(p(lo+j*width/9,.256+j%2*.049),p(lo+(j+1)*width/9,.256+(j+1)%2*.049),base,bar-.01-base,scale(drape,j%2?.77:1.28),T.cloth,.2,1.7)
        }
      }
    }
  }
  hangPictures(m,room,style)
}
function fitting(m,f,y,r,style,room,visited,coarse){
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
  // Furniture contact shadows are baked into the same small room batch.
  floorShadow(m,room,f)
  if(room.zones){
    const frame=fittingFrame(m,f,y)
    if(coarse&&streetFitting(frame,f,style))return
    const rng=random(hash(type+'/'+room.fittings.indexOf(f),room.brief.seed))
    if(bedchamber(frame,f,style,rng,room.stairs?.ceiling||2.92))return
    if(kitchen(frame,f,style,rng,room.stairs?.ceiling||2.92))return
    if(sittingRoom(frame,f,style,rng,visited))return
    if(partitions(frame,f,style,rng))return
    if(type==='desk'){workstation(frame,f,style,rng);return}
  }
  if(hallSizes[type]){hallPiece(m,f,y);return}
  if(drawFitting(m,f,y,style,timber,visited))return
  if(type==='plant'){pot(0,0,0,1.13);return}
  if(['bookcase','industrial','shelf','rack'].includes(type)){
    shelves(m,f,y,style,r,timber,visited)
    return
  }
  if(f.model)return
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
    }
    return
  }
  if(type==='fridge'){
    box(0,0,0,w-.067,.074,d-.084,0x373b38,T.metal)
    box(0,-.033,.065,w,h-.065,d-.052,0xb9bfb9,T.metal)
    const split=h*.695
    box(0,d/2-.019,split,w-.024,.06,.051,0x414847,T.metal)
    for(const k of [0,1]){
      const start=k?split+.044:.086,end=k?h-.027:split-.016
      box(0,d/2-.011,start,w-.015,end-start,.073,0xb9bfb9,T.metal)
      const length=Math.min(.266,(end-start)*.65),x=.078-w*.5
      const b=k?start+.049:end-length-.079
      for(const y of [b,b+length])box(x,d/2+.043,y,.035,.026,.059,iron,T.metal)
      box(x,d/2+.079,b,.031,length+.026,.03,0x696e65,T.metal)
    }
    return
  }
  if(type==='wardrobe'){
    const body=scale(timber,.81),dy=(h-.146)/3
    box(0,0,0,w-.144,.08,d-.122,scale(body,.62))
    box(0,-.017,.076,w-.046,h-.116,d-.066,body)
    box(0,0,h-.044,w,.044,d,scale(timber,1.15))
    for(const side of [-1,1])for(let j=0;j<3;j++){
      const x=side*(w*.25-.011),y=.089+j*dy
      box(x,d*.5-.039,y,w*.5-.047,dy-.013,.047,scale(timber,1+.062*j))
      box(x,d*.5-.014,y+dy*.4,.133,.031,.028,0xba9857,T.brass)
    }
    return
  }
  const count=4
  box(0,0,.054,w-.07,.861,d-.079,timber)
  box(0,0,.915,w,.067,d,0xb0a693,T.slab)
  for(let j=0;j<count;j++){
    const x=w*((j+.5)/count-.5)
    box(x,d*.472,.149,w/count-.023,.732,.052,scale(style.ink,1.16))
    box(x,d*.544,.741,.187,.034,.056,iron,T.metal)
  }
  if(type==='kitchen'){
    box(.48,0,.975,.68,.026,.49,iron,T.metal)
    box(.48,0,.995,.59,.01,.395,0x313a3a,T.glass)
    m.pole(pt(.48,-.26),y+.981,.36,.029,0x828682,T.metal)
    box(.48,-.176,1.3,.053,.055,.186,0x969994,T.metal)
  }
}
// Upstairs interiors are deterministic, but only allocate objects and
// collision segments for visited buildings. Windows use the worker's cuts.
export function upperRoom(base,level){
  const s=base.stairs,y=s.y+level*s.rise
  const id=base.id+'/level/'+level
  const business=upstairsUse(base,level),institution=base.campus||base.abbey
  const shop=!!business&&!institution
  const p=onStair(s,-.955,0),out=s.u
  const room={...base,garage:null,runner:null,id,level,y,store:shop,name:base.name+' · Floor '+(level+1),door:p,
    type:institution?base.type:shop?business==='office'?'library':base.type:'home',business:business||'apartment',satchel:null,
    fixtures:[],containers:[],solids:[]}
  const tile={seed:s.seed,fixtures:room.fixtures,
    obstacle(p,u,w,d,y,h,entity){
      const ps=rect(p,u,w,d)
      for(let i=0;i<4;i++)room.solids.push({a:ps[i],b:ps[(i+1)%4],y,h,r:.055,level,entity,shape:h<=1.25?ps:undefined})
    },
    loot(id,p,y,kind,name,roomId,info){room.containers.push({id,p,y,kind,name,room:roomId,...info})}
  }
  planRoom(tile,room,room,{p,out,u:s.v,wall:s.wall},roomWalls(room,s.windows[level]))

  return room
}
// The loot cache is authoritative. Never open a container to draw it.
// Keep the same state array between changes, including for large shops.
export function roomStock(room,cache,previous){
  const keys=room.stockKeys
  if(!keys?.length)return
  let state=previous||new Uint8Array(keys.length)
  for(let i=0;i<keys.length;i++){
    const bag=cache[keys[i]]
    let value=0
    if(bag){
      value=2
      if(bag.camera&&i===0&&room.business==='art')value=3
      else for(const id in bag)if(bag[id]){value=1;break}
    }
    if(state[i]===value)continue
    if(state===previous)state=previous.slice()
    state[i]=value
  }
  return state
}
export function roomBatch(room,empty=false,brokenPanes,wear=0,stock,power){
  const m=new Batch(room.center),r=random(room.salt)
  if(wear)weatherFacade(m,room,wear)
  if(room.stairs)stairMesh(m,room)
  const base=interiorStyle(room)
  const style=room.zones?roomPalette(room,base):base
  lining(m,room,r,style,brokenPanes)
  const light=room.center,y=room.y
  const excess=(room.stairs?.ceiling||2.92)-2.92
  if(style.radial)radialCeiling(m,room,style)
  else if(!room.office&&!room.luminaires?.some(l=>l.kind==='pendant'))ceilingLamp(m,room,style)
  if(room.luminaires)interiorLights(m,room,style,power?.dark)
  if(room.office)officeCeiling(m,room)
  else if(room.zones&&!style.radial&&(room.brief.conversion||room.brief.activity==='music'))studioCeiling(m,room,style)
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
  floorTextiles(m,room,style)
  bathFloor(m,room,style)
  for(const f of room.fittings)fitting(m,f,y,r,style,room,stock?.[f.stock]||0,power?.coarse)
  if(!power?.coarse)dressFurniture(m,room,style,empty)
  if(room.satchel)m.box(room.satchel,y+.025,.38,.28,.26,0x716245,T.cloth,room.u)
  // A small spill of papers by the entrance hints at a hurried exit.
  const papers=random(hash('papers',room.salt))
  const notices=style.scene==='radio'||style.scene==='civic'||papers()<.2
  const atDoor=add(room.door,unit(sub(light,room.door)),1.16)
  const count=notices?papers.int(2,5):papers.int(0,2)
  for(let j=0;j<count;j++){
    const p=add(atDoor,[papers(-.62,.64),papers(-.71,.65)])
    const u=[Math.cos(j),Math.sin(j)]
    if(rect(p,u,.26,.35).every(q=>inShape(q,room))&&!reserved(room.stairs,p,u,.26,.35)){
      m.flat(p,u,y+.018+j*.001,.245,.331,0xc9b592,j===0&&notices?T.paper:T.cloth)
    }
  }
  const batch=m.bake()
  if(power?.dark||power?.outage){
    // Keep every fitting in one draw. Switching at night changes the
    // bulbs, while a power cut also blanks the screens and audio racks.
    const a=batch.data
    for(let i=8;i<a.length;i+=STRIDE){
      if(a[i]===T.light||a[i]===T.tube){
        a[i]=T.solid;a[i+1]=0x94918a
      }else if(power.outage&&(a[i]===T.neon||a[i]===T.screen)){
        a[i]=T.solid;a[i+1]=0x22272b
      }
    }
  }
  return batch
}

