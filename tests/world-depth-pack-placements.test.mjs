import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld} from '../Elsewhere/src/world.js'
import {centerBox} from '../Elsewhere/src/math.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {gameFormat} from '../src/saves.js'
import {items,change,weight} from '../src/items.js'
import {stackSize} from '../src/packing.js'
import {validateRecipe} from '../tools/world-depth/pack/contract.js'

const copy=value=>JSON.parse(JSON.stringify(value))
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}

// A public lift identifies the requested preview. Its platform is the
// physical entity. Query the local survey as well as the generated line.
function placements(world,reverse){
  const {seed}=world
  const key=JSON.stringify([world.generatorId,seed,'world',1])
  const distance=f=>Math.hypot(f.p[0][0]-world.home.p[0],f.p[0][1]-world.home.p[1])
  const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0
  const line=world.cityLevels().slice()
  if(reverse)line.reverse()
  const site=line.filter(f=>f.transit?.kind==='station').sort((a,b)=>distance(a)-distance(b)||byId(a,b))[0]
  const lift=line.filter(f=>f.transit?.kind==='lift'&&f.stationId===site.id).sort(byId)[0]
  const features=world.query(centerBox(lift.p[0],192),19)
  const station=features.find(f=>f.id===site.id&&f.transit?.kind==='station')
  const publicLift=features.find(f=>f.id===lift.id&&f.transit?.kind==='lift')
  assert.equal(publicLift.transit.station,station.id)
  assert.deepEqual(publicLift.p[0],lift.p[0])
  const at=[station.p[0][0],station.transit.platform,station.p[0][1]]
  const entity=JSON.stringify([key,'entity',station.id,0])
  const level=station.stratum.level
  const bindings=[{role:station.id,id:entity,siteId:station.id,at,level,slot:0},
    {role:publicLift.id,aliasOf:station.id,slot:0}]
  if(reverse)bindings.reverse()
  const plan={version:1,key,seed,bindings}
  function read(role){
    const state={planKey:key,revision:0}
    const input={schema:1,planKey:key,role,entity,slot:0,level}
    const answer=readResolveRole(state,input,{world,pair,plan,lookup,resolveRole})
    assert.equal(answer.ok,true,answer.reason)
    assert.equal(answer.next,state)
    assert.deepEqual(answer.events,[])
    assert.deepEqual(answer.receipt.at,at)
    assert.equal(answer.receipt.siteId,station.id)
    return answer.receipt
  }
  const alias=read(publicLift.id),terminal=read(station.id)
  assert.equal(alias.entity,terminal.entity)
  assert.notEqual(alias.progressKey,terminal.progressKey)
  return {alias,terminal}
}

// Test-only marker geometry in centimetres. Use the actual game catalogue
// label and a distinct equivalent fallback, never a downloaded asset.
function recipe(world,roles,reverse){
  const mesh={kind:'mesh',licence:'local',owner:'fixture',collision:'box',unit:'cm',
    lifetime:'scene',proxy:false,anchors:['platform','lift'],dependencies:[],exclusions:[]}
  const a=[0,0,0,40,0,0,0,80,30],b=[40,0,0,40,80,30,0,80,30]
  const resources=[
    {...mesh,id:'body',label:'cell.name',bytes:[2,0,0,0,...a,...b,1,0,0,0,...a]},
    {...mesh,id:'silhouette',label:'cell.alt',bytes:[1,0,0,0,...a]}
  ]
  const texts=[{key:'cell.name',value:items.cell.name},{key:'cell.alt',value:items.cell.name+' marker'}]
  const input={recipe:'cell-marker',source:'body',licence:'local',metres:[.4,.8,.3],
    anchors:[{name:'lift',role:roles.alias.role},{name:'platform',role:roles.terminal.role}],
    triangles:[2,1],fallback:'silhouette',texts:texts.map(row=>row.key)}
  const context={seed:world.seed,pair,build:'release',budget:128,roles:[roles.alias,roles.terminal],
    licences:[{id:'local',owner:'fixture',uses:['release']}],texts,resources}
  if(reverse)for(const rows of [input.texts,input.anchors,context.roles,context.texts,resources])rows.reverse()
  return {input,context}
}

