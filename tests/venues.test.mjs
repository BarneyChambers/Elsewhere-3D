import {shops} from '../src/venues/high-street.js'
import {waystations} from '../src/venues/waystations.js'
import {transport} from '../src/venues/transport.js'
import {dressFurniture,placeFind} from '../src/interior-props.js'
import {stations} from '../src/venues/field-stations.js'
import {homes} from '../src/venues/homes.js'
import {venueDoor} from '../src/venues/doors.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {View} from '../src/renderer.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Space} from '../src/space.js'
import {sit} from '../src/seating.js'
import {add,basis,dist,dot,facing,middle,normal,rect,sub} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {buildVenue,rectangle,venueSkyline} from '../src/venues/structure.js'
import {tenantIndex,venueSite,venues} from '../src/venues/sites.js'
import {doorHeight} from '../src/interaction.js'
import {roofHeight,roofClear} from '../src/roof-height.js'
import {occupiedFinish} from '../src/room-palette.js'
import {localCounter} from '../src/trade.js'
import {roomBatch} from '../src/interior.js'
import {services} from '../src/venues/services.js'
import {mall} from '../src/venues/mall.js'
import {mallSizes,mallFeature,mallKiosk} from '../src/venues/mall-shops.js'
import {farms} from '../src/venues/farms.js'
import {farmLeaf} from '../src/venues/farm-front.js'
import {industry,factoryModel} from '../src/venues/industry.js'
import {machineSizes,machinePiece} from '../src/venues/machines.js'
import {companies} from '../src/companies.js'
import {sports} from '../src/venues/sport.js'
import {sportSizes,sportPiece} from '../src/venues/sport-rooms.js'
import {community} from '../src/venues/community.js'
import {civicSizes,civicPiece} from '../src/venues/community-rooms.js'
import {education} from '../src/venues/education.js'
import {worship} from '../src/venues/worship.js'
import {buildingVisits,enterBuildingVisit} from '../src/venues/visits.js'
import {Game} from '../src/game.js'
import {choiceIntent,offeredChoice} from '../src/interaction-choice.js'
import {inspectVisit} from '../tools/venue-survey.mjs'

test('each building has a distinct model, identifier, and street visit',()=>{
  assert.equal(new Set(venues.map(v=>v.id)).size,venues.length)
  assert.equal(new Set(venues.map(v=>v.title)).size,venues.length)
  assert.equal(venues.length,buildingVisits.size)
  assert.equal(new Set([...buildingVisits.values()].map(v=>v.seed+'/'+v.parcel)).size,venues.length)
  for(const model of venues)assert.ok(buildingVisits.has('building-'+model.id),model.id)
})

test('angled postcards face a clear walk to the advertised door past parked vehicles',()=>{
  const stop={w:false,a:false,s:false,d:false},walk={...stop,w:true}
  for(const id of [
    'stave','basilica','folded','carved-temple','observatory','ateliers','botanical',
    'children','chemist','boxing','cold-store','air-cargo','dairy','oast'
  ]){
    const {seed,point,space,door}=inspectVisit(id)
    const key='building-'+id
    // Integrating the surveyed sectors in a fresh game adds parked vehicles
    // and starts with the entrance shut, as it does on a new visit.
    const g=new Game({seed,p:point,centre:point,town:door.name,yaw:0},{mode:'explore',nonce:47})
    g.firstVisit=key
    for(const sector of space.sectors.values())g.integrate(sector)
    g.readyAtSpawn()
    enterBuildingVisit(g,key)
    g.firstVisit=null
    assert.ok(!g.space.open.has(door.id),id)
    assert.equal(g.space.cast(g.p,g.y+1.56,add(door.p,door.out,.54),door.y+1.17,.08),1,id)
    const [x,z]=facing(g.camYaw),c=Math.cos(g.pitch)
    // A small yaw error can put the door out of reach on a long diagonal.
    // Check the prompt as the player reaches the facade.
    for(let i=0;i<600&&dot(sub(g.p,door.p),door.out)>1.83;i++)g.update(.05,walk)
    g.aim={p:g.p,y:g.y+1.56,axis:[x*c,-Math.sin(g.pitch),z*c]}
    g.updateContext()
    assert.equal(offeredChoice(g)?.item.id,door.id,id)
    g.interact(false,choiceIntent(g))
    for(let i=0;i<80&&g.interaction;i++)g.update(.05,stop)
    assert.ok(g.space.open.has(door.id),id)
    for(let i=0;i<50&&!g.room;i++)g.update(.05,walk)
    assert.equal(g.room?.venue,id,id)
  }
})

