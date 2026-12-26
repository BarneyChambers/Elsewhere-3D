import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Vector3} from 'three'
import {geometry} from '../src/actors.js'
import {doorLeaf} from '../src/door-leaf.js'
import {gateLeaf} from '../src/neighbourhood-doors.js'
import {viewerAxis,viewerCentre,viewerHeight} from '../src/door-view/fit.js'
import {fittedViewer,syncViewerModel} from '../src/door-view/hardware.js'
import {viewerFov,radius,halfAngle} from '../src/door-view/aperture.js'
import {districts} from '../src/regions.js'
import {add,basis,dot,heading,sub} from '../src/geo.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {fitPockets} from '../src/pocket-doors.js'
import {movePockets,pocketLeaf} from '../src/pocket-panels.js'

test('ten district fittings share cached door models without modifying the base leaf or adding a second mesh',()=>{
  const view={entranceGeo:Object.create(null)},base=geometry(doorLeaf(false,0x627b9d))
  const original=base.attributes.position.data.array.slice(),indices=base.index.array.slice(),shapes=new Set()
  for(const architecture of Object.keys(districts)){
    const features=new Set()
    for(const sign of [-1,1]){
      const f={kind:'home',tier:0,id:'gate',w:1.42,p:[.71,0],u:[1,0],out:[0,sign],y:0}
      const tile={rooms:[{id:f.id,type:'home',architecture}]}
      const model=fittedViewer(view,tile,f,base,geometry)
      assert.notEqual(model,base)
      features.add(model)
      assert.equal(fittedViewer(view,{rooms:[{...tile.rooms[0],id:'next'}]},{...f,id:'next'},base,geometry),model)
      assert.equal(fittedViewer(view,{...tile,garrison:{}},f,base,geometry),base)
      assert.equal(fittedViewer(view,tile,{...f,store:true},base,geometry),base)
      const {array}=model.attributes.position.data
      assert.deepEqual(array.subarray(0,original.length),original)
      assert.deepEqual(model.index.array.subarray(0,indices.length),indices)
      const added=model.index.array.length-indices.length
      assert(added>90&&added<=3*315,architecture+' '+added/3)
      const vertices=array.length/STRIDE
      for(const n of model.index.array.subarray(indices.length))assert(n>=original.length/STRIDE&&n<vertices)
      const lens=viewerAxis(f,architecture)
      const shape=[]
      for(let i=original.length;i<array.length;i+=STRIDE){
        const p=[array[i],array[i+2]],v=sub(p,lens.p)
        const x=dot(v,f.u),y=array[i+1]-lens.y,z=dot(v,f.out)
        assert(Math.abs(x)<.13&&Math.abs(y)<.111&&z>=-.08&&z<=.073)
        if(sign===1)shape.push(x,y,z)
      }
      if(sign===1)shapes.add(JSON.stringify(shape))
    }
    assert.equal(features.size,2,'the internal plate stays on the room side for either winding')
  }
  assert.equal(shapes.size,Object.keys(districts).length)
  assert.equal(Object.keys(view.entranceGeo).length,2*shapes.size)
  assert.deepEqual(base.attributes.position.data.array,original)
  assert.deepEqual(base.index.array,indices)
  for(const model of Object.values(view.entranceGeo))model.dispose()
  base.dispose()
})

test('street views defer close trim, retain a stable band and reuse one mesh through repeated visits',()=>{
  const base=geometry(doorLeaf(false,0x386162)),view={entranceGeo:Object.create(null)}
  const tile={rooms:[{id:'gate',type:'home',architecture:'brick'}]}
  const f={kind:'home',tier:0,id:'gate',w:1.42,p:[.71,0],u:[1,0],out:[0,1],y:0}
  const mesh={geometry:base},door={mesh,f}
  let uploads=0
  const create=batch=>{uploads++;return geometry(batch)}
  const visit=(metres,photo=false)=>syncViewerModel(view,tile,door,metres**2,photo,create)
  for(const d of [58,35,23,19,18])visit(d)
  assert.equal(uploads,0)
  assert.equal(mesh.geometry,base)
  visit(17)
  const trim=mesh.geometry
  assert.notEqual(trim,base)
  for(let i=0;i<32;i++){
    visit(21)
    assert.equal(mesh.geometry,trim)
    visit(24)
    assert.equal(mesh.geometry,base)
    visit(19)
    assert.equal(mesh.geometry,base)
    visit(1)
    assert.equal(mesh.geometry,trim)
  }
  visit(53)
  assert.equal(mesh.geometry,base)
  visit(53,true)
  assert.equal(mesh.geometry,trim)
  assert.equal(door.mesh,mesh)
  assert.equal(uploads,1)
  const grille={f:{...f,entrance:'grille'},mesh:{geometry:base}}
  syncViewerModel(view,tile,grille,0,true,create)
  assert.equal(grille.viewerTrim,false)
  assert.equal(grille.mesh.geometry,base)
  trim.dispose();base.dispose()
})

