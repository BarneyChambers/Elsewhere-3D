import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {Game} from '../src/game.js'
import {backupNotice,exportRun} from '../src/saves.js'
import {gunIds} from '../src/field-kit.js'
import {opticChoices,weaponFit} from '../src/weapon-design.js'
import {postcards,tripState} from '../src/postcards.js'
import {validateSurvivor,validateSurvivors} from '../src/survivor-save.js'
import {generateDNA,encodeDNA,decodeDNA,fields} from '../src/wardrobe/dna.js'
import {world,advance} from './fixture.mjs'

const trips=Object.fromEntries(postcards.map(({id})=>[id,{
  start:JSON.parse(readFileSync(new URL('../assets/postcards/'+id+'.json',import.meta.url),'utf8'))
}]))
const start=(mode='survival')=>{
  const g=world({mode,nonce:47})
  g.readyAtSpawn()
  advance(g,.3)
  return structuredClone(g.snapshot())
}
async function roundTrip(s){
  const original=structuredClone(s)
  assert.equal(validateSurvivor(s),s)
  assert.deepEqual(s,original)
  const data=await saveWorld(new World(s.seed),{progress:s,camera:{x:s.p[0],y:s.p[1],z:17}})
  const {progress,seed}=await readWorldSave(data)
  assert.equal(validateSurvivor(progress,seed),progress)
  return progress
}
function reject(source,change,reason){
  const clone=structuredClone(source)
  change(clone)
  const before=structuredClone(clone)
  assert.throws(()=>validateSurvivor(clone),reason)
  assert.deepEqual(clone,before)
}

test('optional sight preferences survive native export independently of ownership and reject malformed records',async()=>{
  const legacy=start()
  assert(!legacy.gunOptics)
  const g=world({saved:legacy})
  assert.deepEqual(g.gunOptics,{})
  const selections={}
  for(const id of gunIds){
    const choice=opticChoices(id).find(key=>key!==weaponFit(id).opticKey)
    if(choice)selections[id]=choice
  }
  assert(Object.keys(selections).length>0)
  Object.assign(g.gunOptics,selections)
  const snapshot=g.snapshot()
  g.gunOptics.fw045='invalid'
  const restored=world({saved:await roundTrip(snapshot)})
  assert.deepEqual(restored.gunOptics,selections)
  assert.deepEqual(restored.bag,g.bag)
  for(const bad of [null,[],{fw105:'reflex'},{fw176:'precision'},{fw001:123},{fw044:'invalid'},{fw404:'scope'}]){
    reject(legacy,s=>{s.gunOptics=bad},/sight/)
  }
})

test('every postcard in both modes survives native export, validation and restoration',async()=>{
  for(const {id} of postcards)for(const survival of [false,true]){
    const saved=await roundTrip(tripState(trips,id,survival,47))
    const game=new Game(saved,{saved})
    assert.equal(game.postcard,id)
    assert.equal(game.mode,survival?'survival':'explore')
    validateSurvivor(game.snapshot())
  }
})
test('survivor measurements and clothing choice survive native export and resume',async()=>{
  const s=start(),data=decodeDNA(generateDNA(47))
  for(const [name,value] of Object.entries({Breast:47,Waist:11,Hip:59,Underwear:1})){
    data.values[fields.indexOf(name)]=value
  }
  s.dna=encodeDNA(data)
  const resumed=world({saved:await roundTrip(s)})
  assert.deepEqual(decodeDNA(resumed.dna),data)
  assert.equal(resumed.snapshot().dna,s.dna)
  reject(s,x=>{x.dna=x.dna.slice(0,-1)+'2'},/survivor DNA/)
})

