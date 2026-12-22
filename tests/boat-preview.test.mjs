import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Vector3,PerspectiveCamera} from 'three'
import {boatTypes,boatOrder} from '../src/boats/catalogue.js'
import {boatPlan} from '../src/boats/plan.js'
import {buildBoat,disposeBoat} from '../src/boats/build.js'
import {framePreview,restoreBoatList} from '../src/boats/preview.js'

test('the whole rotating craft fits a portrait or wide Boat Yard, including signal masts',()=>{
  const camera=new PerspectiveCamera(26,1,.04,160)
  for(const {key} of boatTypes){
    const root=buildBoat(boatPlan(boatOrder(700,{key})))
    const bounds=new Box3().setFromObject(root)
    for(const aspect of [.7,1.9,3.4])for(const yaw of [0,.87,1.57,3.31,-2.18]){
      framePreview(camera,bounds,yaw,aspect)
      let fill=0
      for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y]){
        for(const z of [bounds.min.z,bounds.max.z]){
          const p=new Vector3(x,y,z).project(camera)
          assert.ok(Math.abs(p.z)<1,key)
          fill=Math.max(fill,Math.abs(p.x),Math.abs(p.y))
        }
      }
      assert.ok(fill>.82&&fill<.95,key+' '+fill)
    }
    disposeBoat(root)
  }
})

test('reopening the yard restores visible neighbours and reveals a clipped selection',()=>{
  const selected={offsetTop:2700,offsetHeight:55}
  const list={clientHeight:320,querySelector:()=>selected}
  restoreBoatList(list,2540)
  assert.equal(list.scrollTop,2540)
  for(const top of [0,2420,2720]){
    restoreBoatList(list,top)
    assert.ok(list.scrollTop<=selected.offsetTop)
    assert.ok(list.scrollTop+list.clientHeight>=selected.offsetTop+selected.offsetHeight)
  }
  restoreBoatList({...list,querySelector:()=>null})
})
