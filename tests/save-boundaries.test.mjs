import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,advance} from './fixture.mjs'
import {MAX_CAMPAIGN_BYTES,MAX_SAVE_BYTES,readWorldSave} from '../Elsewhere/src/saves.js'
import {Records,backupBytes,backupNotice,exportRun} from '../src/saves.js'
import {backupBody,readBackup,readCheckpoint,validateLocalRun} from '../src/run-session.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {add,dist} from '../src/geo.js'
import {speak} from '../src/company.js'
import {planVault} from '../src/traversal.js'
import {takeNearby} from '../src/vicinity.js'

function street(){
  const tile=flat()
  tile.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
    {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
  tile.vehicles.push({id:'wagon',p:[1.95,-5],yaw:Math.PI,model:1,y:0})
  return tile
}
function recruit(){
  const g=world({mode:'explore'},street())
  g.readyAtSpawn()
  advance(g,1.7,{w:true});advance(g,.28)
  assert.ok(speak(g,'join'))
  return g
}

// Exercise a real page-hide write with no database, then the native
// workerless export, for two consecutive reopens on each side.
async function reopenTwice(source,tile,inspect){
  const memory=new Map()
  const local={get length(){return memory.size},key:i=>[...memory.keys()][i],
    getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}
  const records=new Records({list:async()=>[],put:async()=>{throw Error('Unavailable')}},local)
  const games=[]
  for(const portable of [false,true]){
    let g=source
    for(let pass=1;pass<=2;pass++){
      const state=validateSurvivor(structuredClone(g.snapshot()))
      let saved
      if(portable){
        const file=await backupBody({game:g},null,()=>true)
        saved=(await readBackup(new Blob([file]),()=>true)).saved
      }else{
        const result=await records.put(state)
        assert.ok(result.checkpoint&&!result.catalogue)
        saved=(await readCheckpoint(records,(await records.list())[0])).saved
      }
      assert.equal(JSON.stringify(saved),JSON.stringify(state))
      g=world({mode:saved.mode,nonce:saved.nonce,saved},tile())
      g.readyAtSpawn(true)
      inspect(g)
    }
    games.push(g)
  }
  return games
}

test('approach, passenger door, driving and exit keep a single crew member and both stores through two reopens',async()=>{
  const g=recruit(),a=g.partner
  const car=g.vehicles.wagon,boot='boot/'+car.id
  g.cache[boot]={water:2,beans:1}
  const luggage=structuredClone(g.cache[boot]),pack=structuredClone(g.cache[a.id])
  const capture=()=>reopenTwice(g,street,resumed=>{
    assert.equal(resumed.partner.id,a.id)
    assert.equal(resumed.driving,g.driving)
    assert.equal(resumed.partner.ride,a.ride)
    assert.deepEqual(resumed.partner.approach,a.approach)
    assert.equal(resumed.partner.board?.exit,a.board?.exit)
    assert.equal(resumed.partner.board?.elapsed,a.board?.elapsed)
    assert.deepEqual(resumed.cache[boot],luggage)
    assert.deepEqual(resumed.cache[a.id],pack)
  })
  await capture()
  g.drive(car)
  advance(g,.12)
  assert.ok(a.approach?.length)
  const onApproach=await capture()
  for(let n=0;n<360&&!(a.board?.door>.3);n++)advance(g,1/60)
  assert.ok(a.board?.door>.3&&!a.board.exit)
  const inDoor=await capture()
  for(const resumed of [...onApproach,...inDoor]){
    advance(resumed,6)
    assert.equal(resumed.partner.ride,resumed.driving)
    assert.deepEqual(resumed.partner.p,resumed.vehicles.wagon.p)
    assert.ok(!resumed.partner.approach&&!resumed.partner.board)
  }
  advance(g,4);advance(g,.5,{w:true})
  assert.ok(g.speed>0)
  await capture()
  advance(g,2,{jump:true})
  g.drive(car)
  advance(g,.81)
  assert.ok(a.board?.exit)
  for(const resumed of await capture()){
    advance(resumed,2.2)
    assert.ok(!resumed.driving&&!resumed.partner.ride&&!resumed.partner.board)
    assert.ok(dist(resumed.p,resumed.partner.p)>1)
    assert.ok(!resumed.space.solid(resumed.partner.p,resumed.partner.y))
  }
  advance(g,2.2)
  await capture()
})

test('the crew completes a saved rail crossing once and unsafe motion cannot enter play',async()=>{
  const rails=()=>flat(0,0,[{y:0,h:1.08,a:[-1.5,-.59],b:[1.5,-.59],r:.055}])
  const g=world({mode:'explore'},rails())
  g.readyAtSpawn()
  const a=g.partner=structuredClone(recruit().partner)
  a.p=[0,0];a.y=0;a.velocity=[0,0]
  g.p=[0,-4]
  a.vault=planVault(g.space,a.p,0,[0,-1])
  assert.ok(a.vault)
  advance(g,.3)
  assert.ok(a.vault.progress>0&&a.vault.progress<1)
  const saved=structuredClone(g.snapshot())
  for(const resumed of await reopenTwice(g,rails,copy=>{
    assert.deepEqual(copy.partner.vault,a.vault)
    assert.deepEqual(copy.partner.p,a.p)
  })){
    advance(resumed,1.5)
    assert.ok(!resumed.partner.vault)
    assert.ok(resumed.partner.p[1]<-1)
    assert.ok(!resumed.space.solid(resumed.partner.p,resumed.partner.y))
  }
  for(const patch of [{vault:{...a.vault,duration:0}},{descent:{}},{trail:[{p:[0,0],y:0,over:[1]}]},
    {board:{id:'ghost'}},{approach:[]},{approach:[[0,'1']]},{speed:'fast'},{follow:'yes'}]){
    const malformed={...saved,partner:{...saved.partner,...patch}}
    const before=structuredClone(malformed)
    assert.throws(()=>validateSurvivor(malformed),/companion/)
    assert.deepEqual(malformed,before)
  }
})

test('a legacy structured-clone companion can be exported without rewriting the original',async()=>{
  const g=recruit()
  advance(g,.3)
  const old=structuredClone(g.snapshot())
  old.partner.foe=old.partner.approach=undefined
  const original=structuredClone(old)
  const saved=validateLocalRun(old,g.seed)
  const {progress}=await readWorldSave(await backupBody({saved},null,()=>true))
  assert.deepEqual(old,original)
  assert.equal(progress.partner.id,old.partner.id)
  assert.deepEqual(progress.cache[old.partner.id],old.cache[old.partner.id])
  const resumed=world({saved:progress},street())
  resumed.readyAtSpawn(true)
  advance(resumed,.3)
  assert.equal(resumed.partner.foe,null)
  assert.ok(resumed.partner.follow)
})

test('a timed relay keeps its second wave, equipment and reward exactly once',async()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  const m=g.mission
  g.p=add(m.cachePos,[1,0],1.5)
  for(const id of ['cell','fuse'])assert.equal(takeNearby(g,m.cache,id),1)
  g.p=add(m.tower,[-1,0],1.8)
  const capture=()=>reopenTwice(g,flat,copy=>{
    assert.deepEqual(copy.mission,m)
    assert.deepEqual(copy.bag,g.bag)
    assert.deepEqual(copy.cache,g.cache)
    assert.equal(copy.enemies.length,g.enemies.length)
  })
  assert.equal(m.phase,1)
  await capture()
  g.activateRelay()
  assert.equal(m.phase,2)
  m.timer=30.04
  const count=g.enemies.length
  for(const resumed of await capture()){
    advance(resumed,.12)
    assert.ok(resumed.mission.half&&resumed.enemies.length>count)
  }
  advance(g,.12)
  const attackers=g.enemies.length
  for(const resumed of await capture()){
    advance(resumed,.12)
    assert.equal(resumed.enemies.length,attackers)
  }
  m.timer=.04
  advance(g,.12)
  assert.equal(m.phase,3)
  await capture()
  g.activateRelay()
  for(const resumed of await capture()){
    resumed.activateRelay()
    assert.equal(resumed.mission.phase,4)
    assert.equal(resumed.drops.filter(d=>resumed.cache[d.id]?.serum).length,1)
    assert.ok(!resumed.bag.fuse&&!resumed.bag.cell)
  }
})

