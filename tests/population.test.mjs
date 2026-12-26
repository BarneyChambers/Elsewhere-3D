import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,advance} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {head} from '../src/injury.js'
import {crowdRange,crowdPresence,lensCoverage,lastVisible,spawnExposed} from '../src/population.js'
import {dist,tileAt} from '../src/geo.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Game} from '../src/game.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'

function drive(){
  const g=world()
  for(let j=-2;j<3;j++)for(let i=-2;i<3;i++)if(i||j)g.integrate(flat(i,j))
  g.driving='car';g.velocity=[0,-42];g.speed=42
  g.vehicles.car={id:'car',p:g.p,y:0,yaw:0,u:[0,-1],model:0,v:42,hp:100,fuel:50}
  g.aim={p:[0,5],axis:[0,0,-1],y:2.5,fov:78,aspect:2.7}
  return g
}

test('a watched road stays empty when a whole group streams in late, then repopulates off screen',()=>{
  const g=drive(),t=g.space.get([0,-80])
  const spots=Array.from({length:20},(_,i)=>({p:[(i%5-2)*1.9,-81+Math.floor(i/5)*1.85],id:'spot'+i,angle:0}))
  t.cluster={id:'lane',name:'Bus stop',spots}
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,0)
  assert.equal(t.spawned.size,0)
  g.aim.axis=[0,0,1]
  g.time+=2
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,0,'the car is still moving towards the site')
  g.velocity=[0,0];g.speed=0
  g.time+=2
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,20)
  assert.equal(g.horde.reports()[0].size,20)
  g.aim.axis=[0,0,-1]
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,20)
})

test('driving preloads a group past draw distance and reveals it gradually at all three qualities',()=>{
  const g=drive(),tile=g.space.get([0,-185])
  tile.spawns=[{id:'far',p:[0,-185]}]
  g.horde.update(1/60)
  assert.equal(g.enemies.length,0)
  g.p=[0,-12];g.aim.p=[0,-7];g.vehicles.car.p=g.p
  g.horde.update(1/60)
  const z=g.enemies.find(z=>z.id==='far')
  assert(z&&dist(z.p,g.p)>lastVisible)
  const ranges=new Set()
  for(let q=0;q<crowdRange.length;q++){
    let previous=0
    for(let d=174;d>=30;d--){
      const amount=crowdPresence(d,q,.5)
      assert(amount>=previous&&amount-previous<.05)
      previous=amount
    }
    assert.equal(previous,1)
    assert.equal(crowdPresence(lastVisible,q,0),0)
    assert(crowdPresence(crowdRange[q]-20,q,.9)<crowdPresence(crowdRange[q]-20,q,.1))
    ranges.add(crowdRange[q])
  }
  assert.equal(ranges.size,3)
})

test('driver camera, ultrawide edges, look-back, wave spawns and returning pursuers respect the view',()=>{
  const g=drive()
  assert(spawnExposed(g,[92,-42]))
  assert(spawnExposed(g,[0,-109]))
  assert(!spawnExposed(g,[0,84]))
  g.aim.axis=[0,0,1]
  assert(spawnExposed(g,[0,84]))
  assert(spawnExposed(g,[0,-72]))
  assert(!spawnExposed(g,[0,-140]))
  g.velocity=[0,0];g.speed=0
  g.horde.wave(20)
  assert.equal(g.enemies.length,20)
  for(const z of g.enemies)assert(!spawnExposed(g,z.p))
  const z=infected('return',[0,-185],g.seedInt,true)
  assert(g.horde.returnPursuer(z))
  assert(!spawnExposed(g,z.p))
  assert(z.p[1]<0)
})

