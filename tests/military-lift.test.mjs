import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {positionVisit,visitRun} from '../src/benchmark-camera.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {add,dist,heading,sub,tile} from '../src/geo.js'
import {mazeAxes,mazeCell,mazePoint,mazeRoute} from '../src/military-maze-plan.js'
import {restoreReserveOccupants,useCommandLift} from '../src/military-lift.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {standardRules} from '../src/world-rules.js'
import {vicinity,collectNearby} from '../src/vicinity.js'

test('the real lift acknowledges aimed interactions, resumes at depth and returns with the sealed reserve',()=>{
  const run=visitRun('military'),nonce=67,world=new World(run.seed),land=new Land(world)
  const [i,j]=run.point.map(tile),data=land.generate(i,j,0,run.mode,'full',nonce)
  const deck=data.underground.find(d=>d.maze)
  function arrive(saved){
    const g=new Game({...chooseSpawn(world,nonce,saved?.p||run.point),seed:world.seed},
      {...run,nonce,saved,rules:{...standardRules,population:0},testKit:false})
    if(!saved)g.firstVisit=run.visit
    g.integrateRing([structuredClone(data)])
    g.readyAtSpawn(!!saved,!saved,!saved)
    if(!saved)positionVisit(g,run.visit)
    return g
  }
  let g=arrive()
  function use(f){
    g.camYaw=heading(sub(f.p,g.p));g.pitch=.012;g.updateContext()
    assert.equal(g.prompt?.item?.id,f.id)
    assert(g.interact(false,choiceIntent(g)))
  }
  const lift=g.space.get(g.p).fixtures.find(f=>f.type==='commandLift'&&!f.ascent)
  assert(!useCommandLift(g,lift))
  g.p=lift.landing.slice();g.y=g.space.height(g.p)
  const original=g.y
  const partner=g.partner={joined:true,follow:true,health:100,p:g.p.slice(),y:original+1.3,
    air:true,descent:{floor:original},support:{y:original},vertical:-2}
  let savedFloor
  g.onSave=()=>{savedFloor=g.space.metro(g.p,g.y)?.id}
  use(lift)
  assert.equal(savedFloor,deck.id)
  assert.equal(partner.y,g.y)
  assert(!partner.air&&!partner.support&&!partner.descent&&!partner.vertical)
  g.partner=null
  assert.equal(g.space.metro(g.p,g.y)?.id,deck.id)
  assert(Math.abs(original-g.y-40)<.01)
  assert(!useCommandLift(g,lift))
  const save=structuredClone(g.snapshot())
  validateSurvivor(save)
  // An old run may have been saved where a new partition now stands.
  // Resume in the same bay without falling back to the surface.
  const m=deck.maze,old=structuredClone(save),at=m.halls.find(r=>r.kind==='lobby').cells[1]
  const p=mazePoint(m,at)
  const wall=mazeAxes.find((u,d)=>!(m.cells[at]&(1<<d))&&mazeCell(m,add(p,u,m.step))>=0)
  old.p=add(p,wall,m.step/2-.04)
  assert(g.space.solid(old.p,m.y,.33,1.78))
  const restored=arrive(old)
  assert.equal(restored.space.metro(restored.p,restored.y)?.id,deck.id)
  assert.deepEqual(restored.p,p)
  assert(!restored.space.solid(restored.p,m.y,.33,1.78))
  const guard={metro:deck.branch,floorY:m.y,hp:141,p:old.p.slice()}
  const follower={p:old.p.slice(),y:m.y},kit={p:old.p.slice(),y:m.y+.12}
  const above={p:old.p.slice(),y:original}
  restoreReserveOccupants({space:g.space,enemies:[guard],partner:follower,drops:[kit,above]},data)
  for(const item of [guard,follower,kit])assert.deepEqual(item.p,p)
  assert.equal(guard.hp,141)
  assert.deepEqual(above.p,old.p)
  // A square floor in an older checkpoint can extend into solid rock.
  // Recover the survivor and roster on the saved level, preserving loot.
  const legacy=structuredClone(save)
  legacy.p=Array.from({length:121},(_,i)=>add(data.origin,[i%11-5,Math.floor(i/11)-5],5))
    .find(q=>mazeCell(m,q)<0)
  assert(legacy.p&&!g.space.metro(legacy.p,m.y))
  validateSurvivor(legacy)
  const resumed=arrive(legacy)
  assert.equal(resumed.space.metro(resumed.p,resumed.y)?.id,deck.id)
  assert(mazeCell(m,resumed.p)>=0&&!resumed.space.solid(resumed.p,m.y,.33,1.78))
  assert.deepEqual(resumed.cache,g.cache)
  guard.home=guard.p=kit.p=legacy.p
  restoreReserveOccupants({space:g.space,enemies:[guard],drops:[kit]},data)
  for(const q of [guard.home,guard.p,kit.p])assert.deepEqual(q,resumed.p)
  g=arrive(save)
  assert.deepEqual(g.p,save.p)
  assert.equal(g.space.metro(g.p,g.y)?.id,deck.id)
  assert.match(g.objective().hint,/0\/6/)
  const d=g.space.get(g.p),maze=d.underground.find(s=>s.maze).maze
  assert.deepEqual(maze.cells,deck.maze.cells)
  // Follow the centre line one cell at a time with the collision solver.
  function walk(p){
    const dest=g.space.move(g.p,sub(p,g.p),g.y,.33,1.8)
    assert(dist(dest,p)<.03)
    g.p=dest
  }
  const path=mazeRoute(maze)
  for(const cell of path)walk(mazePoint(maze,cell))
  const reserve=d.containers.find(c=>c.id.endsWith('/vault/reserve/relic'))
  const a=heading(sub(reserve.p,g.p))
  walk(add(reserve.p,[-Math.sin(a),Math.cos(a)],1.49))
  assert(vicinity(g).some(row=>row.f.id===reserve.id))
  assert(collectNearby(g,reserve.id)>0)
  assert.equal(g.bag.vaultSerum,3)
  assert.equal(g.bag.vaultRation,5)
  for(const cell of path.reverse())walk(mazePoint(maze,cell))
  use(d.fixtures.find(f=>f.type==='commandLift'&&f.ascent))
  assert(!g.space.metro(g.p,g.y))
  assert(Math.abs(g.y-original)<.01)
  const out=g.snapshot()
  validateSurvivor(out)
  assert(!out.floor)
  assert(Object.hasOwn(out.cache,reserve.id))
})