const centre=[13669911.1231,1506032.496],axis=[.8,.6]
test('model frame drops the mapped entry vertex and declines courts and non-rectangles',()=>{
  const ring=rect(centre,axis,25,9)
  const f={p:ring}
  const frame=rectangle(f)
  assert.ok(Math.abs(frame.w-25)<.0001)
  assert.ok(Math.abs(frame.d-9)<.0001)
  const entry=[ring[0],middle(ring[0],ring[1]),...ring.slice(1)]
  assert.deepEqual(rectangle({p:entry}),frame)
  assert.equal(rectangle({...f,holes:[rect(centre,axis,5,3)]}),undefined)
  assert.equal(rectangle({p:[...ring.slice(0,2),centre,ring[3]]}),undefined)
  assert.equal(rectangle({p:ring.slice(1)}),undefined)
  const site={id:'isolated',p:ring,tags:{amenity:'place_of_worship',building:'temple',religion:'buddhist'}}
  assert.equal(venueSite({...site,abbey:{}},roofPlan(site)),undefined)
  assert.equal(venueSite({...site,wing:{}},roofPlan(site)),undefined)
})

function geometry(model,w,d,rise){
  const site={...rectangle({p:rect(centre,axis,w,d)}),model,rise}
  const tile={base:new Batch(centre),near:new Batch(centre)},feet=[]
  buildVenue(tile,site,12,(...row)=>feet.push(row))
  assert.ok(feet.length,model.id)
  for(const [p,u,width,depth] of feet){
    assert.ok(Math.abs(dot(sub(p,centre),axis))+width/2<w/2+.01,model.id+' width')
    assert.ok(Math.abs(dot(sub(p,centre),site.v))+depth/2<d/2+.01,model.id+' depth')
  }
  const layout={base:new BatchLayout(centre),near:new BatchLayout(centre)}
  buildVenue(layout,site,12,()=>{})
  let localTop=12
  for(const name of ['base','near']){
    const b=tile[name]
    assert.equal(layout[name].n,b.n)
    assert.equal(layout[name].indices.length,b.indices.length)
    const {data,indices}=b.bake()
    assert.ok(data.every(Number.isFinite),model.id)
    assert.ok(indices.every(i=>i>=0&&i<data.length/STRIDE))
    assert.equal(indices.length%3,0)
    for(let j=1;j<data.length;j+=STRIDE)localTop=Math.max(localTop,data[j])
  }
  assert.ok(tile.base.n+tile.near.n<12000,model.id+' geometry budget')
  const points=[],indices=[]
  venueSkyline(site,12,centre,(...p)=>points.push(p)-1,indices)
  assert.ok(points.length>0&&points.length<1000,model.id)
  assert.ok(indices.every(i=>i>=0&&i<points.length),model.id)
  assert.ok(points.every(p=>p.every(Number.isFinite)),model.id)
  const max=Math.max(...points.map(p=>p[1]))
  assert.ok(Math.abs(localTop-max)<3.3,model.id+' distant height')
  return JSON.stringify(points.map(p=>p.slice(0,3).map(x=>Math.round(x*100))))
}

test('worship models scale to fitted sites, with different structural silhouettes and matching streamed layouts',()=>{
  const shapes=new Set()
  for(const model of worship){
    const slope=['friday','square-minaret'].includes(model.id)?0:5.07
    shapes.add(geometry(model,31,13,slope))
    geometry(model,15.5,6.5,slope*.5)
  }
  assert.equal(shapes.size,worship.length)
})

test('a real small chapel and a large mosque share the atlas door and can be entered from their street visits',()=>{
  const small=inspectVisit('bell-gable'),large=inspectVisit('friday')
  assert.ok(small.area<100&&large.area>350)
  assert.equal(small.room.hall,'nave')
  assert.equal(small.room.finish.tex,T.fir)
  assert.ok(small.room.fittings.some(f=>f.type==='lectern'))
  const bench=small.sector.fixtures.find(f=>f.room===small.room.id&&f.type==='seat')
  assert.ok(bench)
  const space=new Space(),{door}=small,q=basis(door.p,door.u)
  space.add(small.sector)
  space.open.add(door.id)
  const spot=add(bench.p,bench.front,bench.depth*.5+.438)
  let p=q(0,.53)
  for(const end of [q(dot(sub(spot,door.p),door.u),.53),spot]){
    p=space.move(p,sub(end,p),door.y,.334)
    assert.ok(Math.hypot(...sub(p,end))<.01,'the aisle must lead to the front of the pew')
  }
  const g={space,p,y:door.y,room:small.room,yaw:0,walkView:true,message:assert.fail}
  assert.ok(sit(g,bench))
  assert.equal(g.seat.seat,bench)
  assert.ok(large.room.mats.length>=4)
  assert.ok(large.room.fittings.some(f=>f.type==='prayerNiche'))
})

