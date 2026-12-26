import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {militaryPlan} from '../src/military-plan.js'
import {mazeAxes,mazeCell,mazePlan,mazePoint,mazeRoute,reserveOutline} from '../src/military-maze-plan.js'
import {UndergroundFlow,stationRouteLimit} from '../src/underworld-navigation.js'
import {spawnAttire} from '../src/wardrobe/encounters.js'
import {heavyInfected} from '../src/infected-identity.js'
import {stockFor} from '../src/local-stock.js'
import {issue} from '../src/stock/equipment.js'
import {withinReach} from '../src/vicinity.js'
import {add,bounds,dist,inShape,lerp,sub,tile} from '../src/geo.js'

test('all four lift corners give reciprocal passages, distinct rooms and a way home from every node',()=>{
  const origin=[-21760,-11520]
  for(let seed=0;seed<32;seed++)for(const x of [-25,25])for(const z of [-25,25]){
    const maze=mazePlan(seed,origin,add(origin,[x,z]),107)
    const {cells,entry,vault,rooms,secret,back}=maze
    const path=mazeRoute(maze)
    assert.equal(path[0],entry)
    assert.equal(path.at(-1),vault)
    assert(path.length>16&&path.length<cells.length)
    assert.equal(new Set(rooms.flatMap(r=>r.cells)).size,16)
    assert.equal(rooms.find(r=>r.kind==='vault').cell,vault)
    assert(!path.includes(secret)&&Number.isInteger(secret))
    assert.deepEqual(mazePoint(maze,entry),maze.p)
    assert.deepEqual(add(maze.p,maze.u,maze.step),mazePoint(maze,path[1]))
    for(const [i,mask] of cells.entries()){
      const p=mazePoint(maze,i)
      if(!mask){
        assert.equal(mazeCell(maze,p),-1)
        assert.equal(back[i],-1)
        assert.deepEqual(mazeRoute(maze,i,entry),[])
        continue
      }
      assert.equal(mazeCell(maze,p),i)
      for(const [d,u] of mazeAxes.entries())if(mask&(1<<d)){
        const j=mazeCell(maze,add(p,u,maze.step))
        assert(cells[j]&(1<<(d^2)))
      }
      let j=i
      for(let k=0;k<cells.length&&j!==entry;k++){
        const d=mazeAxes.findIndex(v=>mazeCell(maze,add(mazePoint(maze,j),v,maze.step))===back[j])
        assert(cells[j]&(1<<d))
        j=back[j]
      }
      assert.equal(j,entry)
    }
  }
})

test('B-40 varies the excavation and opens each room onto a continuous hall',()=>{
  const origin=[0,0],outlines=new Set(),layouts=new Set()
  for(let seed=0;seed<64;seed++)for(const x of [-25,25])for(const z of [-25,25]){
    const m=mazePlan(seed,origin,[x,z],107),rooms=[...m.rooms,...m.suites]
    layouts.add(m.layout)
    const [p,...holes]=reserveOutline(m),shell={p,holes,box:bounds(p)}
    // Count the outer wall alone, independent of room partitions,
    // openings, interior cores or using a different lift corner.
    if(x===25&&z===25)outlines.add(JSON.stringify(p))
    assert(p.length>4&&shell.box.every(n=>Math.abs(n)<64))
    assert.equal(holes.length,Number(m.layout==='Core loop'))
    for(const [i,mask] of m.cells.entries())assert.equal(inShape(mazePoint(m,i),shell),!!mask)
    const occupied=m.cells.filter(Boolean).length
    const all=[...rooms,...m.halls].flatMap(r=>r.cells)
    assert(occupied<m.cells.length&&all.every(i=>m.cells[i]))
    assert.equal(all.length,occupied)
    assert.equal(new Set(all).size,occupied)
    assert.equal(new Set(rooms.map(r=>r.kind)).size,rooms.length)
    const hall=new Map(m.halls.flatMap(r=>r.cells.map(i=>[i,r.kind])))
    assert.equal(hall.get(m.entry),'lobby')
    assert(rooms.some(r=>['air','archives','workshop'].includes(r.kind)&&r.cells.includes(m.secret)))
    for(const r of rooms){
      assert(r.w>=10&&r.h>=10)
      assert.equal(r.cells.length*m.step**2,r.w*r.h)
      assert(hall.has(r.approach))
      if(['mess','quarters','clinic'].includes(r.kind))assert.equal(hall.get(r.approach),'front')
      if(['security','generator','workshop','stores','vault'].includes(r.kind))assert.equal(hall.get(r.approach),'rear')
      const doors=[]
      for(const i of r.cells){
        const p=mazePoint(m,i)
        assert(Math.abs(p[0]-r.p[0])<r.w/2&&Math.abs(p[1]-r.p[1])<r.h/2)
        for(const [d,u] of mazeAxes.entries()){
          const j=mazeCell(m,add(p,u,m.step))
          if(r.cells.includes(j))assert(m.cells[i]&(1<<d))
          else if(m.cells[i]&(1<<d))doors.push([i,j])
        }
      }
      assert.deepEqual(doors,[[r.cell,r.approach]])
    }
    // There and back via the galleries. A route must never require a
    // detour through a dormitory, storeroom or one block of switchbacks.
    for(const walk of [mazeRoute(m),mazeRoute(m,m.vault,m.entry)]){
      assert(walk.slice(1,-1).every(i=>hall.has(i)))
      const changes=walk.slice(2).filter((p,i)=>p-walk[i+1]!==walk[i+1]-walk[i])
      assert(changes.length<=4)
    }
  }
  assert(outlines.size>50)
  assert.deepEqual(layouts,new Set(['Concourse','Core loop','Three wings','L plan','T plan',
    'Horseshoe','Twin wings','Offset wings']))
})

