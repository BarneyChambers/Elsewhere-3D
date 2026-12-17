import test from 'node:test'
import assert from 'node:assert/strict'
import {colourError,compareLight} from '../tools/production/light-compare.js'

test('the indoor light check separates camera flicker from a missing shadow caster',()=>{
  const a=new Uint8Array(300*4).fill(91),b=a.slice(),c=a.slice()
  for(let i=0;i<300;i++){
    b[4*i+2]+=2
    b[4*i+3]=0
    if(i<100)c[4*i]=144
  }
  assert.throws(()=>colourError(a,b.subarray(1)))
  assert.deepEqual(colourError(a,b),{worst:2,changed:300,visible:0})
  const wobble=compareLight({},a,c,b,b),missing=compareLight({},a,b,c,b)
  assert(!wobble.stable&&wobble.matched)
  assert(!compareLight({},a,a,a,c).stable)
  assert(missing.stable&&!missing.matched)
  assert.deepEqual(missing.original,{worst:53,changed:100,visible:100})
})