test('campus and clinic structures fit both modest and large sites',()=>{
  const shapes=new Set()
  for(const model of education){
    shapes.add(geometry(model,40,18,0))
    if(model.campus)geometry(model,26,15,0)
    else geometry(model,6.4,6.4,1.63)
  }
  assert.equal(shapes.size,education.length)
})

test('a matched business point, never an incompatible tenant, selects the clinic',()=>{
  const site={id:'lot',p:rect(centre,axis,10,15),tags:{building:'retail'}}
  const roles=tenantIndex([
    {id:'lot/business',kind:'point',tags:{amenity:'dentist'}},
    {id:'lot/public',kind:'point',tags:{shop:'florist'}}
  ])
  const role=roles.get(site.id)
  assert.equal(role,'dentist')
  assert.equal(venueSite(site,roofPlan(site),role)?.model.id,'dental')
  assert.equal(venueSite(site,roofPlan(site),role,0),undefined)
  assert.equal(venueSite(site,roofPlan(site),role,null,{chinese:'avenue'}),undefined)
  assert.equal(venueSite(site,roofPlan(site),null),undefined)
})

test('school practical tables accompany pupil desks and the pharmacy retains medical stock',()=>{
  const {room}=inspectVisit('observatory')
  const {room:chemist}=inspectVisit('chemist')
  assert.ok(room.fittings.some(f=>f.practical))
  assert.ok(room.fittings.some(f=>f.type==='pupilDesk'))
  assert.equal(chemist.business,'pharmacy')
  assert.equal(chemist.workplace.kind,'medical')
})

test('community buildings fit their lease and preserve the same profiles in the distant city',()=>{
  const forms=new Set()
  for(const model of community){
    const {w,d}=model.lease
    geometry(model,w,d,1.97)
    forms.add(geometry(model,25,15,0))
  }
  assert.equal(forms.size,community.length)
})

test('leased premises leave every named, occupied, purpose-built or multi-parcel site alone',()=>{
  const {parcel}=buildingVisits.get('building-cinema')
  const f={p:rect(centre,axis,25,16),id:parcel,tags:{building:'commercial'}}
  const select=(tags={},changes={})=>venueSite({...f,tags:{...f.tags,...tags},...changes},roofPlan(f),null,null,null,true)
  assert.ok(select()?.model.lease)
  assert.equal(venueSite(f,roofPlan(f),null,0,null,true),undefined)
  assert.equal(venueSite(f,roofPlan(f),null,null,null,false),undefined)
  for(const tags of [{name:'Florist'},{shop:'florist'},{office:'yes'},{historic:'hotel'},{amenity:'police'},{building:'apartments'},{'elsewhere:fabric':'terrace'}])
    assert.equal(select(tags),undefined)
  for(const parcel of [{split:true},{propertyId:'unit'},{wing:{}},{campus:{}},{port:{}},{isle:{}},{airportId:'gate'}])
    assert.equal(select({},parcel),undefined)
})

function furnitureSet(sizes,draw){
  for(const [type,[w,d,h]] of Object.entries(sizes)){
    const b=new Batch([0,0]),layout=new BatchLayout([0,0]),f={type,p:[0,0],u:[1,0],w,d,h}
    draw(b,f,0);draw(layout,f,0)
    assert.ok(b.n>12&&b.n<8000,type+' geometry budget')
    assert.equal(layout.n,b.n)
    assert.equal(layout.indices.length,b.indices.length)
    const {data}=b.bake()
    assert.ok(data.every(Number.isFinite),type)
    for(let i=0;i<data.length;i+=STRIDE){
      assert.ok(Math.abs(data[i])<=w*.5+.067,type+' width')
      assert.ok(Math.abs(data[i+2])<=d*.5+.067,type+' depth')
      assert.ok(data[i+1]>=-.068&&data[i+1]<=h+.067,type+' height')
    }
  }
}

test('purpose-built civic fittings use their actual collision envelopes',()=>{
  furnitureSet(civicSizes,civicPiece)
})

test('the picture palace has a working entrance, screen and usable seating',()=>{
  const {room,sector}=inspectVisit('cinema')
  assert.equal(room.business,'cinema')
  assert.equal(room.hall,'community')
  assert.ok(room.fittings.some(f=>f.type==='cinemaScreen'))
  assert.ok(room.fittings.some(f=>f.type==='theatreSeat'))
  assert.ok(sector.fixtures.some(f=>f.type==='seat'&&f.room===room.id))
})