test('B-40 survives detail streaming, every corridor clears a survivor, and rare cases stay below grade',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const {zone}=w.startingFacilities().find(f=>f.kind==='military')
  const centre=militaryPlan(zone).centre.map(tile)
  const sector=(pass,nonce=67)=>land.generate(...centre,0,'survival',pass,nonce)
  const d=sector('full'),coarse=sector('coarse'),near=sector('near')
  const deck=d.underground.find(s=>s.maze),{maze}=deck,{y,entry,vault}=maze
  const space=new Space(),g={space,mode:'survival',seedInt:w.s,p:maze.p,y}
  assert.deepEqual(coarse.underground,d.underground)
  assert.deepEqual(coarse.base,d.base)
  assert.deepEqual(near,d.near)
  assert.deepEqual(coarse.solids,d.solids)
  assert.deepEqual(coarse.containers,d.containers)
  assert.notDeepEqual(sector('coarse',68).underground.find(s=>s.maze).maze.cells,maze.cells)
  assert(!d.omittedSigns&&d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite))
  // Space.add attaches sector ownership and collision footprints to
  // generated solids. Compare the raw passes before indexing any of them.
  const built=new Set()
  for(const nonce of [23,101,20,136,15,147,77,141,67]){
    const level=nonce===67?d:sector('full',nonce),a=nonce===67?space:new Space()
    a.add(level)
    const section=level.underground.find(s=>s.maze),floor=section.maze
    built.add(floor.layout)
    for(const [i,bits] of floor.cells.entries()){
      const p=mazePoint(floor,i)
      assert.equal(a.metro(p,floor.y)?.id,bits?section.id:undefined)
      if(!bits)continue
      assert(!a.solid(p,floor.y,.34,1.8))
      for(const [j,u] of mazeAxes.entries()){
        const q=add(p,u,floor.step)
        assert.equal(a.cast(p,floor.y+.36,q,floor.y+.36,.35)>.994,!!(bits&(1<<j)))
      }
    }
    assert(floor.fittings.length>=floor.suites.length&&!level.omittedSigns)
    const signs=level.labels.map(l=>l.text.trim().replace(/\s+/g,' '))
    // Account for mirrored plans, including when the vault is straight ahead.
    if(nonce===23)assert(signs.includes('VAULT →')&&signs.includes('← GENERATOR'))
    if(nonce===77)assert(signs.includes('← VAULT')&&signs.includes('GENERATOR →'))
    if(nonce===136)assert(signs.includes('B / VAULT ↑'))
    for(const r of [...floor.rooms,...floor.suites]){
      const start=mazePoint(floor,r.approach),end=mazePoint(floor,r.cell)
      const through=a.move(start,sub(end,start),floor.y,.33,1.78)
      assert(dist(through,end)<.001,r.name)
    }
  }
  assert.equal(built.size,8)
  assert.equal(deck.datum-y,40)
  assert(!space.metro(g.p,deck.datum))
  assert.equal(space.metro(g.p,y).id,deck.id)
  assert(d.fixtures.some(f=>f.type==='commandLift'&&f.ascent&&dist(maze.p,f.p)<3))
  // Step the complete outward route and independently computed return,
  // testing the same capsule and support resolution used during play.
  let p=maze.p
  for(const i of [...mazeRoute(maze).slice(1),...mazeRoute(maze,vault,entry).slice(1)]){
    const target=mazePoint(maze,i),start=p
    for(let k=1;k<=25;k++){
      const q=lerp(start,target,k/25)
      p=space.move(p,sub(q,p),y,.33,1.76)
      assert(dist(q,p)<.001&&space.metro(p,y)?.id===deck.id)
    }
  }
  assert(dist(p,maze.p)<.001)
  const flow=new UndergroundFlow()
  flow.update(g,g.p,y,stationRouteLimit)
  const guards=d.spawns.filter(f=>f.metro===deck.branch)
  assert.equal(guards.length,13)
  assert.equal(new Set(guards.map(f=>f.id)).size,guards.length)
  const outfits=guards.map(f=>{
    assert(flow.toward(f.p,y)&&!space.solid(f.p,y,.34,1.8))
    return spawnAttire(g,d,f.id,f.p,'CIV-04',undefined,f.p,f)
  })
  assert.equal(outfits.filter(heavyInfected).length,4)
  assert(outfits.some(code=>(code&1023)===60))
  const loot=d.containers.filter(f=>f.id.startsWith(deck.branch+'/'))
  assert.equal(loot.length,6)
  assert.equal(new Set(loot.map(f=>f.id)).size,6)
  for(const f of loot){
    assert(f.metro&&f.reserve==='military'&&f.depth===40)
    g.p=mazePoint(maze,mazeCell(maze,f.p))
    assert(withinReach(g,f)&&withinReach({...g,crouch:true},f))
    assert(!withinReach({...g,y:deck.datum},f))
    const bag=stockFor(f,g.seedInt)
    assert(Object.keys(bag).length)
    if(f.stock==='relic')assert(bag.vaultSerum===3&&bag.vaultRation===5&&bag.found_heavyPlate)
    if(f.stock==='arsenal')assert(bag.ammo>=366&&issue.bottom.some(k=>bag[k])&&issue.deep.some(k=>bag[k]))
  }
})
