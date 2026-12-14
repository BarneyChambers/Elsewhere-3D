import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {depthAt} from '../src/swim.js'

test('deep water remains continuous across an artificial sector seam',()=>{
  const water=t=>{
    const x=t.origin[0]
    t.features.push({kind:'area',box:[x-64,-15,x+64,15],p:[[x-64,-15],[x+64,-15],[x+64,15],[x-64,15]],tags:{natural:'water'}})
    return t
  }
  const g=world({},water(flat()))
  g.integrate(water(flat(1,0)))
  for(const x of [62,63,63.999,64,64.001,65,72])assert.equal(depthAt(g.space,[x,0]),1)
  assert.equal(depthAt(g.space,[64,16]),0)
  const wade=depthAt(g.space,[60,14.21])
  assert(wade>.26&&wade<.36)
})
test('bridge decks override water and the edge of a narrow stream permits wading',()=>{
  const t=flat()
  t.features.push({kind:'line',tags:{waterway:'stream',width:2.1},p:[[-60,0],[60,0]]},
    {kind:'line',tags:{highway:'residential',bridge:'yes',width:5.1},p:[[0,-10],[0,10]]})
  const g=world({},t)
  assert.equal(depthAt(g.space,[0,0]),0)
  assert(depthAt(g.space,[3,0])<.23)
  assert(depthAt(g.space,[-8,0])<.43)
})