test('hospital equipment belongs to the correct department and every patient bay is counted',()=>{
  for(const id of ['emergency','children']){
    const {room}=inspectVisit(id)
    assert.ok(room.fittings.some(f=>f.careCart===id))
    assert.ok(room.fittings.some(f=>f.department===id&&f.type==='bed'))
    assert.equal(room.workplace.suites,room.fittings.filter(f=>f.type==='bed').length)
  }
  const {room}=inspectVisit('optician')
  assert.ok(room.fittings.some(f=>f.dispensary==='optician'&&f.opticalCase))
})

test('sports buildings retain different silhouettes and use collision-sized equipment',()=>{
  const forms=new Set()
  for(const model of sports){
    const {w,d}=model.lease
    geometry(model,w,d,2.286)
    forms.add(geometry(model,25,15,0))
  }
  assert.equal(forms.size,sports.length)
  furnitureSet(sportSizes,sportPiece)
})

test('the gymnasium keeps a clear practice court and solid rim supports',()=>{
  const {room,sector}=inspectVisit('gymnasium')
  assert.equal(room.business,'sports_hall')
  assert.ok(room.court)
  assert.ok(room.fittings.some(f=>f.type==='hoopStand'))
  assert.ok(room.fittings.some(f=>f.type==='ballRack'))
  assert.ok(sector.solids.some(f=>f.entity?.includes('hoopStand')))
})

test('street views simplify hall equipment and restore it at the entrance, on balconies and in photos',()=>{
  for(const id of ['gymnasium','mall','studio','cinema','planetarium','theatre','courthouse',
    'climbing','billiards','arcade','bell-gable','friday']){
    const {room,sector,door,seed,point,space}=inspectVisit(id)
    const g=new Game({seed,p:point,centre:point,yaw:0},{mode:'explore'})
    g.space=space
    const view=Object.assign(Object.create(View.prototype),{
      origin:sector.origin,quality:2,count:0,scene:new Scene(),interiors:new Map(),
      tiles:new Map([[sector.key,{d:{rooms:[room]},group:{visible:true}}]])
    })
    const draw=(p,active=null,lights=[])=>{
      g.p=p;g.room=active
      view.count++
      view.roomDetails(g,lights)
      return view.interiors.get(room)
    }
    const [x,z,,end]=room.box,outside=d=>[x-d,(z+end)/2]
    const street=draw(outside(11)),approach=[],depart=[]
    assert.ok(street.coarse,id+' street detail')
    assert.ok(street.mesh.geometry.index.count<=10500*3,id+' street budget')
    assert.equal(draw(outside(8),null,approach),street,id+' hysteresis approaching')
    const near=draw(add(door.p,door.out,1))
    assert.equal(near.coarse,false,id+' entrance')
    assert.ok(near.mesh.geometry.index.count>street.mesh.geometry.index.count,id+' close detail')
    assert.equal(draw(add(door.p,door.out,-1),room),near,id+' occupied floor')
    assert.equal(draw(outside(8),null,depart),near,id+' hysteresis leaving')
    assert.ok(approach.length,id+' indoor lights')
    assert.deepEqual(approach,depart,id+' lighting at the same distance')
    assert.ok(draw(outside(11)).coarse,id+' leaving')
    g.photo=true
    assert.equal(draw(outside(11)).coarse,false,id+' photo detail')
    g.photo=false
    if(room.gallery){
      const deck=space.level(room,1)
      assert.equal(draw(deck.door,deck).coarse,false,id+' view down from balcony')
      assert.equal(view.interiors.get(deck).coarse,false,id+' balcony')
    }
  }
})

test('factory and depot machinery, small roofs and large roofs keep distinct fitted profiles',()=>{
  const forms=new Set()
  for(const model of industry){
    geometry(model,12,10,0)
    forms.add(geometry(model,36,23,0))
  }
  assert.equal(forms.size,industry.length)
  furnitureSet(machineSizes,(m,f,y)=>machinePiece(m,{...f,machine:f.type},y))
})

