import test from 'node:test'
import assert from 'node:assert/strict'
import {metroMap} from '../src/underworld-map.js'
import {visitRun} from '../src/benchmark-camera.js'

test('a closed railway board shows its branches, shared station and terminus without offering a ride',()=>{
  const stations=['Dock & Hill','Mound','Bank','Common'].map((name,i)=>({
    name,id:'s'+i,centre:[[0,0],[10,30],[20,0],[20,35]][i],lines:i===1?['a','b']:[i<3?'a':'b']
  }))
  const lines=[{id:'a',name:'Amber',ref:'A',colour:'#aa9933',stops:['s0','s1','s2']},
    {id:'b',name:'Birch',ref:'B',colour:'#33aabb',stops:['s1','s3']}]
  const html=metroMap({stations,lines},'s1')
  assert.ok(html.includes('Mound')&&html.includes('Dock &amp; Hill')&&html.includes('Common'))
  assert.ok(html.includes('#aa9933')&&html.includes('#33aabb')&&html.includes('<svg'))
  assert.ok(!html.includes('data-do="trip'))
  assert.equal(visitRun('metro-transfer').mode,'explore')
  assert.equal(visitRun('metro-injected'),undefined)
})
