import assert from 'node:assert/strict'
import test from 'node:test'
import {boatCode,boatOrder,boatTypes} from '../src/boats/catalogue.js'
import {boatBook,boatAction,boatInput,choices} from '../src/boats/book.js'
import {FieldMap} from '../src/map.js'
import {locateBoats,boatMarker,visibleBoat} from '../src/boats/locations.js'

function make(mode='explore'){
  const game={mode,p:[0,0],boats:new Map(),seed:'Halcyon'}
  return {game,group:'Boats',panelId:'journal',start(a){this.started=a},show(id){this.shown=id}}
}

test('search finds every boat by name, tier and drive and respects the active filter',()=>{
  for(const t of boatTypes){
    assert.ok(choices(t.name,t.tier).includes(t))
    assert.ok(choices(t.drive,'').includes(t))
  }
  assert.equal(choices('','').length,53)
  assert.equal(choices('','legendary').length,5)
  assert.equal(choices('Reed Skiff','rare').length,0)
})

test('a trial starts a separate survivor with the exact finish and option code in the book',async()=>{
  const app=make(),g=app.game
  const order=boatOrder('summer',{key:'trimaran'}),code=boatCode(order)
  const paint=()=>boatBook(app,g)
  assert.match(paint(),/boatPreview/)
  boatInput(app,{id:'boatCode',value:'  '+code.toUpperCase()+'  '},paint)
  await boatAction(app,'apply',paint)
  const page=paint()
  assert.ok(page.includes('Glacier Wing')&&page.includes('#boat='+code))
  assert.match(page,/New sea trial/)
  assert.match(page,/Launch here/)
  await boatAction(app,'trial',paint)
  assert.deepEqual(app.started.boat,order)
  assert.equal(app.started.mode,'explore')
  assert.equal(g.boats.size,0)
})

test('invalid codes preserve the selected hull and escape text, and an online party can only inspect',async()=>{
  const app=make(),g=app.game
  g.helm={order:boatOrder(99,{key:'dinghy'})}
  const paint=()=>boatBook(app,g)
  assert.ok(paint().includes(boatCode(g.helm.order)))
  boatInput(app,{id:'boatCode',value:'<svg onload=x>'},paint)
  await boatAction(app,'apply',paint)
  assert.ok(!paint().includes('<svg onload=x>'))
  assert.ok(paint().includes(boatCode(g.helm.order)))
  app.online={}
  assert.doesNotMatch(paint(),/New sea trial|Launch here/)
  await boatAction(app,'trial',paint)
  await boatAction(app,'launch',paint)
  assert.ok(!app.started&&!g.boats.size)
  app.online=null;g.mode='survival'
  assert.doesNotMatch(paint(),/Launch here/)
  await boatAction(app,'launch',paint)
  assert.equal(g.boats.size,0)
})

test('waypoints follow actual hulls and cannot be fabricated from a stale choice',async()=>{
  const app=make(),g=app.game
  const paint=()=>boatBook(app,g)
  const order=boatOrder('found',{key:'skiff'})
  const b={order,p:[52,-99],id:'boat/launch/77',modified:true}
  g.boats.set(b.id,b)
  assert.ok(paint().includes('Locate'))
  const before=paint()
  const cmd=/data-do="boats:(locate[^"]*)"/.exec(before)?.[1]
  assert.ok(cmd)
  g.boats.delete(b.id)
  await boatAction(app,cmd,paint)
  assert.ok(!g.marker)
  g.boats.set(b.id,b)
  paint()
  await boatAction(app,cmd,paint)
  assert.deepEqual(g.marker,b.p)
  assert.notEqual(g.marker,b.p)
  assert.equal(app.shown,'map')
})

test('the chart and journal prioritise a dry lower gate over the middle of a hull',async()=>{
  const app=make(),g=app.game
  const order=boatOrder(11,{key:'skiff'})
  const boat=(id,x)=>({id,order,p:[x,2],boarding:{p:[x-1,4]},v:0,drift:0})
  const berth=boat('berth',27),offscreen=boat('other',600),busy=boat('busy',10),fast=boat('fast',15)
  fast.v=1
  g.boatOccupied=id=>id==='busy'
  g.helm=boat('pilot',2)
  for(const b of [busy,offscreen,berth,fast,g.helm])g.boats.set(b.id,b)
  assert.deepEqual(locateBoats(g),[berth])
  assert.deepEqual(boatMarker(g,berth),berth.p,'at sea chart the hull')
  g.helm=null;g.boats.delete('pilot')
  assert.deepEqual(boatMarker(g,berth),berth.boarding.p)
  assert.match(new FieldMap(app).html(),/Find a boat/)
  app.show=(id,data)=>{app.data=data;app.shown=id}
  boatBook(app,g)
  await boatAction(app,'locate0',()=>{})
  assert.deepEqual(g.marker,berth.boarding.p)
  assert.deepEqual(new FieldMap(app).center,g.marker)
  offscreen.modified=true
  assert.deepEqual(locateBoats(g),[berth,offscreen])
})

test('moorings have one line-of-sight prompt and stay hidden behind walls or on unloaded shores',()=>{
  const g=make().game
  const berth={id:'A',waterY:2,p:[0,41],v:0,plan:{freeboard:.45,beam:2}}
  const near={...berth,id:'B',p:[3,12]}
  g.boats.set('A',berth);g.boats.set('B',near)
  g.space={get:()=>true,cast:(p,y,q)=>q===near.p?.1:1}
  g.y=2
  assert.equal(visibleBoat(g),berth)
  g.space.cast=()=>1
  assert.equal(visibleBoat(g),near)
  g.space.get=()=>false
  assert.equal(visibleBoat(g),undefined)
  g.space.get=()=>true
  g.helm=near
  assert.equal(visibleBoat(g),undefined)
  g.helm=null;g.p=[4,12]
  assert.equal(visibleBoat(g),undefined,'the actual boarding prompt takes priority up close')
})

test('a rejected swap shows advice at the launch button, separate from code feedback',async()=>{
  const app=make(),g=app.game
  g.helm={order:boatOrder(7,{key:'record'}),site:'launch',v:6,drift:0,p:[0,0],yaw:0}
  const paint=()=>boatBook(app,g)
  paint()
  await boatAction(app,'pick-trimaran',paint)
  await boatAction(app,'launch',paint)
  assert.match(paint(),/Swap at rest<\/span><\/button><p class="note" role="alert">Stop before changing boats\./)
  assert.match(paint(),/boatFeedback" role="status"><\/div>/)
  assert.match(paint(),/boats:pick-trimaran" aria-pressed="true"/)
  await boatAction(app,'pick-record',paint)
  assert.doesNotMatch(paint(),/Stop before changing boats/)
})