async function inspect(seed){
  const world=createWorld(seed,{cacheScale:.045})
  const roles=placements(world,false)
  const bag={}
  change(bag,'cell',stackSize('cell'))
  change(bag,'water',1)
  const state={planKey:roles.alias.planKey,revision:7,package:'previous',lastReceipt:{revision:7},bag}
  const {input,context}=recipe(world,roles,false)
  const before=copy({state,input,context})
  const result=validateRecipe(state,input,context)
  assert.equal(result.ok,true,result.reason)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
  assert.deepEqual({state,input,context},before)
  const {receipt}=result
  assert.deepEqual(receipt.bounds,{min:[0,0,0],max:input.metres})
  assert.equal(receipt.fallback.label,'cell.alt')
  assert.equal(receipt.texts.find(row=>row.key==='cell.name').value,items.cell.name)
  assert.deepEqual(receipt.inventory.map(row=>row.id),['body','silhouette'])
  assert.equal(receipt.roles.length,2)
  assert.equal(receipt.previews.length,2)
  for(const placement of [roles.terminal,roles.alias]){
    assert.deepEqual(receipt.roles.find(row=>row.role===placement.role),placement)
    assert.deepEqual(receipt.anchors.find(row=>row.role===placement.role).at,placement.at)
    assert.equal(receipt.previews.find(row=>row.role===placement.role).siteId,placement.siteId)
  }
  // Publication belongs to the caller. Save the accepted receipt alongside
  // ordinary game items, then discard every transient placement and lookup.
  const accepted={...state,revision:8,package:receipt.hash,lastReceipt:receipt}
  const file=await saveWorld(world,{progress:accepted})
  const restored=await restoreWorld(file,{cacheScale:.045})
  assert.notEqual(restored.world,world)
  assert.equal(restored.world.seed,seed)
  assert.deepEqual(restored.progress,accepted)
  const fresh=placements(restored.world,true)
  assert.deepEqual(fresh,roles)
  const row=recipe(restored.world,fresh,true)
  const replay=validateRecipe(restored.progress,row.input,row.context)
  assert.equal(replay.next,restored.progress)
  assert.deepEqual(replay.receipt,receipt)
  assert.deepEqual(replay.events,[])
  const denials=[]
  for(const [field,change] of [
    ['siteId',r=>{r.siteId+='-moved'}],
    ['at',r=>{r.at[1]++}],
    ['level',r=>{r.level++}],
    ['source',r=>{r.source='other'}]
  ]){
    const corrupt=copy(row.context)
    change(corrupt.roles[1])
    const rejected=validateRecipe(restored.progress,row.input,corrupt)
    assert.equal(rejected.ok,false)
    assert.equal(rejected.reason,'binding_conflict')
    assert.equal(rejected.receipt.field,'context.roles[1].'+field)
    assert.equal(rejected.next,restored.progress)
    assert.deepEqual(rejected.events,[])
    assert.deepEqual(restored.progress,accepted)
    denials.push(rejected.receipt.field)
  }
  assert.deepEqual(restored.progress.bag,bag)
  assert.equal(weight(restored.progress.bag),weight(bag))
  assert.equal(await saveWorld(restored.world,{progress:restored.progress}),file)
  return {seed,hash:receipt.hash,roles,anchors:receipt.anchors,previews:receipt.previews,
    bounds:receipt.bounds,denials,bag,mass:weight(bag),revision:restored.progress.revision}
}

test('inventory previews keep the surveyed alias and accepted package across an actual save and reload',async()=>{
  const a=await inspect('0')
  const b=await inspect('00')
  assert.notEqual(a.roles.alias.entity,b.roles.alias.entity)
  assert.notEqual(a.roles.alias.siteId,b.roles.alias.siteId)
  assert.notDeepEqual(a.roles.alias.at,b.roles.alias.at)
  assert.notEqual(a.hash,b.hash)
  return [a,b]
})
