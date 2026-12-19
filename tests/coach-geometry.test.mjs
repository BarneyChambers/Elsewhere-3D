import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Matrix4,Mesh,MeshBasicMaterial,Raycaster,Scene,ShaderMaterial,Vector3} from 'three'
import {bodies,buildOrder,orderVehicle,orderCode,readOrder} from '../src/coach/catalogue.js'
import {coachPlan,draft} from '../src/coach/plan.js'
import {getawayDriver} from '../src/getaway.js'
import {cycles} from '../src/cycles/catalogue.js'
import {wheelTurns} from '../src/cycles/rig.js'
import {assemble} from '../src/coach/assembly.js'
import {M,joint} from '../src/coach/mesh.js'
import {MotorBand} from '../src/coach/pool.js'
import {columns,writeState} from '../src/coach/finish.js'
import {sightHeight,sideHinge,doorRotation,swingPoint} from '../src/coach/mounts.js'
import {latchPoint} from '../src/boarding.js'
import {trimGeometry} from '../src/fascia.js'
import {cabins} from '../src/cabin.js'

function inspect(geo,plan,lod){
  if(!geo)return 0
  const label=plan.key+' LOD '+lod
  const {position,normal,jointData:link,surfaceData:paint}=geo.attributes
  assert.ok(Number.isFinite(geo.boundingSphere.radius)&&geo.boundingSphere.radius<13,label)
  for(const a of Object.values(geo.attributes)){
    assert.equal(a.count,position.count,label)
    const v=a.array
    for(let j=0;j<v.length;j++)if(!Number.isFinite(v[j]))assert.fail(label+' non-finite vertex')
  }
  const ix=geo.index.array
  assert.equal(ix.length%3,0,label)
  for(let i=0;i<ix.length;i+=3){
    const a=ix[i],b=ix[i+1],c=ix[i+2]
    if(Math.max(a,b,c)>=position.count)assert.fail(label+' out-of-range index')
    if(link.getW(a)!==link.getW(b)||link.getW(a)!==link.getW(c))assert.fail(label+' joint crosses triangle')
    if(paint.getX(a)!==paint.getX(b)||paint.getX(a)!==paint.getX(c))assert.fail(label+' mixed face materials')
    const u=position.getX(b)-position.getX(a),v=position.getY(b)-position.getY(a),w=position.getZ(b)-position.getZ(a)
    const x=position.getX(c)-position.getX(a),y=position.getY(c)-position.getY(a),z=position.getZ(c)-position.getZ(a)
    if((v*z-w*y)**2+(w*x-u*z)**2+(u*y-v*x)**2<1e-18)assert.fail(label+' collapsed face')
    for(const j of [a,b,c]){
      if(!normal.getX(j)&&!normal.getY(j)&&!normal.getZ(j))assert.fail(label+' missing normal')
    }
  }
  return ix.length/3
}
test('all body builders emit finite indexed geometry, grounded wheels and consistent pivots at three detail levels',()=>{
  let near=0,middle=0,far=0
  for(const {key} of bodies){
    const p=draft(buildOrder('Field',key))
    const totals=[]
    for(let lod=0;lod<3;lod++){
      const {solid,glass}=assemble(p,lod)
      totals.push(inspect(solid,p,lod)+inspect(glass,p,lod))
      const {jointData:link,position:pos}=solid.attributes
      const hubs=new Map()
      for(let i=0;i<link.count;i++){
        const k=link.getW(i)
        if(k===joint.wheel){
          const code=link.getX(i)+' '+link.getZ(i)
          hubs.set(code,Math.min(hubs.get(code)??Infinity,pos.getY(i)))
        }else if(k===joint.door){
          if(Math.abs(link.getX(i)-p.doorA)>.001||Math.abs(link.getY(i)-(p.hingeY??0))>.001||
            Math.abs(Math.abs(link.getZ(i))-(p.hingeZ??p.w))>.001)assert.fail(key+' broken hinge')
        }
      }
      assert.equal(hubs.size,p.axles.length*2-(key==='trike'?1:0),key)
      for(const ground of hubs.values())assert.ok(ground>-.02&&ground<.098,key+' floating wheel')
      if(lod===2)assert.equal(glass,null)
      solid.dispose();glass?.dispose()
    }
    assert.ok(totals[0]>totals[2]&&totals[2]>100,key)
    near+=totals[0];middle+=totals[1];far+=totals[2]
  }
  assert.ok(middle<near*.55)
  assert.ok(far<middle*.4)
})
test('every bike keeps its rolling radius, steering and pedal pivots through three detail levels',()=>{
  let close=0,middle=0,far=0
  for(const {key} of cycles){
    const order=buildOrder('Field',key),p=draft(order),v=orderVehicle(order)
    const counts=[]
    for(let lod=0;lod<3;lod++){
      const {solid,glass}=assemble(p,lod)
      counts.push(inspect(solid,p,lod)+inspect(glass,p,lod))
      const {position, jointData:j}=solid.attributes
      const floor=new Map(),parts=new Set()
      for(let i=0;i<position.count;i++){
        const k=j.getW(i)
        parts.add(k)
        if(k===joint.front||k===joint.rear||k===joint.sidecar){
          floor.set(k,Math.min(floor.get(k)??Infinity,position.getY(i)))
          const [x,y]=k===joint.front?p.hubFront:p.hubRear
          if(Math.abs(j.getY(i)-y)>.001||k!==joint.sidecar&&Math.abs(j.getX(i)-x)>.001)
            assert.fail(key+' shifted axle')
        }
      }
      assert.equal(floor.size,p.sidecar?3:2,key)
      for(const value of floor.values())assert(Math.abs(value)<.008,key+' tyre height')
      if(!lod){
        assert(parts.has(joint.fork))
        assert.equal(parts.has(joint.tiller),p.cargoFork)
        assert.equal(parts.has(joint.crank),p.pedal,key)
        assert.equal(parts.has(joint.pedal),p.pedal,key)
      }
      solid.dispose();glass?.dispose()
    }
    assert(counts[2]<counts[1]&&counts[1]<counts[0]&&counts[0]<18000,key+' triangle budget')
    close+=counts[0];middle+=counts[1];far+=counts[2]
    Object.assign(v,{crank:1.14,travel:16.37,wheelAngle:-.299,v:12.75,rpm:91,gear:4})
    const state=new Float32Array(columns*4)
    writeState(state,0,p,v,{running:true,driver:true,cockpit:true})
    assert(state.every(Number.isFinite))
    assert.deepEqual(state.slice(20,24),new Float32Array(wheelTurns(p,v,true)))
    assert(Math.abs(state[28]-45.9)<.001)
    assert.equal(state[30],4)
    assert.equal(state[32],1)
    assert.equal(state[55],2)
    writeState(state,0,p,v)
    assert.equal(state[32],0)
  }
  assert(middle<close*.56)
  assert(far<middle*.39)
})
test('a seed rebuilds identical parts, including its wreck. Repainting leaves every vertex in place',()=>{
  for(const key of ['sedan','supercar','military','pickup','ambulance','brass','citybus']){
    const order=buildOrder('Ember',key)
    for(const wreck of [false,true]){
      const p=draft(order,{wreck})
      const a=assemble(p),b=assemble(draft({...order,scheme:17},{wreck}))
      for(const part of ['solid','glass']){
        const geo=a[part],other=b[part]
        if(!geo){assert.equal(other,null);continue}
        assert.deepEqual(geo.index.array,other.index.array)
        for(const [k,attr] of Object.entries(geo.attributes))assert.deepEqual(attr.array,other.attributes[k].array,key+' '+k)
        if(wreck)inspect(geo,p,0)
        geo.dispose();other.dispose()
      }
    }
  }
})
test('articulated loads, wheel joints, cabin controls, glazing, emergency and working lights are emitted',()=>{
  const types=new Set(),pivots=new Set()
  for(const key of ['pickup','police','ambulance','citybus','wrecker','supercar','plough','outfit','cargo']){
    const {solid,glass}=assemble(draft(buildOrder('1',key)))
    for(const geo of [solid,glass]){
      if(!geo)continue
      const {surfaceData:paint,jointData:links}=geo.attributes
      for(let i=0;i<paint.count;i++){
        types.add(paint.getX(i))
        pivots.add(links.getW(i))
      }
      geo.dispose()
    }
  }
  for(const key of ['paint','glass','screen','letter','plate','head','tail','left','right','reverse','blue','beacon','amber'])assert.ok(types.has(M[key]),key)
  assert.deepEqual(pivots,new Set(Object.values(joint)))
})
test('door leaves, glass and the reaching hand follow the selected hinge on both sides',()=>{
  for(const hinge of [1,2,3])for(const stance of [0,1,2,3]){
    const order={...buildOrder('1069','supercar'),spec:{hinge,...stance&&{stance}}}
    assert.deepEqual(readOrder(orderCode(order)),order)
    const p=draft(order),v=orderVehicle(order)
    const data=new Float32Array(columns*4)
    writeState(data,0,p,v,{left:-1.13,right:1.13})
    const motion=p.motion??sideHinge
    assert.deepEqual(data.slice(60),new Float32Array(motion))
    for(const side of [-1,1]){
      const angle=side*1.13
      const params=doorRotation(p.motion,side,angle)
      const y=p.hingeY??0,z=side*(p.hingeZ??p.w)
      const hub=new Vector3(p.doorA,y,z)
      const q=new Vector3(p.doorB+.151,p.sill-.127,(p.w+.021)*side).sub(hub)
      const actual=new Vector3(...swingPoint(...q.toArray(),params)).add(hub)
      const expected=q.applyAxisAngle(new Vector3(...params.slice(0,3)),params[3]).add(hub)
      assert.ok(actual.distanceTo(expected)<1e-6)
      if(hinge===1){assert.ok(side*actual.z>p.w+.61);continue}
      const point=latchPoint({mount:[p.doorB,p.doorA,p.doorY,side*z],angle,sill:p.sill,side,hingeY:y,motion:p.motion,skin:p.w})
      assert.ok(actual.distanceTo(new Vector3(...point))<1e-6)
      assert.ok(actual.y>p.top-.02)
    }
  }
})
const renderer=()=>({scene:new Scene(),material:uniforms=>new ShaderMaterial({uniforms})})
test('the driver has a forward sight line past the fitted dash, engine and screen frame',()=>{
  const material=new MeshBasicMaterial({side:DoubleSide}),direction=new Vector3(1,0,0)
  for(const {key} of bodies){
    const order=buildOrder('Sight line',key)
    const p=draft(order)
    const {solid,glass}=assemble(p)
    const body=new Mesh(solid,material),trim=new Mesh(trimGeometry(p.model,p),material)
    trim.position.set(p.dx,p.dy,p.hip[2]-cabins[p.model].hip[2]);trim.updateMatrixWorld()
    const origin=new Vector3(p.hip[0]-.016,sightHeight(p),p.hip[2])
    const probe=new Raycaster(origin,direction,.062)
    for(const hit of probe.intersectObjects([body,trim],false)){
      if(hit.object===body){
        const motion=solid.attributes.jointData.getW(hit.face.a)
        if([joint.trim,joint.load,joint.carrier].includes(motion))continue
      }
      assert.fail(key+' blocks the driver at '+hit.distance+' m')
    }
    solid.dispose();glass?.dispose();trim.geometry.dispose()
  }
  material.dispose()
})

