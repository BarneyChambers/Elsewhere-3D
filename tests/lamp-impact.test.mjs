import assert from 'node:assert/strict'
import test from 'node:test'
import {lamp} from '../src/streets.js'
import {geometry} from '../src/actors.js'
import {Batch,T} from '../src/mesh.js'
import {flat,world,advance} from './fixture.mjs'
import {bendLamps} from '../src/lamp-impact.js'

function lampTile(){
  const d=Object.assign(flat(),{seed:8301,base:new Batch(),near:new Batch(),lights:[],h:()=>0,
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}})
  for(let i=0;i<12&&!d.lights.length;i++)lamp(d,[0,-4-i*6],[1,0],'lamp'+i)
  // Keep just the last light on the carriageway. The other vertices are
  // useful for checking that their data stays byte-identical.
  d.solids=d.solids.slice(-1)
  d.base.box([0,2],0,1,1,1,0xff6600,T.wood)
  delete d.solid;delete d.h
  return structuredClone({...d,base:d.base.bake(),near:d.near.bake()})
}
function run(speed,fps=60){
  const d=lampTile(),g=world({mode:'explore'},d),s=d.solids[0]
  g.p=[0,s.a[1]+4]
  const v=g.vehicles.car={id:'car',type:'car',p:g.p.slice(),v:speed,u:[0,-1],model:1,hp:100,fuel:86,modified:true,yaw:0,y:0}
  g.driving='car';g.reindex()
  advance(g,2,{},fps)
  return {d,g,s,v}
}
test('the lamp stays lit at parking speed, buckles and goes dark at medium speed and falls clear at high speed',()=>{
  const tap=run(3),bend=run(8)
  assert(tap.d.lights.length&&!tap.s.lamp.bend&&!tap.s.snapped)
  assert(!bend.d.lights.length&&bend.s.lamp.bend&&!bend.s.snapped)
  assert(bend.s.lamp.bend.angle<.4)
  for(const hz of [24,60,144]){
    const {d,g,v,s}=run(17,hz)
    assert(s.snapped&&!d.lights.length&&g.breaks.size===1&&g.lensImpact)
    assert(v.hp>50&&v.hp<100&&v.v>6&&v.v<16)
    assert(!g.space.solid(s.a,0,.3)&&!g.tipping.size)
  }
})
test('only the lamp vertices move, and a restored lamp rests in the same pose',()=>{
  const {d,g}=run(19)
  const make=d=>({d,base:{geometry:geometry(d.base)},near:{geometry:geometry(d.near)}})
  const t=make(d)
  const original=d.base.data.slice()
  const {base,n}=d.solids[0].lamp
  for(const age of [.2,.4,.6,.8,1,1.3,3])bendLamps(t,age)
  assert.deepEqual(original.slice(0,base*10),d.base.data.slice(0,base*10))
  assert.deepEqual(original.slice((base+n)*10),d.base.data.slice((base+n)*10))
  assert.notDeepEqual(original,d.base.data)
  const other=lampTile(),resumed=world({saved:JSON.parse(JSON.stringify(g.snapshot()))},other)
  assert(other.solids[0].snapped&&!other.lights.length&&!resumed.tipping.size)
  bendLamps(make(other),resumed.time)
  assert.deepEqual(other.base.data,d.base.data)
  assert.deepEqual(other.near.data,d.near.data)
  for(let i=base;i<base+n;i++){
    assert(d.base.data[i*10+1]>=-.003&&d.base.data[i*10+1]<.52)
    assert.notEqual(d.base.data[i*10+8],T.light)
  }
})

test('attaching a late detail batch replays damage without bending the base twice',()=>{
  const {g}=run(19),saved=JSON.parse(JSON.stringify(g.snapshot()))
  const compare=late=>{
    const d=lampTile(),resumed=world({saved:structuredClone(saved)},d)
    const t={d,base:{geometry:geometry(d.base)},near:late?null:{geometry:geometry(d.near)}}
    bendLamps(t,resumed.time)
    if(late){
      t.near={geometry:geometry(d.near)}
      bendLamps(t,resumed.time,true)
    }
    return [d.base.data,d.near.data]
  }
  assert.deepEqual(compare(true),compare(false))
})
