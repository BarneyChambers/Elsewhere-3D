import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {VERSION} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {readWorldSave,restoreWorld,saveWorld} from '../Elsewhere/src/saves.js'
import {shareViewLink,readViewSeed,viewWorldKey} from '../Elsewhere/app/view-link.js'
import {fromSeedToken} from '../Elsewhere/src/world-depth/seed.js'
import {readLocation} from '../src/location.js'
import {requireGameWorld} from '../src/saves.js'
import {readBackup,importOptions,backupBody} from '../src/run-session.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {chooseSpawn} from '../src/spawn.js'
import {writeNote,recallNote} from '../src/field-log.js'

import {recordedLink,recordedSave,surveyChunk,replaySurvey} from './survey-replay.mjs'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const hash=value=>sha(JSON.stringify(value))
const options={cacheScale:.05}
const current=()=>true
const open=text=>readBackup(new Blob([text]),current)
const units=s=>Array.from({length:s.length},(_,i)=>s.charCodeAt(i))
const escaped=s=>JSON.stringify(s).replace(/[\u0080-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))

// The old URI format had no spelling for an isolated code unit.
function legacy(seed,stage){
  try{
    const text=encodeURIComponent(seed)
    const suffix=stage==='current'?'':'/'+stage
    return [{id:VERSION+'/'+text+'/16/-1/0'+suffix},'#seed='+text]
  }catch(error){
    assert(error instanceof URIError)
    return [{error:error.name},null]
  }
}

// Match by exact seed and stage, never by the order of the six documents.
async function lake(document,bySeed){
  const raw=JSON.stringify(document)
  const restored=await restoreWorld(raw,options)
  const {world,progress,camera}=restored
  const {seed,lakeStage}=world
  const origin=bySeed.get(seed)
  assert(origin)
  assert.deepEqual([camera.x,camera.y,camera.z],[...origin.point,16])
  assert.equal(lakeStage,document.world.lakeStage)
  const tileId=world.chunk(-1,0,16).id
  assert.equal(progress.objective,tileId)
  assert.equal(fromSeedToken(tileId.split('/')[2]),seed)
  assert.equal(await saveWorld(world,restored),raw)
  const decoded=await readWorldSave(raw)
  const errors=[]
  for(const run of [()=>requireGameWorld(decoded),()=>importOptions(decoded),()=>open(raw)]){
    let refused
    try{await run()}catch(error){refused=error.message}
    assert.equal(refused,'Open this lake stage in Elsewhere. The 3D game requires the current water level.')
    errors.push(refused)
  }
  const row=[origin.id,lakeStage,surveyChunk(tileId),legacy(seed,lakeStage)[0]]
  return {row,sha:hash(row),file:sha(recordedSave(raw)),units:units(seed),camera,errors}
}

// Select from the generated geometry, before looking at the saved point.
// A bridge smoke test can use any in-bounds vertex. These links cannot.
function survey(chunk){
  const [w,n,e,s]=chunk.bounds
  let selected,first,best=Infinity
  for(const f of chunk.features){
    if(!Array.isArray(f.p))continue
    for(const [index,p] of f.p.entries()){
      if(!Array.isArray(p))continue
      const [x,y]=p
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<w||x>=e||y<n||y>=s)continue
      first??=[x,y]
      const d=(x-(w+e)/2)**2+(y-(n+s)/2)**2
      if(f.id!==undefined&&d<best){
        selected={feature:f.id,index,point:[x,y]}
        best=d
      }
    }
  }
  assert(selected)
  return {...selected,first}
}

function link(seed,point,z){
  const url=shareViewLink('',{seed,x:point[0],y:point[1],z})
  assert.equal(readViewSeed(url.slice(1),viewWorldKey(seed,GENERATOR_ID)),seed)
  assert.deepEqual(readLocation(url),{seed,point})
  return url
}