test('native limits include the Unicode seed, full envelope and camera on both sides of compression',async()=>{
  const g=world({mode:'explore',nonce:61})
  g.readyAtSpawn()
  const state=structuredClone(g.snapshot())
  state.seed='港 du lac'
  state.p=[-150.650001,2000.123]
  const note={day:1,time:'08:00',text:'É'}
  state.records.push(note)
  const initial=Buffer.byteLength(await exportRun(state))
  assert.equal(backupBytes(state),initial)
  for(const target of [MAX_SAVE_BYTES-1,MAX_SAVE_BYTES,MAX_SAVE_BYTES+1]){
    note.text='É'+'x'.repeat(target-initial)
    assert.equal(backupBytes(state),target)
    assert.match(backupNotice(state),/Export a backup now/)
    const file=await backupBody({saved:state},null,()=>true)
    if(target>MAX_SAVE_BYTES){
      assert.equal(JSON.parse(file).bytes,target)
      assert.equal(JSON.parse(file).format,'elsewhere.world/gzip-1')
    }else assert.equal(Buffer.byteLength(file),target)
  }
  note.text='É'+'x'.repeat(MAX_CAMPAIGN_BYTES-initial)
  assert.match(backupNotice(state),/Near the 32 MiB limit/)
  assert.equal(JSON.parse(await exportRun(state)).bytes,MAX_CAMPAIGN_BYTES)
  note.text+='x'
  assert.match(backupNotice(state),/Over the 32 MiB/)
  await assert.rejects(exportRun(state),{code:'SAVE_TOO_LARGE'})
})

