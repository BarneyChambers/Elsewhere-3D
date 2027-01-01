import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,chunkSize} from '../Elsewhere/src/world.js'
import {coastalCeiling} from '../Elsewhere/src/geography.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {countyFunctions,requiredRoles} from '../Elsewhere/src/world-depth/reg/contract.js'
import {orderCompileRegions} from '../Elsewhere/src/world-depth/reg/owner/order.js'
import {evaluateCompileRegions} from '../Elsewhere/src/world-depth/reg/owner/evaluate.js'
import {liveExample} from './survey-replay.mjs'
import archivedOrder from './fixtures/region-order-preserved.json' with {type:'json'}
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {heading,sub,dist,segDist2,tile,SIZE} from '../src/geo.js'
import {input} from './fixture.mjs'
import {walkStep,walkingRoute} from '../src/walking-route.js'
import {groundSurvey,reservePublicAccess} from '../src/world-depth/reg/client/access.js'

const vector=liveExample(archivedOrder)

function make(world,p,sectors,saved){
  const game=new Game({seed:world.seed,p:p.slice(),centre:world.home.p,town:world.home.name,yaw:0},
    {mode:'explore',nonce:0,testKit:false,saved})
  game.integrateRing(sectors)
  return game
}

function measure(space,world,a,b){
  const steps=dist(a,b)*4
  let coast=Infinity,offset=0,step=0,last
  for(let i=0;i<=steps;i++){
    const p=a.map((x,k)=>x+(b[k]-x)*i/steps),[x,z]=p
    assert.ok(space.get(p))
    const ref=world.groundAt(x,z),y=space.ground(p,ref)
    assert.ok(Number.isFinite(y))
    assert.ok(!space.room(p,y)&&!space.publicFloor(p,y))
    assert.ok(!space.solid(p,y,Math.hypot(3,.125),1.74))
    if(last!==undefined)step=Math.max(step,Math.abs(last-y))
    last=y
    offset=Math.max(offset,Math.abs(y-ref))
    for(const side of [-3,-1.5,0,1.5,3]){
      const q=[x+(a[0]===b[0]?side:0),z+(a[1]===b[1]?side:0)]
      assert.ok(space.get(q)&&!space.water(q,space.ground(q)))
      coast=Math.min(coast,coastalCeiling(world,...q))
    }
  }
  assert.ok(coast>=8)
  assert.ok(offset<.23)
  return {a,b,samples:steps+1,coast,offset,step}
}

// One continuous walk, no resets on the branches or at the return plot.
function trace(r,g,world){
  const legs=[],trips=[],path=r.access.path
  function walk(a,b){
    const initial=dist(g.p,b)
    let deviation=0
    for(let tick=0;tick<120+Math.ceil(initial*60)&&dist(g.p,b)>.18;tick++){
      g.camYaw=heading(sub(b,g.p))
      g.walk({...input,w:true,slow:dist(g.p,b)<1},1/60)
      assert.ok(!g.waitingTerrain&&!g.swimming&&!g.air)
      deviation=Math.max(deviation,Math.sqrt(segDist2(g.p,a,b)))
    }
    for(let tick=0;tick<24;tick++)g.walk(input,1/60)
    const miss=dist(g.p,b)
    assert.ok(miss<.33&&deviation<.33)
    trips.push({a,b,p:g.p.slice(),y:g.y,miss,deviation})
  }
  function outward(a,b){
    const leg=measure(g.space,world,a,b)
    assert.deepEqual(measure(g.space,world,b,a),{...leg,a:b,b:a})
    legs.push(leg)
    walk(a,b)
  }
  function visit(i){
    const a=r.cells[i].slice(0,2)
    for(const [j,c] of r.cells.entries()){
      if(c[2]!==i)continue
      const b=c.slice(0,2)
      outward(a,b)
      visit(j)
      walk(b,a)
    }
  }
  for(let i=1;i<path.length;i++)outward(path[i-1],path[i])
  visit(r.returnCell)
  for(let i=path.length-1;i>0;i--)walk(path[i],path[i-1])
  assert.equal(legs.length,28+path.length-1)
  assert.equal(trips.length,2*legs.length)
  const returned=dist(g.p,path[0])
  assert.ok(returned<.33)
  return {legs,trips,returned}
}