async function recover(entry){
  const pin=JSON.stringify(entry.pin),backup=JSON.stringify(entry.backup)
  const restored=await restoreWorld(pin,options)
  const {world,camera,progress}=restored
  const {seed}=world
  assert.deepEqual(units(seed),entry.units)
  assert.equal(await saveWorld(world,restored),pin)
  const chunk=world.chunk(-1,0,16)
  const {feature,index,point,first}=survey(chunk)
  assert.deepEqual([feature,index],[entry.feature,entry.vertex],entry.id)
  assert.deepEqual(progress.objective,{id:chunk.id,point})
  assert.deepEqual([camera.x,camera.y],point)
  assert.equal(fromSeedToken(chunk.id.split('/')[2]),seed)
  const initial=link(seed,point,16)
  const {saved,problem}=await open(backup)
  assert.equal(problem,undefined)
  assert.equal(saved.seed,seed)
  const game=new Game({...chooseSpawn(world,saved.nonce,saved.p),seed},
    {mode:saved.mode,nonce:saved.nonce,saved:structuredClone(saved)})
  const sector=new Land(world).generate(...saved.p.map(tile),0,saved.mode,'coarse',saved.nonce)
  assert.equal(sector.key,entry.sector)
  game.integrate(sector)
  game.readyAtSpawn(true)
  assert.equal(await backupBody({game},null,current),backup,entry.id)
  assert.deepEqual(game.p,saved.p)
  const previous=game.fieldNotes?.length??0
  assert(writeNote(game,'Trail','Return to '+entry.id,undefined,point))
  assert(recallNote(game,previous))
  const selected=await backupBody({game},null,current)
  const {saved:again}=await open(selected)
  assert.deepEqual(again.p,saved.p)
  assert.deepEqual(again.marker,point)
  assert.equal(again.fieldNotes.length,previous+1)
  assert.deepEqual(again.fieldNotes[previous],{kind:'Trail',text:'Return to '+entry.id,p:point})
  assert.deepEqual(again.fieldNotes.slice(0,previous),saved.fieldNotes??[])
  assert.equal(link(again.seed,again.marker,16),initial)
  const returned=link(again.seed,again.marker,camera.z)
  const [old,oldLink]=legacy(seed,'current')
  const row=[entry.id,seed,escaped(seed),units(seed),feature,index,point,old,surveyChunk(chunk.id),sector.key,oldLink,recordedLink(initial),recordedLink(returned)]
  return {row,sha:hash(row),first,landing:again.p,marker:again.marker,pin:sha(recordedSave(pin)),backup:sha(recordedSave(backup)),selected:sha(recordedSave(selected))}
}

async function observe(){
  const bytes=readFileSync(new URL('./fixtures/world-depth-roundtrip.json',import.meta.url))
  const fixture=sha(bytes)
  assert.equal(fixture,'8170b1071c5f7fe96401c917a9ff9f961f33db8ea12ccec98544c96bdd6f2748')
  // These are original recorded observations, kept separate from the save inputs.
  const prior=readFileSync(new URL('./fixtures/world-depth-native-observed.json',import.meta.url))
  assert.equal(sha(prior),'4de82823e8f0b8451b3e9b58eabcf2df5879b02dbfa6151ef945ac3334e6b6cc')
  const expected=JSON.parse(prior)
  const {worlds,stages}=replaySurvey(JSON.parse(bytes))
  const records=[],bySeed=new Map()
  for(const entry of worlds.slice().reverse()){
    const evidence=await recover(entry)
    records.unshift(evidence)
    bySeed.set(evidence.row[1],{id:entry.id,point:evidence.marker})
  }
  assert.equal(bySeed.size,22)
  const lakes=[]
  for(const doc of stages.slice().reverse())lakes.push(await lake(doc,bySeed))
  assert.equal(lakes.length,6)
  // The archive orders the three worlds in reverse and high before low.
  const rank=id=>worlds.findIndex(entry=>entry.id===id)
  lakes.sort((a,b)=>rank(b.row[0])-rank(a.row[0])||a.row[1].localeCompare(b.row[1]))
  const matrix=hash([records.map(r=>r.row),lakes.map(r=>r.row)])
  // Independent archived projection [order.map(id=>[id,...worlds[id]]),lakes].
  assert.equal(matrix,'1431dddc513230a542ecffb32c06a2fc8b155186b3c0102aa4cb6429e4378c8b')
  // Check the entire literal record, including its two distinct first/landing
  // positions, restored marker, URLs, both backup digests, note export,
  // six original stage documents, cameras and the three actual refusals each.
  for(const [i,record] of records.entries())assert.deepEqual(record,expected.records[i],record.row[0])
  for(const [i,record] of lakes.entries())assert.deepEqual(record,expected.lakes[i],record.row.slice(0,2).join('/'))
  const measured={fixture,matrix,records,lakes}
  assert.deepEqual(measured,expected)
  return measured
}

test('generated links, original saves and alternate stages match the archived survey row for row',async t=>{
  const {fixture,matrix,records,lakes}=await observe()
  t.diagnostic(JSON.stringify({fixture,matrix,worlds:records.map(r=>[r.row[0],r.sha]),
    lakes:lakes.map(r=>[r.row[0],r.row[1],r.sha,r.file,r.errors.length])}))
})
