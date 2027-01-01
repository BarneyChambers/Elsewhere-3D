import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fieldRows,fieldSurvey} from '../Elsewhere/app/field-survey.js'
import {fishingStock,harvestTime,plotPrompt,sowingPlan} from '../src/fieldwork.js'
import {setWeather} from '../src/climate.js'
import {bindable} from '../src/action-bar.js'
import {tile} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {buildPlot} from '../src/garden-props.js'
import {inspect} from '../src/inspection.js'
import {mapRecords} from '../src/tiles.js'
import {centerBox} from '../src/geo.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {takeNearby,vicinity} from '../src/vicinity.js'
import {aimAt,flat,world} from './fixture.mjs'

const atlas=new World('Unit')
function sector(i=0){
  const s=flat(i)
  s.fieldwork=fieldSurvey(atlas,s.origin)
  return s
}
const checkpoint=g=>validateSurvivor(structuredClone(g.snapshot()))

test('crop meshes have distinct fruit and foliage inside the timber bed, with visibly damp soil',()=>{
  const shapes=new Set()
  for(const crop of [undefined,'potato','onion','tomato','carrot','pear']){
    for(const ripe of [false,true])for(const watered of [false,true]){
      const mesh=new Batch()
      buildPlot(mesh,{crop,pear:crop==='pear',ripe,watered})
      const {data,indices}=mesh.bake()
      assert(data.every(Number.isFinite))
      assert(indices.length>0&&Math.max(...indices)<data.length/STRIDE)
      for(let i=0;i<data.length;i+=STRIDE){
        assert(Math.abs(data[i])<1&&Math.abs(data[i+2])<.68)
        assert(data[i+1]>=0&&data[i+1]<1)
      }
      shapes.add(data.join(','))
    }
  }
  assert.equal(shapes.size,24)
})

test('the standalone atlas, generated sector and field inspector agree at the same coordinates',()=>{
  const w=new World('Halcyon'),p=[-3720890,8773177]
  const d=new Land(w).generate(...p.map(tile),0)
  const expected=fieldSurvey(w,p)
  assert.deepEqual(d.fieldwork,expected)
  assert.deepEqual(inspect(w,p).fieldwork,expected)
  assert.deepEqual(fieldRows(d.fieldwork)[0],['Garden bed','3 greens in 16 h'])
})

test('a planted bed keeps local yield through watering, unloading and a save, with atomic seed returns',()=>{
  const d=sector(),g=world({mode:'explore'},d)
  g.bag={plot:1,collector:1};g.equip={}
  assert(g.use('plot'));g.camYaw=1.4;assert(g.use('collector'))
  const [plot,barrel]=g.structures
  assert.equal(harvestTime(plot),g.clock+d.fieldwork.growHours*60)
  barrel.litres=2
  assert.match(plotPrompt(g,plot),/Water from barrel/)
  g.useBuild(plot);g.useBuild(plot)
  assert.equal(barrel.litres,1)
  assert.equal(harvestTime(plot),g.clock+d.fieldwork.growHours*60-180)
  const h=world({saved:checkpoint(g)},sector(1)),bed=h.structures[0]
  assert.equal(bed.watered,true)
  h.advance(harvestTime(bed)-h.clock-1)
  assert.equal(bed.ripe,false)
  h.advance(1);assert.equal(bed.ripe,true)
  // Growth advances while the plot is unloaded. A player must return
  // before harvesting, even when an old menu still holds the object.
  assert.equal(h.useBuild(bed),false)
  h.integrate(sector())
  h.bag={radio:119}
  h.useBuild(bed)
  assert.deepEqual(h.bag,{radio:119})
  assert(bed.ripe)
  h.bag={}
  h.useBuild(bed)
  assert.deepEqual(h.bag,{greens:d.fieldwork.greens,seed:2})
  assert(!bed.ripe&&!bed.watered)
  assert.equal(harvestTime(bed),h.clock+d.fieldwork.growHours*60)
})