test('only an occupied getaway lightens the windscreen and front side panes in the existing coach batch',()=>{
  // The Marham Road car, at both detail levels where the cabin is visible.
  const v={id:'street/1',model:6,variant:126,p:[0,0],u:[1,0],y:0,yaw:Math.PI/2,traffic:true}
  const plan=coachPlan(v),head=getawayDriver(v),material=new MeshBasicMaterial({side:DoubleSide})
  for(const lod of [0,1]){
    const {solid,glass}=assemble(plan,lod)
    const hull=new Mesh(solid,material),pane=new Mesh(glass,material)
    for(const dy of [-.11,0,.11])for(const side of [false,true]){
      const start=new Vector3(head.p[0],head.y+dy,head.p[1])
      const eye=side?new Vector3(start.x,1.56,6):new Vector3(8,1.56,start.z)
      const hits=new Raycaster(start,eye.sub(start).normalize(),head.radius).intersectObjects([hull,pane],false)
      assert.equal(hits.length,1)
      const hit=hits[0]
      assert.equal(hit.object,pane)
      assert.equal(glass.attributes.surfaceData.getX(hit.face.a),side?M.glass:M.screen)
      if(side){
        assert.ok(hit.point.x>plan.doorB+.04)
        assert.ok(Math.abs(hit.face.normal.z)>.72)
      }
    }
    solid.dispose();glass.dispose()
  }
  material.dispose()
  const view=renderer(),band=new MotorBand(view,{},3,1),pose=Object.create(v)
  const matrix=new Matrix4(),key=band.key(pose,false)
  const render=options=>{
    band.begin()
    band.add(key,pose,false,matrix,{running:true,...options})
    band.flush()
    const start=band.records.get(key).glass.row*columns*4
    return band.glass.states.image.data.slice(start,start+columns*4)
  }
  const normal=render()
  v.getaway=true;v.driverHP=100
  const occupied=render()
  assert.ok(-occupied[55]>.2&&-occupied[55]<.35)
  occupied[55]=0
  assert.deepEqual(occupied,normal)
  assert.equal(render({driver:true})[55],1)
  assert.equal(render({driver:true,cockpit:true})[55],2)
  v.driverHP=0
  assert.deepEqual(render(),normal)
  delete v.getaway
  v.driverHP=100
  assert.deepEqual(render(),normal)
  assert.equal(view.scene.children.length,2)
  assert.equal(band.records.size,1)
})