test('local, dated and copied survivors retain their identities and active actors',async()=>{
  for(const mode of ['survival','explore','horde']){
    const s=start(mode)
    validateSurvivor(s)
    s.slot=crypto.randomUUID()
    s.savedAt=Date.now()
    const saved=await roundTrip(s)
    const g=world({saved})
    g.readyAtSpawn(true)
    advance(g,.1)
    assert.equal(g.slot,s.slot)
    assert.equal(g.mode,mode)
    assert.equal(g.horde.count,s.enemies.filter(z=>z.hp>0).length)
    assert(g.time>s.time)
  }
})
test('native Horde saves retain corpse loot and the remaining pursuers through a rally',async()=>{
  const g=world({mode:'horde'})
  g.readyAtSpawn()
  const [fallen,injured]=g.enemies
  injured.missing=1
  g.horde.hurt(fallen,101)
  advance(g,1.6)
  assert.ok(fallen.dropped)
  const saved=await roundTrip(g.snapshot())
  // Spatial bins and the pre-turn velocities are rebuilt on the next
  // tick. Neither should ever be stored in a checkpoint.
  const durable=g.enemies.map(z=>{
    const copy={...z}
    for(const key of ['i','j','runX','runZ'])delete copy[key]
    return copy
  })
  assert.deepEqual(saved.enemies,JSON.parse(JSON.stringify(durable)))
  const h=world({saved})
  h.readyAtSpawn(true)
  assert.deepEqual(h.snapshot().enemies,saved.enemies)
  const id='drop/'+fallen.id
  assert.ok(Object.keys(g.cache[id]).length)
  assert.deepEqual(h.cache[id],g.cache[id])
  const remaining=h.enemies.slice(1).map(z=>z.id)
  h.relocate({town:'Field',p:[0,0],centre:[0,0]})
  const travelling=await roundTrip(h.snapshot())
  assert.deepEqual(travelling.round.travellers.map(z=>z.id),remaining)
  const arrived=world({saved:travelling})
  arrived.readyAtSpawn(true)
  assert.deepEqual(arrived.enemies.map(z=>z.id),remaining)
  assert.equal(arrived.enemies[0].missing,1)
  await roundTrip(arrived.snapshot())
})
test('legacy equipment and optional additions are left for the existing migration',async()=>{
  const s=start()
  for(const k of ['loaded','kitRevision','round','shopVisits','deck','caravans','weatherMotion','livestock','centre'])delete s[k]
  s.mission={phase:4,tower:[5,5],y:0}
  s.floor={id:'stairs',above:1.47}
  s.testKit=false
  s.bag={pulse:1,spark:5}
  s.equip={pulse:'pulse'}
  s.cache.cupboard={pulse:1,spark:34}
  const saved=await roundTrip(s)
  assert.equal(saved.bag.pulse,1)
  const g=world({saved})
  assert.deepEqual(g.bag,{warden:1,ammo:5})
  assert.deepEqual(g.cache.cupboard,{warden:1,ammo:34})
  assert.equal(g.equip.gun,'warden')
})
test('group validation checks shared values again on deeper paths and subsequent saves',()=>{
  const first=start(),value={x:{p:[0,1]}}
  first.extra=value
  const next={...first}
  validateSurvivors([first,next],first.seed)
  for(let k=0;k<63;k++)next.extra={next:next.extra}
  assert.throws(()=>validateSurvivors([first,next],first.seed),/saved values/)
  next.extra=value
  value.x.p[0]=NaN
  assert.throws(()=>validateSurvivors([first,next],first.seed),/saved values/)
  value.x.p[0]=value
  assert.throws(()=>validateSurvivors([first,next],first.seed),/saved values/)
})

