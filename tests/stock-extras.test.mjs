import test from 'node:test'
import assert from 'node:assert/strict'
import {stockFor} from '../src/local-stock.js'
import {items} from '../src/items.js'
import {companies} from '../src/companies.js'
import {classics} from '../src/classics.js'
import {sourceIndex,surfaceGoods,supplyLeads} from '../src/stock/sources.js'
import {matchingGoods,sourceGroups,guideItems} from '../src/stock/guide.js'
import {recordings} from '../src/recordings.js'

const counter=(place,fitting,kind,extra={})=>({id:'unit/'+place+'/'+fitting,room:'unit',place,fitting,kind,...extra})
const fixtures=[
  counter('auto','bench','tools'),counter('auto','industrial','tools'),counter('auto','pallet','crate'),
  counter('hardware','rack','tools'),counter('electronics','rack','parts'),counter('electronics','bench','tools'),
  counter('home','cabinet','bag'),counter('medic','shelf','home'),counter('painter','shelf','home'),
  counter('coffee','shelf','food'),counter('clothes','wardrobe','clothes'),counter('bank','till','parts'),
  counter('grocery','counter','parts'),counter('restaurant','fridge','food',{storage:true}),
  {id:'yard',kind:'yard-wood'},{id:'traveller',kind:'bag'},{id:'boot/jeep',kind:'car',vehicle:'jeep',storage:true,model:6},
  {id:'box',kind:'crate'},{id:'paint-rags',kind:'scrap'}
]
for(const [company,c] of companies.entries()){
  for(const part of ['shelf','dispatch','cabinet'])fixtures.push(counter('electronics',part,c.type,{company}))
  fixtures.push({id:'wreck/'+company,kind:'car',operator:company})
}
for(const [i] of classics.entries())fixtures.push({id:'cargo/'+i,kind:'car',vehicle:'classic',model:4+i,operator:i})

test('every guide entry for counters, parcels, cases and vehicle freight can roll, and the reverse is true',()=>{
  for(const f of fixtures){
    const expected=new Set(surfaceGoods(f)),rolled=new Set()
    assert.ok(expected.size&&[...expected].every(id=>Object.hasOwn(items,id)),f.id)
    for(let seed=0;seed<12000&&(seed<200||rolled.size<expected.size);seed++){
      for(const id of Object.keys(stockFor(f,seed,seed%11))){
        assert.ok(expected.has(id),f.id+' omitted '+id)
        rolled.add(id)
      }
    }
    assert.deepEqual(rolled,expected,f.id+' suggests items that cannot drop')
  }
})

test('extra products follow the specific fitting and do not leak from a sign to a nearby drawer',()=>{
  const has=(place,part,id)=>surfaceGoods(counter(place,part,'parts')).includes(id)
  assert.ok(has('auto','bench','wax'))
  assert.ok(has('auto','industrial','chains'))
  assert.ok(has('hardware','rack','jack'))
  assert.ok(!has('auto','cabinet','wax'))
  assert.ok(!has('hardware','desk','chains'))
  assert.ok(has('medic','shelf','camera'))
  assert.ok(!has('medic','cabinet','camera'))
  assert.ok(has('electronics','bench','reel5'))
  assert.ok(!has('electronics','cabinet','reel5'))
  assert.ok(has('painter','shelf','reel2'))
  assert.ok(surfaceGoods({kind:'bag'}).includes('bell'))
  assert.ok(surfaceGoods({kind:'bag'}).includes('postbag'))
  assert.ok(!surfaceGoods({kind:'car'}).includes('silk'))
  const partial=surfaceGoods(counter('electronics','bench','tools',{company:7}))
  assert.ok(recordings.every(t=>partial.includes(t.id)))
})

test('search supports manufacturer products and the names of classic cars without resolving a private roll',()=>{
  const index=sourceIndex()
  assert.ok(index.get('roadbook').get('Vehicle boots').has('Mistral GT'))
  assert.ok(matchingGoods({query:'Mistral GT'}).some(row=>row.id==='flask'))
  const car={id:'wreck',kind:'car',operator:6,p:[8,0]}
  const f={...counter('auto','industrial','tools'),p:[10,0]}
  const empty={...f,id:'nearby',p:[1,0]}
  const g={p:[0,0],cache:{nearby:{}},space:{nearby:()=>[car,f,empty],room:()=>null},
    get seedInt(){throw Error('consulted a seed')},peekLoot(){assert.fail('revealed contents')}}
  const spots=supplyLeads(g)
  assert.equal(spots.get('wax').key,'wreck')
  assert.equal(spots.get('dice').key,'wreck')
  for(const id of companies[6].products)assert.equal(spots.get(id).key,'wreck')
  g.cache.wreck={}
  assert.equal(supplyLeads(g).get('wax').key,f.id)
  assert.deepEqual(g.cache,{nearby:{},wreck:{}})
})

test('do not send anyone to stashes, empty storage or a sealed underground room for advertised goods',()=>{
  const f=counter('auto','shelf','tools',{company:0})
  for(const blocked of [{storage:true},{type:'stash'},{reserve:'response'},{metro:true},{kind:'infected'}]){
    assert.equal(surfaceGoods({...f,...blocked}),undefined)
  }
  assert.deepEqual(surfaceGoods({...f,pickup:'cell'}),['cell'])
  assert.deepEqual(surfaceGoods({kind:'__proto__',place:'constructor',company:'length',fitting:'shelf'}),[])
})

test('the matching supplier or model is visible and the guide never discards a source category',()=>{
  for(const row of guideItems()){
    const groups=sourceGroups(row)
    const expected=new Map(row.sources)
    expected.delete('Worn with')
    assert.deepEqual(new Map(groups.map(g=>[g.label,new Set(g.list)])),expected,row.id)
  }
  for(const [query,id,source] of [['Mistral GT','flask','Vehicle boots'],['Daybreak Fruit','citrus','Suppliers'],
    ['boxing','fingerTape','On tables']]){
    const row=matchingGoods({query}).find(r=>r.id===id)
    const [first]=sourceGroups(row,query)
    assert.equal(first.label,source)
    assert.ok(first.list[0].toLowerCase().includes(query.toLowerCase()))
  }
  const another={sources:new Map([['New supplier',new Set(['Second source','First source'])]])}
  assert.deepEqual(sourceGroups(another,'first')[0].list,['First source','Second source'])
})