test('industrial additions respect the actual company, authored roof and stock key',()=>{
  const {room,sector}=inspectVisit('frame-shop')
  assert.equal(companies[room.company].business,'bicycle')
  assert.equal(room.business,'bicycle')
  assert.ok(room.fittings.some(f=>f.machine==='frame-shop'))
  assert.ok(sector.containers.some(c=>c.id===room.id+'/shelf'&&c.company===room.company))
  const site={id:'works/lot4-0',p:rect(centre,axis,32,24),tags:{building:'industrial','roof:shape':'flat'}}
  const forType=tags=>venueSite({...site,tags:{...site.tags,...tags}},roofPlan(site),null,room.company)
  assert.equal(forType({})?.model.id,'frame-shop')
  assert.equal(venueSite({...site,p:rect(centre,axis,23,14)},roofPlan(site),null,room.company),undefined)
  assert.equal(forType({building:'warehouse'})?.model.id,'cycle-depot')
  assert.equal(forType({'roof:shape':'sawtooth'}),undefined)
  assert.equal(venueSite(site,roofPlan(site),'bicycle',null),undefined)
})

test('industrial streets keep ordinary neighbours between plants without changing the employer',()=>{
  for(const model of industry){
    const company=companies.findIndex(c=>c.business===model.work)
    const tags={building:model.storehouse?'warehouse':'industrial'}
    const select=(index,area)=>factoryModel({id:'block/lot3-'+index,tags},{w:20,d:area/20},company)
    assert.equal(select(0,model.minArea-1),undefined,model.id)
    assert.equal(select(0,model.minArea),model,model.id)
    assert.equal(select(1,950),undefined,model.id)
    assert.equal(select(2,1500),['sorting','cannery'].includes(model.id)?undefined:model,model.id)
    assert.equal(select(3,391),model.id==='spares'?model:undefined,model.id)
  }
})

test('farm roof support interpolates each visible slope, including the gambrel shoulders',()=>{
  const forms=new Set()
  for(const model of farms){
    const w=17,d=model.house?11:23,p=rect(centre,axis,w,d)
    forms.add(geometry(model,w,d,0))
    const site={...rectangle({p}),model,rise:0},room={top:11,p}
    const tile={base:new Batch(centre),near:new Batch(centre)}
    buildVenue(tile,site,room.top,()=>{},room)
    assert.equal(room.roof.shape,'farm')
    const {u,v,bays}=room.roof
    for(const {x,profile} of bays)for(let i=1;i<profile.length;i++){
      const [a,h]=profile[i-1],[b,k]=profile[i]
      for(const t of [.1,.49,.89]){
        const p=add(add(centre,u,x+a+(b-a)*t),v,1.34)
        const expected=room.top+h+(k-h)*t
        assert.ok(Math.abs(roofHeight(room,p)-expected)<.001,model.id)
        assert.equal(roofClear(room,p,0),true)
      }
    }
  }
  assert.equal(forms.size,farms.length)
})

test('farm workshops keep distinct materials and light the matching ceiling fixtures',()=>{
  const finishes=new Set()
  for(const {id} of farms){
    const finish=occupiedFinish({venue:id,workplace:{kind:'farm'},finish:{}})
    assert.ok(Number.isInteger(finish.tex)&&Number.isInteger(finish.wall))
    finishes.add([finish.tex,finish.wall,finish.color].join('/'))
  }
  assert.equal(finishes.size,farms.length)
  for(const [id,tex,wall,cold] of [['gambrel',T.fir,T.boards,false],['dairy',T.terrazzo,T.wallTile,true]]){
    const {room}=inspectVisit(id)
    assert.equal(room.finish.tex,tex)
    assert.equal(room.finish.wall,wall)
    assert.equal(room.workplace.industrial,cold)
    const lights=room.luminaires.filter(l=>l.kind==='panel')
    assert.ok(lights.length>0)
    for(const l of lights){
      assert.equal(l.cold,cold)
      assert.ok(Math.abs(l.h-(room.stairs?.ceiling||2.92)+(cold?.224:.084))<.001)
    }
  }
})

test('farm doors follow the two-sided grip, threshold and hinge dimensions',()=>{
  for(const {id} of farms){
    const {data,indices}=farmLeaf(id)
    assert.ok(data.every(Number.isFinite))
    assert.ok(indices.every(i=>i>=0&&i<data.length/STRIDE))
    let sides=0
    for(let i=0;i<data.length;i+=STRIDE){
      assert.ok(data[i]>=-.001&&data[i]<=1.421)
      assert.ok(data[i+1]>=-.001&&data[i+1]<=doorHeight+.001)
      assert.ok(Math.abs(data[i+2])<.16)
      if(data[i+8]===T.brass&&Math.abs(data[i+2])>.099)sides|=data[i+2]>0?1:2
    }
    assert.equal(sides,3)
  }
  const {room,door}=inspectVisit('mill')
  assert.equal(door.farmLeaf,'mill')
  assert.ok(room.fittings.some(f=>f.machine==='mill'))
  assert.equal(room.roof.shape,'farm')
})