test('a pursuer running through the shoulder camera fades as one body',()=>{
  const at=(x,z,y=1.3)=>lensCoverage(x,z,y,1,0,-1,3.38)
  assert.equal(at(0,0),0)
  assert.equal(at(.2,-.72),0)
  assert.equal(at(.1,-2.82),1,'keeps the immediate threat visible')
  assert.equal(at(0,0,3.8),1,'body on a lower floor')
  assert.equal(at(1.73,-.86),1,'a crowd beside the view')
  assert.equal(lensCoverage(0,-1.52,1.45,1,0,-1,.89),1,'in front in tight spaces')
  let last=0
  for(let i=0;i<151;i++){
    const value=at(0,-.67-.017*i)
    assert(value>=last&&value-last<.066)
    last=value
  }
  assert.equal(last,1)
})

const witness='district/witness'
const lootCount=g=>g.drops.filter(d=>d.id==='drop/'+witness).length
function district(){
  const tile=flat()
  tile.spawns=[{id:witness,p:[23,0]}]
  return tile
}

test('a wounded survivor of an encounter keeps the injury through escape, travel, sleep and reload',()=>{
  const settings={mode:'survival',nonce:9}
  const g=world(settings,district())
  g.readyAtSpawn()
  assert.equal(g.enemies.length,1)
  const [z]=g.enemies
  const original=z.hp,outfit=z.outfit,attire=z.attire
  z.missing=2
  g.horde.hurt(z,31)
  const hp=z.hp
  assert(hp>0&&hp<original)
  g.integrate(flat(-1,0))
  g.integrate(flat(-2,0))
  g.p=[-200,0]
  g.horde.prune()
  g.unload(tileAt([0,0]))
  assert(!g.space.get([0,0]))
  assert.equal(g.enemies.length,0)
  g.aim={p:[0,0],axis:[1,0,0],y:1.4,fov:66,aspect:16/9}
  g.p=[0,0]
  g.integrate(district())
  g.horde.seedArea()
  assert.equal(g.enemies.length,0,'An old injury cannot force a watched spawn')
  g.aim.axis=[-1,0,0]
  g.time+=2
  g.horde.seedArea()
  function checkWitness(game){
    assert.equal(game.enemies.length,1)
    const [other]=game.enemies
    assert.equal(other.id,witness)
    assert.equal(other.hp,hp)
    assert.equal(other.missing,2)
    assert.equal(other.outfit,outfit)
    assert.deepEqual(other.attire,attire)
    assert.equal(game.stats.kills,0)
    assert.equal(lootCount(game),0)
  }
  checkWitness(g)
  g.relocate({p:[384,0],town:'Away',centre:[384,0]})
  g.integrate(flat(3,0))
  g.readyAtSpawn()
  assert.equal(g.sleep(90),90)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  assert.equal(saved.enemies.length,0)
  const back=world({...settings,saved},flat(3,0))
  back.readyAtSpawn(true)
  back.relocate({p:[0,0],town:'Field',centre:[0,0]})
  back.integrate(district())
  back.readyAtSpawn()
  checkWitness(back)
  const [again]=back.enemies
  back.horde.hurt(again,hp+1)
  back.horde.prune(true)
  assert.equal(lootCount(back),1)
  assert.equal(back.stats.kills,1)
  const finished=validateSurvivor(JSON.parse(JSON.stringify(back.snapshot())))
  assert(!finished.injuredInfected)
  const last=world({...settings,saved:finished},district())
  last.readyAtSpawn(true)
  last.horde.seedArea()
  assert.equal(last.enemies.length,0,'A killed identity cannot earn a second reward')
  assert.equal(lootCount(last),1)
  assert.equal(last.stats.kills,1)
})

test('only living injuries enter the survival checkpoint without a second copy of actor motion',()=>{
  const g=world({mode:'survival',nonce:9},district())
  g.readyAtSpawn()
  const legacy=JSON.parse(JSON.stringify(g.snapshot()))
  assert(!legacy.injuredInfected)
  validateSurvivor(legacy)
  g.horde.hurt(g.enemies[0],11)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const [z]=saved.enemies
  assert.deepEqual(saved.injuredInfected,{[witness]:{hp:z.hp}})
  for(const damage of [{hp:0},{hp:-1},{hp:Infinity},{hp:10,missing:16},{hp:21,attack:1}]){
    const bad={...saved,injuredInfected:{[witness]:damage}}
    assert.throws(()=>validateSurvivor(bad))
  }
  const dead={...saved,killed:{[witness]:saved.clock}}
  assert.throws(()=>validateSurvivor(dead))
})

