import {test} from 'node:test'
import assert from 'node:assert/strict'
import {point,line,polygon,segDist2,dist2,width} from '../src/geo.js'
import {vergeLamp,clearLamp} from '../src/streetlights.js'
import {Land} from '../src/tiles.js'
import {World} from '../Elsewhere/src/world.js'

test('a narrow survey verge moves outside the painted lane and clear of a crossing driveway',()=>{
  const main=line('main',[[5,5],[120,5]],{highway:'primary',width:'9'})
  const drive=line('access',[[62,5],[62,35]],{highway:'service',service:'driveway'})
  const node=point('main/lamp/1/1',[62,7],{highway:'street_lamp'})
  const fs=[main,drive,node],before=structuredClone(fs)
  const post=vergeLamp(node,fs)
  assert(post.p[1]>10.08&&Math.abs(post.p[0]-62)>1.98)
  assert.equal(post.u[1],-1)
  assert.deepEqual(vergeLamp(node,[node,drive,main]),post)
  assert.deepEqual(fs,before)
  const wall=polygon('home',[[42,10],[82,10],[82,36],[42,36]],{building:'house'})
  assert.equal(vergeLamp(node,[...fs,wall]),undefined)
  assert.equal(clearLamp([25,9.67],fs),false)
})

test('a mapped lantern in a real city sits off every road in its home and neighbouring sectors',()=>{
  const w=new World('Salt-1XQQGTC'),land=new Land(w)
  const d=land.generate(29107,-38890,0)
  const lamps=d.solids.filter(s=>s.lamp&&!s.lamp.signal)
  assert(lamps.length>0)
  const roads=w.query([d.origin[0]-99,d.origin[1]-99,d.origin[0]+99,d.origin[1]+99],19)
    .filter(f=>f.kind==='line'&&!f.tags.tunnel&&f.tags.highway&&!['steps','footway','cycleway','path'].includes(f.tags.highway))
  for(const s of lamps){
    assert(dist2(s.a,s.b)===0)
    for(const f of roads)for(let i=1;i<f.p.length;i++)
      assert.ok(segDist2(s.a,f.p[i-1],f.p[i])>=(width(f.tags)*.5+.58)**2,f.id)
  }
})
