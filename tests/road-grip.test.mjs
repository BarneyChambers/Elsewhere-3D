import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {mapRecords} from '../src/tiles.js'
import {roadSurfaces} from '../src/road-profile.js'
import {roadContact,roadSamples} from '../src/road-grip.js'

test('each road material has a distinct feel and supports tyre changes and weather',()=>{
  const readings=new Set()
  for(const roadSurface of roadSurfaces){
    const g=world(),d=g.space.get([0,0])
    d.roads.push({p:[[0,-10],[0,10]],tags:{highway:'primary'},roadSurface})
    const lane=roadContact(g.space,[0,0],false,false)
    readings.add([lane.grip,lane.drag,lane.bump].join('/'))
    const wet=roadContact(g.space,[0,0],false,true)
    assert.equal(wet.name,lane.name==='gravel'?'mud':lane.name)
    assert.equal(roadContact(g.space,[0,0],true,false).name,'snow')
    const v={u:[0,1],p:[0,0],y:0,trail:true,chains:true}
    const sample=roadSamples(g,v,{z:1,axle:[-1.4,1.4]},1.15)
    assert(Number.isFinite(sample.grip)&&Number.isFinite(sample.drag))
    assert.equal(sample.label,lane.label)
  }
  assert.equal(readings.size,roadSurfaces.length)
})
test('tyres retain the same road finish on both sides of a tile seam',()=>{
  const f={id:'link',kind:'line',p:[[68,-25],[68,25]],box:[68,-25,68,25],tags:{highway:'motorway',lanes:'4'},roadSurface:'concrete'}
  const g=world()
  for(const i of [0,1]){
    const d=flat(i,0)
    d.features=mapRecords([f],[128*i-64,-64,128*i+64,64])
    g.integrate(d)
  }
  for(const x of [63.9,64.1])assert.equal(roadContact(g.space,[x,0],false,false).label,'Concrete')
})
