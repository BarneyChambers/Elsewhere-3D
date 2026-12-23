import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {languageList} from '../Elsewhere/src/languages.js'
import {site} from '../Elsewhere/src/network.js'
import {Land} from '../src/tiles.js'
import {tile,hash} from '../src/geo.js'
import {world} from './fixture.mjs'
import {items,recipeFor} from '../src/items.js'
import {staples,markets,marketMeals} from '../src/food/seasonings.js'
import {seasonArt} from '../src/item-art/seasonings.js'
import {foodRates,importChance,regionalGoods,supplyRegion} from '../src/stock/regional-food.js'
import {surfaceGoods,sourceIndex} from '../src/stock/sources.js'
import {matchingGoods} from '../src/stock/guide.js'
import {stockFor,restricted} from '../src/local-stock.js'
import {marketDay} from '../src/trade.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'

const grocery={id:'12/grocery',place:'grocery',fitting:'market',kind:'food',region:'zh'}
const regionIds=new Set(Object.values(markets).flat())
const exceptMarket=bag=>Object.fromEntries(Object.entries(bag).filter(([id])=>!regionIds.has(id)))
const pair=ids=>ids.slice().sort()

test('every region has local grocery staples and a shelf across the border for each import',()=>{
  assert.deepEqual(pair(Object.keys(markets)),pair(languageList.map(l=>l.code)))
  assert.equal(regionIds.size,staples.length)
  assert.deepEqual(pair(staples.map(([id])=>id)),pair([...regionIds]))
  for(const {code,name} of languageList){
    const possible=new Set(),foreign=new Set()
    const results=new Set(matchingGoods({query:name+' region'}).map(r=>r.id))
    for(let i=0;i<190;i++){
      const f={...grocery,region:code,id:'shop/'+i}
      const row=regionalGoods(f)
      assert.equal(row.local,markets[code])
      assert.notEqual(row.supplier,code)
      assert.equal(row.imports,markets[row.supplier])
      foreign.add(row.supplier)
      const index=surfaceGoods(f)
      assert.deepEqual(pair(index.filter(k=>regionIds.has(k))),pair([...row.local,...row.imports]))
      const bag=stockFor(f,i)
      for(const id of Object.keys(bag))if(regionIds.has(id)){
        assert(index.includes(id)&&!restricted(id))
        possible.add(id)
      }
      assert.deepEqual(exceptMarket(bag),stockFor({...f,region:null},i))
    }
    assert.equal(foreign.size,languageList.length-1)
    for(const id of markets[code]){
      assert(possible.has(id)&&results.has(id),id)
      assert(sourceIndex().get(id).has('Regional kitchens'))
      assert(marketMeals.some(row=>row[6][id]))
    }
  }
})

test('local deliveries respect departments and never displace the original draw',()=>{
  const meal={marketRegion:'ru',type:'home'}
  assert.equal(supplyRegion(meal,'meal'),'ru')
  assert.equal(supplyRegion(meal,'grocery'),undefined)
  assert.equal(supplyRegion({...meal,store:true},'restaurant'),'ru')
  assert.equal(supplyRegion({...meal,ghost:'house'},'meal'),undefined)
  for(const override of [{place:'clothes'},{place:'library'},{place:'medical'},{place:'traveller'},{company:0},
    {post:true},{fitting:'wardrobe'},{fitting:'fridge'},{fitting:'desk'},{fitting:'clothing'},{fitting:'washbasin'},
    {reserve:true},{vehicle:24},{stall:'meals'},{storage:true},{region:'__proto__'},{issue:'police'},{pickup:'apple'},{business:'dentist',fitting:'shelf'},
    {metro:'vault'},{fitting:'cabinet',workwear:'kitchen'}])
    assert.equal(regionalGoods({...grocery,...override}),undefined,JSON.stringify(override))
  const n=2048
  for(const [place,parts] of Object.entries(foodRates))for(const [fitting,chance] of Object.entries(parts)){
    const f={...grocery,place,fitting,region:'ar'}
    const row=regionalGoods(f)
    let local=0,foreign=0
    for(let i=0;i<n;i++){
      const contents=stockFor(f,i,0),skilled=stockFor(f,i,10)
      for(const id of regionIds)if(contents[id]){
        assert.equal(contents[id],1)
        assert.equal(skilled[id],1)
        if(row.local.includes(id))local++
        else if(row.imports?.includes(id))foreign++
        else assert.fail(id+' on '+place+' '+fitting)
      }
    }
    assert.ok(Math.abs(chance-local/n)<.045,place+' '+fitting+' '+local)
    assert.ok(Math.abs((row.imports?importChance:0)-foreign/n)<.045)
  }
})

