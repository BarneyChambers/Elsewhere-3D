import test from 'node:test'
import assert from 'node:assert/strict'
import {GENERATOR_ID,VERSION,World,saveWorld,readWorldSave,restoreWorld} from '../Elsewhere/src/index.js'
import {seedToken,fromSeedToken} from '../Elsewhere/src/world-depth/seed.js'
import {shareViewLink,readViewSeed,viewWorldKey,viewParams,viewSeed} from '../Elsewhere/app/view-link.js'
import {readLocation,readSiege} from '../src/location.js'
import {validWorldRequest,validWorldResult,validWorldReply} from '../src/worker-contract.js'
import {chooseSpawn} from '../src/spawn.js'
import {Game} from '../src/game.js'
import {backupBody,importOptions} from '../src/run-session.js'
// Public UTF-16 controls use numeric code units, including isolated units and
// the six printable characters that represent a backslash, u and four digits.
const chars = (...units) => String.fromCharCode(...units)
const units = value => Array.from({length:value.length}, (_,i) => value.charCodeAt(i))
const cp15 = chars(112,97,105,114,45,55296,45,65)
const printed = chars(112,97,105,114,45,92,117,100,56,48,48,45,65)
const controls = {
  CP01:'Estuary', CP02:'Halcyon', CP03:'Ember-Field', CP04:'0',
  CP05:chars(95,95,112,114,111,116,111,95,95), CP06:'constructor',
  CP07:'Tide/"north"|3'+chars(92)+'%?&[]',
  CP08:'Port-'+chars(233), CP09:'Port-e'+chars(769),
  CP10:chars(28023,28286,32,55356,57098,32,1606,1607,1585),
  CP11:'map'+chars(9)+'road', CP12:'inside'+chars(0)+'value',
  CP13:chars(65).repeat(80), CP14:chars(55357,56969).repeat(40), CP15:cp15, CP16:'-1.00e+8',
  high:chars(55296), low:chars(57343), printed, literal:'u1-0061',
  ordinaryA:'Juniper Crest', ordinaryB:'Brass Quay'
}
const key = seed => JSON.stringify([GENERATOR_ID,seed,'world',1])
const camera = {x:-0,y:3e-12,z:16.25}

test('every public and ordinary seed keeps the same coordinate and tuple through the game',async()=>{
  const keys = new Set()
  for(const seed of Object.values(controls)){
    const expected = units(seed)
    const planKey = key(seed)
    assert.equal(viewWorldKey(seed),planKey)
    assert.deepEqual(units(viewSeed(seed)),expected)
    const world = new World(seed,{cacheScale:.04})
    const chunk = world.chunk(-1,0,16)
    const [namespace,generator,token,zoom,i,j,stage] = chunk.id.split('/')
    assert.deepEqual([namespace,generator,zoom,i,j,stage],['ew1',GENERATOR_ID,'16','-1','0','current'])
    assert.equal(token,seedToken(seed))
    assert.deepEqual(units(fromSeedToken(token)),expected)
    const [west,north,east,south] = chunk.bounds
    const point = chunk.features.flatMap(f=>f.p||[]).find(p=>Array.isArray(p)&&
      p.length>=2&&p[0]>=west&&p[0]<east&&p[1]>=north&&p[1]<south).slice(0,2)
    const params = viewParams({seed,x:point[0],y:point[1],z:16})
    assert.equal(params.get('ewWorld'),planKey)
    assert.equal(params.get('ew1'),token)
    assert.deepEqual(units(readViewSeed(params,planKey)),expected)
    const link = shareViewLink('https://example.invalid/map/?private=yes#old',
      {seed,x:point[0],y:point[1],z:16})
    assert.doesNotMatch(link,/private|old/)
    const selected = readLocation(link)
    assert.deepEqual(selected,{seed,point})
    const task = JSON.parse(JSON.stringify({...selected,op:'start',id:1,nonce:0,planKey}))
    assert.ok(validWorldRequest(task))
    const data = {...chooseSpawn(world,task.nonce,task.point),seed:world.seed,
      generator:world.generatorId,planKey:viewWorldKey(world.seed,world.generatorId)}
    assert.ok(validWorldReply({id:task.id,generator:GENERATOR_ID,data,planKey}))
    assert.ok(validWorldResult(task,data))
    assert.deepEqual(units(data.seed),expected)
    assert.ok(!validWorldRequest({...task,planKey:planKey+'x'}))
    assert.ok(!validWorldResult(task,{...data,planKey:planKey+'x'}))
    const game = new Game(data,{mode:'explore',nonce:task.nonce})
    const state = game.snapshot()
    const backup = await backupBody({},state,()=>true)
    const stored = await readWorldSave(backup)
    const reopened = await restoreWorld(backup,{cacheScale:.04})
    const options = importOptions(stored)
    assert.equal(options.problem,undefined)
    assert.deepEqual(units(options.saved.seed),expected)
    assert.deepEqual(units(reopened.world.seed),expected)
    assert.equal(viewWorldKey(reopened.world.seed,reopened.world.generatorId),planKey)
    assert.deepEqual(readLocation(shareViewLink('',{seed:reopened.world.seed,...reopened.camera})),selected)
    const resumed = new Game(data,{mode:options.saved.mode,nonce:options.saved.nonce,saved:options.saved})
    assert.deepEqual(units(resumed.snapshot().seed),expected)
    assert.deepEqual(resumed.p,point)
    keys.add(planKey)
  }
  assert.equal(keys.size,Object.keys(controls).length)
})

