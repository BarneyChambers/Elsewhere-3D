import {driveStep} from '../src/chassis.js'
import {contactPlane} from '../src/cycles/contact.js'
import {layer} from '../src/ground.js'
import {vehicleFit,runningGear} from '../src/vehicle-surface.js'
import {coachPlan} from '../src/coach/plan.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {contactLoads} from '../src/tyres.js'
import {paceWindow} from '../src/pace-window.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {mapRecords} from '../src/tiles.js'
import {roadSurfaces,portalLength} from '../src/road-profile.js'
import {roadContact,roadSamples} from '../src/road-grip.js'

test('each road material has a distinct feel and supports tyre changes and weather',()=>{
  const readings=new Set()
  for(const roadSurface of roadSurfaces){
    const g=world(),d=g.space.get([0,0])
    d.roads.push({p:[[0,-10],[0,10]],tags:{highway:'primary'},roadSurface})
    const lane=roadContact(g.space,[0,0],false,false)
    readings.add([lane.grip,lane.drag,lane.bump].join('/'))
    const wet=roadContact(g.space,[0,0],false,true)
    assert.equal(wet.name,lane.name==='gravel'?'mud':lane.name)
    assert.equal(roadContact(g.space,[0,0],true,false).name,'snow')
    const v={u:[0,1],p:[0,0],y:0,trail:true,chains:true}
    const sample=roadSamples(g,v,{z:1,axle:[-1.4,1.4]},1.15)
    assert(Number.isFinite(sample.grip)&&Number.isFinite(sample.drag))
    assert.equal(sample.label,lane.label)
  }
  assert.equal(readings.size,roadSurfaces.length)
})
test('tyres retain the same road finish on both sides of a tile seam',()=>{
  const f={id:'link',kind:'line',p:[[68,-25],[68,25]],box:[68,-25,68,25],tags:{highway:'motorway',lanes:'4'},roadSurface:'concrete'}
  const g=world()
  for(const i of [0,1]){
    const d=flat(i,0)
    d.features=mapRecords([f],[128*i-64,-64,128*i+64,64])
    g.integrate(d)
  }
  for(const x of [63.9,64.1])assert.equal(roadContact(g.space,[x,0],false,false).label,'Concrete')
})

// Same-width crossings, wider unpaved service roads and partially wet
// verges distinguish the painted road from the first mapped segment.
function crossing(ways,wet=1,speed=0,x=0){
  const g=world({mode:'explore'}),d=g.space.get([0,0])
  d.env={biome:'forest'}
  d.roads.push(...ways)
  g.wet=wet
  const v=g.vehicles.car={id:'car',p:[x,0],u:[0,-1],y:0,yaw:0,model:0,v:speed,hp:100,fuel:95,modified:true}
  g.driving=v.id
  g.reindex()
  return {v,g,read:()=>roadSamples(g,v,vehicleFit[0])}
}
const paved={kind:'line',tags:{highway:'primary',sidewalk:'no',width:6},roadSurface:'asphalt',p:[[0,-56],[0,56]]}
const loose={kind:'line',tags:{highway:'service',width:11},roadSurface:'gravel',p:[[-47,0],[47,0]]}

test('wet paved traffic lanes keep the painted top surface where a wider gravel exit overlaps',()=>{
  assert.ok(layer(paved)>layer(loose))
  for(const wet of [0,1])for(const ways of [[paved,loose],[loose,paved]]){
    const mixed=crossing(ways,wet,0),control=crossing([paved],wet)
    for(const state of [mixed,control])driveStep(state.g,{},1/60)
    assert.equal(mixed.v.surface,'asphalt')
    assert.deepEqual(mixed.read().patch.map(s=>s.name),['asphalt','asphalt','asphalt','asphalt'])
    assert.equal(mixed.v.grip,control.v.grip)
    for(const state of [mixed,control]){
      state.v.v=9
      for(let i=0;i<20;i++)driveStep(state.g,{s:true},1/60)
    }
    assert.ok(mixed.v.v<9&&mixed.v.v>0)
    assert.equal(mixed.v.v,control.v.v)
    assert.equal(mixed.v.surface,'asphalt')
  }
  const dry=crossing([loose],0).read(),wet=crossing([loose]).read()
  assert.equal(dry.surface,'gravel')
  assert.equal(wet.surface,'mud')
  assert.ok(wet.grip<dry.grip)
})
test('a car straddling a wet verge reports split grip independently of wheel order',()=>{
  const split=[-3,3].map(x=>crossing([paved],1,0,x).read())
  for(const s of split){
    assert.equal(s.patch.filter(p=>p.name==='asphalt').length,2)
    assert.equal(s.patch.filter(p=>p.name==='mud').length,2)
    assert.equal(s.label,'Mixed')
    assert.ok(s.grip>crossing([loose]).read().grip&&s.grip<crossing([paved]).read().grip)
  }
  assert.ok(Math.abs(split[0].grip-split[1].grip)<1e-10)
})

