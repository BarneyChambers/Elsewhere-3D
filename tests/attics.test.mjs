import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {T,Batch,STRIDE} from '../src/mesh.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {outletSurvey,roofOutlet} from '../src/aat-foundations.js'
import {attic,atticPlan,atticSurvey,cottageSurvey} from '../src/attics.js'
import {joinery} from '../src/house-trim.js'
import {decoration} from '../src/frontage.js'
import {domestic} from '../src/plots.js'
import {items,weight} from '../src/items.js'
import {standStock,stalls,stallKind} from '../src/yard-stock.js'
import {withinReach} from '../src/vicinity.js'
import {add,contains,hash,random,normal,rect,tile,unit,middle,sub,dot,dir,segDist2} from '../src/geo.js'
import {world as game} from './fixture.mjs'

const seed='Hollow-18PWFT0',w=new World(seed)
test('dormers sit on the owning roof pitch and their glazed face points outwards on both sides',()=>{
  const styles=new Set(),wide=new Set()
  let n=0
  for(const f of w.query([-3730691,8773297,-3729826,8774162],19)){
    if(!domestic.has(f.tags.building))continue
    const plan=roofPlan(f),decor=decoration(f,w.s)
    styles.add(joinery(f,w.s,decor).kind)
    for(const s of [-1,1]){
      const face=normal(plan.u).map(c=>s*c)
      const ds=atticPlan(plan,face,random(hash(f.id+'/roof joinery',w.s)))
      if(!ds.length)continue
      for(const d of ds){
        assert(d.y0+d.edge+d.apex<plan.rise&&d.setback+d.returnAt<=plan.depth*.5)
        for(const side of [-1,1])for(const depth of [.178,-d.returnAt-.044]){
          const corner=add(add(d.p,d.u,(d.half+.086)*side),d.out,depth)
          assert(contains(corner,f.p),f.id)
        }
        n++
        wide.add(d.wide)
      }
      const tile={seed:w.s,base:new Batch(f.p[0]),near:new Batch(f.p[0])}
      attic(tile,f,plan,6.15,face,decor,'birdwatch',T.roof)
      const {data}=tile.base.bake()
      let count=0
      for(let k=0;k<data.length;k+=STRIDE)if(data[k+8]===T.pane){
        assert(dot([data[k+3],data[k+5]],face)>.99)
        count++
      }
      assert(count>=4*ds.length)
    }
  }
  assert(n>285)
  assert.equal(wide.size,2)
  assert.equal(styles.size,7)
})
test('small roofs, pyramids and skewed wings do not sprout floating lofts',()=>{
  const ps=rect([0,0],dir(.6),14,8)
  const f={id:'test',tags:{building:'house','roof:shape':'hipped'},p:ps}
  const plan=roofPlan(f)
  for(const bad of [{pyramid:true},{rise:.8},{depth:3.91},{span:4},{ps:[...ps.slice(0,3),add(ps[3],plan.u,.194)]}]){
    assert.deepEqual(atticPlan({...plan,...bad},[1,0],random(108)),[])
  }
})

test('the distance survey respects household choices and the original chimney and aerial footprints',()=>{
  const f={id:'test/gable',tags:{building:'house','roof:shape':'gabled'},p:rect([0,0],[1,0],14,9)}
  const plan=roofPlan(f),face=[0,1],seed=113
  const survey=scene=>atticSurvey(f,plan,face,scene,seed)
  const {lights,chimney,mast}=survey('radio')
  assert.equal(lights.length,3)
  assert.deepEqual(chimney.p,[4.69,0])
  assert.deepEqual(mast.p,[-4.69,0])
  assert.equal(chimney.pots.length,1)
  assert.equal(survey('birdwatch').chimney,undefined)
  assert.equal(survey('meal').chimney.brick,0x915140)
  const tile={base:new Batch(),near:new Batch(),seed}
  const draw=()=>{
    const reserved=[]
    attic(tile,f,plan,7.2,face,decoration(f,seed),'radio',T.roof,(...a)=>reserved.push(a))
    return reserved
  }
  const original=draw(),seen=[],dormers=[]
  plan.finish={
    stack:(_tile,_roof,_y,s)=>seen.push(s),outlet:(_tile,_roof,_y,s)=>seen.push(s),
    dormer:(_tile,d,_y,_tex,_c,_decor,roof)=>{assert.equal(roof,plan);dormers.push(d)}
  }
  assert.deepEqual(draw(),original)
  assert.deepEqual(dormers,lights)
  assert.equal(original.length,5)
  assert.deepEqual(original.slice(-2),[[chimney.p,plan.u,chimney.w+.138,.675],[mast.p,plan.u,.36,.36]])
  roofOutlet(tile,f,{outlet:'stack'},plan,7.2)
  assert.deepEqual(seen,[chimney,outletSurvey(f,plan,seed)])
  assert.equal(cottageSurvey(f,plan,seed,'bakery'),undefined)
  const cottage=cottageSurvey(f,plan,seed)
  assert(cottage)
  for(const d of cottage.lights)assert(dot(d.out,[0,-1])>.99)
})