test('new and legacy links never repair an invalid seed or reinterpret a printable token',()=>{
  const params = viewParams({...camera,seed:cp15})
  const original = params.toString()
  const valid = readLocation('#'+original)
  assert.deepEqual(units(valid.seed),[112,97,105,114,45,55296,45,65])
  assert.equal(readLocation('#seed=u1-0061').seed,controls.literal)
  assert.equal(readLocation('#seed=pair-%5Cud800-A').seed,printed)
  assert.equal(readLocation('#seed=%EF%BF%BD').seed,chars(65533))
  assert.equal(readSiege('?siege=pair-%5Cud800-A'),printed)
  assert.equal(readSiege('?siege=%ED%A0%80'),null)
  assert.equal(readSiege('?siege=0&siege=00'),null)
  assert.equal(readViewSeed(params,key(cp15)),cp15)
  assert.throws(()=>readViewSeed(params,key(printed)),TypeError)
  for(const token of ['','u1-','u1-D800','u1-000','u1-000a','u1-0020','u1-0061','u1-d800','u1-'+'0061'.repeat(81)]){
    const changed = viewParams({...camera,seed:cp15})
    changed.set('ew1',token)
    assert.throws(()=>readViewSeed(changed,key(cp15)),TypeError)
    assert.equal(readLocation('#'+changed),null)
  }
  for(const name of ['seed','ew1','ewWorld']){
    const changed = viewParams({...camera,seed:cp15})
    changed.append(name,changed.get(name))
    assert.throws(()=>readViewSeed(changed,key(cp15)),TypeError)
    assert.equal(readLocation('#'+changed),null)
    changed.delete(name)
    assert.equal(readLocation('#'+changed),null)
  }
  const wrong = viewParams({...camera,seed:cp15})
  wrong.set('ewWorld',key(printed))
  assert.equal(readLocation('#'+wrong),null)
  wrong.set('ewWorld','different-build')
  assert.equal(readLocation('#'+wrong),null)
  assert.throws(()=>readViewSeed(params,key('other')),TypeError)
  assert.equal(validWorldResult({op:'start',seed:cp15},
    {seed:printed,p:[camera.x,camera.y],centre:[camera.x,camera.y],town:'fixture',yaw:0}),false)
  for(const name of ['ew2','EW1','ewworld']){
    assert.equal(readLocation('#seed=u1-0061&'+name+'=unknown'),null)
  }
  for(const [seed,other] of [['0','00'],['00','0'],[printed,cp15],[cp15,printed]]){
    const expected=key(seed)
    const request={op:'departures',seed,planKey:expected}
    const valid={id:'station',p:[0,0],boarding:{schema:1,planKey:expected}}
    assert.ok(validWorldResult(request,{trips:[valid]}))
    const invalid={...valid,boarding:{...valid.boarding,planKey:key(other)}}
    assert.ok(!validWorldResult(request,{trips:[invalid]}))
  }
  for(const raw of ['seed=%ED%A0%80','?seed=%FF','seed=%FF','seed=%','seed='+chars(55296),
    'seed=alpha&Seed=beta','seed=alpha&ew2=future','seed=abc%20','seed=x&%73eed=x']){
    assert.throws(()=>readViewSeed(raw),TypeError)
    assert.equal(readLocation('#'+raw),null)
  }
  assert.equal(params.toString(),original)
  assert.deepEqual(readLocation('#'+original),valid)
})

