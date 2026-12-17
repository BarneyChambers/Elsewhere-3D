import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {stairCatalog} from '../Elsewhere/src/stair-concepts.js'
import {installationCatalog} from '../Elsewhere/src/installation.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,dist2,tile} from '../src/geo.js'
import {walkingGrid} from '../src/floor-space.js'
import {fieldChecks} from '../tools/production/field-checks.js'
import {stairVisits} from '../src/stair-visits.js'
import {interiorVisits,visitRun,positionVisit} from '../src/benchmark-camera.js'
import {viewAngle} from '../tools/inspection-projection.js'

test('each installed term opens Explore with its real mesh in view from walkable ground',t=>{
  assert.equal(viewAngle(16/9,{fov:57}),57)
  assert.equal(visitRun('aat-0'),undefined)
  const {neighbourhoods,floors,views,errors}=fieldChecks()
  const smallest=Object.entries(views).map(([key,v])=>[key,v.pixels]).sort((a,b)=>a[1]-b[1]).slice(0,6)
  t.diagnostic(JSON.stringify({neighbourhoods,floors:Object.keys(floors).length,smallest}))
  assert.deepEqual(errors,[])
  const choices=new Map(interiorVisits())
  for(const [key,ref] of stairVisits){
    assert.equal(choices.get(key),ref.label)
    assert(views[key]?.pixels>=120,key+' stair hidden from approach')
  }
  for(const [name,id] of Object.entries(stairCatalog)){
    const run=visitRun('stair-aat-'+id)
    assert(run?.seed&&!run.benchmark,name+' has no staircase address')
    if(!Object.values(installationCatalog).includes(id))assert.equal(run.seed,visitRun('aat-'+id).seed)
    assert(views['stair.'+name]?.pixels>=18,name+' detail hidden')
  }
  assert.equal(Object.keys(views).length,Object.keys(installationCatalog).length+stairVisits.size+Object.keys(stairCatalog).length)
})

test('roundoff in the campus street frame cannot move a class to the opposite end of its hall',async()=>{
  const {workplacePlan}=await import('../src/workplace-plan.js')
  const run=visitRun('aat-'+installationCatalog.board)
  const g=new Game({seed:run.seed,p:run.point,yaw:0},run)
  const data=new Land(new World(run.seed)).generate(...run.point.map(tile),0)
  g.integrate(data)
  g.readyAtSpawn(false)
  positionVisit(g,run.visit)
  const r=g.room,e=data.doors.find(d=>d.id===r.id)
  assert.equal(r.layout,'classroom')
  for(const delta of [1e-11,-1e-11,1e-10,-1e-10,1e-9,-1e-9]){
    const q=structuredClone(r)
    q.fittings=[]
    q.street.p[0]+=delta
    const grid=walkingGrid(q,add(e.p,e.out,-.87))
    workplacePlan(q,e,grid,{kind:'school',variant:r.variant})
    assert.equal(r.fittings.length,q.fittings.length)
    for(const [i,f] of q.fittings.entries()){
      assert.equal(f.type,r.fittings[i].type)
      assert(dist2(f.p,r.fittings[i].p)<1e-10,f.type+' moved with '+delta)
    }
  }
})

test('a stair detail opens in its own save without redirecting a shared balcony term',()=>{
  assert.equal(visitRun('stair-aat-0'),undefined)
  for(const id of [stairCatalog.handrail,stairCatalog.baluster]){
    const stairs=visitRun('stair-aat-'+id)
    const balcony=visitRun('aat-'+id)
    assert.equal(stairs.visit,'stair-aat-'+id)
    assert.equal(balcony.visit,'aat-'+id)
    assert.notEqual(stairs.nonce,balcony.nonce)
  }
})
