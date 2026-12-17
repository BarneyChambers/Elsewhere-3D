import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {householdBrief} from '../Elsewhere/src/dwellings.js'
import {streetPatch} from '../Elsewhere/src/traffic-network.js'
import {validStreetSnapshot} from '../Elsewhere/src/street-archive.js'
import {boxMid,centerBox,contains,line,tile} from '../src/geo.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {gathering} from '../src/outbreak.js'
import {outfits} from '../src/professions.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {CoopWorld} from '../src/coop-world.js'
import {regions,actorOutfit,environments,generateOutfit} from '../src/wardrobe/population.js'
import {attireCode,clothingContext,featureEnvironment,unpackAttire,validAttire} from '../src/wardrobe/encounters.js'
import {occupations,uniforms} from '../src/wardrobe/distributions.js'
import {presets,garments,patterns} from '../src/wardrobe/catalogue.js'
import {serialize,deserialize,validate} from '../src/wardrobe/wardrobe.js'
import {world,flat} from './fixture.mjs'

test('every population rule resolves a real look, and every source job has a uniform',()=>{
  const keys=new Set(presets.map(p=>p.id))
  for(const [env,table] of Object.entries(occupations)){
    assert(Object.keys(table).length>0)
    for(const [id,weight] of Object.entries(table))assert(keys.has(+id)&&weight>0,env+' '+id)
  }
  for(const id of Object.keys(outfits))assert(keys.has(uniforms[id.slice(0,3)]?.[+id.slice(4)-1]),id)
  for(const r of Object.values(regions)){
    assert(garments[r.patrol]&&garments[r.boots]&&garments[r.field]&&patterns.includes(r.camo))
    assert(garments[r.fireKit]&&garments[r.medicKit])
    if(r.ceremony)assert(keys.has(r.ceremony))
  }
  for(const environment of environments)for(const region of Object.keys(regions)){
    for(const stage of [-1,0,1,2,3,4,5]){
      const c={environment,region,stage,weather:stage%2?'Snow':'Rain'}
      const state=generateOutfit('Halcyon','site/'+stage,c)
      assert.deepEqual(state,generateOutfit('Halcyon','site/'+stage,c))
      assert.deepEqual(state,deserialize(serialize(state)))
    }
  }
  assert.throws(()=>generateOutfit(2,'x',{region:'constructor'}),/region/)
  assert.throws(()=>generateOutfit(2,'x',{environment:'__proto__'}),/environment/)
})

function distribution(context,size=2000){
  const count=new Map()
  for(let i=0;i<size;i++){
    const code=attireCode('Halcyon','citizen/'+i,context)
    assert(validAttire(code))
    const {preset}=unpackAttire(code)
    count.set(preset,(count.get(preset)||0)+1)
  }
  return ids=>ids.reduce((sum,id)=>sum+(count.get(id)||0),0)/size
}

test('mixed visitors, staff, hazard response and celebration crowds remain distinct',()=>{
  const ward=distribution({environment:'hospital'}),medical=[101,102,103,37,38]
  assert(ward(medical)>.62&&ward(medical)<.84)
  for(const id of medical)assert(ward([id])>.05)
  const ordinary=distribution({environment:'residential'},20000)
  assert(ordinary(medical)<.01)
  assert(distribution({environment:'airport'})([23,24,104,29])>.36)
  assert(distribution({environment:'construction'})([16,105,106])>.72)
  assert(distribution({environment:'wedding'})([91,92,113])>.34)
  assert(distribution({hazard:'chemical'})([39,58])>.49)
  assert(distribution({faction:'raiders'})([63,64,65,71,73,74,75])>.73)
  assert(distribution({days:60})([61,62,66,67,68,69,72,73,75])>.15)
  const novelty=[93,94,95,96,97,99,100]
  assert(ordinary(novelty)>0&&ordinary(novelty)<.002)
  assert(distribution({environment:'costume_shop'})(novelty)>.3)
  assert(distribution({environment:'festival'})(novelty)>.09)
  assert(distribution({environment:'stadium'})(novelty)>.01)
  assert(distribution({wealth:.98})([3,10,15])>distribution({wealth:.2})([3,10,15])+.1)
  assert(distribution({rural:true})([18,116])>distribution({density:.9})([18,116])+.06)
})

test('regional purchasing, layers and weather alter the mesh selection before infection',()=>{
  const select=(preset,context)=>validate(generateOutfit(123,'officer',{preset,...context}))
  const ids=state=>state.items.map(i=>i.id)
  assert(ids(select(31,{region:'british'})).includes('custodian'))
  assert(ids(select(31,{region:'american'})).includes('patrolCap'))
  assert(ids(select(31,{region:'european'})).includes('kepi'))
  assert.notDeepEqual(ids(select(41,{region:'pacific'})),ids(select(41,{region:'tropical'})))
  for(const [c,preset] of [[{elevation:2000},43],[{biome:'desert'},42],[{temperature:.8},44]]){
    assert(distribution({environment:'military',...c})([preset])>.21)
  }
  const cold=select(6,{degrees:13,season:'winter',weather:'Rain',stage:3})
  assert(!ids(cold).includes('cargoShorts'))
  assert(cold.items.every(i=>i.condition.wet>0&&i.condition.blood>0))
  const hot=select(6,{degrees:28,season:'summer'})
  assert(ids(hot).includes('cargoShorts'))
  assert.notDeepEqual(ids(select(36,{region:'american'})),ids(select(36,{region:'european'})))
})