test('older saves, unkeyed starts and exact coordinates remain readable in either order',async()=>{
  const legacy=[controls.CP01,controls.CP02,controls.CP03,cp15,printed,
    chars(97,56320,98),chars(55356,57138),'e'+chars(769),chars(233),chars(0),
    '0','00','u1-0061','a/b%# + '+chars(38632),'x'.repeat(80),'x'.repeat(79)+chars(55296),
    chars(55356,57138).repeat(40)]
  const keys=new Set()
  for(const seed of [...legacy,...legacy.slice().reverse()]){
    const point=[camera.x,camera.y]
    const id=key(seed)
    const link=shareViewLink('https://example.invalid/map/?private=yes#old',{...camera,seed})
    assert.doesNotMatch(link,/private|old/)
    const selected=readLocation(link)
    assert.deepEqual(selected,{seed,point})
    const params=viewParams({...camera,seed})
    assert.equal(params.get('ew1'),seedToken(seed))
    assert.equal(params.get('ewWorld'),id)
    assert.deepEqual(units(readViewSeed(params,id)),units(seed))
    assert.deepEqual(units(fromSeedToken(params.get('ew1'))),units(seed))
    const task={op:'start',id:1,nonce:0,seed:selected.seed,point}
    assert.ok(validWorldRequest(task))
    const data={seed:task.seed,p:point,centre:[0,0],yaw:0,town:'fixture',generator:GENERATOR_ID}
    const message={id:task.id,data,generator:GENERATOR_ID}
    assert.ok(validWorldReply(message))
    assert.ok(validWorldResult(task,message.data))
    assert.equal(viewWorldKey(message.data.seed,message.data.generator),id)
    const text=await saveWorld({seed,version:VERSION,generatorId:GENERATOR_ID},{camera,progress:{key:id}})
    const reopened=await readWorldSave(text)
    assert.equal(reopened.progress.key,id)
    assert.deepEqual(units(reopened.seed),units(seed))
    assert.equal(readViewSeed(viewParams({...reopened.camera,seed:reopened.seed}),id),seed)
    keys.add(id)
  }
  assert.equal(keys.size,legacy.length)
  const text=await saveWorld({seed:cp15,version:VERSION,generatorId:GENERATOR_ID},{camera})
  const {world}=await restoreWorld(text)
  assert.deepEqual(units(world.seed),[112,97,105,114,45,55296,45,65])
  const link=shareViewLink('',{seed:world.seed,x:-256,y:512,z:16})
  assert.deepEqual(readLocation(link),{seed:cp15,point:[-256,512]})
  assert.equal((await readWorldSave(text)).seed,cp15)
})

test('unusual and reopened selections keep the correct tile, progress and optional fields',async()=>{
  const seeds=['0','00','Estuary','North Fen','River Glass',cp15,printed,
    'pair-'+chars(56320)+'-A','pair-'+chars(55356,57098)+'-A','e'+chars(769),chars(233),
    'a'+chars(0)+'b','u1-0061','p'.repeat(79)+chars(55296),
    'q'.repeat(78)+chars(55356,57098),'r'.repeat(79)+chars(56320),'s'.repeat(80),'a+b & c=#%']
  const lens={x:12.125,y:-165,z:17}
  const tracked=new Map()
  for(const seed of [...seeds,'River Glass','North Fen']){
    const progress={worldKey:key(seed),receipts:[{id:'prior',revision:1}]}
    const selection=JSON.stringify({seed,worldKey:progress.worldKey})
    const original=JSON.parse(selection)
    const source=new World(original.seed,{cacheScale:.04})
    const tile=source.chunk(17,17,17).id
    assert.ok(tile.startsWith('ew1/'))
    assert.equal(tile.split('/')[2],seedToken(seed))
    const link=shareViewLink('',{seed,...lens},true,{tour:'walk',feature:'quay',gate:'east'})
    assert.match(link,/&traffic=1&tour=walk&feature=quay&gate=east$/)
    assert.equal(readViewSeed(link.slice(1),progress.worldKey),seed)
    assert.deepEqual(readLocation(link),{seed,point:[lens.x,lens.y]})
    const file=await saveWorld(source,{camera:lens,progress})
    const data=await readWorldSave(file)
    assert.deepEqual(data.progress,progress)
    assert.equal(data.seed,seed)
    const restored=await restoreWorld(file,{cacheScale:.04})
    assert.equal(restored.world.chunk(17,17,17).id,tile)
    assert.equal(viewWorldKey(restored.world.seed),original.worldKey)
    assert.deepEqual(restored.progress,progress)
    const moved={...restored.camera,x:restored.camera.x+1}
    const next=await readWorldSave(await saveWorld(restored.world,{camera:moved,progress:restored.progress}))
    assert.deepEqual(next.camera,moved)
    assert.deepEqual(next.progress,progress)
    assert.deepEqual(units(next.seed),units(seed))
    assert.equal(JSON.stringify(original),selection)
    if(tracked.has(seed))assert.equal(tracked.get(seed),tile)
    tracked.set(seed,tile)
  }
  assert.equal(new Set(tracked.values()).size,seeds.length)
  const view={seed:cp15,...lens}
  assert.equal(shareViewLink('/viewer/map?unrelated=1#old',view),shareViewLink('',view))
  assert.equal(shareViewLink('viewer/map?extra=1#old',view),shareViewLink('',view))
  assert.equal(readViewSeed('seed=a%2Bb+%26+c'),'a+b & c')
})