test('injury history belongs to one seed and does not leak to a new game or another nonce',()=>{
  const make=(seed,nonce)=>{
    const g=new Game({seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},{mode:'survival',nonce})
    g.integrate(district())
    g.readyAtSpawn()
    return g
  }
  const a=make('First',1),z=a.enemies[0]
  a.horde.hurt(z,34)
  const hurt=z.hp
  const saved=validateSurvivor(JSON.parse(JSON.stringify(a.snapshot())))
  assert.equal(saved.injuredInfected[witness].hp,hurt)
  assert.throws(()=>validateSurvivor(saved,'Second'),/world seed/)
  for(const [seed,nonce] of [['Second',1],['First',2],['First',1]]){
    const next=make(seed,nonce),actor=next.enemies[0]
    assert.equal(actor.id,witness)
    assert.equal(actor.hp,infected(witness,actor.p,next.seedInt).hp)
    assert(!next.snapshot().injuredInfected)
  }
})

test('older active injuries are indexed on load and survive a later district unload',()=>{
  const options={mode:'survival',nonce:5}
  const g=world(options,district())
  g.readyAtSpawn()
  const z=g.enemies[0]
  g.horde.hurt(z,23)
  const old=JSON.parse(JSON.stringify(g.snapshot()))
  delete old.injuredInfected
  validateSurvivor(old)
  const loaded=world({...options,saved:old},district())
  loaded.readyAtSpawn(true)
  loaded.relocate({p:[384,0],town:'Away',centre:[384,0]})
  const away=validateSurvivor(JSON.parse(JSON.stringify(loaded.snapshot())))
  assert.equal(away.injuredInfected[witness].hp,z.hp)
})

test('a fresh Horde wave never reuses a killed actor or a Survival injury',()=>{
  const g=world({mode:'horde',nonce:9})
  g.readyAtSpawn()
  const first=new Set(g.enemies.map(z=>z.id))
  assert(first.size)
  g.horde.hurt(g.enemies[0],17)
  assert(!g.snapshot().injuredInfected)
  for(const z of g.enemies)g.horde.hurt(z,110)
  advance(g,.08)
  assert(g.round.cleared)
  g.nextRound()
  assert.equal(g.round.number,2)
  assert(g.enemies.length)
  assert(!g.enemies.some(z=>first.has(z.id)||Object.hasOwn(g.killed,z.id)))
  assert(g.enemies.every(z=>z.hp===infected(z.id,z.p,g.seedInt).hp))
  const fresh=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  assert(!fresh.injuredInfected)
  assert.throws(()=>validateSurvivor({...fresh,injuredInfected:{[witness]:{hp:1}}}),/infected/)
})

test('a dedicated solo copy keeps the last observed wound and never pays a second reward',()=>{
  const settings={mode:'survival',nonce:9}
  const host=world(settings,district()),copy=world(settings,district())
  host.seatId='host'
  host.readyAtSpawn()
  copy.serverReplica=true
  copy.readyAtSpawn()
  const tx={},rx={}
  const send=()=>assert(applyFrame(copy,JSON.parse(JSON.stringify(makeFrame(host,tx))),rx))
  const [z]=host.enemies
  send()
  assert(!copy.snapshot().injuredInfected)
  host.horde.hurt(z,19.333)
  send()
  const seen=validateSurvivor(JSON.parse(JSON.stringify(copy.snapshot())))
  const hp=seen.enemies[0].hp
  assert(Math.abs(hp-z.hp)<.0051)
  assert.equal(seen.injuredInfected[witness].hp,hp)
  host.horde.hurt(z,z.hp-.002)
  send()
  assert(copy.enemies[0].hp>0,'quantisation must not turn a living actor into a kill')
  host.horde.hurt(z,2)
  send()
  const saved=validateSurvivor(JSON.parse(JSON.stringify(copy.snapshot())))
  assert(!saved.injuredInfected)
  assert(Object.hasOwn(saved.killed,witness))
  assert(saved.enemies[0].dropped)
  const solo=world({...settings,saved},district())
  solo.readyAtSpawn(true)
  solo.horde.prune(true)
  assert.equal(lootCount(solo),1)
  assert.equal(solo.enemies.length,0)
})

