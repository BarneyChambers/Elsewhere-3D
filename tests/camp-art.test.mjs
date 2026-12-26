import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Mesh,MeshBasicMaterial,Scene} from 'three'
import {world} from './fixture.mjs'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {campDimensions} from '../src/camp-plan.js'
import {CampPreview} from '../src/camp-preview.js'
import {campAppearance,drawCamp} from '../src/camp/models.js'
import {cargoBatch,cargoMark,syncCargo,discardPlaced} from '../src/camp/cargo.js'

function build(type,look){
  const m=new Batch()
  drawCamp(m,{type},look)
  return m.bake()
}

function check(type,{data,indices}){
  const {w,h,d}=campDimensions(type)
  assert(data.length>0&&data.length<=1500*STRIDE,type)
  assert(indices.length>0&&indices.length%3===0)
  assert(data.every(Number.isFinite))
  const colours=new Set()
  for(let i=0;i<data.length;i+=STRIDE){
    assert(Math.abs(data[i])<=w/2+.00001,type+' width')
    assert(data[i+1]>=-.00001&&data[i+1]<=h+.00001,type+' height')
    assert(Math.abs(data[i+2])<=d/2+.00001,type+' depth')
    colours.add(data[i+9])
  }
  assert(colours.size>=4)
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=[indices[i],indices[i+1],indices[i+2]].map(k=>k*STRIDE)
    const x=data[b]-data[a],y=data[b+1]-data[a+1],z=data[b+2]-data[a+2]
    const u=data[c]-data[a],v=data[c+1]-data[a+1],w=data[c+2]-data[a+2]
    assert(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-7,type+' triangle '+i/3)
  }
}

test('split, broken and riveted planks and wire mats stay inside their placement bounds',()=>{
  for(const type of ['wall','board','snare']){
    const shapes=new Set()
    for(const [hp,stage] of [[11,'failing'],[92,'worn'],[145,'plain'],[230,'braced']]){
      assert.equal(campAppearance({},{type,hp}),stage)
      const data=build(type,stage)
      check(type,data)
      shapes.add(data.indices.length)
    }
    assert.equal(shapes.size,4)
    assert.equal(campAppearance({},{type,hp:195}),'plain')
  }
})

test('the barrel is genuinely hollow when dry and water surfaces rise in discrete steps to seven litres',()=>{
  let last=0
  for(let tick=0;tick<=28;tick++){
    const s={type:'collector',litres:tick/4}
    const look=campAppearance({},s)
    assert.equal(look,tick)
    const data=build(s.type,look)
    check(s.type,data)
    const heights=new Set()
    for(let i=0;i<data.data.length;i+=STRIDE)if(data.data[i+8]===T.water){
      assert(data.data[i+4]>.99)
      heights.add(data.data[i+1])
    }
    if(!tick)assert.equal(heights.size,0)
    else{
      assert.equal(heights.size,1)
      const [height]=heights
      assert(height>last&&height<.88)
      last=height
    }
    if(tick>0&&tick<28)assert.equal(campAppearance({},{...s,litres:s.litres+.199}),look)
  }
  assert(last>.8)
})

test('an extinguished hearth matches the cold kit preview and a watched bed has a sewn marker',()=>{
  const fire={type:'fire',until:410}
  assert.equal(campAppearance({clock:409},fire),undefined)
  const ash=campAppearance({clock:410},fire)
  assert.equal(ash,'ash')
  const data=build('fire',ash)
  check('fire',data)
  assert.deepEqual(data,build('coldFire'))
  const bed={type:'bedroll',id:'camp/3'}
  assert.equal(campAppearance({shelter:[{id:'camp/4'}]},bed),undefined)
  assert.equal(campAppearance({shelter:[bed]},bed),'watch')
  const watch=build('bedroll','watch')
  check('bedroll',watch)
  assert(watch.indices.length>build('bedroll').indices.length)
})

test('loaded lids match the first real stack including dye, without leaking unloaded or unconfirmed stock',()=>{
  const g=world({mode:'explore'})
  g.p=[0,0];g.y=0
  assert(g.build('stash'))
  const [s]=g.structures
  assert.equal(cargoMark(g,s),undefined)
  const marks=new Set()
  for(const id of ['apple','water','dirty','bandage','wood','found_jeans']){
    g.cache[s.id]={[id]:1}
    if(id==='found_jeans')g.storedFabrics[s.id]={[id]:{color:0x28545b,pattern:'plain'}}
    const mark=cargoMark(g,s),data=cargoBatch(mark)
    assert(mark,id)
    marks.add(mark)
    check('stash',data)
    if(id==='found_jeans')assert(data.data.includes(0x28545b))
  }
  assert.equal(marks.size,6)
  g.serverReplica=true
  g.p=[9,0]
  assert.equal(cargoMark(g,s),undefined)
  g.p=[0,0]
  delete g.cache[s.id]
  assert.equal(cargoMark(g,s),undefined)
})

test('only a changed lid or appearance recreates a prop, and no world material is disposed',()=>{
  const mat=new MeshBasicMaterial(),scene=new Scene(),host=new Mesh(new BoxGeometry(),mat)
  let made=0,freed=0,materials=0
  mat.addEventListener('dispose',()=>materials++)
  function mesh(){
    made++
    const obj=new Mesh(new BoxGeometry(),mat)
    obj.geometry.addEventListener('dispose',()=>freed++)
    return obj
  }
  scene.add(host)
  for(const mark of ['aid','aid','water','water',undefined,undefined])syncCargo(host,mark,mesh)
  assert.equal(made,2)
  assert.equal(freed,2)
  syncCargo(host,'goods',mesh)
  discardPlaced(host)
  assert.equal(freed,3)
  const preview=new CampPreview(scene,(plan,look,mark)=>{
    const sample=mesh()
    syncCargo(sample,mark,mesh)
    return sample
  })
  const plan={type:'stash',...campDimensions('stash'),p:[0,0],u:[1,0],y:0}
  const view={pos:([x,z],y,t)=>t.set(x,y,z)}
  for(const key of ['food','food','aid']){
    preview.show(view,plan,undefined,key)
    assert.equal(preview.sample.cargo.layers.mask,1)
    preview.hide()
  }
  preview.dispose()
  assert.equal(made,7)
  assert.equal(freed,made)
  assert.equal(materials,0)
  assert.deepEqual(scene.children,[])
})