test('mall shop units and water feature have collision-sized models',()=>{
  geometry(mall,18,14,0)
  geometry(mall,31,24,4.65)
  const {mallKiosk:size,...features}=mallSizes
  furnitureSet(features,mallFeature)
  for(let vendor=0;vendor<6;vendor++)
    furnitureSet({mallKiosk:size},(m,f,y)=>mallKiosk(m,{...f,vendor},y,0,false))
})

test('shop counters, two-storey atrium, guarded deck and working tap at the shopping mall',()=>{
  const {space,room,sector}=inspectVisit('mall')
  const deck=space.level(room,1),bay=deck.gallery
  assert.ok(bay?.deck)
  assert.deepEqual(room.gallery.ring,bay.ring)
  assert.equal(deck.hall,'community')
  assert.equal(deck.counter,false)
  assert.ok(deck.fittings.filter(f=>f.type==='mallKiosk').length>=6)
  assert.ok(roomBatch(deck).data.every(Number.isFinite))
  if(room.stairs.levels>2)assert.ok(!space.level(room,2).gallery)
  const {p,u,w,d,ring}=bay,q=basis(p,u)
  assert.equal(space.cast(p,room.y+1.68,p,deck.y+1.68),1)
  for(const a of [q(0,-d*.5-.69),q(w*.5+.72,0)])assert.ok(space.cast(a,room.y+1.68,a,deck.y+1.68)<1)
  assert.equal(space.ground(p,deck.y),room.y)
  for(const [i,a] of ring.entries())assert.ok(space.solid(middle(a,ring[(i+1)%4]),deck.y,.334))
  const vendors=sector.containers.filter(f=>f.counter&&f.room===room.id)
  assert.equal(new Set(vendors.map(f=>f.place)).size,6)
  const counters=room.fittings.filter(f=>f.type==='mallKiosk')
  assert.equal(counters.length,vendors.length)
  for(const [i,stall] of counters.entries()){
    const p=add(stall.p,normal(stall.u),1.717)
    assert.ok(!space.solid(p,room.y,.33,1.71),'inaccessible shop '+i)
    assert.equal(localCounter({p,y:room.y,room,space})?.id,vendors[i].id)
  }
  const tap=sector.fixtures.find(f=>f.room===room.id&&f.type==='water')
  assert.ok(tap)
  const a=add(tap.p,normal(room.u),.91)
  assert.equal(space.cast(a,room.y+1.2,tap.p,tap.y+.26,.025),1)
})

test('public services keep their occupant, original counter and a working floor around the equipment',()=>{
  const shapes=new Set()
  for(const model of services){
    geometry(model,8.5,12.4,1.63)
    shapes.add(geometry(model,25,17,0))
    const {room,sector,door}=inspectVisit(model.id)
    assert.equal(door.venueLeaf,model.id)
    assert.equal(room.business,model.role)
    assert.ok(room.fittings.some(f=>f.machine===model.id),model.id)
    const shelf=sector.containers.find(f=>f.id===room.id+'/shelf')
    assert.equal(shelf?.name,room.name)
    assert.equal(shelf.counter,model.role==='bank'||model.role==='post_office')
  }
  assert.equal(shapes.size,services.length)
})

test('opening service doors and both handles fit the whole doorway',()=>{
  for(const {id,home,field,waystation} of [...services,...homes,...stations,...transport,...waystations,...shops]){
    const w=home||field||waystation||id==='air-cargo'?1.42:1.83,{data}=venueDoor(id,w)
    assert.ok(data.every(Number.isFinite))
    let grips=0
    for(let i=0;i<data.length;i+=STRIDE){
      const x=data[i],y=data[i+1],z=data[i+2]
      assert.ok(x>-.001&&x<w+.001&&y>-.001&&y<doorHeight+.001&&Math.abs(z)<.16,id)
      if(Math.abs(x-(w-.199))<.144&&Math.abs(y-1.141)<.04&&Math.abs(z)>.102)grips|=z>0?1:2
    }
    assert.equal(grips,3)
  }
})

test('new homes retain the mapped address, residential access and domestic interiors',()=>{
  const shapes=new Set()
  for(const model of homes){
    geometry(model,7.65,8.7,model.id==='villa'?0:1.93)
    shapes.add(geometry(model,15,18,model.id==='villa'?0:3.55))
    const {room,door,sector}=inspectVisit(model.id)
    assert.equal(door.venueLeaf,model.id)
    assert.equal(door.store,false)
    assert.equal(door.w,1.42)
    assert.equal(room.business,'detached')
    assert.notEqual(door.name,model.title)
    assert.ok(room.fittings.some(f=>f.type==='bed'))
    assert.ok(sector.fixtures.some(f=>f.room===room.id&&f.type==='bed'))
    assert.ok(sector.fixtures.some(f=>f.room===room.id&&f.type==='water'))
  }
  assert.equal(shapes.size,homes.length)
})