function placeWall(g,path){
  assert.ok(g.give('wall'))
  g.camYaw=heading(sub(path[1],g.p))
  assert.equal(g.use('wall'),true)
  const wall=g.structures.at(-1)
  assert.equal(wall.type,'wall')
  assert.equal(g.bag.wall,undefined)
  const p=path[0],y=g.space.ground(p)
  assert.ok(g.space.solid(p,y,3,1.74))
  return wall
}

// Use the actual local walking planner and controls to change entrances.
// This is a player's detour, not a claim of six metres on a public street.
function walkTo(g,to){
  function cross(space,from,p,y){
    const h=walkStep(space,from,p,y,.58)
    if(h!==undefined&&!space.room(p,h)&&!space.publicFloor(p,h))return h
  }
  const route=walkingRoute(g.space,g.p,g.y,to,(p,y)=>dist(p,to)<.62&&cross(g.space,p,to,y)!==undefined,8000,cross)
  assert.ok(route.points,'No public walking route from '+g.p+' to '+to+' visits '+route.visits)
  const from=g.p.slice()
  let metres=0
  for(const p of [...route.points.slice(1),to]){
    const a=g.p.slice()
    for(let i=0;i<180&&dist(g.p,p)>.12;i++){
      g.camYaw=heading(sub(p,g.p))
      g.walk({...input,w:true,slow:true},1/60)
      assert.ok(!g.waitingTerrain&&!g.swimming&&!g.air&&!g.room)
    }
    for(let i=0;i<24;i++)g.walk(input,1/60)
    assert.ok(dist(g.p,p)<.24,'Cannot walk from '+a+' to '+p+' stopped '+g.p)
    metres+=dist(a,g.p)
  }
  return {from,to,metres,points:route.points.length,miss:dist(g.p,to)}
}

function inspect(world,result,state){
  assert.ok(result.ok,result.reason)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
  const r=result.receipt
  assert.ok(r.cells.every(c=>c[3]==='ground')&&r.access.surfaces.every(s=>s==='ground'))
  assert.equal(r.width,6)
  assert.equal(r.level,0)
  assert.equal(r.returnCell,0)
  assert.equal(r.addresses.length,requiredRoles.length)
  assert.equal(new Set(r.addresses.map(row=>row[2])).size,requiredRoles.length)
  assert.ok(countyFunctions.every(name=>r.addresses.some(row=>row[1]===name)))
  const p=r.access.path[0]
  const way=world.query([p[0]-1,p[1]-1,p[0]+1,p[1]+1],17).find(f=>f.id===r.access.road)
  assert.ok(way?.tags.highway)
  assert.ok(!['private','no','customers','destination'].includes(way.tags.access))
  assert.ok(!['private','no'].includes(way.tags.foot))
  assert.ok(way.p.some((q,i)=>i&&segDist2(p,way.p[i-1],q)<=.5))
  assert.equal(r.cells.length,29)
  assert.deepEqual(r.access.path.at(-1),r.cells[r.returnCell].slice(0,2))
  assert.deepEqual([...r.addresses.map(a=>a[0])].sort(),[...requiredRoles].sort())
  return r
}

const selected=r=>r.cells[r.addresses[0][2]].slice(0,2)

// Reproduce the exact exclusion used by the archived exercise, then apply
// the same rule to the selected measured cell in the same World.
function exclude(request,r){
  const [x,z]=selected(r),[ox,oz]=r.origin
  const l=Math.min(ox,x)-48,h=Math.max(ox,x)+48,t=Math.min(oz,z)-48,b=Math.max(oz,z)+48
  return {...request,borders:[[[l,t],[h,t],[h,b],[l,b],[l,t]],
    [[x-1,z-1],[x+1,z-1],[x+1,z+1],[x-1,z+1],[x-1,z-1]]]}
}