test('unsupported versions, altered identity, invalid positions and broken local objects fail early',()=>{
  const s=start()
  assert.throws(()=>validateSurvivor(null),/save file/i)
  assert.throws(()=>validateSurvivor(s,'Different'),/seed/i)
  reject(s,x=>{x.format='elsewhere3d/99'},/unsupported survivor format/i)
  reject(s,x=>{x.mode='invalid'},/mode/)
  reject(s,x=>{x.outfit='constructor'},/outfit/)
  reject(s,x=>{x.slot='not a slot'},/save slot/)
  reject(s,x=>{x.savedAt=-1},/save date/)
  reject(s,x=>{x.health=101},/health/)
  reject(s,x=>{x.nonce=1.5},/identity/)
  for(const p of [[],[0],[1,2,3],[null,1],[0,'1'],[2**39+1,0]]){
    reject(s,x=>{x.p=p},/position/)
  }
  reject(s,x=>{x.route=[[0,0],[1]]},/route/)
  reject(s,x=>{x.centre=[]},/position/)
  reject(s,x=>{x.mission.phase=2;delete x.mission.timer},/relay/)
  reject(s,x=>{x.mission.tower=[1,2,3]},/relay/)
  reject(s,x=>{x.mission.spares={cell:2}},/relay/)
  reject(s,x=>{x.weatherFlow=[1]},/weather/)
  reject(s,x=>{x.record=x},/saved values/)
  reject(s,x=>{x.cache=JSON.parse('{"__proto__":{}}')},/record names/)
  reject(s,x=>{x.p[1]=Infinity},/saved values/)
})
test('a valid world checksum does not validate malformed inner inventory or references',async()=>{
  const s=start()
  const data=await saveWorld(new World(s.seed),{progress:{...s,bag:{water:-4}}})
  const {progress,seed}=await readWorldSave(data)
  assert.throws(()=>validateSurvivor(progress,seed),/backpack inventory/)
  for(const bad of [null,[],{unknown:1},{water:0},{water:1.5},{water:'2'},{water:Number.MAX_SAFE_INTEGER}]){
    reject(s,x=>{x.bag=bad},/backpack/)
  }
  reject(s,x=>{x.cache.lockbox={water:-1}},/stored inventory/)
  reject(s,x=>{x.equip.feet='beans'},/equipped/)
  reject(s,x=>{x.equip.feet='boots'},/equipped/)
  reject(s,x=>{x.loaded.warden=999},/equipment slots/)
  reject(s,x=>{x.structures=[{id:'wall',type:'wall',p:[0,0],u:[1,0],y:0,w:1,d:1,h:-1}]},/camp dimensions/)
  reject(s,x=>{x.drops=[null]},/dropped supplies/)
  reject(s,x=>{x.driving='missing'},/driven vehicle/)
  reject(s,x=>{x.pilot='missing'},/piloted aircraft/)
  reject(s,x=>{x.flight={origin:[0],y:3,clock:0,scale:1}},/noclip/)
  const camp=tripState(trips,'camp',false,15)
  reject(camp,x=>{x.caravans={}},/caravan/)
  reject(camp,x=>{x.vehicles={}},/tow vehicle/)
  reject(camp,x=>{Object.values(x.vehicles)[0].u=[1]},/vehicle position/)
  reject(camp,x=>{Object.values(x.vehicles)[0].flats=[0,0,0]},/wheels/)
  reject(camp,x=>{x.partner.ride='missing'},/companion vehicle/)
  reject(camp,x=>{x.partner.home.p=[]},/companion/)
  const h=start('horde')
  reject(h,x=>{x.enemies[0].p=[9]},/infected/)
  reject(h,x=>{x.enemies[0].id=x.enemies[1].id},/infected/)
  reject(h,x=>{x.round.cleared=true},/Horde count/)
})

test('a long campaign exports without graphics or a generation worker, keeping depleted stores and Unicode',async()=>{
  const s=start()
  assert.equal(backupNotice(s),'')
  // Empty caches matter. Removing one would allow that cupboard to refill.
  const suffix='/kitchen/3/left/household/cupboard/陶器棚'
  for(let i=0;i<105000;i++)s.cache['p0/2/41/townhouse/visited/'+i+'/storeys/2/fixtures'+suffix]=i%50?{}:{beans:1}
  const before=JSON.stringify(s)
  assert.ok(Buffer.byteLength(before)>8*1024*1024)
  assert.match(backupNotice(s),/Export a backup now/)
  assert.equal(validateSurvivor(s),s)
  const file=await exportRun(s)
  assert.ok(Buffer.byteLength(file)<8*1024*1024)
  assert.equal(JSON.parse(file).format,'elsewhere.world/gzip-1')
  const opened=await readWorldSave(file)
  assert.equal(opened.seed,s.seed)
  assert.ok(JSON.stringify(validateSurvivor(opened.progress))===before)
  assert.ok(JSON.stringify(s)===before)
  const again=await readWorldSave(await exportRun(opened.progress))
  assert.ok(JSON.stringify(again.progress)===before)
  assert.throws(()=>exportRun({...s,savedGenerator:'0'.repeat(64)}),/matching game version/)
})

test('ordinary local backups load all modes without changing the generator or native save schema',async()=>{
  for(const mode of ['explore','survival','horde']){
    const s=start(mode),text=await exportRun(s)
    assert.equal(JSON.parse(text).world.schema,'elsewhere.world/1')
    const {camera,progress}=await readWorldSave(text)
    assert.deepEqual([camera.x,camera.y],s.p)
    assert.deepEqual(validateSurvivor(progress),s)
  }
})
