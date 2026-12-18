import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {captureScene,actorLimit,sceneLimit} from '../src/scene-report.js'
import {sceneTools} from '../src/scene-tools.js'
import {sceneLens,sceneLayers} from '../tools/scene-layers.mjs'
import {inspectorPage} from '../tools/scene-view.mjs'
import {readScene} from '../tools/scene-validation.mjs'
import {replayScene} from '../tools/scene-replay.mjs'
import {flat,world} from './fixture.mjs'

const source=seed=>({seed,generatorId:GENERATOR_ID})
const flatLand=()=>({generate:(i,j)=>flat(i,j)})
function snapshot(){
  const g=world({nonce:713})
  g.ready=true
  g.clock=1328.188
  g.time=21.42
  g.p=[63.5,1.13]
  g.yaw=.12
  g.camYaw=-1.77
  g.pitch=.461
  g.space.add(flat(1,0))
  g.notes='private notes must stay local'
  g.enemies.push({id:'resident/a',p:[65,3],floorY:0,yaw:.5,hp:80,speed:1.7,
    alert:9,attack:0,see:false,memory:[64,3],search:[63,3],label:g.notes})
  g.space.setDynamic([{p:[63.5,1.13],u:[1,0],w:.38,d:.38,y:0,h:3,id:'bench'}])
  const cam=new PerspectiveCamera(68,16/9,.05,8200)
  cam.position.set(-66.125,1.67,3.8)
  cam.rotation.set(-.18,1.24,.001,'YXZ')
  cam.updateMatrixWorld()
  const view={cam,origin:[128,0]}
  return {g,view,json:captureScene(g,view)}
}

test('a compact report restores camera, clock, world identity, moving contacts and AI at a tile seam',()=>{
  const {g,view,json}=snapshot()
  assert(!json.includes(g.notes))
  assert(Buffer.byteLength(json)<4096)
  const {report:r,space,view:restored,mismatches}=replayScene(json,source,flatLand)
  assert.deepEqual(r.tiles,[[0,0],[1,0]])
  for(const key of ['clock','time','nonce','seed','mode'])assert.equal(r[key],g[key])
  for(const key of ['p','camYaw','pitch','yaw'])assert.deepEqual(r.player[key],g[key])
  assert.equal(space.waterClock,g.clock)
  assert.deepEqual(restored.origin,view.origin)
  assert.deepEqual(restored.cam.matrixWorld.elements,view.cam.matrixWorld.elements)
  assert.deepEqual(restored.cam.projectionMatrix.elements,view.cam.projectionMatrix.elements)
  assert.equal(r.actors[0].alert,9)
  assert.deepEqual(r.actors[0].search,[63,3])
  assert(space.solid(g.p,0))
  assert.deepEqual(mismatches,[])
})

test('invalid or mismatched reports fail before generation',()=>{
  const {json}=snapshot()
  assert.throws(()=>readScene(' '.repeat(sceneLimit+1)),/192 KiB/)
  for(const [field,change] of [
    [/Generator mismatch/,r=>r.generator='another'],
    [/report/,r=>r.inventory={}],
    [/camera pose/,r=>r.camera.rotation=[0,0,0,0]],
    [/camera lens/,r=>r.camera.fov=230],
    [/camera lens/,r=>r.camera.aspect=1e-100],
    [/nonce/,r=>r.nonce=-1],
    [/clock/,r=>r.clock=null],
    [/repeated tile/,r=>r.tiles.push([1,0])],
    [/player tile/,r=>r.tiles.shift()],
    [/tile address/,r=>r.tiles.push([99,0])],
    [/wall/,r=>r.moving[0].b[0]=90000],
    [/actor state/,r=>r.actors[0].p[0]=90000],
    [/actorCount/,r=>r.actorCount=600],
    [/probe/,r=>r.probes[0].floor='0']
  ]){
    const row=JSON.parse(json)
    change(row)
    assert.throws(()=>replayScene(JSON.stringify(row),()=>assert.fail('No generation')),field)
  }
  assert.throws(()=>replayScene(json,()=>source('different')),/Seed or generator mismatch/)
})

