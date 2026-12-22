import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items,recipeFor} from '../src/items.js'
import {stackSize} from '../src/packing.js'
import {bindable} from '../src/action-bar.js'
import {sowingPlan,harvestTime,plotPrompt} from '../src/fieldwork.js'
import {cultivars,packetFor,gardenDishes} from '../src/food/garden.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {buildPlot} from '../src/garden-props.js'
import {rationBatch} from '../src/food-props.js'
import {stockFor} from '../src/local-stock.js'
import {surfaceGoods,sourceIndex} from '../src/stock/sources.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'

const save=g=>validateSurvivor(structuredClone(g.snapshot()))
const temperate=g=>Object.defineProperty(g,'degrees',{value:18,writable:true})
test('a named seed packet follows the temperature window, local survey and save, then returns one packet',()=>{
  for(const [id,{low,high,extra,name}] of Object.entries(cultivars)){
    const g=world({testKit:false}),packet=packetFor(id)
    assert.ok(bindable(packet)&&stackSize(packet)===stackSize('seed'))
    assert.equal(items[packet].sows,id)
    assert.equal(items[id].packet,packet)
    temperate(g)
    g.bag={plot:1,[packet]:1}
    assert.ok(!g.use(packet))
    assert.ok(g.use('plot'))
    const [plot]=g.structures
    plot.greens=2;plot.growHours=14
    for(const degrees of [low-1,high+1]){
      g.degrees=degrees
      assert.equal(g.use(packet),false)
      assert.equal(g.bag[packet],1)
      assert.match(g.messages.at(-1).text,/Too cold|Too hot/)
      assert.equal(plot.crop,undefined)
    }
    for(const degrees of [low,high]){
      g.degrees=degrees
      assert.equal(sowingPlan(g,packet).crop,id)
    }
    assert.equal(g.use(packet),true)
    assert.equal(g.bag[packet],undefined)
    assert.equal(plot.crop,id)
    assert.equal(harvestTime(plot),g.clock+(14+extra)*60)
    const h=world({saved:save(g),testKit:false}),bed=h.structures[0]
    h.clock=harvestTime(bed)
    assert.ok(plotPrompt(h,bed).includes(name))
    h.useBuild(bed)
    assert.deepEqual(h.bag,{[id]:2,[packet]:1},id)
    assert.equal(h.perishable[id],h.clock+items[id].perish)
    assert.equal(bed.crop,undefined)
    temperate(h)
    assert.ok(h.use(packet))
    assert.equal(bed.crop,id)
    assert.ok(!h.use(packet))
  }
})
test('no partial harvest or packet deletion when the second stack would overflow',()=>{
  const g=world({testKit:false})
  g.bag={plot:1,runnerSeeds:1}
  temperate(g)
  assert.ok(g.use('plot')&&g.use('runnerSeeds'))
  const [bed]=g.structures
  g.clock=harvestTime(bed)
  g.bag={rag:44}
  const before=structuredClone(bed)
  g.useBuild(bed)
  assert.deepEqual(g.bag,{rag:44})
  assert.deepEqual(bed,before)
  g.give('rag',-4)
  g.useBuild(bed)
  assert.deepEqual(g.bag,{rag:40,runner:3,runnerSeeds:1})
  g.useBuild(bed)
  assert.equal(g.bag.runnerSeeds,1)
  const invalid=save(g)
  invalid.structures[0].crop='__proto__'
  assert.throws(()=>validateSurvivor(invalid),/seasonal crop/)
})
test('nurseries and produce counters each have the right half of every crop pair',()=>{
  const seen=new Set(),expected=Object.keys(cultivars)
  for(const [venue,packets] of [['nursery',true],['greengrocer',false]]){
    const source={place:'grocery',venue,business:'greengrocer',fitting:'shelf',kind:'food'}
    const possible=new Set(surfaceGoods(source))
    for(const id of expected){
      assert.ok(possible.has(packets?packetFor(id):id),id)
      assert.ok(!possible.has(packets?id:packetFor(id)))
      assert.ok(sourceIndex().get(id).has('Grow'))
    }
    for(let n=0;n<600;n++)for(const id of Object.keys(stockFor({...source,id:venue+'/'+n},804)))seen.add(id)
  }
  for(const id of expected)assert.ok(seen.has(id)&&seen.has(packetFor(id)),id)
})
test('each named crop has distinct geometry, fits its plot and makes a useful kitchen ingredient',()=>{
  const models=new Set(),servings=new Set()
  const ids=Object.keys(cultivars)
  for(const crop of ids){
    assert.ok(gardenDishes.some(row=>row[7][crop]),crop)
    for(const ripe of [false,true]){
      const m=new Batch()
      buildPlot(m,{crop,ripe})
      const {data,indices}=m.bake()
      assert.ok(data.every(Number.isFinite)&&Math.max(...indices)<data.length/STRIDE,crop)
      for(let i=0;i<data.length;i+=STRIDE){
        assert.ok(Math.abs(data[i])<1&&Math.abs(data[i+2])<.68,crop)
        assert.ok(data[i+1]>=0&&data[i+1]<1,crop)
      }
      models.add(data.join(','))
    }
  }
  assert.equal(models.size,ids.length*2)
  for(const id of ids.concat(gardenDishes.map(([key])=>key))){
    const {data,indices}=rationBatch(id)
    assert.ok(indices.length&&data.every(Number.isFinite),id)
    assert.ok(!servings.has(data.join(',')),id)
    servings.add(data.join(','))
  }
})
test('prepare each new recipe, including a compound ingredient used by two hot dishes',()=>{
  for(const [id] of gardenDishes){
    const g=world({testKit:false})
    const r=recipeFor(id)
    g.bag={...r.cost}
    if(r.fire){
      assert.ok(!g.craft(id))
      g.structures.push({type:'fire',p:[0,0],until:g.clock+30})
    }
    assert.ok(g.craft(id),id)
    assert.deepEqual(g.bag,{[id]:r.n})
    assert.equal(g.use(id),!items[id].ingredient)
  }
  const g=world({testKit:false})
  g.bag={chilli:1,oil:1,aubergine:1,runner:2}
  g.structures.push({type:'fire',p:[0,0],until:g.clock+30})
  assert.ok(g.craft('chilliOil')&&g.craft('charredEggplant')&&g.craft('hotBeans'))
  assert.deepEqual(g.bag,{charredEggplant:2,hotBeans:2})
})
test('packet links must match in both directions',()=>{
  const data=contentCatalogue()
  data.items.leekSeeds.sows='radish'
  assert.throws(()=>checkContent(data),/matching seed packet|matching crop/)
})