test('a painted gable changes only upright faces and preserves the footprint and all ridge heights',()=>{
  const p=rect([0,0],dir(.8),15,8)
  for(const shape of ['gabled','half-hipped','hipped','pyramidal']){
    const plan=roofPlan({id:'end',tags:{building:'house','roof:shape':shape},p})
    const draw=()=>{
      const points=[],indices=[]
      skyline(plan,6,[0,0],(...v)=>points.push(v)-1,indices)
      return indices.map(i=>points[i])
    }
    const original=draw()
    plan.finish={colour:plan.colour,gable:0x7a5843}
    const painted=draw(),xyz=a=>a.slice(0,3)
    assert.deepEqual(painted.map(xyz),original.map(xyz))
    assert.equal(painted.filter(v=>v[3]===0x7a5843&&v[4]===78).length,shape==='gabled'?6:0)
    if(shape!=='gabled')assert.deepEqual(original,painted)
  }
})

test('exchanges fit their lots, have a clear approach and do not conflict with mapped entrances',()=>{
  const l=new Land(w),seen=new Set(),ids=new Set()
  const g=new Game({seed,town:'Monkhaven',p:[-3730528,8773524],centre:[-3730528,8773524],yaw:0})
  for(const i of [-29145,-29144])for(const j of [68543,68544,68545])g.integrate(l.generate(i,j,0))
  for(const d of [...g.space.sectors.values()])for(const f of d.containers)if(f.stall){
    seen.add(f.stall)
    assert(!ids.has(f.id))
    ids.add(f.id)
    const entrance=d.doors.find(o=>f.id===o.id+'/exchange')
    assert(entrance&&stallKind(entrance.id,w.s)===f.stall)
    const walls=d.solids.filter(s=>s.entity===f.id)
    assert.equal(walls.length,4)
    const center=middle(walls[0].a,walls[2].a)
    const front=unit(sub(f.p,center))
    g.p=add(f.p,front,.373)
    // Buildings are owned by their centre. A deep garden can extend
    // beyond that sector and still be reachable through its neighbour.
    if(!g.space.get(g.p))g.integrate(l.generate(...g.p.map(tile),0))
    g.y=g.space.height(g.p)
    assert(withinReach(g,f),f.id)
    assert(!d.solids.some(s=>segDist2(g.p,s.a,s.b)<(s.r+.19)**2),f.id)
    assert(f.storage&&weight(g.peekLoot(f))<=f.capacity)
    assert.deepEqual(g.peekLoot(f),standStock(f,w.s))
    assert(!Object.hasOwn(g.cache,f.id))
  }
  assert.deepEqual(seen,new Set(Object.keys(stalls)))
})
test('moving front garden equipment preserves saved exchanges and their approaches',()=>{
  // The first two counters lost their standing space to parked equipment.
  // The other two disappeared when planting margins grew around raised beds.
  const fixtures=[
    ['Halcyon',17309,-70619,'p1/141/-576/b19xykla~bbbaa/lot3-2',[2215592.720,-9039219.769]],
    ['Halcyon',17312,-70616,'p1/141/-576/b1l897kq~aba/lot0-3',[2215971.261,-9038787.646]],
    [seed,-29070,68540,'p1/-237/559/b178pmd5~aabbba/lot0-1',[-3720925.658,8773155.150]],
    [seed,-29067,68536,'p1/-237/559/b178pmd5~bbbbbb/lot9-1',[-3720568.922,8772633.523]]
  ]
  const lands=new Map()
  for(const [seed,x,y,lot,point] of fixtures){
    if(!lands.has(seed))lands.set(seed,new Land(new World(seed)))
    const l=lands.get(seed),d=l.generate(x,y,0),id=lot+'/exchange'
    const f=d.containers.find(c=>c.id===id)
    assert(f?.storage&&Math.hypot(...sub(f.p,point))<.001,id)
    const walls=d.solids.filter(s=>s.entity===id)
    const centre=middle(walls[0].a,walls[2].a),p=add(f.p,unit(sub(f.p,centre)),.373)
    const g=new Game({seed,town:'Exchange',p,centre:p,yaw:0})
    g.integrate(d)
    if(!g.space.get(p))g.integrate(l.generate(...p.map(tile),0))
    g.y=g.space.height(p)
    assert(!d.solids.some(s=>segDist2(p,s.a,s.b)<(s.r+.19)**2),id)
    assert(withinReach(g,f),id)
    g.cache[id]={water:1}
    assert.equal(g.transfer(f,'water',1),1,id)
  }
})
test('a cleared exchange can be used as a cache and remains empty of its original loot on reload',()=>{
  for(const [kind,entry] of Object.entries(stalls)){
    for(const choice of entry.stock)for(const item of choice.split(' '))assert(items[item],item)
    const g=game(),f={id:kind+'/exchange',kind:'crate',storage:true,stall:kind,p:[0,1],capacity:entry.capacity}
    g.bag={water:1}
    const stock=g.peekLoot(f)
    g.reveal(f)
    for(const [id,n] of Object.entries(stock))assert.equal(g.transfer(f,id,n),n)
    assert.deepEqual(g.peekLoot(f),{})
    assert.equal(g.transfer(f,'water',1,true),1)
    const next=game({saved:structuredClone(g.snapshot())})
    assert.deepEqual(next.peekLoot(f),{water:1})
    next.reveal(f)
    assert.equal(next.stats.searched,1)
  }
})