test('atlas access, campus, parcel, land-use and POI rules use the source tags',()=>{
  assert.equal(featureEnvironment({landuse:'military',aeroway:'hangar'}),'military')
  assert.equal(featureEnvironment({building:'university'},{campus:{role:'science'}}),'research')
  assert.equal(featureEnvironment({amenity:'place_of_worship',religion:'christian'}),'church')
  assert.equal(featureEnvironment({natural:'beach'}),'beach')
  const w=new World('Hollow-18PWFT0')
  const d=new Land(w).generate(...[-3721058.57574,8773134.6031].map(tile),0)
  const raw=w.query(centerBox(d.origin,100),19)
  assert.equal(d.census.language,w.languageAt(...d.origin).code)
  for(const [business,environment] of [['car_repair','garage'],['restaurant','restaurant'],['detached','residential']]){
    const r=d.rooms.find(row=>row.business===business)
    assert(r,business)
    const tags=raw.find(f=>f.id===r.id).tags
    const context=clothingContext(d,r.id+'/front',r.door)
    assert.equal(context.environment,environment)
    assert.equal(context.elevation,w.terrainAt(...d.origin).elevation)
    const brief=householdBrief(tags)
    assert.equal(context.wealth,brief.wealth)
    assert.equal(context.density,brief.density)
    const reversed={...d,features:d.features.toReversed(),doors:d.doors.toReversed(),rooms:d.rooms.toReversed()}
    assert.deepEqual(context,clothingContext(reversed,r.id+'/front',r.door))
  }
})

test('a mapped military zone without a single building can still draw a dressed squad',()=>{
  const w=new World('Halcyon')
  const base=w.startingFacilities().find(f=>f.kind==='military')
  assert.equal(base.features.length,1)
  const d=new Land(w).generate(...boxMid(base.zone.box).map(tile),0)
  assert.equal(d.cluster.site,base.zone.id)
  assert.deepEqual(gathering(d),d.cluster)
  assert(d.cluster.spots.every(s=>contains(s.p,base.zone.p)))
  const p=[d.origin[0],d.origin[1]+44]
  const g=new Game({seed:w.seed,town:base.name,p,centre:p,yaw:Math.PI})
  g.integrate(d)
  g.readyAtSpawn()
  assert(g.enemies.length>0&&g.enemies.length<=9)
  const uniforms=g.enemies.map(z=>actorOutfit(g,z,true).preset)
  assert(uniforms.filter(n=>n>=41&&n<=59).length>=uniforms.length/2)
})

function hospital(){
  const d=flat()
  d.seed=51
  d.features=[{kind:'point',p:[[41,4]],id:'ward',tags:{amenity:'hospital'}}]
  d.cluster=gathering(d)
  return d
}
const wire=x=>JSON.parse(JSON.stringify(x))

test('a gathering keeps its clothes through sector reload, private relay, save and decay',()=>{
  const g=world({},hospital())
  g.readyAtSpawn()
  const outfitsOf=game=>new Map(game.enemies.map(a=>[a.id,a.attire]))
  const before=outfitsOf(g)
  assert(before.size>30)
  assert([...before.values()].every(validAttire))
  const z=g.enemies[0],first=actorOutfit(g,z,true)
  assert.equal(actorOutfit(g,z,true),first)
  g.clock+=1440*60
  const later=actorOutfit(g,z,true)
  assert.equal(later.stage,5)
  assert.equal(later.preset,first.preset)
  assert.deepEqual(later.items.map(i=>i.id),first.items.map(i=>i.id))
  g.p=[0,250];g.horde.prune()
  assert.equal(g.enemies.length,0)
  g.p=[0,0];g.horde.seedArea(hospital())
  assert.deepEqual(outfitsOf(g),before)
  const save=wire(g.snapshot())
  const resumed=world({saved:validateSurvivor(save)},hospital())
  assert.deepEqual(outfitsOf(resumed),before)
  delete save.enemies[0].attire
  const migrated=world({saved:validateSurvivor(structuredClone(save))},hospital())
  migrated.readyAtSpawn(true)
  assert.deepEqual(outfitsOf(migrated),before)
  save.enemies[0].attire=2**25
  assert.throws(()=>validateSurvivor(save),/infected/)
  const peer=world({},hospital())
  const guest=new CoopWorld(peer,{host:false,send(){}})
  const host=new CoopWorld(g,{host:true,send:msg=>guest.receive(wire(msg))})
  const player={p:[0,0],y:0,name:'Friend',paused:false}
  guest.update(.13,player);host.update(.13,player)
  assert(peer.enemies.length>0)
  for(const a of peer.enemies)assert.equal(a.attire,before.get(a.id))
})

test('walkers retain attire across the atlas street snapshot and dedicated frames',()=>{
  function streets(saved){
    const d=flat()
    const ways=[-2,-1,0,1,2].map(i=>line('path/'+i,[[-64,24*i],[64,24*i]],{highway:'footway'}))
    d.streets=streetPatch(ways,centerBox(d.origin,64))
    d.streets.residents=920
    const g=world({mode:'explore',saved},d)
    g.readyAtSpawn(!!saved)
    return g
  }
  const g=streets()
  assert(g.traffic.people.size>0)
  const snapshot=wire(g.snapshot())
  assert(validStreetSnapshot(snapshot.roadLife))
  const restored=streets(validateSurvivor(snapshot))
  const replica=world({mode:'explore'})
  applyFrame(replica,wire(makeFrame(g)))
  for(const [id,a] of g.traffic.people){
    assert(validAttire(a.attire))
    assert.equal(restored.traffic.people.get(id).attire,a.attire)
    assert.equal(replica.traffic.people.get(id).attire,a.attire)
    assert.equal(actorOutfit(g,a).stage,-1)
  }
  snapshot.roadLife.agents[0].attire=-1
  assert.throws(()=>validateSurvivor(snapshot),/street traffic/)
})
