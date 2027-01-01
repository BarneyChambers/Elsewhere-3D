import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {appraise,itemMass,lootOrder,priceContext,saleSummary} from '../src/appraisal.js'
import {bidFor,quote,saleList} from '../src/trade.js'
import {items} from '../src/items.js'
import {takeNearby,vicinity} from '../src/vicinity.js'

test('a pocket appraisal uses the exchange bid for every tradable item and never offers coins for excluded items',()=>{
  const g=world()
  g.equip={};g.testKit=false
  const context=priceContext(g)
  assert(!context.counter)
  for(const id in items){
    g.bag={[id]:1}
    const v=appraise(g,id,context)
    assert(v.label&&Number.isFinite(v.rate),id)
    if(id==='coins'){
      assert(v.cash)
      assert.equal(saleSummary(g,id,v),'1 coin to spend')
    }else if(saleList(g).includes(id)){
      assert.equal(v.unit,bidFor({},id),id)
      assert.equal(v.rate,v.unit/items[id].weight,id)
    }else{
      assert.equal(v.unit,0,id)
      assert.equal(v.price,'No resale')
    }
  }
  assert.equal(itemMass(items.coins.weight),'8 g')
  assert.equal(itemMass(.5),'0.50 kg')
})

test('a counter in reach changes the live offer with no trade, restock or imaginary buyer',()=>{
  const g=world(),f={id:'till',p:g.p,y:g.y,court:true,counter:true,place:'bakery'}
  g.space.get(g.p).containers.push(f)
  g.bag={scrap:4,coat:1};g.equip={body:'coat'}
  const ticket=g.trades.till={day:g.day,wanted:'scrap',shelf:{},float:10}
  const context=priceContext(g),v=appraise(g,'scrap',context)
  assert.equal(context.counter.id,'till')
  assert.equal(v.unit,quote(g,ticket,'scrap',true).amount)
  assert.equal(v.unit,bidFor({},'scrap')+2)
  assert.equal(v.label,'Wanted here')
  assert.match(saleSummary(g,'scrap',v),/Till covers 3 of 4/)
  assert.match(saleSummary(g,'coat',appraise(g,'coat',context)),/Equipped/)
  assert.deepEqual(ticket,{day:g.day,wanted:'scrap',shelf:{},float:10})
  ticket.float=0
  assert.match(appraise(g,'scrap',context).status,/Till/)
  f.p=[12,0]
  assert.equal(appraise(g,'scrap',priceContext(g)).unit,bidFor({},'scrap'))
})

test('practical warnings and needs take precedence over price and compare with what is worn',()=>{
  const g=world(),view=id=>appraise(g,id,priceContext(g))
  g.bag={satchel:1};g.equip={back:'satchel'}
  assert.equal(view('ruck').label,'+180 slots')
  assert.equal(view('pack').label,'+120 slots')
  assert.equal(view('camera').tone,'gold')
  assert.equal(view('cloth').label,'Low resale')
  assert.equal(view('scrap').label,'Repairs')
  g.health=12;g.bleed=3;g.water=g.food=9;g.mode='survival';g.mission={phase:0}
  assert.equal(view('kit').label,'For bleeding')
  assert.equal(view('water').label,'Water +38')
  assert.equal(view('beans').tone,'need')
  assert.equal(view('dirty').label,'Boil first')
  assert.equal(view('spoiled').tone,'warning')
  assert.equal(view('freshfish').tone,'warning')
  assert.equal(view('fuse').tone,'need')
  g.bag.fuse=1
  assert.notEqual(view('fuse').tone,'need')
  assert.equal(view('fuse').unit,0)
})

test('sorting a container by weight or resale keeps every pickup bound to its real source',()=>{
  const g=world(),value=id=>appraise(g,id,priceContext(g))
  g.addDrop([.26,0],'bag','left',{water:1,watch:1})
  g.addDrop([1.1,0],'bag','right',{camera:1,watch:2})
  const sources=vicinity(g),copy=structuredClone(sources)
  assert.deepEqual(lootOrder(sources,value,'').map(s=>s.index),[0,1])
  assert.deepEqual(lootOrder(sources,value,'unit').map(s=>s.index),[1,0])
  const [first]=lootOrder(sources,value,'rate')
  assert.equal(first.ids[0],'watch')
  assert.deepEqual(sources,copy)
  assert.equal(takeNearby(g,sources[first.index].f.id,first.ids[0]),1)
  assert.equal(g.bag.watch,1)
  assert.equal(g.cache[sources[1].f.id].watch,2)
})