function play(row,reverse){
  const {seed,options,pair}=row.context
  assert.deepEqual(pair,vector.pair)
  const world=createWorld(seed,options)
  const order=values=>reverse?[...values].reverse():values
  const [i,j]=world.home.p.map(x=>Math.floor((Math.round(x)||0)/chunkSize(17)))
  for(const [x,z] of order([[i-1,j-1],[i,j-1],[i-1,j],[i,j]]))world.chunk(x,z,17)
  const {state,input:request,invalidInput}=structuredClone(row)
  const shuffle=source=>{
    const input=structuredClone(source)
    for(const key of vector.shuffle)input[key].reverse()
    return input
  }
  const context={world,seed,pair,resolveRole,coastalCeiling}
  const previous=orderCompileRegions(state,request,context)
  assert.deepEqual(previous,row.expected)
  assert.deepEqual(orderCompileRegions(state,invalidInput,context),row.invalid)
  const omitted=exclude(request,previous.receipt)
  const oldAlternate=orderCompileRegions(state,omitted,context)
  assert.ok(oldAlternate.ok,oldAlternate.reason)

  // Load the physical scene through the native caller. This retains its
  // coverage and provenance checks. No supplied actor or clearance fiction.
  const land=new Land(world),known=new Map()
  function visit(input){
    let selected
    const attempts=[]
    const result=reservePublicAccess(state,input,context,(w,site,tiles)=>{
      attempts.push(site.id)
      if(known.has(site.id)){
        selected=known.get(site.id)
        return selected.scene
      }
      const [i,j]=site.p.map(tile)
      const bounds=[i-1.5,j-1.5,i+1.5,j+1.5].map(n=>n*SIZE)
      const sectors=order(tiles).map(([x,z])=>land.generate(x,z,0,'explore','coarse',0))
      const scene=make(w,site.p,sectors)
      selected={scene,sectors,bounds}
      known.set(site.id,selected)
      return scene
    })
    return {...selected,result,attempts}
  }
  const initial=visit(request),reserved=initial.result
  assert.ok(reserved.ok,reserved.reason)
  function read(game,bounds=initial.bounds){
    const accessSurvey=groundSurvey(world,game.space,bounds)
    return {...context,accessSurvey}
  }
  const measured=read(initial.scene)
  assert.deepEqual(orderCompileRegions(state,invalidInput,measured),row.invalid)
  function ordered(source,ctx=measured){
    return orderCompileRegions(state,reverse?shuffle(source):source,ctx)
  }
  const first=ordered(request)
  assert.deepEqual(first,reserved)
  const r=inspect(world,first,state)
  assert.notDeepEqual(previous.receipt.cells,r.cells)
  const tied={...request,settlements:vector.tie.input.slice()}
  const winner=ordered(tied)
  const canonical={...tied,settlements:vector.tie.expectedOrder.slice()}
  assert.deepEqual(winner,evaluateCompileRegions(state,canonical,measured))
  assert.deepEqual(winner.receipt.cells,r.cells)
  assert.deepEqual(winner.receipt.access,r.access)
  assert.deepEqual(winner.receipt.addresses,r.addresses.map(([a,b,i],k)=>
    [a,b,i,vector.tie.expectedOrder[k%2]]))
  const duplicate={...tied,settlements:[...tied.settlements,tied.settlements[0]]}
  const failure=orderCompileRegions(state,duplicate,measured)
  assert.equal(failure.reason,vector.tie.refusal.reason)
  assert.equal(failure.receipt.field,vector.tie.refusal.field)
  assert.equal(failure.next,state)
  assert.deepEqual(failure.events,[])

  function start(r,sectors=initial.sectors){
    const p=r.access.path[0],game=make(world,p,sectors)
    game.readyAtSpawn(true)
    assert.deepEqual(game.p,p)
    return game
  }
  const main=trace(r,start(r),world)
  function alternate(prior,blocked){
    const location=prior===r?visit(blocked):initial
    assert.ok(location.result.ok,location.result.reason)
    const result=ordered(blocked,location===initial?measured:read(location.scene,location.bounds))
    if(prior===r)assert.deepEqual(result,location.result)
    const next=inspect(world,result,state)
    const [x,z]=selected(prior)
    for(const [a,b] of next.cells)assert.ok(Math.abs(a-x)>11||Math.abs(b-z)>11)
    const same=JSON.stringify([r.cells,r.access])===JSON.stringify([next.cells,next.access])
    return {except:[x,z],attempts:location.attempts,r:next,path:same?null:trace(next,start(next,location.sectors),world)}
  }
  const excluded=alternate(previous.receipt,omitted)
  const moved=alternate(r,exclude(request,r))
  assert.notDeepEqual(selected(moved.r),selected(r))

  // Exercise the game wall at the old entrance, then walk from that point
  // through the ranked alternative and back without teleporting the player.
  const actor=start(r)
  const wall=placeWall(actor,r.access.path)
  const detour=inspect(world,ordered(request,read(actor)),state)
  assert.notDeepEqual(detour.access.path[0],r.access.path[0])
  const to=walkTo(actor,detour.access.path[0])
  const walk=trace(detour,actor,world)
  const back=walkTo(actor,r.access.path[0])
  actor.camYaw=heading(sub(wall.p,actor.p))
  assert.ok(actor.useBuild(wall))
  assert.equal(actor.bag.wall,1)
  assert.deepEqual(ordered(request,read(actor)),first)
  assert.deepEqual(state,row.state)
  assert.deepEqual(request,row.input)
  return {seed,original:previous.receipt,oldAlternate:oldAlternate.receipt,omitted,winner:winner.receipt,
    r,main,excluded,moved,wall,detour,to,walk,back}
}