test('only emptied gathering sites regrow, including while away, with no rewards for previews',()=>{
  const d=sector(),f={id:'bush/4',p:[0,-1.6],kind:'berry',y:.4,name:'Gather wild fruit'}
  d.containers.push(f)
  const g=world({testKit:false},d)
  g.cache[f.id]={berries:2}
  assert.equal(takeNearby(g,f.id,'berries',1),1)
  assert.deepEqual(g.harvest.regrowth,{})
  assert.equal(takeNearby(g,f.id,'berries',1),1)
  const due=g.clock+d.fieldwork.regrowHours*60
  assert.equal(g.harvest.regrowth[f.id],due)
  const h=world({saved:checkpoint(g)},d)
  h.clock=due-.5
  assert.equal(vicinity(h).length,0)
  h.advance(.5)
  const before=h.stats.searched
  for(let i=0;i<2;i++)assert.deepEqual(vicinity(h)[0].bag,{berries:2})
  assert.equal(h.stats.searched,before)
  assert.deepEqual(h.cache[f.id],{})
  aimAt(h,f.p,f.y);assert.equal(h.prompt?.item.id,f.id)
  assert.equal(takeNearby(h,f.id,'berries',1),1)
  assert.equal(h.stats.searched,before+1)
  assert.deepEqual(h.cache[f.id],{berries:1})
  assert(h.storedExpiry[f.id].berries>h.clock)
  assert.deepEqual(h.harvest.regrowth,{})
  const storage={...f,kind:'woodland',storage:true,id:'crate/4'}
  h.cache[storage.id]={wood:1}
  assert.equal(h.transfer(storage,'wood'),1)
  assert.deepEqual(h.harvest.regrowth,{})
})

test('mixed seeds respect frost and daylight, keep their crop on reload and leave the next bed for greens',()=>{
  const d=sector()
  d.env={temperature:.65,moisture:.54,biome:'grass'}
  const g=world({mode:'explore',testKit:false},d)
  g.bag={seed:2,plot:1,winterpear:1};g.equip={}
  assert(bindable('seed'))
  assert(!g.use('seed'));assert.equal(g.bag.seed,2)
  assert(g.use('plot'))
  setWeather(g,{sky:'Snow'})
  assert(!g.use('seed'));assert.equal(g.bag.seed,2)
  assert.match(g.messages.at(-1).text,/thaw/)
  setWeather(g,{sky:'Clear',minute:880})
  const {crop,hours}=sowingPlan(g)
  assert.equal(crop,'tomato')
  assert(g.use('seed'))
  assert(!g.use('seed')&&!g.use('winterpear'))
  assert.equal(g.bag.seed,1)
  const h=world({saved:checkpoint(g)},d),bed=h.structures[0]
  assert.equal(bed.crop,crop)
  assert.equal(harvestTime(bed),h.clock+hours*60)
  h.advance(hours*60)
  assert.match(plotPrompt(h,bed),/tomatoes/)
  h.useBuild(bed)
  assert.equal(h.bag.tomato,d.fieldwork.greens)
  assert(h.perishable.tomato>h.clock)
  assert.equal(bed.crop,undefined)
  assert.equal(harvestTime(bed),h.clock+d.fieldwork.growHours*60)
  assert(h.use('winterpear'))
  assert.equal(harvestTime(bed),h.clock+1080)
})

test('sowing honours the targeted bed even when a nearer one was placed first',()=>{
  const g=world({mode:'explore'})
  g.bag={plot:2,seed:2}
  g.camYaw=Math.PI;assert(g.use('plot'))
  g.camYaw=0;assert(g.use('plot'))
  const [near,far]=g.structures
  g.p=[0,.22]
  aimAt(g,far.p,.25)
  assert.equal(g.prompt?.item,far)
  assert(g.use('seed'))
  assert(far.crop&&!near.crop)
  assert(!g.use('seed'))
  assert.equal(g.bag.seed,1)
})