test('a structured clone with absent optional fields recovers defaults and preserves every present value',async()=>{
  const g=world({mode:'survival',testKit:false,nonce:419})
  g.readyAtSpawn()
  const old=structuredClone(g.snapshot())
  // IndexedDB retains absent assignments that the synchronous JSON copy
  // omits. Applying them over the new simulation's defaults strands it.
  for(const field of ['skills','wellbeing','stamina','food','water','wet','caravans','wreckage'])old[field]=undefined
  old.records[0].location=undefined
  old.stats.cycled=undefined
  const before=structuredClone(old)
  const saved=validateLocalRun(old,g.seed)
  assert.ok(!Object.hasOwn(saved,'skills')&&!Object.hasOwn(saved.stats,'cycled'))
  assert.ok(!Object.hasOwn(saved.records[0],'location'))
  assert.deepEqual(old,before)
  assert.equal(saved.cache,old.cache)
  const file=await backupBody({saved},null,()=>true)
  const check=(await readBackup(new Blob([file]),()=>true)).saved
  assert.deepEqual(check,JSON.parse(JSON.stringify(old)))
  const fresh=world({mode:'survival',testKit:false,nonce:419,saved:check})
  fresh.readyAtSpawn(true)
  advance(fresh,.3,{w:true})
  assert.ok(fresh.ready&&Number.isFinite(fresh.stamina)&&fresh.wellbeing&&fresh.skills)
  validateSurvivor(structuredClone(fresh.snapshot()))
  for(const edit of [s=>{s.bag.water=undefined},s=>{s.stats.kills=undefined},
    s=>{s.records[0]=undefined},s=>{s.cache.locker={beans:undefined}},s=>{s.extra=[];s.extra[1]=1}]){
    const malformed=structuredClone(old)
    edit(malformed)
    assert.throws(()=>validateLocalRun(malformed,g.seed),/Invalid survivor data/)
  }
})

test('an optional passenger door field cannot block a live backup or change the ongoing animation',async()=>{
  const g=recruit()
  g.drive(g.vehicles.wagon)
  for(let n=0;n<360&&!(g.partner.board?.door>.3);n++)advance(g,1/60)
  const actor=g.partner,door=actor.board
  assert.ok(door?.door>.3)
  door.limit=undefined
  const before=structuredClone(actor)
  const sent=[]
  const app={game:g,world:{seed:g.seed,ask:async(k,{progress})=>{
    sent.push(k)
    assert.ok(!Object.hasOwn(progress.partner.board,'limit'))
    return exportRun(progress)
  }}}
  const data=await backupBody(app,null,()=>true)
  assert.deepEqual(sent,['save'])
  assert.equal(actor.board,door)
  assert.deepEqual(actor,before)
  const {progress}=await readWorldSave(data)
  const resumed=world({mode:g.mode,saved:progress},street())
  resumed.readyAtSpawn(true)
  advance(resumed,4)
  assert.equal(resumed.partner.ride,resumed.driving)
  assert.ok(!resumed.partner.board)
  assert.deepEqual(resumed.cache[actor.id],g.cache[actor.id])
})