test('old brass ring plates stay clear of a bore on a courtyard, lane house or six-panel cottage',()=>{
  for(const [architecture,model,leaf] of [
    ['court','ar/teal/panel',{}],
    ['lantern','lacquer',{tags:{'elsewhere:district':'zh/lilong/lane'}}],
    ['brick','shire/six/5855049',{shireLeaf:'shire/six/5855049'}]
  ]){
    const f={kind:'home',id:'gate',tier:1,w:1.42,p:[.71,0],u:[1,0],out:[0,1],y:0,...leaf}
    const {p,y}=viewerAxis(f,architecture)
    const {data}=gateLeaf(model)
    let closest=Infinity
    for(let i=0;i<data.length;i+=STRIDE){
      if(Math.abs(data[i+2])<=.069)continue
      closest=Math.min(closest,Math.hypot(data[i]-p[0],data[i+1]-y))
    }
    assert(closest>.134&&Number.isFinite(closest),model+' '+closest)
  }
})

function partition(role,width,architecture){
  const center=[1289385.794,3999243.125],angle=2.375,u=[Math.cos(angle),Math.sin(angle)]
  const p=basis(center,u)(.7,.3)
  const room={type:'home',id:'unit',level:4,architecture,center,y:14.173,brief:{seed:978,fittingsYear:1996},solids:[],
    fittings:[{frame:role,kind:'stud',w:width,h:2.9,u,p:add(p,u,-(width+1.38)/2),wing:'unit/B'}]}
  fitPockets({},room)
  return room
}

test('the plate rides only the lead panel and clears the stop of either apartment runner',()=>{
  for(const architecture of Object.keys(districts))for(const [role,width] of [['apartment',.822],['studioApartment',2.316]]){
    const room=partition(role,width,architecture),[f]=room.pockets
    const original=new Batch(room.center),full=new Batch(room.center),motion=[]
    pocketLeaf(original,f,false)
    pocketLeaf(full,f,false,motion,room)
    const model=geometry(full.bake()),buffer=model.attributes.position.data,base=buffer.array.slice()
    assert.equal(f.leaves,width<1?2:1)
    assert.equal(motion.length,f.leaves)
    assert.equal(motion.at(-1).end,full.n)
    assert(motion.at(-1).start<original.n&&original.n<full.n)
    const state={space:{open:new Set([f.id])},doorTimers:{},time:0}
    movePockets(motion,buffer,state)
    const {p,y}=viewerAxis(f,architecture),{z}=viewerCentre(f,architecture)
    assert.equal(viewerHeight(f,architecture),1.548)
    for(let i=original.n*STRIDE;i<base.length;i+=STRIDE){
      const q=sub(add(room.center,[base[i],base[i+2]]),p)
      assert(Math.abs(dot(q,f.out)-z)<.035)
      assert(Math.abs(dot(q,f.u))<.13&&Math.abs(base[i+1]-y)<.111)
      const moved=sub([base[i],base[i+2]],[buffer.array[i],buffer.array[i+2]])
      assert(Math.abs(dot(moved,f.u)-f.travel)<.000001)
      assert(Math.abs(dot(moved,f.out))<.000001)
      assert.equal(base[i+1],buffer.array[i+1])
    }
    state.space.open.clear()
    movePockets(motion,buffer,state)
    assert.deepEqual(buffer.array,base)
    model.dispose()
  }
})

test('the complete optical field stays ahead of the door within the swept near-plane volume at any screen ratio',()=>{
  const out=[Math.cos(1.5),Math.sin(1.5)]
  for(const aspect of [320/656,1,4/3,16/9,2560/720]){
    const fov=viewerFov(aspect),camera=new PerspectiveCamera(fov,aspect,.065,8200)
    const r=radius*2
    const projected=Math.atan(Math.tan(fov*Math.PI/360)*r*Math.min(1,aspect))
    assert(Math.abs(projected-halfAngle)<1e-6)
    for(const yaw of [-.364,.364])for(const pitch of [-.189,.336]){
      camera.rotation.set(-pitch,-heading(out)-yaw,0,'YXZ')
      camera.updateMatrixWorld()
      for(let i=0;i<128;i++){
        const a=i*Math.PI/64
        const p=new Vector3(r*Math.cos(a)*Math.min(1,1/aspect),r*Math.sin(a)*Math.min(1,aspect),-1)
        p.unproject(camera)
        assert(p.length()<.11)
        assert(dot([p.x,p.z],out)/p.length()>.165)
      }
    }
  }
})