test('every original paper at a front garden exchange can give one clue across reloads and deposits',()=>{
  for(const [stall,block,ids] of [['books',0,['libraryCard','letter']],['records',5,['letter']],['luggage',10,['ticket']]]){
    const f={id:'corner/'+block+'/exchange',kind:'crate',storage:true,stall,p:[0,1],capacity:stalls[stall].capacity}
    let g=game({testKit:false})
    g.bag={}
    assert.ok(g.peekLoot(f)[ids[0]])
    assert.deepEqual(g.exchangePapers,{})
    assert.deepEqual(g.finds,[])
    g.reveal(f)
    assert.deepEqual(g.exchangePapers[f.id],ids)
    for(const id of ids){
      g=game({saved:structuredClone(g.snapshot())})
      assert.equal(g.transfer(f,id,1),1)
      assert.equal(g.finds.at(-1).item,id)
      assert.equal(g.transfer(f,id,1,true),1)
      assert.equal(g.transfer(f,id,1),1)
    }
    assert.deepEqual(g.exchangePapers,{})
    assert.deepEqual(g.finds.map(n=>n.item),ids)
    g.give('diary',1)
    assert.equal(g.transfer(f,'diary',1,true),1)
    g.stockContainer(f)
    assert.equal(g.transfer(f,'diary',1),1)
    assert.equal(g.finds.length,ids.length)
  }
})

test('old exchange caches do not acquire a new claim by looking like a fresh book stall',()=>{
  const record=game({testKit:false}).snapshot()
  const id='corner/0/exchange',f={id,kind:'crate',stall:'books',storage:true,p:[0,1],capacity:6}
  record.cache[id]={libraryCard:1,letter:1}
  delete record.exchangePapers
  const g=game({saved:record})
  g.reveal(f)
  assert.equal(g.transfer(f,'letter',1),1)
  assert.equal(g.finds.length,0)
})
