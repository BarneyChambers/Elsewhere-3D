import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Color,InstancedMesh,Matrix4,Scene,ShaderMaterial} from 'three'
import {WebGLAttributes} from 'three/src/renderers/webgl/WebGLAttributes.js'
import {flat,world,input} from './fixture.mjs'
import {cars} from '../src/car-models.js'
import {assignFleet} from '../src/delivery.js'
import {carSpec,range,series,carFamilies} from '../src/range.js'
import {schemes,paintRoll,restoreModel,visiblePaint,paintName} from '../src/paint-range.js'
import {paintCode} from '../src/garage.js'
import {spawnCar} from '../src/exploration-cars.js'
import {carName} from '../src/motor-record.js'
import {adverts} from '../src/classifieds.js'
import {FleetTrim,trimPlan} from '../src/fleet-trim.js'
import {platform,shell,vehicleFit} from '../src/vehicle-surface.js'
import {installStyle,setStyle,uploadVehicle} from '../src/vehicle-style.js'
import {installDamage,setDamage} from '../src/vehicle-finish.js'
import {uploadInstances} from '../src/instance-upload.js'
import {VehicleHull} from '../src/vehicle-contact.js'
import {roadSamples} from '../src/road-grip.js'
import {handling} from '../src/tuning.js'

test('every entry has a stable number, walkable shell and individual physics on the road',()=>{
  assert.equal(range.length,300)
  assert.equal(new Set(range.map(v=>v.name)).size,300)
  assert.equal(new Set(range.map(v=>[v.tune.max,v.tune.grip,v.tune.kg].join('/'))).size,300)
  for(const [model] of carFamilies.entries())assert.equal(range.filter(v=>v.model===model).length,30)
  for(const [index,r] of range.entries()){
    assert.equal(r.number,index)
    assert.ok(r.terrain>=0&&r.terrain<=100&&r.road>=0&&r.road<=100)
    const g=world({mode:'explore'}),v=spawnCar(g,index,index%schemes.length).v
    assert.equal(series(v),r)
    assert.equal(carName(v),r.name)
    assert.equal(carSpec(v),r.tune)
    assert.equal(handling(v).max,r.tune.max)
    if(index<10)assert.equal(carSpec(v),cars[index])
    else assert.ok(r.shape.length===8&&r.shape.every(Number.isFinite))
    const deck=platform(v),curve=deck.style?.curve||[],hull=new VehicleHull(v,null,1/60)
    assert.equal(hull.length,g.space.decks.get(v.id).w*.5)
    assert.ok(hull.profile.every((p,i,a)=>!i||p[0]>a[i-1][0]),r.name)
    for(let i=2;i<curve.length;i+=2)assert.ok(curve[i]>curve[i-2],r.name)
    for(let j=-10;j<=10;j++)assert.ok(Number.isFinite(shell(deck,j*.2,0)),r.name)
    g.p=[-2,-5];g.drive(v)
    assert.equal(g.driving,v.id)
    for(let i=0;i<16;i++)g.motor({...input,w:true,a:true},1/60)
    assert.ok(v.v>0&&v.p.every(Number.isFinite)&&Number.isFinite(v.yaw),r.name)
  }
})
test('off-road tuning reaches each tyre on sand, with no second grip boost on tarmac',()=>{
  const g=world(),v={u:[0,-1],p:[0,0],model:6,y:0,trail:true},fit=vehicleFit[v.model]
  const samples=k=>roadSamples(g,v,fit,k)
  assert.equal(samples(.8).grip,samples(1.1).grip)
  g.space.get(g.p).env={biome:'desert'}
  const slow=samples(.8),fast=samples(1.1)
  assert.equal(slow.surface,'sand')
  assert.ok(slow.drag>fast.drag&&slow.grip<fast.grip)
  assert.ok(slow.patch.every((p,k)=>p.grip<fast.patch[k].grip))
})
test('independent model and finish draws survive repeat sector visits, operator paint and resprays',()=>{
  const d=flat(),seed=d.seed=427615
  d.vehicles=Array.from({length:16000},(_,i)=>({id:'dealer/'+i,model:i%4,p:[0,0]}))
  assignFleet(d)
  const found=new Set(),coats=new Set(),bands=[0,0,0,0,0]
  for(const v of d.vehicles){
    found.add(v.variant)
    if(v.operator!=null){assert.equal(visiblePaint(v),undefined);continue}
    if(v.variant<10)continue
    assert.equal(v.scheme,paintRoll(v.id,seed))
    assert.equal(paintCode(v),16)
    assert.ok(paintName(visiblePaint(v)).includes(schemes[v.scheme].name))
    coats.add(v.scheme)
  }
  assert.equal(found.size,300)
  assert.equal(coats.size,schemes.length)
  for(let i=0;i<100000;i++)bands[schemes[paintRoll('f/'+i,42)].grade]++
  for(const [i,target] of [64000,23000,9500,3000,500].entries())assert.ok(Math.abs(bands[i]-target)<target*.14)
  const choice=d.vehicles.find(v=>visiblePaint(v)?.grade===4),replica=structuredClone(choice)
  assignFleet(d)
  assert.deepEqual(choice,replica)
  choice.finish=2;choice.livery=1
  assert.equal(visiblePaint(choice),undefined)
  assert.equal(paintCode(choice),17)
  delete choice.finish
  assert.equal(visiblePaint(choice).grade,4)
  const old={id:'classic',model:5},invalid={...old,variant:299,scheme:540}
  restoreModel(invalid)
  assert.deepEqual(invalid,old)
  assert.equal(carSpec(invalid),cars[5])
})
test('exact listings distinguish two cars on one platform and exclude already driven cars',()=>{
  const g=world(),one={id:'one',model:9,variant:299,p:[1,1],scheme:50},two={...one,id:'two',variant:109,scheme:32}
  const rows=adverts(g,[one,two,one],true)
  assert.equal(rows.length,300)
  assert.deepEqual(rows[299],[one])
  assert.deepEqual(rows[109],[two])
  g.vehicles.one={...one,metres:3}
  assert.equal(adverts(g,[one,two],true)[299].length,0)
})
test('instance updates replace pending ranges and ignore an empty batch',()=>{
  const matrix=new InstancedMesh(new BufferGeometry(),new ShaderMaterial(),400).instanceMatrix
  uploadInstances(matrix,76)
  uploadInstances(matrix,2)
  assert.deepEqual(matrix.updateRanges,[{start:0,count:32}])
  const v=matrix.version
  uploadInstances(matrix,0)
  assert.deepEqual(matrix.updateRanges,[])
  assert.equal(matrix.version,v)
})
test('parked vehicles skip unchanged uploads and rebuild visible data after hidden and skipped frames',()=>{
  const geo=new BufferGeometry(),mesh=new InstancedMesh(geo,new ShaderMaterial(),400)
  installStyle(geo,400,true);installDamage(geo,400,true)
  mesh.setColorAt(0,new Color())
  const attributes=[mesh.instanceMatrix,mesh.instanceColor,...Object.values(geo.attributes)]
  // Exercise Three's actual range handling without a canvas or GPU.
  let target
  const writes=[]
  const gl=WebGLAttributes({
    createBuffer(){return {}},bindBuffer(type,b){target=b},
    bufferData(type,a){target.data=a.slice()},
    bufferSubData(type,offset,a,start=0,n=a.length){
      writes.push(n*a.BYTES_PER_ELEMENT)
      target.data.set(a.subarray(start,start+n),offset/a.BYTES_PER_ELEMENT)
    }
  })
  const render=()=>{
    writes.length=0
    for(const a of attributes){
      gl.update(a,1)
      const n=mesh.count*a.itemSize
      assert.deepEqual(gl.get(a).buffer.data.subarray(0,n),a.array.subarray(0,n))
    }
  }
  const car={model:0,variant:10,scheme:51},other={model:0,variant:20,scheme:12}
  const draw=(...cars)=>{
    mesh.count=cars.length
    cars.forEach((v,i)=>{
      mesh.setMatrixAt(i,new Matrix4().makeTranslation(v.variant,i,0))
      mesh.setColorAt(i,new Color(v.scheme))
      setStyle(mesh,i,v);setDamage(mesh,i,v)
    })
    uploadVehicle(mesh)
  }
  draw(car,other);render()
  draw(car,other);render()
  assert.deepEqual(writes,[])
  car.dents=[.5,0,0,0]
  draw(car,other);render()
  assert.deepEqual(writes,[8])
  car.chains=true
  draw(other,car)
  draw()
  draw(other)
  other.dirt=[0,1,.12,0]
  draw(other,car);render()
  assert.ok(writes.length&&writes.every(bytes=>bytes<=128))
  draw(car,other);draw(other,car);draw(other,car);render()
  assert.ok(writes.length)
  draw(other,car);render()
  assert.deepEqual(writes,[])
})
test('two shared fitting meshes cover every design and the densest near-camera load',()=>{
  const scene=new Scene(),trimMat=new ShaderMaterial(),fleet=new FleetTrim({scene,trimMat})
  for(const group of fleet.groups)assert.equal(group.material,trimMat)
  const mesh={geometry:new BufferGeometry()},paint=new Color(1,1,1)
  installStyle(mesh.geometry,1,true)
  const {bodyRoof,bodyEnds,coachAccent}=mesh.geometry.attributes
  assert.equal(bodyRoof.array.byteLength+bodyEnds.array.byteLength+coachAccent.array.byteLength,36)
  const distinct=new Set(),max=[0,0]
  for(const r of range.slice(10)){
    const v={model:r.model,variant:r.number,scheme:51},plan=trimPlan(r)
    assert.equal(plan,trimPlan(r))
    assert.ok(plan.length&&plan.every(part=>part.m.elements.every(Number.isFinite)))
    distinct.add(JSON.stringify(plan))
    setStyle(mesh,0,v)
    assert.deepEqual([...bodyEnds.array,...bodyRoof.array],r.shape.map(Math.fround))
    assert.equal(coachAccent.array[3],schemes[51].mask)
    setStyle(mesh,0,{...v,finish:0})
    assert.equal(coachAccent.array[3],0)
    fleet.clear()
    const m=new Matrix4()
    for(let i=0;i<38;i++)fleet.add(r,v,m,paint,schemes[51])
    fleet.flush()
    for(const [i,b] of fleet.groups.entries()){
      const expected=38*plan.filter(item=>+item.round===i).length
      assert.equal(b.count,expected,r.name)
      assert.equal(b.visible,!!expected)
      max[i]=Math.max(expected,max[i])
    }
  }
  assert.equal(distinct.size,290)
  assert.equal(scene.children.length,2)
  assert.ok(max.every(x=>x>0))
  fleet.clear();fleet.flush()
  assert.ok(scene.children.every(b=>!b.visible))
})