test('seasonal seed choice follows the solar year at one northern garden',()=>{
  const g=world({mode:'explore'})
  g.p=[0,-6800000]
  const d=flat(...g.p.map(tile))
  d.env={temperature:.43,moisture:.7,biome:'grass'}
  g.integrate(d)
  g.bag={plot:1,seed:1}
  assert(g.use('plot'))
  const choices=new Set()
  for(let day=0;day<96;day+=3){
    g.clock=day*1440+880
    g.structures[0].created=g.clock
    setWeather(g,{sky:'Clear'})
    choices.add(sowingPlan(g).crop)
  }
  assert.deepEqual(choices,new Set(['potato','carrot','onion']))
})

test('fishing depletes one square, protects bait on refusal and recovers one fish at a time after reload',()=>{
  const d=sector(),g=world({testKit:false},d)
  g.bag={line:1,worms:8}
  g.swimming=true
  const {stock,fishHours}=d.fieldwork,first=g.clock+12
  for(let n=0;n<stock;n++)assert(g.use('line'))
  assert.equal(g.bag.freshfish,stock)
  const now=g.clock
  assert(!g.use('line'));assert.equal(g.clock,now)
  assert.equal(g.bag.worms,8-stock)
  assert.equal(fishingStock(g,sector(1).fieldwork).available,sector(1).fieldwork.stock)
  const h=world({saved:checkpoint(g)},d)
  h.swimming=true
  h.advance(first+fishHours*60-now-.1)
  assert(!h.use('line'))
  h.advance(.1)
  assert.equal(fishingStock(h,d.fieldwork).available,1)
  assert(h.use('line'));assert(!h.use('line'))
  assert.equal(h.bag.worms,7-stock)
})

test('legacy plots remain viable, malformed saved yields and recovery records are rejected',()=>{
  const g=world(),saved=checkpoint(g)
  delete saved.harvest
  const h=world({saved:validateSurvivor(saved)})
  assert.deepEqual(h.harvest,{regrowth:{},shoals:{}})
  h.bag={plot:1};assert(h.use('plot'))
  const plot=h.structures[0]
  assert.equal(harvestTime(plot),h.clock+1080)
  h.clock+=1080;h.useBuild(plot)
  assert.deepEqual(h.bag,{greens:3,seed:2})
  h.harvest.shoals['0:0']=-1
  assert.throws(()=>checkpoint(h),/fishing stock/)
  h.harvest.shoals={}
  h.harvest.regrowth.other=1
  assert.throws(()=>checkpoint(h),/wild regrowth/)
  h.harvest.regrowth={}
  plot.greens=100
  assert.throws(()=>checkpoint(h),/garden survey/)
})

test('field inspection offers the public street while retaining the residence location',()=>{
  const w=new World('Survey-1a9d7786')
  const place=w.nearby([-641.486603,2225.794138],'residence',{radius:1})[0]
  const site=inspect(w,place.feature.focus).features.find(f=>f.id===place.id)
  assert.equal(site.arrival.label,'Public frontage')
  assert.ok(site.arrival.distance>20)
  assert.deepEqual(site.arrival.p,place.p)
  site.arrival.p[0]=0
  assert.notEqual(place.feature.arrival[0],0)
})

test('the player map keeps the church walk and the distinct names of neighbouring churches',()=>{
  const w=new World('Survey-92ebb5fd'),box=centerBox([7392.003,349957.284],120)
  const walk=mapRecords(w.query(box,19),box).find(f=>f.id==='bay/ward/c2~aabbbaaba/parking-walk')
  assert.equal(walk.tags.highway,'footway')
  assert.ok(walk.p.length>=2)
  const coast=new World('Survey-adca1a3a')
  const churches=coast.nearby([290600,-74822],'church',{radius:1100})
  assert.ok(churches.length>=2)
  assert.equal(new Set(churches.map(f=>f.name)).size,churches.length)
  for(const f of churches){
    const crop=centerBox(f.p,25)
    const record=mapRecords(coast.query(crop,19),crop).find(t=>t.id===f.id)
    assert.equal(record.tags.name,f.name)
    assert.equal(inspect(coast,f.p).features.find(t=>t.id===f.id).name,f.name)
  }
})
