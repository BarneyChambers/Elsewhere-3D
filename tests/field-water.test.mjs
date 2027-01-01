import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt} from './fixture.mjs'
import {items} from '../src/items.js'
import {packing} from '../src/packing.js'

const wall={a:[-4,-1.55],b:[4,-1.55],r:.04,y:0,h:2.9}
const bank=()=>world({testKit:false})

test('a wall just behind a sink, another floor or a moving support blocks both the prompt and a pack refill',()=>{
  for(const reason of ['wall','floor','support','clear']){
    const tile=flat(0,0,reason==='wall'?[wall]:[])
    const tap={id:'sink',p:[0,-1.8],y:reason==='floor'?3.6:.9,type:'water',name:'Sink'}
    tile.fixtures.push(tap)
    const g=world({testKit:false},tile)
    if(reason==='support')g.support={id:'bed'}
    aimAt(g,tap.p,tap.y)
    const clear=reason==='clear'
    assert.equal(g.prompt?.item===tap,clear,reason)
    g.bag={empty:1}
    assert.equal(g.use('empty',tap),clear,reason)
    assert.deepEqual(g.bag,clear?{water:1}:{empty:1})
    if(!clear)assert.equal(g.use('empty'),false)
  }
})

test('an explicit tap never substitutes a nearby barrel or the river after losing reach',()=>{
  const g=bank()
  g.bag={collector:1,empty:1}
  assert(g.use('collector'))
  const [b]=g.structures
  b.litres=2
  g.space.water=()=>true
  assert.equal(g.use('empty',{type:'water',p:[0,-2],id:'gone',y:.9}),false)
  assert.equal(g.use('empty',{...b}),false)
  assert.equal(b.litres,2)
  assert.deepEqual(g.bag,{empty:1})
  g.prompt=null
  assert(g.use('empty'))
  assert.equal(b.litres,1)
  assert.deepEqual(g.bag,{water:1})
  assert.equal(g.useBuild(b),false)
  g.bag={radio:119,empty:2}
  assert.equal(g.useBuild(b),false)
  assert.equal(b.litres,1)
  assert.equal(g.bag.empty,2)
  g.bag={empty:2}
  assert(g.useBuild(b))
  assert.equal(b.litres,0)
  assert.equal(g.use('empty',b),false)
  assert.deepEqual(g.bag,{empty:1,water:1})
})

test('reaching a narrow brook works but a wall or a high bridge keeps both bait and bottles in the pack',()=>{
  for(const reason of ['brook','wall','high','passenger','moving','deck']){
    const tile=flat(0,0,reason==='wall'?[wall]:[])
    const g=world({testKit:false},tile)
    g.space.water=([x,z])=>Math.abs(x)<.2&&Math.abs(z+(reason==='brook'?1.2:2.7))<.3
    if(reason==='high')g.y=4
    if(reason==='passenger')g.passenger={}
    if(reason==='moving'){g.helm={};g.speed=5}
    if(reason==='deck')g.support={id:'truck'}
    g.bag={empty:1,line:1,worms:1}
    if(reason==='brook'){
      assert(g.nearWater())
      assert(g.use('empty'))
      assert.deepEqual(g.bag,{dirty:1,line:1,worms:1})
    }else{
      const start=g.clock
      assert(!g.nearWater(),reason)
      assert(!g.use('empty'),reason)
      assert(!g.use('line'),reason)
      assert.equal(g.clock,start)
      assert.deepEqual(g.bag,{empty:1,line:1,worms:1})
    }
  }
})

test('the last drink in a pocket can return its container even in an overloaded pack',()=>{
  for(const id of ['water','dirty','milk','waterjar']){
    const g=bank()
    g.food=g.water=5
    g.bag={radio:120,[id]:1}
    if(id==='milk')g.perishable.milk=g.clock+50
    const {used,limit}=packing(g)
    assert(used>limit)
    assert(g.use(id))
    assert.equal(g.water,5+items[id].water)
    assert.deepEqual(g.bag,{radio:120,[items[id].returns]:1})
    assert.equal(g.perishable[id],undefined)
    assert.equal(packing(g).used,used)
  }
})
