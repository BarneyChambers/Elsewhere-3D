import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {postcards,collections,tripState,galleryHTML} from '../src/postcards.js'
import {summary,runId} from '../src/saves.js'
import {Game,gameFormat} from '../src/game.js'
import {worstTyre} from '../src/tyre-condition.js'
import {districts,pavingTypes} from '../src/regions.js'
import {Land} from '../src/tiles.js'
import {dist,tile} from '../src/geo.js'
import {advance} from './fixture.mjs'

const read=(id,suffix)=>readFileSync(new URL('../assets/postcards/'+id+'.'+suffix,import.meta.url))
const files=Object.fromEntries(postcards.map(({id})=>[id,{start:JSON.parse(read(id,'json')),picture:id}]))
test('postcards have a matching photograph, caption and independent starting equipment',()=>{
  assert.equal(Object.keys(files).length,postcards.length)
  assert(collections.every((_,i)=>postcards.filter(t=>t.shelf===i).length===6))
  for(const {id,title} of postcards){
    const a=tripState(files,id,false,19),b=tripState(files,id,false,20),c=tripState(files,id,true,19)
    const html=galleryHTML({card:id,survival:false},files)
    assert(html.includes('data-do="visit:'+id+'"')&&html.includes('<h3>'+title+'</h3>'))
    assert.equal(read(id,'webp').toString('ascii',8,12),'WEBP')
    assert.equal(a.format,gameFormat)
    assert.equal(a.mode,'explore')
    assert.equal(c.mode,'survival')
    assert(a.climateControl&&!c.climateControl)
    assert.equal(new Set([a,b,c].map(runId)).size,3)
    assert(a.bag!==b.bag&&a.vehicles!==b.vehicles&&a.p!==files[id].start.p)
    assert(a.records[0].text.includes(title)&&!files[id].start.records.length)
    const g=new Game(a,{mode:a.mode,nonce:a.nonce,saved:a})
    const state=g.snapshot()
    assert.equal(summary(state).postcard,id)
    assert.equal(runId(state),runId(a))
    if(a.driving)assert(a.vehicles[a.driving]?.hp>0)
  }
  assert.equal(tripState(files,'constructor',true,1),null)
  const cars=Object.values(files.club.start.vehicles)
  assert.equal(new Set(cars.map(v=>v.model)).size,6)
  assert(cars.every(v=>v.hp&&v.fuel))
  const spare=files.scout.start
  assert.equal(worstTyre(spare.vehicles[spare.driving]),2)
  assert.equal(spare.cache['boot/'+spare.driving].spare,1)
})

test('the twelve city walks cover every city style and start on dry, accessible ground',()=>{
  const locations={
    lanterns:'lantern',bluehour:'panel',highline:'glass',arcades:'stone',centre:'gallery',porcelain:'tile',
    gables:'timber',bricklane:'brick',dial:'tile',greenway:'veranda',winds:'court',spice:'gallery'
  }
  const stops=postcards.filter(card=>card.shelf>=2)
  assert.equal(stops.length,12)
  const families=new Set(),lands=new Map()
  for(const {id} of stops){
    const s=tripState(files,id,false,7)
    if(!lands.has(s.seed))lands.set(s.seed,new Land(new World(s.seed)))
    const land=lands.get(s.seed),[x,y]=s.p.map(tile)
    const g=new Game(s,{mode:s.mode,nonce:s.nonce,saved:s})
    const t=land.generate(x,y,0)
    assert.equal(t.paving,pavingTypes[locations[id]],id+' paving')
    families.add(locations[id])
    g.integrate(t)
    g.readyAtSpawn(true)
    assert.ok(dist(g.p,s.p)<.01&&Math.abs(g.y-g.space.ground(s.p))<.08,id+' spawn')
    assert.deepEqual(g.space.safeSpot(g.p,.4,true,2),g.p,id+' clearance')
    assert.equal(g.bag.camera,1)
    if(id==='centre'){
      assert.equal(g.bag.empty,1)
      assert.equal(g.bag.coins,16)
    }
    if(id==='bluehour')assert.ok(g.packSnow>.6)
    if(id==='porcelain')assert.ok(t.labels.length>160,'Canto do Campo should retain the last shop signs')
  }
  assert.deepEqual([...families].sort(),Object.keys(districts).sort())
})

test('Briar Pass still rolls on its actual guardrail, then saves in the new slot',async()=>{
  const state=tripState(files,'pass',true,57)
  const w=new World(state.seed),land=new Land(w),[x,y]=state.p
  const g=new Game(state,{saved:state,mode:state.mode,nonce:state.nonce})
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)g.integrate(land.generate(tile(x)+i,tile(y)+j,0))
  g.readyAtSpawn(true)
  advance(g,4)
  const v=g.vehicles[g.driving]
  // Survival no longer creates a guaranteed wave on a remote pass.
  assert.equal(g.enemies.length,0)
  assert(g.mission&&v.tumble?.rest)
  assert.equal(Math.abs(v.tumble.angle),Math.PI)
  assert(v.hp>0&&v.hp<100&&dist(g.p,[x,y])>1)
  const {progress}=await readWorldSave(await saveWorld(w,{camera:{x,y,z:17},progress:g.snapshot()}))
  assert.equal(progress.postcard,'pass')
  assert.equal(runId(progress),runId(state))
  assert.equal(progress.vehicles[progress.driving].tumble.rest,true)
})

