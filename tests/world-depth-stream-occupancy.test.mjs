import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {gameFormat} from '../src/saves.js'
import {dist2,SIZE,HALF,tile,tileKey} from '../src/geo.js'
import {packSectorObstacles,unpackObstacles} from '../src/sector-packet.js'
import {depositSite,depositSites} from '../src/world-depth/id/client/deposit.js'
import {setResidency} from '../src/world-depth/stream/contract.js'

// Native sector information is sampled before any Space activation. Compare
// queries with those actual rows, independently of the stream's counters.
const kinds=['doors','fixtures','containers']
const radius=16
const ids=rows=>rows.map(f=>f.id).sort()

function run(seed){
  const world=new World(seed,{cacheScale:.10})
  const site=depositSite(world)
  assert.ok(site.ok,site.reason)
  const generator=world.generatorId
  const pair={game:gameFormat,generator,atlas:generator,pin:generator}
  const {plan,aliasInput,entity}=site
  let state={planKey:plan.key,revision:0}
  const resolved=resolveRole(state,aliasInput,{pair,plan,lookup})
  assert.ok(resolved.ok,resolved.reason)
  const binding=resolved.receipt
  const sector=site.mount.center.map(tile)
  const key=tileKey(...sector)
  const branches=depositSites(world).sites.filter(s=>tileKey(...s.mount.center.map(tile))===key)
  const expectedIds=branches.map(s=>s.entity).sort()
  assert.ok(expectedIds.includes(entity))
  const generated=new Land(world).generate(...sector,0,'explore','full')
  const inventory=Object.fromEntries(kinds.map(kind=>[kind,generated[kind].map(f=>({id:f.id,p:f.p.slice()}))]))
  const counts=Object.fromEntries(kinds.map(kind=>[kind,inventory[kind].length]))
  const bytes=transferList(generated).reduce((total,buffer)=>total+buffer.byteLength,0)
  const transfer=[]
  packSectorObstacles(generated,transfer)
  const packet=structuredClone(generated,{transfer})
  if(packet.solids.boxes)packet.solids=unpackObstacles(packet.solids)
  const terminal=packet.depositMachine
  assert.equal(packet.key,key)
  assert.equal(terminal.id,entity)
  assert.deepEqual(terminal.site.at,binding.at)
  assert.deepEqual(terminal.p,site.mount.center)
  assert.equal(packet.solids.filter(w=>w.entity===entity).length,4)
  const space=new Space()
  const [x,z]=packet.origin
  const bounds=[x-HALF,z-HALF,x+HALF,z+HALF]
  const west=[bounds[0],terminal.stand[1]],east=[bounds[2],terminal.stand[1]]
  assert.equal(east[0]-west[0],SIZE)
  const visitors=['first','second']
  const total={binds:0,disposals:0,expected:0,observed:0,missing:0,terminal:0}
  const directions=[0,0]
  function sample(p){
    for(const kind of kinds){
      const nearby=inventory[kind].filter(f=>dist2(p,f.p)<=radius*radius)
      const present=space.nearby(p,kind,radius)
      total.expected+=nearby.length
      total.observed+=present.length
      const found=new Set(ids(present))
      total.missing+=nearby.filter(f=>!found.has(f.id)).length
      assert.deepEqual(ids(present),ids(nearby))
    }
    const expected=branches.filter(s=>dist2(s.mount.center,p)<=4).map(s=>s.entity).sort()
    const active=[...space.depositMachines].filter(item=>dist2(item.p,p)<=4)
    assert.deepEqual(ids(active),expected)
    total.terminal+=expected.length
    assert.equal(space.sectors.get(key),packet)
    assert.deepEqual(ids([...space.depositMachines]),expectedIds)
    assert.equal(state.stream.active.collision,state.stream.active.handle)
    assert.equal(state.stream.binding.entity,entity)
    assert.equal(state.stream.control,true)
  }
  function move(epoch,phase,consumers){
    const input={sector,bounds,lod:0,consumers,epoch,bytes}
    const context={pair,seed,id:phase+'-'+epoch,payer:'host',target:sector,phase,expectedRevision:state.revision}
    if(phase==='ready')Object.assign(context,{plan,binding,handle:key+'/'+epoch,frame:true,ground:true})
    const result=setResidency(state,input,context)
    assert.ok(result.ok,result.reason)
    assert.deepEqual(result.events.map(e=>e.type),phase==='ready'?['bind']:phase==='release'?['dispose']:[])
    for(const event of result.events){
      assert.deepEqual(event.sector,sector)
      assert.equal(event.handle,key+'/'+epoch)
      if(event.type==='bind'){
        assert.equal(space.sectors.size,0)
        space.add(packet)
        total.binds++
      }else{
        assert.equal(space.sectors.size,1)
        space.remove(key)
        total.disposals++
      }
    }
    state=result.next
    const s=state.stream
    assert.deepEqual(s.consumers,consumers)
    assert.equal(s.visit.skippedInteractive,0)
    assert.equal(s.resources,space.sectors.size)
    assert.equal(s.visit.retainedObjects,space.sectors.size)
    assert.equal(s.visit.cacheBytes,space.sectors.size*bytes)
    if(phase==='ready'){
      if(epoch===5){
        // A forged save can change both identifiers to agree with each
        // other. Only the independently recorded ready event owns disposal.
        for(const edit of [
          active=>{active.collision=active.handle='foreign-allocation'},
          active=>{active.epoch++},
          active=>{active.bounds[0]-=1},
          active=>{active.lod++},
          active=>{active.bytes++}
        ]){
          const corrupt=JSON.parse(JSON.stringify(state))
          edit(corrupt.stream.active)
          const serialized=JSON.stringify(corrupt)
          const denial=setResidency(corrupt,{...input,consumers:[]},{
            pair,seed,id:'reject-forged-owner',payer:'host',target:sector,
            phase:'release',expectedRevision:corrupt.revision
          })
          assert.equal(denial.reason,'invalid_state')
          assert.equal(denial.next,corrupt)
          assert.equal(JSON.stringify(corrupt),serialized)
          assert.deepEqual(denial.events,[])
          assert.equal(denial.receipt.discard,undefined)
          assert.equal(space.sectors.get(key),packet)
          assert.ok(space.insideObstacle(terminal.p,terminal.y,1.68))
        }
      }
      const late=setResidency(state,{...input,epoch:epoch-1},{...context,id:'late-'+epoch,handle:'unused-'+epoch})
      assert.equal(late.next,state)
      assert.equal(late.reason,'stale_epoch')
      assert.deepEqual(late.events,[])
      assert.deepEqual(late.receipt.discard,['unused-'+epoch])
      assert.equal(space.sectors.get(key),packet)
      assert.ok(space.insideObstacle(terminal.p,terminal.y,1.68))
    }
  }
  for(let i=0;i<50;i++){
    const epoch=5+i
    const [a,b]=i%2?[east,west]:[west,east]
    directions[Number(a[0]>b[0])]++
    const before=total.expected
    move(epoch,'ready',visitors)
    // These are observer coordinates, not a claim of a walkable straight
    // road through buildings. Each view crosses the entire sector.
    for(let j=0;j<=8;j++){
      sample([a[0]+(b[0]-a[0])*j/8,a[1]])
      sample([b[0]+(a[0]-b[0])*j/8,b[1]])
    }
    assert.ok(total.expected>before)
    move(epoch,'retain',visitors.slice(1))
    sample(terminal.stand)
    assert.ok(space.insideObstacle(terminal.p,terminal.y,1.68))
    const eye=space.height(terminal.stand)+1.55
    assert.ok(space.cast(terminal.stand,eye,terminal.p,terminal.y+1.24,.025)<.9)
    assert.equal(space.cast(terminal.stand,eye,terminal.p,terminal.y+1.24,.025,entity),1)
    move(epoch,'release',[])
    assert.equal(space.sectors.size,0)
    assert.equal(space.depositMachines.size,0)
    assert.equal(state.stream.active,null)
    for(const kind of kinds)assert.deepEqual(space.nearby(terminal.stand,kind,radius),[])
  }
  assert.deepEqual(directions,[25,25])
  assert.equal(total.expected,total.observed)
  assert.equal(total.missing,0)
  assert.equal(total.binds,50)
  assert.equal(total.disposals,50)
  assert.ok(total.terminal>=50)
  return {seed,site:site.siteId,key,bytes,west,east,directions,counts,total}
}

for(const seed of ['0','00'])test('A-STREAM.K01 preserves opposite-edge interactions in '+seed,t=>{
  t.diagnostic(JSON.stringify(run(seed)))
})