test('a bike reports both contacts at the paved edge and on the same lane in reverse',()=>{
  const {g}=crossing([paved])
  const setup={rear:-.7,front:.7,base:1.4,kit:{tyres:'Road'}}
  for(const dir of [1,-1]){
    const read=x=>contactPlane(g.space,{p:[x,0],u:[dir,0],y:0},setup,g)
    assert.equal(read(3).label,'Mixed')
    assert.equal(read(1).surface,'asphalt')
    assert.equal(read(5).surface,'mud')
  }
})

test('rain affects only the exposed axle while the car straddles a tunnel mouth',()=>{
  const tunnel={...paved,tags:{...paved.tags,tunnel:'yes'},pass:{entrance:true},structure:{start:0},
    p:[[0,-portalLength],[0,-52]]}
  const {g,v,read}=crossing([paved,tunnel])
  const entering=read()
  g.wet=0
  const dry=read()
  assert.deepEqual(entering.patch.map(s=>!!s.covered),[false,false,true,true])
  assert.equal(entering.frontGrip,dry.frontGrip)
  assert.ok(entering.rearGrip<dry.rearGrip*.84)
  v.frontLoad=.75;v.flex=[0,0,0,0]
  contactLoads(v,entering)
  assert.ok(Math.abs(entering.grip-(.75*dry.frontGrip+.25*entering.rearGrip))<1e-9)
})

test('a small street car and a full-length coach meet the wet verge at their actual track',()=>{
  for(const info of [{id:'street/89',variant:89,model:9},orderVehicle(buildOrder('Ridge','citybus',2))]){
    const {g,v}=crossing([paved],1)
    Object.assign(v,info)
    const plan=coachPlan(v),fit=runningGear(v)
    const rear=plan.tandem?(plan.axles[0]+plan.axles[1])*.5:plan.axles[0]
    const track=plan.track,donor=vehicleFit[v.model].z-.11
    assert.ok(Math.abs(donor-track)>.05)
    for(const side of [-1,1]){
      v.p[0]=side*(3-.5*(track+donor))
      const a=roadSamples(g,v,fit)
      assert.equal(a.patch.filter(p=>p.name==='mud').length,track>donor?2:0)
      assert.equal(a.label,track>donor?'Mixed':undefined)
      assert.equal(paceWindow(g,v,{kph:80}).limits[0].reason,track>donor?'Mud':'Wet road')
      for(const [i,[x,z]] of a.xy.entries()){
        assert.ok(Math.abs(Math.abs(x-v.p[0])-track)<1e-9)
        assert.equal(z,-(i<2?rear:plan.axles.at(-1)))
      }
    }
    assert.equal(fit,runningGear(v))
  }
})

test('a rainy junction on a sector seam stays paved through braking, a stop and a restart',()=>{
  const road={...paved,p:[[0,0],[128,0]],roadSurface:'worn_asphalt'}
  const crossing={...loose,p:[[64,-50],[64,50]]}
  const stop=(wet,hz)=>{
    const g=world({mode:'explore'})
    g.integrate(flat(1,0))
    for(const d of g.space.sectors.values()){
      d.env={biome:'forest'}
      d.roads.push(road,crossing)
      d.junctions=[{p:[[59,-3],[69,-3],[69,3],[59,3]],box:[59,-3,69,3],surface:'worn_asphalt'}]
    }
    const v=g.vehicles.car={id:'car',p:[40,0],u:[1,0],y:0,yaw:Math.PI/2,model:1,variant:1,v:22,hp:100,fuel:92}
    g.wet=wet;g.driving=v.id;g.reindex()
    let seam=false
    const move=keys=>{
      g.time+=1/hz;g.tick++
      driveStep(g,keys,1/hz)
      const sample=roadSamples(g,v,runningGear(v))
      if(sample.xy[0][0]<64&&sample.xy[2][0]>=64)seam=true
      assert.ok(sample.patch.every(s=>s.name==='asphalt'&&s.label==='Worn asphalt'))
      assert.equal(v.roadLabel,'Worn asphalt')
    }
    for(let i=0;i<hz*4&&v.v>.2;i++)move({s:true})
    for(let i=0;i<hz*.5;i++)move({jump:true})
    assert.equal(v.v,0)
    const distance=v.p[0]-40
    for(let i=0;i<hz;i++)move({w:true})
    assert.ok(v.v>4&&seam)
    return distance
  }
  const dry=stop(0,60),wet=stop(1,60)
  assert.ok(wet>dry+2)
  for(const hz of [30,120])assert.ok(Math.abs(stop(1,hz)-wet)<.05)
})
