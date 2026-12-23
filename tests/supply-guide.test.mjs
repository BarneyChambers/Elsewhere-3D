import test from 'node:test'
import assert from 'node:assert/strict'
import {items} from '../src/items.js'
import {outfits,rewards} from '../src/professions.js'
import {guideItems,matchingGoods,outfitPieces} from '../src/stock/guide.js'
import {sourceIndex,surfaceGoods,supplyLeads} from '../src/stock/sources.js'
import {stockFor} from '../src/local-stock.js'
import {ranges,byBusiness,byVenue} from '../src/stock/workwear.js'
import {inventoryGear,recoverable} from '../src/wardrobe/ratings.js'
import {costumes} from '../src/wardrobe/costume-loot.js'

const chef=['found_toque','found_chefJacket','found_workPants','found_clogs']
const ids=options=>matchingGoods(options).map(r=>r.id)
const sources=id=>[...sourceIndex().get(id).values()].flatMap(v=>[...v]).join(' ')
test('each item points to an acquisition route and every occupational and reserve reward is explicit',()=>{
  assert.deepEqual(new Set(sourceIndex().keys()),new Set(Object.keys(items)))
  assert.equal(guideItems().length,Object.keys(items).length)
  for(const [id,groups] of sourceIndex()){
    assert.ok(groups.size&&sources(id).length>3,id)
    assert.ok(!sources(id).includes('undefined'),id)
    assert.ok([...groups.keys()].some(k=>k!=='Worn with'),id)
  }
  for(const [code,{id}] of Object.entries(rewards)){
    assert.ok(sources(id).includes(outfits[code].role),id)
    assert.ok(!sourceIndex().get(id).has('Clean clothing'),id)
    assert.deepEqual(outfitPieces(id),[])
  }
  for(const {id} of costumes)assert.match(sources(id),/rare costume/)
  for(const [cut,piece] of recoverable){
    assert.ok(sourceIndex().get(piece.id).has('Recover'),cut)
    assert.equal(inventoryGear[piece.id],cut)
  }
  for(const id of ['comet','fw180','vaultRation','vaultSerum']){
    assert.match(sources(id),/(32|40) m/)
    assert.doesNotMatch(sources(id),/drawer|home|cabinet/i)
  }
})

test('search combines a partial name with its source, cut, full set, equipment family or held state',()=>{
  assert.deepEqual(ids({query:' chef   HAT '}),['found_toque'])
  assert.equal(ids({query:'chefs jacket'})[0],'found_chefJacket')
  assert.deepEqual(new Set(ids({query:'chef outfit'})),new Set(chef))
  assert.deepEqual(outfitPieces(chef[0]),[{name:'Chef',ids:chef}])
  assert.deepEqual(ids({query:'chef',scope:'carried',bag:{found_toque:1,found_clogs:0}}),['found_toque'])
  assert.deepEqual(ids({query:'chef',scope:'local',leads:new Map([[chef[1],{}]])}),[chef[1]])
  assert.ok(ids({query:'rocket launcher',group:'Weapons'}).includes('comet'))
  assert.ok(ids({query:'launcher'}).includes('fw176'))
  assert.ok(ids({query:'restaurant',group:'Clothing'}).includes('found_chefJacket'))
  assert.ok(!ids({query:'launcher',group:'Care'}).length)
  assert.deepEqual(ids({query:'zzznotanitem'}),[])
})

test('the public clothing profile covers the actual clean roll, including spares and limited rails',()=>{
  for(const [workwear,line] of Object.entries(ranges)){
    const key=table=>Object.keys(table).find(id=>table[id]===workwear)
    const f={room:'shop',id:'shop/'+workwear,business:key(byBusiness)??'house',workwear,
      venue:key(byVenue),fitting:['wardrobe','hall','shoes','rail'].includes(workwear)?'wardrobe':'cabinet'}
    const potential=surfaceGoods(f)
    assert.ok(potential?.length,line.name)
    for(let seed=0;seed<50;seed++)for(const id of Object.keys(stockFor(f,seed))){
      assert.ok(potential.includes(id),line.name+' / '+id)
    }
    assert.ok(!potential.includes('skylark')&&!potential.includes('routezero'))
  }
})

test('mark a nearby unsearched door without opening storage or reading hidden outcomes',()=>{
  const point=(id,x,context)=>({id,p:[x,0],room:id,kind:'food',name:'Case',...context})
  const kitchen=point('shop',11,{fitting:'cabinet',business:'restaurant',workwear:'kitchen'})
  const jeweller=point('jeweller',4,{fitting:'displayCase',business:'jewelry'})
  const contents=[kitchen,jeweller,point('ordinary',2,{place:'hardware',fitting:'cabinet'}),
    point('opened',1,{business:'restaurant',workwear:'kitchen',fitting:'cabinet'}),
    point('locker',2,{storage:true,type:'stash'}),point('underground',1,{metro:true,reserve:'military',depth:40,stock:'arsenal'})]
  const g={p:[0,0],cache:{opened:{found_toque:2}},get seedInt(){throw Error('no seed')},
    peekLoot(){assert.fail('no peeking')},space:{nearby:()=>contents,room:p=>p[0]===11?{id:'shop',name:'Diner',door:[10,1]}:null}}
  const before=structuredClone(g.cache)
  const leads=supplyLeads(g)
  assert.deepEqual(g.cache,before)
  for(const item of chef)assert.deepEqual(leads.get(item),{key:'shop',p:[10,1],name:'Diner',distance:101})
  assert.equal(leads.get('found_pearls').key,'jeweller')
  assert.ok(!leads.has('comet')&&!leads.has('fw180'))
  g.cache.shop={}
  assert.ok(!supplyLeads(g).has(chef[0]))
  assert.deepEqual(surfaceGoods({...kitchen,pickup:'stew'}),['stew'])
  assert.ok(!surfaceGoods({...kitchen,kind:'infected'}))
  assert.ok(!surfaceGoods({...kitchen,storage:true}))
  const books=surfaceGoods({kind:'bag',stall:'records',storage:true})
  assert.ok(books.includes('reel0')&&!books.includes('cassette'))
  assert.deepEqual(surfaceGoods({kind:'__proto__',business:'constructor',fitting:'shelf'}),[])
})

test('the parcel filter combines item names and categories and excludes other nearby or carried supplies',()=>{
  const options={parcels:new Map([['soda',{}],['chocolate',{}]]),scope:'parcels',leads:new Map([['water',{}]]),bag:{watch:1}}
  assert.deepEqual(ids(options).sort(),['chocolate','soda'])
  assert.deepEqual(ids({...options,query:'orange soda'}),['soda'])
  assert.deepEqual(ids({...options,query:'watch'}),[])
  assert.deepEqual(ids({...options,group:'Weapons'}),[])
  assert.deepEqual(ids({...options,parcels:new Map()}),[])
})