test('a home upgrade requires the existing material and roof, without tenants or a special lot',()=>{
  const {parcel}=buildingVisits.get('building-townhouse')
  const f={id:parcel,p:rect(centre,axis,10,16),tags:{building:'detached','building:levels':'3',
    'building:material':'brick','roof:shape':'gabled'}}
  const select=(tags={},features={})=>venueSite({...f,tags:{...f.tags,...tags},...features},roofPlan(f))
  assert.equal(select()?.model.id,'townhouse')
  assert.equal(select({'roof:shape':'hipped'}),undefined)
  assert.equal(select({name:'House of the Seven Springs'}),undefined)
  assert.equal(select({building:'apartments'}),undefined)
  assert.equal(select({shop:'books'}),undefined)
  assert.equal(select({'elsewhere:fabric':'terrace'}),undefined)
  assert.equal(select({},{wing:{}}),undefined)
})

test('field stations fit working farmyards and keep their receiving counters and equipment',()=>{
  const shapes=new Set()
  for(const model of stations){
    shapes.add(geometry(model,17,10,0))
    geometry(model,11.5,7.4,0)
    const {room,sector,door}=inspectVisit(model.id)
    assert.match(room.id,/\/farm\d+\/(shed|store)$/)
    assert.equal(door.venueLeaf,model.id)
    assert.ok(room.fittings.some(f=>f.machine===model.id),model.id)
    assert.ok(sector.containers.some(c=>c.id===room.id+'/shelf'))
    if(['seed-bank','solar-power','sawmill'].includes(model.id)){
      assert.equal(room.roof.shape,'farm')
      assert.ok(roofHeight(room,room.center)>room.top)
    }
    const f={id:'city/shed',tags:{building:'shed'},p:room.p}
    assert.equal(venueSite(f,roofPlan(f)),undefined)
  }
  assert.equal(shapes.size,stations.length)
})

test('toolboxes and pickups stay on tables and never balance above machine housings',()=>{
  const room={id:'shed',workplace:{},fittings:[{type:'table',machine:'sawmill'}]}
  const mesh=new Batch([0,0])
  dressFurniture(mesh,room,{scene:'hardware'})
  assert.equal(mesh.n,0)
  placeFind({loot:()=>assert.fail('unsupported pickup')},room,'hardware')
})

test('the airport freight hall retains its employer, central door and curved supporting spans',()=>{
  geometry(transport[0],81,75,0)
  const {room,door,sector}=inspectVisit('air-cargo')
  assert.equal(room.p.length,4)
  assert.equal(door.venueLeaf,'air-cargo')
  assert.equal(room.roof.bays.length,2)
  assert.ok(room.fittings.some(f=>f.machine==='air-cargo'))
  assert.equal(companies[room.company].name,room.name)
  assert.ok(sector.containers.some(c=>c.id===room.id+'/shelf'&&c.company===room.company))
})

test('day and night services use separate shop and motel doors at the same highway stop',()=>{
  geometry(transport[1],10,8,0)
  geometry(transport[2],13,9,0)
  const {room:motel}=inspectVisit('motel')
  const {room:shop}=inspectVisit('service-station')
  assert.equal(motel.id.split('/room/')[0],shop.id.split('/kiosk')[0])
  assert.equal(motel.layout,'motel')
  assert.ok(motel.fittings.some(f=>f.type==='bed'))
  assert.ok(motel.zones.some(z=>z.role==='bathroom'&&z.door))
  assert.equal(shop.business,'convenience')
  assert.ok(shop.fittings.some(f=>f.machine==='service-station'))
  assert.ok(shop.counter)
})

test('dry shelters have working domestic facilities and station buildings keep public seating and equipment',()=>{
  const roofs=new Set()
  for(const model of waystations){
    const {id,w,d,type}=model
    roofs.add(geometry(model,w,d,0))
    const {room,door}=inspectVisit(id)
    assert.equal(room.business,type)
    assert.equal(door.venueLeaf,id)
    assert.equal(room.roof.shape,'farm')
    assert.ok(roofHeight(room,room.center)>room.top)
    const has=type=>room.fittings.some(f=>f.type===type)
    if(type==='cabin'){
      assert.ok(has('bed')&&has('kitchen')&&has('desk'))
      assert.ok(room.zones.some(z=>z.role==='bathroom'&&z.door))
    }else{
      assert.ok(has('counter')&&has('noticeboard')&&has('couch'))
      assert.ok(room.fittings.some(f=>f.machine===id))
    }
    const f={id:room.id,p:room.p,tags:{name:model.title,building:type}}
    assert.equal(venueSite(f,roofPlan(f)),undefined)
  }
  assert.equal(roofs.size,4)
})

