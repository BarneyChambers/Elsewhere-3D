import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {dist,facing,heading,lerp,sub} from '../src/geo.js'
import {applyRoute,atDestination,directionsPlan,restoreDirections,routeIntent} from '../src/itinerary.js'
import {compoundRoute} from '../src/compound-route.js'
import {rememberTrip,returnTrips} from '../src/map-return.js'
import {FieldMap} from '../src/map.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {flat,input,world} from './fixture.mjs'

const localOnly={ask(){assert.fail('the atlas has no lanes on this hardstand')}}
function base(solids=[]){
  const tile=flat(0,0,solids)
  tile.garrison={id:'district',kind:'aid',name:'Field hospital'}
  const g=world({mode:'explore'},tile)
  g.p=[0,21];g.y=0
  g.marker=[0,-20]
  return g
}
function car(g,p,yaw=0){
  g.vehicles.parked={id:'parked',p,u:facing(yaw),v:0,y:0,yaw,model:0,hp:100,fuel:80}
  g.reindex()
}
const wall=(a,b)=>({a,b,y:0,h:3,r:.08})
const plan=(g,mode='walk')=>directionsPlan(g,localOnly,{a:g.p,b:g.marker,mode})

function walk(g,route,hz){
  applyRoute(g,route)
  for(const target of route.p.slice(1)){
    const limit=(dist(g.p,target)+4)*hz
    for(let k=0;k<limit&&dist(g.p,target)>.2;k++){
      g.camYaw=heading(sub(target,g.p))
      g.update(1/hz,{...input,w:true})
      assert(!g.swimming&&!g.dead)
    }
    assert(dist(g.p,target)<.25,'could not reach '+target+' at '+hz+' Hz')
  }
  assert(!g.marker)
}

test('Command and the satellite posts use real base lanes with physical step-free checks',()=>{
  const land=new Land(new World('Halcyon'))
  const make=(x,z)=>land.generate(x,z,0,'survival','full',67)
  const g=world({mode:'explore'},make(-170,-90))
  const posts=[[-171,-90],[-170,-91],[-169,-90],[-170,-89]].map(([x,z])=>make(x,z))
  for(const d of posts)g.integrate(d)
  g.p=[-21760,-11461];g.y=g.space.ground(g.p)
  g.marker=[-21760,-11520]
  const direct=plan(g,'wheelchair')
  assert.equal(direct.metres,59)
  assert.equal(direct.seconds,59)
  applyRoute(g,direct)
  assert.match(new FieldMap({game:g}).routeStatus(),/Step-free.*Base lanes.*59 m/)
  for(const post of posts){
    g.marker=post.origin.slice()
    assert(plan(g).compound)
    const accessible=plan(g,'wheelchair')
    // The west approach exceeds 5%. A successful walking trial alone
    // is insufficient evidence that a step-free approach exists.
    if(post.garrison.kind==='transport'){
      assert.equal(accessible.blocked,'base')
      continue
    }
    assert(accessible.compound)
    let prev=g.y
    for(let i=1;i<accessible.p.length;i++){
      const a=accessible.p[i-1],b=accessible.p[i],length=dist(a,b),n=Math.ceil(length/.14)
      for(let j=1;j<=n;j++){
        const p=lerp(a,b,j/n),y=g.space.ground(p,prev)
        assert(Math.abs(y-prev)*n/length<=.0501&&!g.space.solid(p,y,.45,1.55))
        prev=y
      }
    }
  }
})

test('new parked obstruction warns on approach and recalculation routes around the actual body',()=>{
  for(const rate of [30,60,120]){
    const g=base()
    applyRoute(g,plan(g))
    g.updateGuidance()
    assert(!g.directions.blocked)
    car(g,[0,15],Math.PI/2)
    g.tick+=9;g.time+=.5;g.updateGuidance()
    assert(g.directions.blocked)
    assert.match(g.directions.text,/Lane blocked.*replan/)
    const diversion=plan(g)
    assert(diversion.p.length>2)
    assert.equal(diversion.alongside,false)
    walk(g,diversion,rate)
  }
})

test('an occupied pin ends at the side of a parked vehicle, never inside it or behind masonry',()=>{
  const g=base()
  car(g,g.marker.slice())
  const lane=plan(g,'wheelchair')
  assert(lane.alongside)
  const end=lane.p.at(-1)
  assert(dist(end,g.marker)<3&&!g.space.solid(end,0,.45,1.74))
  walk(g,lane,60)
  const w=base([wall([-64,-19],[64,-19])])
  assert.equal(plan(w).blocked,'base')
  w.p=[0,-18]
  applyRoute(w,{p:[w.p,w.marker],mode:'walk',compound:true})
  assert(!atDestination(w))
})

test('reopening directions keeps the original return point and replans through the current scene',async()=>{
  const g=base()
  applyRoute(g,plan(g,'wheelchair'))
  const origin=g.p.slice()
  g.p=[0,14]
  const s=validateSurvivor(structuredClone(g.snapshot()))
  assert.deepEqual(s.navigation.origin,origin)
  g.route=g.routePlan=null
  g.resumeRoute={...s.navigation,marker:g.marker}
  car(g,[0,3])
  assert(await restoreDirections(g,localOnly))
  assert.deepEqual(g.route[0],g.p)
  assert(g.route.length>2)
  assert.deepEqual(routeIntent(g).origin,origin)
  rememberTrip(g)
  assert([...returnTrips(g)].some(t=>t.origin&&dist(t.p,origin)<.01))
})

test('no cut through a shut gate, missing sector or wrong travel mode',()=>{
  const g=base([wall([-64,0],[64,0])])
  assert.equal(plan(g).blocked,'base')
  assert.deepEqual(g.marker,[0,-20])
  const calls=[]
  const publicRoads={ask:(method,request)=>calls.push([method,request])}
  for(const mode of ['cycle','drive','transit','park']){
    assert(!compoundRoute(g,g.marker,mode))
    directionsPlan(g,publicRoads,{a:g.p,b:g.marker,mode})
  }
  directionsPlan(g,publicRoads,{a:g.p,b:g.marker,mode:'walk',floors:{startLevel:1,endLevel:0}})
  directionsPlan(g,publicRoads,{a:g.p,b:g.marker,mode:'wheelchair',regional:true})
  assert.equal(calls.length,6)
  assert(calls.every(([method])=>method==='route'))
  const far=flat(0,2)
  far.garrison={id:'district',kind:'aid'}
  g.integrate(far)
  assert(!compoundRoute(g,far.origin,'walk'))
})
