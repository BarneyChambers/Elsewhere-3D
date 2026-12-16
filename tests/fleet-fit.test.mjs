import {test} from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {Box3,Triangle,Vector3} from 'three'
import {vehicleAssets} from '../src/vehicles.js'
import {range} from '../src/range.js'
import {trimPlan} from '../src/fleet-trim.js'
import {bodyPoint} from '../src/body-style.js'
import {platform,shell} from '../src/vehicle-surface.js'

// Conservative mount check. Each accessory should touch a body triangle
// or another mounted accessory. Allow for a few millimetres of rounding.
function looseParts(record,vertices,index){
  const points=vertices.map(p=>new Vector3(...bodyPoint(record.shape,...p)))
  const loose=trimPlan(record).map(({m,round})=>{
    const a=round?1:.5
    return new Box3(new Vector3(-a,-.5,-a),new Vector3(a,.5,a)).applyMatrix4(m).expandByScalar(.005)
  })
  const face=new Triangle()
  function attach(i){
    const [mounted]=loose.splice(i,1)
    for(let j=loose.length-1;j>=0;j--){
      if(!mounted.intersectsBox(loose[j]))continue
      attach(j)
      j=loose.length
    }
  }
  for(let i=0;i<index.length&&loose.length;i+=3){
    face.a=points[index[i]]
    face.b=points[index[i+1]]
    face.c=points[index[i+2]]
    for(let j=loose.length-1;j>=0;j--){
      if(!loose[j].intersectsTriangle(face))continue
      attach(j)
      j=loose.length
    }
  }
  return loose.length
}

test('aftermarket trim stays attached across the full range of shaped body panels',async()=>{
  const io=new NodeIO(),failures=[]
  for(const [model,file] of vehicleAssets.slice(4).entries()){
    const root=(await io.read('assets/vehicles/'+file+'.glb')).getRoot()
    const body=root.listMeshes()[0].listPrimitives()[0]
    const position=body.getAttribute('POSITION'),index=body.getIndices().getArray()
    const vertices=Array.from({length:position.getCount()},(_,i)=>position.getElement(i,[]))
    for(const record of range){
      if(!record.shape||record.model!==model)continue
      if(looseParts(record,vertices,index))failures.push(record.number)
    }
  }
  assert.deepEqual(failures,[])
})

test('the four salvage shells have buckled bonnets and retain climbable cab roofs',()=>{
  for(let model=0;model<4;model++){
    const deck=platform({model},true)
    const ridge=shell(deck,1.5,0)
    const nose=shell(deck,1.94,0)
    assert(ridge>nose+.16,'bonnet '+model)
    const roof=shell(deck,.1,0)
    assert(roof>1.04&&roof<1.96)
    assert(Math.abs(shell(deck,.1,-.43)-shell(deck,.1,.43))>.07)
  }
})
