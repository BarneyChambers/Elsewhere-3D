import {shops} from '../src/venues/high-street.js'
import {waystations} from '../src/venues/waystations.js'
import {transport} from '../src/venues/transport.js'
import {dressFurniture,placeFind} from '../src/interior-props.js'
import {stations} from '../src/venues/field-stations.js'
import {homes} from '../src/venues/homes.js'
import {venueDoor} from '../src/venues/doors.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,rect} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {buildVenue,rectangle} from '../src/venues/structure.js'
import {venueSite} from '../src/venues/sites.js'
import {doorHeight} from '../src/interaction.js'
import {roofHeight,roofClear} from '../src/roof-height.js'
import {occupiedFinish} from '../src/room-palette.js'
import {services} from '../src/venues/services.js'
import {farms} from '../src/venues/farms.js'
import {farmLeaf} from '../src/venues/farm-front.js'
import {industry,factoryModel} from '../src/venues/industry.js'
import {machineSizes,machinePiece} from '../src/venues/machines.js'
import {companies} from '../src/companies.js'
import {buildingVisits} from '../src/venues/visits.js'
import {inspectVisit} from '../tools/venue-survey.mjs'
import {centre,axis,geometry,furnitureSet} from './venue-fixture.mjs'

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
