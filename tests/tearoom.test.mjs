import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {recipeFor,items} from '../src/items.js'
import {marketDay} from '../src/trade.js'
import {drinks,bites,teaMenu} from '../src/food/tearoom.js'
import {markets,marketMeals} from '../src/food/seasonings.js'
import {teaArt} from '../src/item-art/tearoom.js'
import {sip} from '../src/food-props.js'
import {counterModel} from '../src/item-models/counter.js'
import {sourceIndex} from '../src/stock/sources.js'
import {supplyRegion,menuLine,localDish,tableChance,regionalTables} from '../src/stock/regional-food.js'
import {displayFor} from '../src/stock/displays.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'

test('a drink, small plate and main course in each region can turn up in person and on sale',()=>{
  const index=sourceIndex()
  assert.deepEqual(Object.keys(teaMenu).sort(),Object.keys(markets).sort())
  assert.equal(new Set(Object.values(teaMenu).flat()).size,32)
  for(const [region,pair] of Object.entries(teaMenu)){
    const [drink,snack]=pair
    assert(sip(drink)&&!sip(snack))
    const kitchen=regionalTables[menuLine('restaurant',region)]
    assert.deepEqual(kitchen.ids.slice(1),pair)
    assert(marketMeals.some(r=>r[0]===kitchen.ids[0]))
    for(const id of kitchen.ids){
      assert(index.get(id).get('On tables').has(kitchen.label))
      assert(index.get(id).get('For sale').has(kitchen.label))
      assert(counterModel(id)&&counterModel(id,true),id)
    }
    for(const place of ['coffee','pub','bakery','restaurant']){
      const id='mainstreet/'+region+'/'+place
      const room={id,store:true,marketRegion:region}
      const f={id:id+'/shelf',place,region,counter:true,fitting:'shelf'}
      const line=menuLine(place,region),menu=regionalTables[line].ids
      assert.equal(supplyRegion(room,place),region)
      assert.deepEqual(localDish(f),menu)
      const counters=new Set(),tables=new Set()
      let hits=0
      for(let i=1;i<=256;i++){
        const table=displayFor({...room,salt:i},place)
        if(table.line===line){hits++;tables.add(table.item)}
        const {shelf}=marketDay({seedInt:80,day:i,trades:{}},f)
        assert.equal(Object.keys(shelf).length,6)
        const local=Object.keys(shelf).filter(k=>menu.includes(k))
        assert.equal(local.length,1)
        counters.add(local[0])
      }
      assert(Math.abs(hits/256-tableChance)<.13)
      assert.deepEqual(counters,new Set(menu))
      assert.deepEqual(tables,new Set(menu))
    }
  }
})

test('restaurant signs outrank the address without changing the menu in the flat upstairs',()=>{
  const room={id:'town/lot-12',marketRegion:'ru',business:'restaurant',cuisine:'indian',store:true}
  assert.equal(supplyRegion(room,'restaurant'),'hi')
  assert.equal(supplyRegion({...room,level:1,store:false},'meal'),'ru')
  for(const type of ['local','regional',undefined])assert.equal(supplyRegion({...room,cuisine:type},'restaurant'),'ru')
  for(const cuisine of ['pizza','italian'])assert.equal(supplyRegion({...room,cuisine},'restaurant'),'it')
  assert.equal(supplyRegion({...room,cuisine:'asian',marketRegion:'ja'},'restaurant'),'ja')
  const choices=new Set()
  for(let i=0;i<128;i++){
    choices.add(supplyRegion({...room,id:'shop/'+i,cuisine:'asian'},'restaurant'))
    const front=displayFor({...room,salt:i},'restaurant')
    assert(['diner','dining_hi'].includes(front.line))
    const upstairs=displayFor({...room,salt:i,level:1,store:false},'meal')
    assert(!upstairs)
    assert.equal(displayFor({...room,salt:i,business:'ice_cream'},'coffee').line,'gelato')
  }
  assert.deepEqual(choices,new Set(['zh','ja','id']))
  const f={place:'coffee',region:'ar',fitting:'shelf',counter:true}
  for(const extra of [{place:'auto'},{fitting:'bench'},{company:0},{issue:'sporting'},{counter:false},
    {business:'ice_cream'},{venue:'dental'},{post:true},{region:'__proto__'}])assert(!localDish({...f,...extra}))
})

test('all 32 servings are cookable beyond the home region, with real expiry, consumption and grip',()=>{
  for(const [,id] of [...drinks,...bites]){
    assert(teaArt[id])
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
    const item=items[id]
    assert.equal(next.perishable[id],g.clock+item.perish)
    next.food=next.water=next.warmth=25
    assert(next.use(id),id)
    assert.equal(next.gesture.drink,sip(id))
    assert.equal(next.food,25+item.food)
    assert.equal(next.water,25+item.water)
    assert.equal(next.warmth,25+(item.warmth||0))
    assert.equal(next.bag[id]||0,r.n-1)
  }
})

test('invalid menu lengths, mixed codes and non-food offerings fail at export',()=>{
  for(const edit of [s=>s.markets.cuisines.asian.push('xx'),s=>s.markets.menus.pub='canteen',
    s=>s.markets.tableChance=3,s=>s.departments.displays.dining_zh.ids.pop(),
    s=>s.departments.displays.cafe_ar.ids[1]='conPanna',s=>s.departments.displays.cafe_hi.ids[0]='gloves']){
    const data=contentCatalogue()
    edit(data.supply)
    assert.throws(()=>checkContent(data),/markets/)
  }
})
