import test from 'node:test'
import assert from 'node:assert/strict'
import {patchBounds} from '../src/meadow.js'
import {doorInView} from '../src/renderer.js'

test('grass patches meet on tile edges and have a constant area budget',()=>{
  assert.equal(patchBounds(0,0,0),null)
  assert.equal(patchBounds(104,0,2),null)
  for(const quality of [1,2]){
    const sides=quality===2?546:340
    const a=patchBounds(63,64,quality),b=patchBounds(-65,64,quality)
    assert.equal(a.l+a.cols,sides)
    assert.equal(b.l,0)
    assert.equal(b.b+b.rows,sides)
    assert.equal(b.step*sides,128)
    for(let x=-62;x<=69;x+=2){
      const patch=patchBounds(x,12,quality)
      assert(patch.cols*patch.rows<40000)
      assert(patch.cols>0&&patch.rows>0)
      assert(patch.l>=0&&patch.l+patch.cols<=sides)
    }
  }
})
test('an open leaf is hidden only if it obstructs the camera or player',()=>{
  const door={f:{a:[5,5],w:1.42},mesh:{rotation:{y:-Math.PI/2}}}
  assert(doorInView(door,[4,6],[7,6]))
  assert(doorInView(door,[3,5],[4.9,5]))
  assert(!doorInView(door,[2,1],[7,3]))
  assert(!doorInView(door,[4,6],[4,7]))
})

