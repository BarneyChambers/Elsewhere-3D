import {test} from 'node:test'
import assert from 'node:assert/strict'
import {horizon,MINUTES_PER_SECOND} from '../src/climate.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {manifest} from '../src/delivery.js'
import {shoppingPlan} from '../src/shopping.js'
import {stopList} from '../src/shopping-panel.js'
import {supplyFinder} from '../src/stock/sources.js'
import {stopPlanner,preferNear,shoppingStops,pinStop} from '../src/stock/errands.js'

const home={id:'shop',door:[16,0],name:'Tool shop'}
const target=(key,x,door)=>({key,p:[x,0],name:key,distance:x*x,door})
const item=(id,x,pickup)=>({id,name:id,p:[x,0],pickup})
const targets=(...ids)=>ids.map(id=>({id,kind:'item',n:1}))
function around(shopping,...sites){
  return {p:[0,0],bag:{},cache:{},vehicles:{},shopping,
    space:{room:()=>home,get:()=>true,nearby:()=>sites},
    get seedInt(){throw Error('read the private seed')},
    peekLoot(){assert.fail('read a hidden roll')},
    stockContainer(){assert.fail('opened a container')}}
}
function rank(g,sources,near){
  const planner=stopPlanner(shoppingPlan(g))
  for(const [site,goods] of sources)planner.visit(site,goods)
  return planner.stops(near)
}

test('one door serves several fittings and each item appears at most once on a three-stop trip',()=>{
  const g=around(targets('wire','tape','apple','cloth','scrap','seed'),
    {...item('one',17,'wire'),room:home.id},{...item('two',18,'tape'),room:home.id},
    item('three',24,'apple'),item('four',32,'cloth'),item('five',33,'scrap'),item('six',42,'seed'))
  const list=shoppingStops(g)
  assert.equal(list.length,3)
  assert.equal(list[0].key,'shop')
  assert.equal(list[0].name,'Tool shop')
  assert.deepEqual(list[0].p,home.door)
  assert.deepEqual(list[0].matches.map(m=>m.id),['wire','tape'])
  assert.deepEqual(list.map(s=>s.key),['shop','three','four'])
  assert.ok(pinStop(g,list[0],false))
  assert.notEqual(g.marker,home.door)
  assert.deepEqual(g.marker,home.door)
  assert.equal(g.route,null)
  assert.deepEqual(g.cache,{})
  g.bag={wire:1,tape:1,apple:1,cloth:1,scrap:1,seed:1}
  assert.deepEqual(shoppingStops(g),[])
})

test('short trips favour the single close find over several sources that are further away',()=>{
  const g=around(targets('wire','parts','cloth'))
  const sources=[[target('quick',5),['wire','tape']],[target('hardware',39),['parts','wire','cloth']],
    [target('till',42),['parts','wire','cloth']]]
  const wide=rank(g,sources,false),short=rank(g,sources,true)
  assert.equal(wide[0].key,'hardware')
  assert.equal(short[0].key,'quick')
  assert.deepEqual(short[1].matches.map(m=>m.id),['parts','cloth'])
  assert.deepEqual(rank(g,sources.reverse(),false),wide)
  assert.equal(short.length,2)
})

test('route mode follows the local sun, the last playable minute and the population rule',()=>{
  for(const south of [0,3000000,-2000000]){
    const g={seedInt:29,mode:'survival',p:[0,south]}
    const dusk=horizon(g.seedInt,1,south,true)
    g.clock=dusk-61*MINUTES_PER_SECOND
    assert.equal(preferNear(g),false)
    g.clock+=MINUTES_PER_SECOND
    assert.equal(preferNear(g),true)
    g.clock=dusk
    assert.equal(preferNear(g),true)
    g.rules={population:0}
    assert.equal(preferNear(g),false)
    delete g.rules
    g.mode='explore'
    assert.equal(preferNear(g),false)
  }
})

test('do not confuse a loose supply with a salvage lead or suggest dismantling a listed object',()=>{
  const f=item('worktop',5,'mainsCord')
  const g=around(targets('wire'),f)
  assert.equal(shoppingStops(g)[0].matches[0].from,'mainsCord')
  assert.match(stopList(shoppingStops(g),false),/From Extension reel/)
  g.shopping=targets('mainsCord','wire')
  assert.deepEqual(shoppingStops(g)[0].matches.map(m=>m.id),['mainsCord'])
  const multi=around(targets('wire'),{...f,room:'shop'},{...item('loose',8,'wire'),room:'shop'})
  assert.equal(shoppingStops(multi)[0].matches[0].from,undefined)
})

test('a known parcel can share a door with ordinary supplies and retains its own label',()=>{
  const planner=stopPlanner(shoppingPlan(around(targets('wire','soda'))),
    new Map([['soda',target('shelf',26)]]))
  planner.visit({...target('shelf',26,'shop'),name:'Still <open>'},['wire'])
  const list=planner.stops()
  assert.equal(list.length,1)
  assert.equal(list[0].matches.find(row=>row.id==='soda').parcel,true)
  const html=stopList(list,true)
  assert.match(html,/Parcel/)
  assert.match(html,/Still &lt;open&gt;/)
  assert.ok(!html.includes('Still <open>'))
  assert.deepEqual(planner.stops(),list)
})

test('empty, searched and inaccessible locations never suggest stock or overwrite a previous marker',()=>{
  const g=around(targets('parts'),item('seen',3,'parts'),{...item('case',5,'parts'),metro:true},
    {...item('stash',4,'parts'),type:'stash'})
  const [stop]=shoppingStops(g)
  g.marker=[17,18]
  g.cache.seen={parts:1}
  assert.deepEqual(shoppingStops(g),[])
  assert.equal(pinStop(g,stop,false),false)
  assert.deepEqual(g.marker,[17,18])
  assert.deepEqual(shoppingStops(around([])),[])
})

test('verify the vehicle has not moved or been searched again before marking it',()=>{
  const g=around(targets('fieldPad'))
  const v={...orderVehicle(buildOrder(921,'ambulance'),'van'),p:[23,0],y:0,u:[1,0],hp:100}
  g.vehicles[v.id]=v
  const [stop]=shoppingStops(g)
  assert.equal(stop.vehicle,'boot')
  assert.equal(stop.key,manifest(v).id)
  v.p[0]++
  assert.equal(pinStop(g,stop,false),false)
  assert.equal(g.marker,undefined)
  const [next]=shoppingStops(g)
  assert.ok(pinStop(g,next,false))
  g.cache[manifest(v).id]={}
  assert.deepEqual(shoppingStops(g),[])
})

test('a neighbourhood walk can populate the guide and the shopping suggestions together',()=>{
  const g=around(targets('cloth','wire'),item('wire',17,'wire'),item('basket',14,'darnKit'))
  let scans=0
  const original=g.space.nearby
  g.space.nearby=(...args)=>{scans++;return original(...args)}
  const planner=stopPlanner(shoppingPlan(g))
  const find=supplyFinder(g,planner.visit)
  assert.equal(find('').get('wire').key,'wire')
  assert.equal(find('wire').get('wire').key,'wire')
  assert.equal(planner.stops().length,2)
  assert.equal(planner.stops(true).length,2)
  assert.equal(scans,1)
})