test('high street designs keep each mapped business, its stock counter, name and opening',()=>{
  const shapes=new Set()
  for(const model of shops){
    const {role,id}=model
    const large=id==='supermarket'
    geometry(model,large?20:8.5,large?17:11.312,0)
    shapes.add(geometry(model,26,18,4.21))
    const {room,door,sector}=inspectVisit(id)
    assert.equal(room.business,role)
    const t=door.tags
    assert.equal(t.shop||t.amenity||t.tourism,role)
    assert.equal(room.name,t.name)
    assert.equal(door.venueLeaf,id)
    assert.ok(sector.labels.some(l=>l.text===t.name))
    assert.ok(room.counter)
    assert.ok(room.fittings.some(f=>f.machine===id))
  }
  assert.equal(shapes.size,shops.length)
})

test('a vacant site, a chain or a traditional frontage never receives the local retailer’s model',()=>{
  const f={id:'high-street/7',p:rect(centre,axis,15,12),tags:{building:'retail','roof:shape':'gabled','building:levels':'2'}}
  assert.equal(venueSite(f,roofPlan(f)),undefined)
  assert.equal(venueSite(f,roofPlan(f),'florist',2),undefined)
  assert.equal(venueSite(f,roofPlan(f),'bakery',undefined,{medina:true}),undefined)
  assert.equal(venueSite({...f,tags:{...f.tags,'elsewhere:fabric':'manor'}},roofPlan(f),'bakery'),undefined)
  assert.equal(venueSite(f,roofPlan(f),'supermarket'),undefined)
})

test('the hotel has a sheltered entrance and usable beds on every floor of its named address',()=>{
  const {room,sector,space,door}=inspectVisit('hotel')
  assert.ok(door.awning.depth>2&&door.shopLamp)
  assert.ok(room.stairs.levels>=3)
  for(let i=0;i<room.stairs.levels;i++){
    const floor=space.level(room,i)
    assert.equal(floor.workplace.kind,'hotel')
    const rooms=floor.zones.filter(z=>z.role==='bedroom'&&z.door)
    const beds=floor.fittings.filter(f=>f.type==='bed')
    const fixtures=i?floor.fixtures:sector.fixtures.filter(f=>f.room===room.id)
    assert.equal(rooms.length,floor.workplace.suites)
    assert.ok(rooms.length>=2&&beds.length>=rooms.length)
    assert.equal(fixtures.filter(f=>f.type==='bed').length,beds.length)
    assert.ok(roomBatch(floor).data.every(Number.isFinite))
  }
})

test('industrial stock drops small parts at street distance and packages never carry evacuation notices',()=>{
  for(const {id} of industry){
    const [w,d,h]=machineSizes[id]
    const f={type:'table',machine:id,p:[0,0],u:[1,0],w,d,h}
    let near
    for(const coarse of [false,true]){
      const batch=new Batch([0,0]),layout=new BatchLayout([0,0])
      for(const m of [batch,layout]){
        m.coarse=coarse
        machinePiece(m,f,0)
      }
      assert.equal(layout.n,batch.n,id)
      const {data,indices}=batch.bake()
      assert.equal(layout.indices.length,indices.length,id)
      assert.ok(indices.length>0&&indices.every(i=>i<batch.n),id)
      if(coarse)assert.ok(indices.length<near,id)
      else near=indices.length
      for(let i=0;i<data.length;i+=STRIDE){
        assert.notEqual(data[i+8],T.paper,id)
        assert.ok(Math.abs(data[i])<=w/2&&Math.abs(data[i+2])<=d/2,id+' footprint')
        assert.ok(data[i+1]>=0&&data[i+1]<=h,id+' height')
      }
    }
  }
})

test('large food and cargo halls keep stocked trading floors within the workplace drawing budgets',()=>{
  for(const id of ['cold-store','cannery','air-cargo']){
    const {room}=inspectVisit(id)
    assert.ok(room.fittings.some(f=>f.machine===id))
    assert.ok(room.fittings.some(f=>f.type==='market'&&f.produce))
    const full=roomBatch(room),street=roomBatch(room,false,undefined,0,undefined,{coarse:true})
    assert.ok(full.indices.length<3*65000,id+' inside')
    assert.ok(street.indices.length<3*10500,id+' street')
  }
})
