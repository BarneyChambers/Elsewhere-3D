import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {basis,dir} from '../src/geo.js'
import {militaryRoof} from '../src/military-roofs.js'
import {applyWeather,weatherUniforms} from '../src/weather.js'
import {exposureRates} from '../src/climate.js'
import {advanceGarments} from '../src/garment-care.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {flat,world} from './fixture.mjs'

function camp(type,d=flat(),u=[1,0]){
  d.heights.fill(148)
  d.garrison={lots:[{p:d.origin,u,type}]}
  return d
}

test('field roofs follow the pad datum, local axes, access doors and overhead clearances',()=>{
  for(const type of ['shelter','triage','hangar','bunker','control','signals','motor','freight','landing']){
    const u=dir(.787),d=camp(type,flat(27000,-53010),u),q=basis(d.origin,u)
    const roof=(x,z,h=0)=>militaryRoof({p:q(x,z),y:148+h},d)
    if(['motor','freight','landing'].includes(type)){
      assert(!roof(0,0))
      continue
    }
    const r=roof(0,0)
    assert(r&&r.p.length<=16)
    assert.equal(roof(0,1),r)
    assert(!roof(0,0,-1)&&!roof(0,0,13))
    if(type==='shelter'||type==='triage'){
      for(const x of [-10,0,10]){
        const t=roof(x,-10.4)
        assert(t&&roof(x,4)===t&&roof(x,7)===t)
        assert(!roof(x+2,6)&&!roof(x,7.2)&&!roof(x,-10.6))
        assert(!roof(x+3,0,3)&&!roof(x,6,2.7))
      }
      assert(!roof(-5,0)&&!roof(5,0))
      assert.notEqual(roof(-10,0),roof(10,0))
    }else if(type==='hangar'){
      assert(roof(0,-12.9)&&roof(0,8.9)&&roof(0,0,9))
      assert(!roof(0,9.1)&&!roof(13,0,9)&&!roof(0,-13.1))
    }else if(type==='bunker'){
      assert(roof(-10.5,-5.77)&&roof(0,9))
      assert(!roof(-10.5,0)&&!roof(-10.5,-5.77,3)&&!roof(0,9.1))
    }else{
      assert(roof(0,-4.6)&&roof(0,5))
      assert(!roof(4,5)&&!roof(0,5,3.2)&&!roof(0,-2,4.4))
    }
  }
})

test('the occupied roof clips local precipitation, following the camera only while it is still inside',()=>{
  const d=camp('hangar'),g=world({mode:'explore'},d),u=weatherUniforms()
  for(const key of ['day','rain','snow','wet','time','powder','fog'])u[key]={value:0}
  for(const key of ['sun','tintSun','horizon','zenith'])u[key]={value:new Vector3()}
  const edges=()=>{
    applyWeather(u,g,[0,-128],{})
    return u.roofCount.value
  }
  try{
    g.y=148;g.rain=1;g.snow=0;g.driving='truck'
    assert.equal(edges(),4)
    assert.equal(u.rain.value,1)
    assert.deepEqual(u.roofBounds.value.toArray(),[-13.38,115,13.38,137])
    assert.equal(u.roofHeight.value,159.92)
    g.driving=null;g.rain=0;g.snow=1
    g.p=[0,10];g.aim={p:[0,8],y:150}
    assert.equal(edges(),4)
    assert.equal(u.snow.value,1)
    assert(!militaryRoof(g))
    g.aim.y=163
    assert.equal(edges(),0)
    g.p=[0,0]
    assert.equal(edges(),4)
    g.y=140
    assert.equal(edges(),0)
    g.y=148;g.flight={y:150}
    assert.equal(edges(),0)
    g.flight=null
    assert.equal(edges(),4)
    g.space.add(flat())
    assert.equal(edges(),0)
    assert(!g.room)
  }finally{u.weatherField.value.dispose()}
})

test('rain and snow affect clothes and warmth in the aisle, but tents grant no heated-room bonus',()=>{
  const g=world({testKit:false},camp('triage'))
  g.y=148;g.bag={boots:1};g.equip={feet:'boots'};g.wardrobe=dress(1,42,-1)
  const minute=()=>{
    const start=g.clock
    g.clock++
    advanceGarments(g,start,'awake')
  }
  for(const snow of [0,1]){
    g.rain=1-snow;g.snow=snow
    g.p=[5,0]
    const outside=exposureRates(g)
    minute()
    assert(g.garments.boots.wet>0&&g.wardrobe.items.some(i=>i.condition.wet>0))
    g.p=[10,0]
    const under=exposureRates(g)
    assert(Math.abs(under.warmth-outside.warmth-(snow?.056:.104))<1e-6)
    assert(under.warmth<.27&&!g.room&&!g.space.room(g.p,g.y))
    minute()
    assert.equal(g.garments.boots.wet,0)
    assert(g.wardrobe.items.every(i=>!i.condition.wet))
  }
  g.swimming=true
  minute()
  assert.equal(g.garments.boots.wet,100)
})