test('engineer armour survives prediction, authoritative damage and solo save transfer exactly once',()=>{
  const base=()=>{
    const tile=district()
    tile.features.push({kind:'area',id:'post',p:[[18,-5],[28,-5],[28,5],[18,5]],tags:{landuse:'military'}})
    return tile
  }
  const settings={mode:'survival',nonce:9}
  const host=world(settings,base()),copy=world(settings,base())
  host.seatId='host'
  host.readyAtSpawn()
  copy.serverReplica=true
  copy.readyAtSpawn()
  const [z]=host.enemies,hp=z.hp
  z.attire=attireCode(host.seedInt,z.id,{preset:60})
  const tx={},rx={}
  const send=()=>assert(applyFrame(copy,JSON.parse(JSON.stringify(makeFrame(host,tx))),rx))
  send()
  const target=copy.enemies[0]
  assert.equal(target.attire,z.attire)
  const hit=(g,a)=>g.horde.hurt(a,hp,1,null,false,false,{id:'warden',part:head})
  hit(copy,target)
  assert.equal(target.hp,hp)
  assert(!target.predictedReaction.down)
  hit(host,z)
  z.p=[13,0] // Pursuit takes the guard beyond the fence before export.
  send()
  const saved=validateSurvivor(JSON.parse(JSON.stringify(copy.snapshot())))
  assert.deepEqual(saved.enemies[0].home,z.home)
  assert.equal(saved.injuredInfected[z.id].hp,hp*4/5)
  const solo=world({...settings,saved},base())
  solo.readyAtSpawn(true)
  const [restored]=solo.enemies
  assert.equal(restored.attire,z.attire)
  for(let i=0;i<3;i++)hit(solo,restored)
  assert(restored.hp>0)
  hit(solo,restored)
  assert.equal(restored.hp,0)
  assert.equal(restored.missing,head)
  assert.equal(solo.stats.kills,1)
  solo.horde.prune(true)
  assert.equal(lootCount(solo),1)
})
test('a late observer can export public belongings without revealing a distant stash',()=>{
  const settings={mode:'survival',nonce:9}
  const host=world(settings,district()),copy=world(settings,district())
  host.seatId='host'
  host.readyAtSpawn()
  copy.serverReplica=true
  copy.readyAtSpawn()
  const [z]=host.enemies
  host.horde.hurt(z,300)
  host.horde.prune(true)
  const stash={id:'camp/23',p:[21,4],y:0,u:[1,0],w:.77,d:.55,h:.45,type:'stash',storage:true}
  host.structures.push(stash)
  host.cache[stash.id]={water:6}
  const f=JSON.parse(JSON.stringify(makeFrame(host)))
  assert(!f.stock.some(r=>r[0]===stash.id))
  assert(applyFrame(copy,f))
  const seen=validateSurvivor(JSON.parse(JSON.stringify(copy.snapshot())))
  const key='drop/'+witness
  assert.deepEqual(seen.cache[key],host.cache[key])
  assert(Object.hasOwn(seen.killed,witness))
  assert.deepEqual(seen.cache[stash.id],{})
  assert(!Object.hasOwn(copy.cache,stash.id))
  // An older sender can include the marker without sending distant stock.
  const earlier=world(settings,district())
  earlier.serverReplica=true
  earlier.readyAtSpawn()
  delete f.stock
  assert(applyFrame(earlier,f))
  const old=validateSurvivor(JSON.parse(JSON.stringify(earlier.snapshot())))
  assert.deepEqual(old.cache[key],{})
  assert(!Object.hasOwn(earlier.cache,key))
})
