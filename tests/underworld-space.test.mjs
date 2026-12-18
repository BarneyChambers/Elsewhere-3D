import test from 'node:test'
import assert from 'node:assert/strict'
import {Space} from '../src/space.js'
import {GRID,rect,bounds} from '../src/geo.js'

function level(id,y,clearance=4){
  const p=rect([0,0],[1,0],32,8)
  return {p,id,kind:'metro',box:bounds(p),stacked:true,structure:{start:y},clearance}
}
function stacked(){
  const space=new Space()
  space.add({origin:[0,0],key:'0,0',features:[],solids:[],rooms:[{y:23,id:'home',p:rect([0,0],[1,0],12,12),
    box:[-6,-6,6,6]}],wrecks:[],heights:new Float32Array((GRID+1)**2).fill(23),
    underground:[level('old',3),level('new',-12)]})
  return space
}
test('a building, upper and lower railway can all occupy the same plan coordinates',()=>{
  const a=stacked(),p=[0,0]
  assert.equal(a.ground(p),23)
  assert.equal(a.room(p,23).id,'home')
  for(const y of [3,-12]){
    assert.equal(a.ground(p,y),y)
    assert.equal(a.ground(p,y+1.31),y)
    assert.equal(a.publicFloor(p,y).kind,'metro')
    assert.equal(a.ceiling(p,y),y+4)
    assert.equal(a.room(p,y),null)
    assert.equal(a.water(p,y),false)
  }
  assert.equal(a.publicFloor(p,23),undefined)
  assert.equal(a.cast(p,4,[3,0],4),1)
  assert.ok(a.cast(p,4,p,24)<.2)
  assert.ok(a.project(p,-11,[3,0],4)<.3)
  assert.ok(a.cast(p,24,p,4)<1)
  a.remove('0,0')
  assert.equal(a.cast(p,4,p,24),1)
})

import {ground} from '../src/renderer.js'
test('a rotated stairwell on the sector seam removes exactly its footprint from the terrain',()=>{
  let area=0
  for(const x of [0,128]){
    const mesh=ground({origin:[x,0],heights:new Float32Array((GRID+1)**2).fill(14),
      cutouts:[{p:[64,3],u:[.8,.6],w:8,d:4}]})
    const v=mesh.getAttribute('position'),ix=mesh.index.array
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i],b=ix[i+1],c=ix[i+2]
      area+=((v.getZ(b)-v.getZ(a))*(v.getX(c)-v.getX(a))-
        (v.getX(b)-v.getX(a))*(v.getZ(c)-v.getZ(a)))/2
    }
    mesh.dispose()
  }
  assert.ok(Math.abs(128*128*2-32-area)<.0001,String(area))
})