test('a changed floor produces a precise discrepancy and the snapshot stays frozen',()=>{
  const {json}=snapshot()
  const {mismatches,report}=replayScene(json,source,()=>({generate:(i,j)=>{
    const d=flat(i,j)
    if(i===1)d.heights.fill(2)
    return d
  }}))
  assert.equal(mismatches.length,3)
  assert(mismatches.every(r=>r.changed.includes('floor')&&r.actual.floor===2&&r.expected.floor===0))
  assert.deepEqual(report,readScene(json))
})

test('large crowds preserve the nearest actors and report how many are omitted',()=>{
  const {g,view}=snapshot()
  const z=g.enemies[0]
  g.enemies=[]
  for(let i=actorLimit+9;i>=0;i--)g.enemies.push({...z,id:'z'+i,p:[g.p[0]+i/3,g.p[1]]})
  g.enemies.push({...z,id:'outside',p:[999,999]})
  const data=readScene(captureScene(g,view))
  assert.equal(data.actorCount,actorLimit+10)
  assert.equal(data.actors.length,actorLimit)
  assert.equal(data.actors[0].id,'z0')
  assert.equal(data.actors.at(-1).id,'z'+(actorLimit-1))
  g.serverReplica=true
  assert.throws(()=>captureScene(g,view),/solo game/)
})

test('scene preview stays out of normal support, live gameplay and online sessions',()=>{
  const app={game:{ready:true},dragOnly:true,playing:false}
  const opted='?capture=off&inspect=on'
  for(const search of ['','?capture=off','?capture=off&inspect=off'])assert.equal(sceneTools(app,search),'')
  for(const override of [{game:null},{playing:true},{online:{}},{dragOnly:false},{game:{ready:true,serverReplica:true}}])
    assert.equal(sceneTools({...app,...override},opted),'')
  const html=sceneTools(app,opted)
  assert(html.includes('Preview scene')&&html.includes('Save scene'))
  assert.match(html,/id="scenePreview" hidden/)
})

test('the camera clips segments in front of the eye and honours the horizontal origin',()=>{
  const cam=new PerspectiveCamera(90,1,.1,10)
  cam.updateMatrixWorld()
  const project=sceneLens({cam,origin:[128,256]})
  const line=project([128,255],0,[130,255],0)
  assert.deepEqual(line[0],[.5,.5])
  assert(Math.abs(line[1][0]-1)<1e-12)
  assert(!project([128,257],0,[129,258],0))
  assert(!project([128,235],0,[129,240],0))
  assert(project([128,255],0,[128,257],0).flat().every(Number.isFinite))
})

test('offline inspection uses the original geometry, samples and actors with escaped labels',()=>{
  const {json}=snapshot()
  const trap='</script><b>Outside</b>'
  const data=JSON.parse(json)
  data.seed=trap
  const replay=replayScene(JSON.stringify(data),seed=>({...source(seed),query:()=>[
    {id:'spot',kind:'point',p:[[65,3]],tags:{name:trap}},
    {id:'corner',kind:'area',p:[[64,0],[66,1],[65,3]],tags:{building:'house'}}
  ]}),flatLand)
  const layers=sceneLayers(replay)
  assert.equal(layers.tiles.length,2)
  assert.equal(layers.sources[1].edges.length,3)
  assert(layers.walls.some(w=>w.owner==='snapshot'))
  assert.deepEqual(layers.samples[Math.floor(layers.samples.length/2)],[0,0,0,1])
  const html=inspectorPage(layers)
  assert(!html.includes(trap))
  assert(!/<script[^>]* src=|<link\b|\bfetch\(/i.test(html))
  const payload=JSON.parse(html.match(/<script id="layers" type="application\/json">(.*?)<\/script>/s)[1])
  assert.deepEqual(payload.report,data)
  for(const label of ['Source outlines','Tile edges','Height','Water','Colliders','Camera cone','Infected','Probes'])
    assert(html.includes(label))
})
