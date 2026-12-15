import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {T,Batch,STRIDE} from '../src/mesh.js'
import {roofPlan} from '../src/roofline.js'
import {attic,atticPlan} from '../src/attics.js'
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
