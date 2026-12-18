import assert from 'node:assert/strict'
import test from 'node:test'
import {boatCode,boatOrder,boatTypes} from '../src/boats/catalogue.js'
import {boatBook,boatAction,boatInput,choices} from '../src/boats/book.js'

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