test('a reused chassis keeps the right plate and every live light, panel, door and tyre state',()=>{
  const band=new MotorBand(renderer(),{},12,1),v={id:'city/27',model:0,variant:0,yaw:0}
  const m=new Matrix4(),expected=new Float32Array(columns*4)
  const paint=(wreck,options)=>{
    band.begin()
    const key=band.key(v,wreck)
    assert.equal(key,[wreck?'wreck':v.source?'peer':'local',v.source??v.id,v.model,v.variant,v.operator,!!v.fleet].join('|'))
    band.add(key,v,wreck,m,options);band.flush()
    const rec=band.records.get(key)
    writeState(expected,0,rec.p,v,options)
    const start=rec.solid.row*expected.length
    assert.deepEqual(band.solid.states.image.data.slice(start,start+expected.length),expected)
    return rec
  }
  const parked=paint(false,{})
  const first=parked.enamel
  assert.ok(first)
  assert.equal(paint(false,{loaded:true}).enamel,first)
  const second=paint(false,{coat:0x001028}).enamel
  assert.notEqual(second,first)
  assert.equal(paint(false,{coat:0x001028,left:.2}).enamel,second)
  v.scheme=5
  assert.notEqual(paint(false,{coat:0x001028}).enamel,second)
  paint(false,{coat:0})
  paint(false,{})
  for(const time of [.1,.5,.7]){
    Object.assign(v,{indicator:2,brake:true,dents:[time,0,0,.3],flats:[time],sweep:time,travel:2*time})
    assert.equal(paint(false,{running:true,left:time,loaded:true,time}),parked)
  }
  v.source='remote/33';v.id='peer/remote/33'
  const remote=paint(false,{time:.3})
  assert.notEqual(remote,parked)
  for(const update of [{source:'other/47'},{model:1},{variant:1},{operator:2},{fleet:true}]){
    const prev=band.key(v,false)
    Object.assign(v,update)
    assert.notEqual(band.key(v,false),prev)
    paint(false,{})
  }
  paint(true,{})
})