function observe(){
  const rows=vector.cases.map(row=>play(row,false))
  for(const row of [...vector.cases].reverse()){
    const again=play(row,true)
    assert.deepEqual(again,rows.find(r=>r.seed===again.seed))
  }
  return rows
}

test('ordered district choices keep a public six-metre route through plot and entrance exclusions',t=>{
  // Report the physical measurements separately. The source fixture keeps
  // its assigned pair. No prior walking result supplies an input here.
  function measureTrip(r,{legs,trips,returned}){
    return {roles:r.addresses.length,functions:new Set(r.addresses.map(row=>row[1])).size,
      approach:r.access.path[0],road:r.access.road,selectedPlot:selected(r),first:r.addresses[0],
      root:r.cells[r.returnCell].slice(0,2),finish:trips.at(-1).p,level:r.level,requestedWidth:r.width,
      metres:trips.reduce((total,row)=>total+dist(row.a,row.b),0),
      segments:legs.length,directions:trips.length,samplesPerDirection:legs.reduce((n,row)=>n+row.samples,0),
      greatestAtlasFloorDelta:Math.max(...legs.map(row=>row.offset)),
      maxStep:Math.max(...legs.map(row=>row.step)),lowestAtlasCeiling:Math.min(...legs.map(row=>row.coast)),
      maxDeviation:Math.max(...trips.map(row=>row.deviation)),maxMiss:Math.max(...trips.map(row=>row.miss)),returned}
  }
  for(const row of observe()){
    const {seed,r,main,moved,detour,walk,to,back,wall}=row
    const result={seed,surveyed:measureTrip(r,main),currentPlotExcluded:{measured:measureTrip(moved.r,moved.path)},
      wall:{route:measureTrip(detour,walk),p:wall.p,type:wall.type,out:to,back}}
    t.diagnostic('DISTRICT_RETURN '+JSON.stringify(result))
  }
})
