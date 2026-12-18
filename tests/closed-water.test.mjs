import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {formPoint} from '../Elsewhere/src/landform-math.js'
import {formationSample} from '../Elsewhere/src/landforms.js'
import {Land,transferList} from '../src/tiles.js'
import {GRID,HALF,SIZE,surface,tile} from '../src/geo.js'
import {Space} from '../src/space.js'
import {depthAt,immersion} from '../src/swim.js'
import {formationCover,formationReport,formationTone} from '../src/geomorphology.js'
import {waterProfiles} from '../src/basins.js'
import {riverDepth,riverDatum} from '../src/riverbed.js'
import {formationCards} from '../tools/formation-guide.mjs'
import {sectionArt,surveyStart} from '../src/formation-cards.js'

const cards=formationCards('basin')
const world=new World('Halcyon')
const land=new Land(world)
const near=(a,b,e=.001)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)
function load(land,space,p){
  const [i,j]=p.map(tile)
  const src=land.generate(i,j,0)
  const d=structuredClone(src,{transfer:transferList(src)})
  space.add(d)
  return d
}
function player(space,p){
  const g={space,p,y:space.height(p),swimming:false,damp:0,immersion:0}
  const floor=immersion(g,0)
  return {g,floor}
}
test('the four basin visits have profiles and an approach above the maximum stage',()=>{
  assert.equal(cards.length,4)
  for(const card of cards){
    const s=world.formation(card.id),start=surveyStart(card,false)
    assert.ok(card.basin&&Number.isFinite(start.headingIn))
    assert.ok(world.groundAt(...start.point)>s.basin.stages.high)
    assert.ok(sectionArt(card).includes('Vertical range'))
    assert.equal(card.rows[48][3],s.basin.level)
    const fly=surveyStart(card,true)
    assert.ok(fly.view.alt>s.basin.spill.elevation)
    const space=new Space()
    const d=load(land,space,start.point)
    assert.equal(space.water(start.point),false)
    near(space.ground(start.point),world.groundAt(...start.point),.11)
    assert.ok(d.formations.some(site=>site.id===s.id))
  }
})
for(const card of cards)test(card.model+' shares one bed and water level through sector transfer and reload',()=>{
  const s=world.formation(card.id),space=new Space(),b=s.basin
  const main=load(land,space,s.p)
  const right=load(land,space,[main.origin[0]+SIZE,main.origin[1]])
  assert.equal(main.riverFlow,undefined)
  for(let j=0;j<=GRID;j++){
    const k=j*(GRID+1)
    assert.equal(main.heights[k+GRID],right.heights[k])
    assert.equal(main.riverDepth?.[k+GRID]??0,right.riverDepth?.[k]??0)
  }
  assert.equal(waterProfiles(land.relief,main.features.filter(f=>f.formation)).length,0)
  const {g,floor}=player(space,s.p)
  const report=formationReport(world,s.p)
  assert.ok(report.facts.some(([label])=>label==='Water depth'))
  assert.equal(g.swimming,!!b.shore)
  assert.equal(!!main.features.find(f=>f.formation?.part==='shore'),!!b.shore)
  assert.equal(formationCover([s],s.p)==='water',!!b.shore)
  const q=formationSample(s,...s.p,s.level)
  const [ink,kind]=formationTone(s,q,0)
  assert.equal(kind,251)
  assert.equal((ink>>16)>=128,!!b.shore)
  assert.equal((ink>>8)&255,b.shore?0:255)
  const exterior=formationSample(s,...formPoint(s,.81*s.a,0),s.level)
  assert.deepEqual(formationTone(s,exterior,0x567344),[0x567344,0])
  if(b.shore){
    near(g.y,b.level)
    near(floor,b.level-.89)
    near(surface(main.heights,main.origin,...s.p),b.bottom,.07)
    near(riverDatum(space,s.p),b.level)
    assert.equal(g.immersion,1)
  }else{
    near(floor,b.bottom);assert.equal(g.immersion,0)
    assert.equal(main.riverDepth,undefined)
  }
  for(let j=0;j<GRID;j+=4)for(let i=0;i<GRID;i+=4){
    const p=[main.origin[0]-HALF+i*SIZE/GRID,main.origin[1]-HALF+j*SIZE/GRID]
    const sample=formationSample(s,...p,s.level)
    if(!sample||sample.weight<1)continue
    near(surface(main.heights,main.origin,...p),sample.floor)
    assert.equal(space.water(p),sample.water)
    near(space.height(p),sample.waterLevel??sample.floor)
    const k=i*SIZE/GRID+j*SIZE*SIZE/GRID
    assert.equal(!!main.shore?.[k],sample.water)
  }
  space.remove(main.key)
  assert.equal(space.get(s.p),undefined)
  const replay=load(new Land(new World(card.seed,{cacheScale:.15})),space,s.p)
  assert.deepEqual(replay.heights,main.heights)
  assert.deepEqual(replay.riverDepth,main.riverDepth)
  assert.deepEqual(replay.shore,main.shore)
  assert.equal(space.water(s.p),!!b.shore)
})
test('the shelf is shallow, the island is dry and the high-water margin stays free of trees',()=>{
  const card=cards.find(c=>c.model==='endorheic-lake')
  const s=world.formation(card.id),space=new Space()
  const p=s.basin.shore.p[0]
  const point=f=>s.p.map((x,i)=>x+(p[i]-x)*f)
  const ankle=point(.98),dry=point(1.025)
  for(const q of [ankle,dry,formPoint(s,.157*s.a,0)])if(!space.get(q))load(land,space,q)
  const depth=riverDepth(space.get(ankle),ankle)
  assert.ok(depth>.08&&depth<.76)
  near(depthAt(space,ankle),depth/.89)
  near(player(space,ankle).floor,s.basin.level-depth)
  assert.equal(space.water(dry),false)
  assert.equal(formationCover([s],dry),'sand')
  const island=formPoint(s,.157*s.a,0)
  assert.ok(space.height(island)>s.basin.stages.high)
  assert.equal(space.water(island),false)
  const packet=space.get(island)
  assert.ok(packet.features.some(f=>f.formation?.part==='shore'&&f.holes?.length))
})
test('the same Viridian playa bed accepts shallow water only at high stage',()=>{
  const visits=['low','current','high'].map(lakeStage=>{
    const w=new World('Viridian',{lakeStage})
    const space=new Space(),s=w.formation('formation/350/-5/playa')
    const d=load(new Land(w),space,s.p)
    assert.equal(space.water(s.p),lakeStage==='high')
    if(lakeStage==='high'){
      near(space.ground(s.p),s.basin.stages.high)
      near(depthAt(space,s.p),.44/.89)
      assert.equal(d.riverFlow,undefined)
    }
    return d
  })
  assert.deepEqual(visits[0].heights,visits[1].heights)
  assert.deepEqual(visits[0].heights,visits[2].heights)
})