test('daily traders rotate one familiar staple without growing the till or restocking a saved sale',()=>{
  for(const region of Object.keys(markets)){
    const f={...grocery,region,fitting:'shelf',counter:true}
    const g={day:1,trades:{},seedInt:1},seen=new Set()
    for(;g.day<=24;g.day++){
      const ticket=marketDay(g,f)
      assert.equal(Object.keys(ticket.shelf).length,6)
      const local=Object.keys(ticket.shelf).filter(id=>regionIds.has(id))
      assert.equal(local.length,1)
      assert(markets[region].includes(local[0]))
      seen.add(local[0])
      g.trades[f.id]=ticket
      ticket.shelf[local[0]]=0
      assert.equal(marketDay(g,f).shelf[local[0]],0)
    }
    assert.equal(seen.size,2)
  }
})

test('a real town gets its own menu and labels every eligible surface even at sector boundaries',()=>{
  const seed='Salt-1XQQGTC',w=new World(seed,{cacheScale:.25}),land=new Land(w)
  const cities={zh:[222,-226],ru:[-463,193],ar:[425,-135]}
  for(const [code,coords] of Object.entries(cities)){
    const t=site(w,0,...coords),[x,y]=t.p.map(tile),seen=new Set()
    for(const [a,b] of [[x,y],[x-1,y-1]]){
      const zone=land.generate(a,b,0,'survival')
      for(const f of zone.containers){
        if(!f.id.startsWith(t.id+'/')||!regionalGoods(f))continue
        if(f.cuisine){
          const tenant=zone.rooms.find(r=>r.id===f.room)
          assert.equal(tenant.cuisine,f.cuisine)
          assert.equal(tenant.marketRegion,code)
          assert.equal(f.region,supplyRegion(tenant,f.place))
          if(f.region!==code)continue
        }
        assert.equal(f.region,code)
        const bag=stockFor(f,hash(seed))
        for(const id of markets[code])if(bag[id]){
          assert(surfaceGoods(f).includes(id))
          seen.add(id)
        }
      }
      if(seen.size===markets[code].length)break
    }
    assert.deepEqual(pair([...seen]),pair(markets[code]),code)
  }
})

test('all market dishes respect their station, carry their nutrition through a save and can be eaten',()=>{
  const drawings=new Set()
  for(const [id] of [...staples,...marketMeals]){
    assert(seasonArt[id],id)
    const art=JSON.stringify(seasonArt[id])
    assert(!drawings.has(art))
    drawings.add(art)
  }
  for(const [id] of marketMeals){
    const g=world({testKit:false}),r=recipeFor(id)
    g.bag={...r.cost}
    if(r.fire){
      assert(!g.craft(id))
      assert.deepEqual(g.bag,r.cost)
      g.structures.push({id:'camp/1',type:'fire',p:[1,0],y:0,u:[1,0],w:1.06,d:1.06,h:.44,until:g.clock+60})
    }
    assert(g.craft(id),id)
    assert.deepEqual(g.bag,{[id]:r.n})
    const next=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
    next.water=next.food=20
    assert.equal(next.perishable[id],g.clock+items[id].perish)
    assert(next.use(id),id)
    assert.equal(next.food,20+items[id].food)
    assert.equal(next.gesture.item,id)
    assert.ok(['protein','produce','starch'].some(key=>next.wellbeing[key]>next.clock),id)
  }
})

test('the authoring contract rejects an unknown market, non-food item, duplicate staple or invalid import chance',()=>{
  for(const alter of [s=>delete s.staples.zh,s=>s.staples.x=['basmati','rice'],s=>s.staples.zh[0]='jacket',
    s=>s.staples.ru[0]='ginger',s=>s.staples.ar[1]='vaultRation',s=>s.staples.fr[0]='chicken',
    s=>s.foodRates.grocery.cabinet=-.4,s=>s.foodRates.clothes={},s=>s.importChance=1.1]){
    const data=contentCatalogue()
    alter(data.supply.markets)
    assert.throws(()=>checkContent(data),/markets/)
  }
})
