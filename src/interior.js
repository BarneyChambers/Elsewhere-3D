import {shopStock,mallKiosk,mallFloor} from './venues/mall-shops.js'
import {machinePiece} from './venues/machines.js'
import {fitBakehouse} from './bakery/fit.js'
import {bakeryMaterials} from './bakery/joinery.js'
import {pastryCase} from './bakery/counter.js'
import {gymTrusses} from './venues/gymnasium.js'
import {sportFloor} from './venues/sport-rooms.js'
import {campusFitting} from './venues/academic-rooms.js'
import {schoolBench,teachingKit} from './venues/campus.js'
import {chapelRoof,choirVault} from './venues/choirs.js'
import {sanctuaryFloor,sanctuaryLamp} from './venues/sanctuary.js'
import {installationRecord} from '../Elsewhere/src/installation.js'
import {fitPockets} from './pocket-doors.js'
import {doorTrack,pocketLeaf} from './pocket-panels.js'
import {unitAt,unitName} from './room-power.js'
import {roomFinish,roomTrim,floorShadow,ceilingLamp,floorTextiles} from './room-style.js'
import {paneKey} from './windows.js'
import {hangShade,shadeCode,curtainPanel} from './window-dressing.js'
import {livingSpace,inBay} from './garage-space.js'
import {hallPlan,hallPiece,hallSizes} from './halls.js'
import {interiorStyle,hangPictures,furnishingHeight} from './interior-art.js'
import {interiorNotice} from './interior-notices.js'
import {printEditions} from './print-editions.js'
import {captionUV} from './ticket-captions.js'
import {walkingGrid} from './floor-space.js'
import {planFor,upstairsUse} from './floor-plans.js'
import {drawFitting,bathFloor} from './interior-fixtures.js'
import {showerFixture} from './shower.js'
import {supplyRegion} from './stock/regional-food.js'
import {clothingLabel,staffClothes,stockVenue} from './stock/workwear.js'
import {identity,frontStock} from './places.js'
import {household} from './outbreak.js'
import {drawGunSafe} from './gun-safe.js'
import {dressFurniture,homeKitchen,placeFind} from './interior-props.js'
import {shelves} from './interior-stock.js'
import {Batch,STRIDE,T} from './mesh.js'
import {weatherFacade} from './facade-age.js'
import {stairMesh,reserved} from './stairs.js'
import {shaftEntry} from './stair-frame.js'
import {stairStorage} from './stair-storage.js'
import {floorBrief} from './interior-space.js'
import {galleryLevels,galleryBay,deckSpace,suspendTrack,galleryLights} from './gallery.js'
import {domesticPlan} from './domestic-plan.js'
import {fittingFrame,streetFitting} from './fitting-tools.js'
import {bedchamber,radialCeiling} from './bedchamber.js'
import {householdPress,footFolio} from './household/press.js'
import {outerwear} from './hall-storage.js'
import {commonHall,airer,letterBoxes} from './common-hall.js'
import {wetFloors} from './inlaid-floors.js'
import {lightingPlan,interiorLights} from './interior-services.js'
import {kitchen} from './kitchen.js'
import {sittingRoom} from './sitting-room.js'
import {workstation} from './workstations.js'
import {fittedSeats} from './fitted-seats.js'
import {officePlan} from './office-plan.js'
import {workplacePlan} from './workplace-plan.js'
import {clinicFitting,hospitalStreet} from './medical-fittings.js'
import {shopFitting} from './shop-fittings.js'
import {supermarketFitting} from './supermarket-fittings.js'
import {serviceFitting} from './service-fittings.js'
import {partitions} from './partitions.js'
import {officeCeiling,studioCeiling} from './ceiling.js'
import {roomPalette,occupiedFinish} from './room-palette.js'
import {shireFinish,shirePalette,shireFitting,shireCeiling} from './shire-interiors.js'
import {shirePictures} from './shire-interiors-art.js'
import {add,sub,normal,dot,unit,dist,centroid,rect,area,inShape,basis,scale,at,random,hash,TAU} from './geo.js'

// Rooms are planned once in the generation worker. Only lightweight footprints,
// interactions and wall openings cross the worker boundary. Expensive fittings
// are built on approach, in a single batch per room.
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