test('streaming reuses and compacts bounded batches, keeping colors and transforms with each active car',()=>{
  const view=renderer(),band=new MotorBand(view,{},8,0)
  const vehicles=Array.from({length:80},(_,i)=>orderVehicle(buildOrder(i,bodies[(i*19)%bodies.length].key),String(i)))
  let last
  for(let tick=0;tick<vehicles.length-4;tick++){
    band.begin()
    for(let i=0;i<4;i++){
      const v=vehicles[tick+i]
      const key=band.key(v,false),matrix=new Matrix4().makeTranslation(i,0,tick)
      const old=band.records.get(key)
      band.add(key,v,false,matrix,{left:-tick*.01,time:tick})
      last=band.records.get(key)
      if(old)assert.equal(last,old)
    }
    band.flush()
    const active=[...band.records.values()].filter(r=>r.active)
    assert.equal(active.length,4)
    assert.ok(band.records.size<=8)
    for(const bin of ['solid','glass']){
      const {mesh,states}=band[bin]
      const rows=new Set()
      for(const r of band.records.values()){
        if(!r[bin])continue
        const {row,shape}=r[bin]
        assert.equal(rows.has(row),false)
        rows.add(row)
        assert.equal(mesh.getVisibleAt(row),r.active)
        if(!r.active)continue
        assert.deepEqual(mesh.getMatrixAt(row,new Matrix4()),r.matrix)
        const slot=mesh.getGeometryRangeAt(shape)
        const ix=mesh.geometry.index.array
        for(let i=slot.indexStart;i<slot.indexStart+slot.indexCount;i+=37){
          if(ix[i]<slot.vertexStart||ix[i]>=slot.vertexStart+slot.vertexCount)assert.fail('broken geometry after compaction')
        }
        const offset=row*columns*4
        assert.equal(states.image.data[offset+32],Math.fround(-tick*.01)||0)
        assert.equal(states.image.data[offset+40],Math.fround(r.p.sill))
      }
    }
  }
  assert.ok(band.solid.vertices<500000)
  assert.equal(view.scene.children.length,2)
  const v=vehicles.at(-2)
  v.scheme=7;v.dirt=[.3,.5,0,0];v.rack=true
  band.begin()
  band.add(band.key(v,false),v,false,new Matrix4(),{loaded:true})
  band.flush()
  assert.equal(last,band.records.get(band.key(v,false)))
  const start=last.solid.row*columns*4
  const row=band.solid.states.image.data
  assert.equal(row[start+12],Math.fround(.3))
  assert.equal(row[start+34],1);assert.equal(row[start+35],1)
  band.begin();band.flush()
  assert.equal(band.solid.mesh.visible,false)
  assert.equal(band.glass.mesh.visible,false)
})