test('malformed code units and substituted world keys cannot overwrite the original selection',()=>{
  const original=viewParams({seed:'North Fen',...camera})
  const initial=original.toString()
  for(const token of ['','u1-','u1-061','u1-006A','u1-gggg','u1-000a','u1-0020','u1-0061000d0062',
    'u1-'+'0061'.repeat(81),'0061','u1-0061'+chars(10)]){
    const bad=viewParams({seed:'North Fen',...camera})
    bad.set('ew1',token)
    const snapshot=bad.toString()
    assert.throws(()=>readViewSeed(bad),TypeError)
    assert.throws(()=>readViewSeed(snapshot),TypeError)
    assert.equal(readLocation('#'+snapshot),null)
    assert.equal(bad.toString(),snapshot)
  }
  assert.throws(()=>readViewSeed('ew1=%ZZ&seed=other'),TypeError)
  for(const seed of ['',' a','a ','a'+chars(10)+'b','a'+chars(13)+'b','x'.repeat(81),0,null]){
    assert.equal(viewSeed(seed),'')
    assert.throws(()=>viewParams({seed,...camera}),TypeError)
  }
  const first=key('0')
  for(const [seed,identity] of [['00',key('00')],['00',first],['0',key('00')],
    ['0',JSON.stringify([GENERATOR_ID,'0','world',2])]]){
    const message=viewParams({seed,...camera})
    message.set('ewWorld',identity)
    const snapshot=message.toString()
    assert.throws(()=>readViewSeed(message,first),TypeError)
    assert.throws(()=>readViewSeed(snapshot,first),TypeError)
    assert.equal(message.toString(),snapshot)
  }
  const altered=viewParams({seed:'0',...camera})
  altered.set('seed','00')
  assert.throws(()=>readViewSeed(altered,first),TypeError)
  assert.throws(()=>viewWorldKey('0',GENERATOR_ID+'-other'),TypeError)
  assert.equal(original.toString(),initial)
  assert.equal(readViewSeed(initial),'North Fen')
})

test('a late export is discarded before publication and the original survivor is recoverable',async()=>{
  const pending=[]
  for(const seed of ['0','00',cp15,printed]){
    const world=new World(seed,{cacheScale:.04})
    const spawn={...chooseSpawn(world,0,[12.125,-165]),seed,generator:world.generatorId,planKey:key(seed)}
    const game=new Game(spawn,{mode:'explore',nonce:0})
    const state=game.snapshot()
    const initial=await backupBody({},state,()=>true)
    const selected=structuredClone(state)
    selected.p[0]+=0.125
    let ownership=0
    const interrupted=await backupBody({},selected,()=>++ownership===1)
    assert.equal(ownership,2)
    assert.equal(interrupted,undefined)
    const before=await restoreWorld(initial,{cacheScale:.04})
    assert.equal(before.world.seed,seed)
    assert.deepEqual(before.progress.p,state.p)
    assert.notDeepEqual(before.progress.p,selected.p)
    pending.push({state,selected,initial})
  }
  for(const {state,selected,initial} of pending.reverse()){
    const original=await readWorldSave(initial)
    assert.deepEqual(importOptions(original).saved.p,state.p)
    const replay=await backupBody({},selected,()=>true)
    assert.equal(await backupBody({},selected,()=>true),replay)
    const restored=await restoreWorld(replay,{cacheScale:.04})
    assert.deepEqual(restored.progress.p,selected.p)
    assert.equal(viewWorldKey(restored.world.seed),key(selected.seed))
    assert.deepEqual((await readWorldSave(initial)).progress.p,state.p)
  }
})