export function planRoom(tile,f,room,e,outline=roomWalls(f),overlook){
  const id=f.id,seed=hash(id+'/layout',tile.seed),floor=room.y
  const ps=f.p
  const pieces=room.fittings=[],walls=room.walls=outline,door=e.p
  room.bays=[];room.lamps=[];room.stockKeys=[]
  room.salt=seed
  const placeType=identity(room)
  const center=centroid(ps)
  room.center=inShape(center,f)?center:add(door,e.out,-1.52)
  if(room.stairs&&reserved(room.stairs,room.center,e.u,.57,.57)){
    const s=room.stairs
    room.center=shaftEntry(s,room.level,1.14).p
  }
  const bay=room.garage
  if(bay&&inBay(bay,room.center,e.u,.6,.6))room.center=add(door,e.out,-1.52)
  const areaM=Math.abs(area(ps))-(bay?bay.width*bay.d:0),plan=planFor(room,placeType,areaM)
  room.brief=floorBrief(room,f)
  room.zones=null
  room.unsuitable=null
  room.office=null
  room.workplace=null
  room.luminaires=null
  room.switch=null
  room.primary=null
  room.units=null
  room.subdivision=null
  room.pockets=null
  room.bath=null
  room.layout=plan.name;room.variant=plan.variant||0
  room.finish=roomFinish(room)
  const entry=room.level?door:add(door,e.out,-.87)
  const grid=room.hall?null:walkingGrid(livingSpace(room,bay),entry)
  // Keep the shelf key even when a small floor only has room for a bag.
  const shelf=room.hall?hallPlan(room,e,f):plan.home?domesticPlan(room,e,grid,overlook):
    plan.name==='office'?officePlan(room,e,grid):workplacePlan(room,e,grid,plan)
  const atDoor=add(door,e.out,-.57)
  const first=shelf?.p||(inShape(atDoor,f)?atDoor:room.center)
  room.counter=!!(shelf&&room.store&&!room.level&&!room.hall&&plan.name!=='motel'&&
    !['police','fire_station'].includes(room.business)&&(plan.name!=='office'||seed%4===0))
  if(room.counter)shelf.counter=true
  const venue=!room.level&&stockVenue(room)
  const region=supplyRegion(room,placeType)
  const context={place:placeType,business:room.business,...region&&{region},
    ...!room.level&&placeType==='restaurant'&&room.cuisine&&{cuisine:room.cuisine},...venue&&{venue}}
  const post=shelf?.type==='mailboxes',issue=post?{post}:frontStock(room)
  const staff=staffClothes(room,shelf,issue)
  tile.loot(id+'/shelf',first,floor+(shelf?Math.min(1.37,shelf.h):.54),post?'library':room.type,
    post?'Residents’ mail':room.name,id,{...context,fitting:'shelf',counter:room.counter,
      company:room.level?undefined:room.company,...issue,...clothingLabel(staff,shelf,room)})
  if(!shelf)room.satchel=first
  // A rejected last candidate can leave the search grid stamped with
  // pieces that did not survive. Finalise it once for all live controls.
  fitPockets(tile,room)
  const reachable=room.zones&&grid.walk(pieces,room.pockets)
  if(room.zones){
    room.finish=occupiedFinish(room)
    if(room.shire)shireFinish(room)
    lightingPlan(room,reachable?grid:null)
    wetFloors(room)
    if(room.switch){
      const {p,u,h}=room.switch
      const name=room.switch.pull?'Light pull':'Light switch'
      tile.fixtures.push({p,u,y:floor+h,id:id+'/lighting',room:id,type:'switch',name})
    }
    for(const z of room.units||[]){
      const {p,u,h}=z.switch
      tile.fixtures.push({p,u,y:floor+h,id:z.unit+'/lighting',room:id,type:'switch',circuit:z.unit,
        name:unitName(z)+' light switch'})
    }
    if(plan.home&&!room.level&&tile.spawns)household(tile,room,grid,e.out)
  }
  const counts={},wingCounts=new Map()
  for(const piece of pieces){
    if(plan.home&&piece.type==='wardrobe')fitStorage(piece,walls)
    const {type,p,h}=piece
    let list=counts
    if(piece.wing){
      if(!wingCounts.has(piece.wing))wingCounts.set(piece.wing,{})
      list=wingCounts.get(piece.wing)
    }
    const n=list[type]=(list[type]||0)+1
    const key=piece===shelf?id+'/shelf':piece.wing?piece.wing+'/'+type+'/'+n:
      id+'/interior/'+(plan.home&&n===1&&previous[type]||type+'/'+n)
    tile.obstacle(p,piece.u,piece.w,piece.d,floor,h,key)
    if(reachable&&(type==='desk'&&piece.chair||(type==='table'||type==='dining')&&piece.chairs||piece.stools))
      fittedSeats(tile,room,piece,key,grid)
    const villageCounter=room.finish.shire&&(type==='counter'||type==='till')
    if(villageCounter||type==='gunSafe'||type==='mallKiosk'||piece.outerwear||type==='displayCase'||type==='shelf'||type==='bookcase'||type==='industrial'||type==='rack'||type==='market'||type==='clothing'){
      piece.stock=room.stockKeys.length
      room.stockKeys.push(key)
    }
    if(piece===shelf)continue
    const clothes=clothingLabel(staff,piece,room)
    if(room.store&&type!=='plant'&&type!=='divider'&&type!=='screen'&&type!=='partition'&&type!=='hearth')room.bays.push(p)
    if(type==='gunSafe'){
      tile.loot(key,p,floor+h*.54,'gunSafe','Gun safe',id,{fitting:type})
    }else if(type==='mallKiosk'){
      shopStock(tile,room,piece,key)
    }else if(type==='mallPool'){
      const tap=add(p,normal(piece.u),piece.d*.5+.119)
      tile.fixtures.push({id:key,p:tap,y:floor+.65,type:'water',name:'Collect water',room:id})
    }else if(piece.outerwear){
      const label={hallStand:'Hall stand',coatTree:'Coat pockets',umbrellaStand:'Rain gear'}
      tile.loot(key,p,floor+Math.min(h-.09,1.302),'clothes',label[type],id,{...context,fitting:'clothing',...clothes})
    }else if(type==='theatreSeat'){
      tile.fixtures.push({id:key,p,y:floor+.518,floor,type:'seat',name:'Sit in chair',
        front:normal(piece.u),depth:piece.d,span:.734,room:id})
    }else if(type==='pew'){
      const name=piece.lecture?'Take a lecture seat':'Sit on pew'
      tile.fixtures.push({id:key,p,y:floor+.503,floor,type:'seat',name,front:normal(piece.u),depth:piece.d,span:1.01,room:id})
    }else if(type==='bed'||type==='cot'){
      tile.fixtures.push({id:key,p,y:floor+(piece.berth?.414:h),type:'bed',name:'Sleep 4 hours',room:id})
    }else if(type==='barstool'||type==='benchSeat'&&piece.seat){
      tile.fixtures.push({id:key,p,y:floor+piece.seat,floor,type:'seat',
        name:type==='barstool'?'Sit on stool':'Sit on bench',front:normal(piece.u),
        depth:piece.d,span:type==='barstool'?0:.37,room:id})
    }else if(type==='couch'||type==='sofa'||type==='armchair'){
      const arm=type==='armchair'
      tile.fixtures.push({id:key,p,y:floor+(piece.seat??(arm?.44:.546)),floor,type:'seat',backrest:true,
        name:arm||piece.waiting?'Sit in chair':'Sit on sofa',front:normal(piece.u),depth:piece.d,span:arm?0:.62,room:id})
    }else if(type==='shower'){
      tile.fixtures.push(showerFixture(piece,floor,id,key))
    }else if(type==='washbasin'&&piece.clinical){
      tile.fixtures.push({id:key,p,y:floor+h,type:'water',name:'Fill a bottle at the basin',room:id})
    }else if(type==='washbasin'||type==='bath'||type==='cloakroom'){
      if(piece.shower)tile.fixtures.push(showerFixture(piece.shower,floor,id,key+'/shower'))
      const q=add(p,piece.u,piece.w*.25)
      tile.loot(key,q,floor+.98,'wash','Washstand',id,{place:'wash',fitting:'washbasin'})
    }else if(type==='trunk'||type==='displayCase'||type==='shelf'){
      const name=type==='trunk'?'Travel trunk':type==='shelf'?'Wall shelves':room.workplace?.kind==='bakery'?'Pastry case':'Display case'
      tile.loot(key,p,floor+Math.min(h,1.1),type==='trunk'?'bag':room.type,name,id,{...context,fitting:type==='shelf'?'rack':type})
    }else if(type==='kitchen'||type==='kitchenette'||type==='sinkUnit'){
      const tap=piece.sink==null?p:add(p,piece.u,piece.sink)
      tile.fixtures.push({id:key,p:tap,y:floor+h,type:'water',name:piece.waterJar?'Fill a bottle from the water jar':'Fill a bottle at the sink',room:id})
      if(piece.hob!=null&&!piece.waterJar)tile.fixtures.push({id:key+'/hob',unit:key,
        p:add(p,piece.u,piece.hob),y:floor+h+.035,type:'stove',name:'Cook at the hob',room:id})
    }else if(type==='hearth'){
      tile.fixtures.push({id:key,p,y:floor+(piece.plate??h),type:'stove',hearth:true,name:'Cook at the hearth',room:id})
    }else if(['market','till','industrial','files','counter','clothing','bookcase'].includes(type)){
      const kind=({market:room.type==='medical'?'medical':'food',till:'parts',industrial:'tools',files:'library',counter:'parts',clothing:'clothes',bookcase:'library'})[type]
      const label=({market:'Shop shelf',till:'Till',industrial:'Stock rack',files:'Filing cabinet',counter:'Counter',clothing:'Clothing rail',bookcase:'Bookcase'})[type]
      tile.loot(key,p,floor+Math.min(h,1.29),kind,label,id,{...context,fitting:type,...clothes})
    }else if(['cabinet','fridge','pallet','desk','rack','wardrobe','bench'].includes(type)){
      const kind=({wardrobe:'clothes',fridge:'food',desk:'library',pallet:'crate',bench:'tools'})[type]||room.type
      const name=({wardrobe:piece.model?'Wardrobe':'Clothes drawers',fridge:'Refrigerator',desk:'Desk drawers',pallet:'Cargo',bench:'Workbench',rack:'Shelves',cabinet:'Drawers'})[type]
      tile.loot(key,p,floor+Math.min(h,1.29),kind,name,id,{...context,fitting:type,...clothes,
        ...type==='fridge'&&{storage:true,capacity:24}})
    }
  }
  if(!room.ghost)placeFind(tile,room,placeType)
  stairStorage(tile,room,reachable?grid:null)
  if(room.workplace?.kind==='bakery')fitBakehouse(tile,room,reachable?grid:null)
  return grid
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
      if(index===room.finish.stoneWall)
        m.wall(p(l,.087),p(h,.087),y+b,t-b,0xbda983,T.limestone,h-l,t-b,l,b)
      else panel(b,t,.087,paint,room.finish.wall,2.4)
      if(b===0){
        const base=m.n
        panel(.01,.14,.102,trim,T.wood,2)
        m.observe?.(base,'baseboard')
        if(t>.96&&room.store)panel(.88,.94,.101,drape,room.finish.shire?T.wood:T.metal,1)
      }
      if(t===ceiling){
        const height=Math.min(band,t-b)
        m.wall(p(l,.11),p(h,.11),y+t-height,height,patterned?drape:trim,cornice,
          (h-l)/(patterned?.45:2),patterned?1:height/2.92,l/(patterned?.45:2))
      }
    },ceiling)
    // A campus can have a hundred window openings per floor. Keep
    // the real exterior reveals, glass and broken-pane mask. At street
    // distance only the room-facing surfaces of the inside trim show.
    function casing(cut,x,z,b,w,h,d,texture,bottom=true){
      if(m.coarse&&m.campus&&!cut.door)
        m.panel(p(x,z+d/2),u,b,w,h,trim,texture,w/2.8,h/2.8)
      else m.box(p(x,z),b,w,h,d,trim,texture,u,bottom)
    }
    for(const cut of wall.holes){
      const {x,w,h,b,door}=cut,L=x-w*.5,R=x+w*.5
      casing(cut,x,.057,y+b+h,w+post*2.1,.099,.171,frame)
      for(const x0 of [L,R])casing(cut,x0,.052,y+b,door?.088:post,h+.065,.167,frame)
      if(door)continue
      m.box(p(x,.082),y+b-.078,w+post*2.2,.085,.33,trim,sill,u,true)
      const broken=brokenPanes?.[paneKey({room:room.stairs?.id||room.id,wall:index},cut,room.level||0)]
      if(!broken){
        if(room.shire&&cut.panes){
          // One complete sash straddles the pane. Breaking the light
          // leaves a clear route through the stone jambs from either side.
          const transom=y+b+h*(cut.retail?.77:.671)
          for(let j=1;j<cut.panes;j++)
            casing(cut,x+(j/cut.panes-.5)*w,.009,y+b,.059,h,.147,T.wood,false)
          casing(cut,x,.014,transom,w,.055,.125,T.wood)
          if(!m.coarse){
            const lock=x+(cut.panes===3?w/6:0)
            m.beam(at(p(lock,.092),transom-.251),at(p(lock-.094,.103),transom-.138),.013,0x997044,T.brass,4)
          }
        }else{
          for(const t of mullions)casing(cut,x+t*w,.046,y+b,.04,h,.061,frame,false)
          if(rail)casing(cut,x,.042,y+b+h*rail,w,.044,.061,frame)
        }
      }
      if(room.store||room.hall||room.office||room.workplace)continue
      const draped=r()<.64
      if(room.tier!=null){
        // The previous fitting drew a width and a hem for either side.
        // Keep every later fitting on its original random stream.
        if(draped)for(let j=0;j<4;j++)r()
        const code=shadeCode(room.salt,index,x,room.tier)
        hangShade(m,p,u,cut,y,code,broken,(x,w)=>furnishingHeight(room,p(x,.231),u,w,.18))
      }else if(draped){
        const bar=y+b+h+.131
        const rod=m.n
        m.beam(at(p(L-.18,.28),bar),at(p(R+.18,.28),bar),.021,0x534334,T.metal,6)
        m.observe?.(rod,'curtainRod')
        const limit=(x,w)=>furnishingHeight(room,p(x,.28),u,w,.126)
        for(const s of [-1,1]){
          const panel=curtainPanel(cut,s,y,limit,0,false,r)
          if(!panel)continue
          const {lo,width,base}=panel
          const witness=m.n
          const folds=m.streetBlock?3:m.lightDetail?6:9
          for(let j=0;j<folds;j++)m.wall(p(lo+j*width/folds,.256+j%2*.049),p(lo+(j+1)*width/folds,.256+(j+1)%2*.049),base,bar-.01-base,scale(drape,j%2?.77:1.28),T.cloth,1.8/folds,1.7)
          m.observe?.(witness,'curtain')
        }
      }
    }
  }
  if(!room.level&&(room.venue==='bell-gable'&&!room.runner||room.gallery?.worship))return
  if(room.finish.shire)return shirePictures(m,room,style)
  return hangPictures(m,room,style)
}
function fitting(m,f,y,r,style,room,visited,coarse,bay){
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
  if(!coarse||!m.campus)floorShadow(m,room,f)
  if(type==='gunSafe')return drawGunSafe(m,f,y,visited,coarse)
  if(type==='mallKiosk')return mallKiosk(m,f,y,visited,coarse)
  if(m.bakehouse&&type==='displayCase')return pastryCase(fittingFrame(m,f,y),f,visited)
  if(f.machine){
    machinePiece(m,f,y)
    return
  }
  if(f.campusKit)return campusFitting(fittingFrame(m,f,y),room.venue,coarse)
  if(f.practical){
    schoolBench(m,room.venue,pt,u,y,f.practical,coarse)
    return
  }
  if(!coarse&&type==='pupilDesk'&&room.venue){
    const i=room.fittings.indexOf(f)
    if(i%3!==1)teachingKit(m,room.venue,pt,u,y,i)
  }
  if(room.zones){
    const frame=fittingFrame(m,f,y)
    if(f.market)return supermarketFitting(frame,f,room.brief.seed,visited)
    if(room.finish.shire&&shireFitting(frame,f,room,style,visited,coarse))return
    if(coarse&&room.business==='hospital'&&room.venue&&hospitalStreet(frame,f,style))return
    if(coarse&&streetFitting(frame,f,style))return
    if(bay&&f===bay.plan.f){householdPress(frame,f,style,bay);return}
    const rng=random(hash(type+'/'+room.fittings.indexOf(f),room.brief.seed))
    if(f.outerwear){outerwear(frame,f,style,rng,visited);return}
    if(type==='airer'){airer(frame,f,style);return}
    if(type==='mailboxes'){letterBoxes(frame,f,style);return}
    if(room.workplace&&room.layout==='clinic'&&clinicFitting(frame,f,style,rng,visited,room.stairs?.ceiling||2.92))return
    if(room.workplace&&shopFitting(frame,f,style,rng,visited))return
    if(room.workplace&&serviceFitting(frame,f,style,rng,room.workplace.kind))return
    if(bedchamber(frame,f,style,rng,room.stairs?.ceiling||2.92)){
      if(bay&&f===bay.plan.bed)footFolio(frame,f,bay)
      return
    }
    if(kitchen(frame,f,style,rng,room.stairs?.ceiling||2.92,homeKitchen(room)?room.salt:undefined))return
    if(sittingRoom(frame,f,style,rng,visited))return
    if(partitions(frame,f,style,rng))return
    if(type==='desk'){workstation(frame,f,style,rng,room.venue);return}
  }
  if(f.prayer||hallSizes[type]){hallPiece(m,f,y,room.gallery?.worship);return}
  if(drawFitting(m,f,y,style,timber,visited,room.brief))return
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
// The two room solves are a single transaction. The roof can be requested
// first by a camera, an NPC or a save. Cache by the same immutable, streamed
// building object and discard the proposal if the upper core does not fit.
const galleries=new WeakMap()
export function upperRoom(base,level){
  if(!level||level<base.stairs.levels-2)return makeUpper(base,level)
  let pair=galleries.get(base)
  if(!pair){
    const first=galleryLevels(base)
    pair=[]
    if(first){
      let bay
      const studio=pair[first]=makeUpper(base,first,null,room=>bay=galleryBay(room))
      if(bay){
        const deck=makeUpper(base,first+1,bay)
        if(deck.zones&&deck.switch&&!deck.unsuitable){
          suspendTrack(studio,bay)
          pair[first+1]=deck
        }
      }
    }
    galleries.set(base,pair)
  }
  return pair[level]||makeUpper(base,level)
}

function makeUpper(base,level,bay,overlook){
  const s=base.stairs,y=s.y+level*s.rise
  const id=base.id+'/level/'+level
  const shops=base.venue==='mall'&&level===1
  const stands=base.venue==='gymnasium'&&level===1&&base.gallery
  const business=stands?base.business:shops?'mall':upstairsUse(base,level),institution=base.campus||base.abbey
  const shop=!!business&&base.store&&!institution
  const {p,u,out}=shaftEntry(s,level)
  const room={...base,garage:null,runner:null,id,level,y,store:shop,name:base.name+' · Floor '+(level+1),door:p,
    type:institution?base.type:business?business==='office'?'library':base.type:'home',business:business||'apartment',satchel:null,
    fixtures:[],containers:[],solids:[]}
  if(base.hall==='community'&&!shops&&!stands)room.hall=null
  if(base.venue==='mall'||base.venue==='gymnasium'){
    room.gallery=null
    room.court=null
    if((shops||stands)&&base.gallery)deckSpace(room,base.gallery)
  }
  if(bay)deckSpace(room,bay)
  if(base.gallery?.worship&&level!==1)room.gallery=null
  const tile={seed:s.seed,fixtures:room.fixtures,
    obstacle(p,u,w,d,y,h,entity){
      const ps=rect(p,u,w,d)
      for(let i=0;i<4;i++)room.solids.push({a:ps[i],b:ps[(i+1)%4],y,h,r:.055,level,entity,shape:h<=1.25?ps:undefined})
    },
    loot(id,p,y,kind,name,roomId,info){room.containers.push({id,p,y,kind,name,room:roomId,...info})}
  }
  planRoom(tile,room,room,{p,out,u,wall:s.wall},roomWalls(room,s.windows[level]),overlook)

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
// Match the silhouette to the size of small round parts. Local to the
// interior so structural meshes and streamed damage ranges stay unchanged.
class InteriorBatch extends Batch{
  // Posters and stock displays ask for a local edition only when drawn.
  // Without a painted sheet the original, uncropped illustration survives.
  get edition(){return this.imprint??=this.press?.()}
  beam(a,b,r,c,t,n=5,r2=r,cap){
    if(this.lightDetail){
      const radius=Math.max(r,r2)
      // Keep round balusters and handles on the stair. On a floor
      // with eight or more flats, the smallest pins and wirework
      // elsewhere can use a three-sided section with smooth normals.
      n=Math.min(n,this.dense&&!this.stair&&radius<.014?3:radius<.045?4:radius<.117?5:7)
    }else if(this.plumbing){
      // Smooth normals keep thin pipes and curtain rings round. Preserve
      // the wider profile of the shower head, basin and sanitary ware.
      const radius=Math.max(r,r2)
      n=Math.min(n,radius<.011?3:radius<.022?5:radius<.044?6:radius<.07?8:n)
    }
    super.beam(a,b,r,c,t,n,r2,cap===true?'ends':cap)
  }
}

export function roomBatch(room,empty=false,brokenPanes,wear=0,stock,power){
  const m=new InteriorBatch(room.center),r=random(room.salt)
  // One mesh per floor, including behind closed doors. Reduce the
  // tessellation of upholstery and small hardware in busy blocks.
  m.campus=!!room.venue&&(room.business==='school'||room.business==='hospital')
  const ward=m.campus&&!room.level&&room.business==='hospital'
  const largeHall=m.campus&&room.workplace?.panels.length>256
  m.crowdedWard=ward&&room.fittings.length>90
  m.lightDetail=!!room.subdivision&&(room.units.length>=6||room.fittings.length>=86)
  m.dense=ward||largeHall||!!room.subdivision&&(room.units.length>=8||room.fittings.length>=121)
  m.streetBlock=!!(power?.coarse&&(room.subdivision||ward))
  m.coarse=!!power?.coarse
  if(room.workplace?.bakehouse)m.bakehouse=bakeryMaterials(room,power)
  m.captions=power?.captions
  m.words=power?.words
  m.press=power?.press
  // Clinics and laboratories share basin models but have their own
  // workplace mesh budget. Keep their detailed fittings intact.
  const domestic=!m.coarse&&!room.workplace&&!room.office&&!room.hall
  // Optional audit of full-detail triangles. The stream, RNG and save data
  // are identical with the observer absent. Street stand-ins do not count.
  if(power?.installed&&!power.coarse)m.observe=(first,...keys)=>{
    for(const key of keys)power.installed.push(installationRecord(key,first,m.n))
  }
  if(wear)weatherFacade(m,room,wear)
  if(room.stairs){
    // A long common balustrade can add hundreds of turned spindles.
    // Keep their spacing and use the lighter profile on a full floor.
    const detail=m.lightDetail
    if(room.fittings.length>=64||room.subdivision)m.lightDetail=true
    m.panes=power?.panes
    m.stairMark=power?.stairMark
    m.stair=true
    stairMesh(m,room,stock,power?.stairOutline,power?.stairRange)
    m.stair=false
    m.panes=null
    m.stairMark=null
    m.lightDetail=detail
  }
  // Smooth the small round hardware and lamps with fewer sides on the
  // street version of a worship site. The stair and guard stay unchanged.
  if(m.coarse&&room.gallery?.worship)m.lightDetail=true
  const base=interiorStyle(room)
  const style=room.zones?roomPalette(room,base):base
  if(room.finish.shire)shirePalette(room,style)
  if(room.finish.paint!=null){
    style.wall=room.finish.paint
    style.trim=room.finish.trim
  }
  const clock=lining(m,room,r,style,brokenPanes)
  const light=room.center,y=room.y
  const excess=(room.stairs?.ceiling||2.92)-2.92
  if(room.subdivision)commonHall(m,room,style,!!power?.coarse)
  else if(room.gallery?.worship)choirVault(m,room)
  else if(room.venue==='bell-gable'&&!room.level&&!room.runner)chapelRoof(m,room)
  else if(style.radial)radialCeiling(m,room,style)
  else if(room.venue==='gymnasium'&&room.gallery){
    if(!room.gallery.deck)gymTrusses(m,room)
  }else if(room.gallery&&!room.gallery.deck)galleryLights(m,room)
  else if(!room.office&&!room.workplace&&!room.luminaires?.some(l=>l.kind==='pendant'))ceilingLamp(m,room,style)
  if(room.luminaires)interiorLights(m,room,style,power)
  if(room.finish.shire)shireCeiling(m,room,style,!!power?.coarse)
  else if(room.office||room.workplace)officeCeiling(m,room,!!power?.coarse,style,clock)
  else if(room.zones&&!room.subdivision&&!style.radial&&(room.gallery||room.brief.conversion||room.brief.activity==='music'))studioCeiling(m,room,style,!!power?.coarse)
  const sacred=room.venue&&(room.hall==='nave'||room.hall==='hall')
  if(sacred)sanctuaryFloor(m,room)
  if(room.venue==='mall')mallFloor(m,room)
  else if(room.hall==='community')sportFloor(m,room)
  for(const [i,p] of room.lamps.entries()){
    if(sacred){
      sanctuaryLamp(m,room,p,y,2.92+excess)
      continue
    }
    const u=room.u,pt=basis(p,u)
    m.box(p,y+2.719,2.34,.081,.343,0x444542,T.metal,u,true)
    for(const side of [-1,1]){
      m.pole(pt(.94*side,0),y+2.789,.133+excess,.017,0x393939,T.metal)
      m.box(pt(0,side*.077),y+2.678,2.18,.055,.079,i%3?0xffe7b4:0x959a92,i%3?T.light:T.metal,u,true)
    }
    m.beam(at(pt(-1.56,0),y+2.89),at(pt(1.56,0),y+2.89),.041,0x515453,T.metal)
  }
  if(room.runner&&!room.gallery?.worship){
    const {p,u,length}=room.runner
    m.flat(p,u,y+.012,1.653,length,0xae8b4e,T.cloth)
    m.flat(p,u,y+.014,1.57,length-.074,room.finish.runner??0x772b24,T.plaid,2,length*.7)
  }
  floorTextiles(m,room,style)
  bathFloor(m,room,style)
  let wing,firstVertex,localStyle=style,localRoom=room
  for(const [i,f] of room.fittings.entries()){
    if(f.wing&&!wing){
      wing=room.zones.find(z=>z.first===i)
      firstVertex=m.n
      const activity=wing.role==='musicRoom'?'music':wing.role==='libraryRoom'?'reading':
        wing.role==='privateStudy'?'study':wing.role==='den'?'records':'travel'
      const brief=wing.brief||{...room.brief,activity,seed:hash(wing.wing,room.brief.seed)}
      if(wing.brief)localRoom={...room,brief}
      localStyle=roomPalette({...room,brief},base)
    }
    const first=m.n,detail=m.lightDetail
    // Five independent wet rooms can add hundreds of drilled jets and
    // hose segments behind closed doors. Limit only that repeated kit.
    // The same light profile keeps repeated IV rails, crib spindles
    // and waiting chairs affordable on a full hospital floor.
    if(ward||f.shower&&room.subdivision&&room.units.length>=5)m.lightDetail=true
    m.plumbing=domestic&&(f.type==='shower'||f.type==='bath'||f.type==='washbasin')
    fitting(m,f,y,r,localStyle,localRoom,stock?.[f.stock]||0,power?.coarse,power?.household?.byPiece.get(f))
    m.plumbing=false
    m.lightDetail=detail
    if(f.type==='fridge'&&!f.model)m.observe?.(first,'refrigerator')
    if(wing&&i+1===wing.last){
      m.observe?.(firstVertex,wing.role)
      if(wing.unit)m.observe?.(firstVertex,'suite')
      if(wing.unit&&wing.role!=='apartment')m.observe?.(firstVertex,'apartment')
      localRoom=room
      localStyle=style
      wing=null
    }
  }
  if(!power?.coarse)dressFurniture(m,room,style,empty,power?.shown)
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
      if(j===0&&notices)interiorNotice(m,p,u,y+.018,.245,.331,0xc9b592,true)
      else m.flat(p,u,y+.018+j*.001,.245,.331,0xc9b592,T.cloth)
    }
  }
  for(const f of room.pockets||[]){
    doorTrack(m,f,power?.coarse)
    pocketLeaf(m,f,power?.coarse,power?.motion,power?.viewers?room:null)
  }
  // The indoor prints are ink on paper, even when their street signs glow.
  if(m.imprint)printEditions({
    base:m,labelAtlas:m.imprint.atlas,
    signPanel(cell,p,u,y,w,h){m.panel(p,u,y,w,h,0xffffff,T.sign,...captionUV(cell))}
  })
  const batch=m.bake()
  const switched=power?.dark||power?.outage||power?.circuitMask
  const localPaper=m.words&&!m.unprinted
  if(switched||localPaper){
    // Keep every fitting in one draw. Switching at night changes the
    // bulbs, while a power cut also blanks the screens and audio racks.
    const a=batch.data
    for(let i=8;i<a.length;i+=STRIDE){
      // The weathered middle of the stock paper has no English text.
      // Crop both the bodies of notices and the small stationery props.
      if(localPaper&&a[i]===T.paper)a[i-1]=.18+.46*Math.min(1,Math.max(0,a[i-1]))
      if(!switched)continue
      if(a[i]===T.light||a[i]===T.tube){
        if(!power.outage&&power.circuitMask!=null){
          const unit=room.units&&unitAt(room,[a[i-8]+room.center[0],a[i-6]+room.center[1]])
          if(unit?!(unit.bit&power.circuitMask):!power.dark)continue
        }
        a[i]=T.solid;a[i+1]=0x94918a
      }else if(power.outage&&a[i]===T.display){
        a[i]=T.solid;a[i+1]=0x22272b
      }
    }
  }
  return batch
}
