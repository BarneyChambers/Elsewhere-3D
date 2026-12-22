import test from 'node:test'
import {RoadLife} from '../src/road-life.js'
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
import {attireCode,catchment,clothingContext,featureEnvironment,inMilitaryZone,restoredAttire,spawnAttire,
  unpackAttire,validAttire} from '../src/wardrobe/encounters.js'
import {dutyRole,everyday,fallbackOccupation,infectedLocal,infectedRarity,militaryPreset,
  occupations,uniforms} from '../src/wardrobe/distributions.js'
import {nearbyVenues,venueIndex} from '../src/wardrobe/sites.js'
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

test('the background infected table is exhaustive, weighted and overwhelmingly everyday',()=>{
  const observed=distribution({stage:0},50000)
  assert.equal(infectedRarity.reduce((n,t)=>n+t.weight,0),10000)
  const seen=new Set()
  for(const tier of infectedRarity){
    const ids=Object.keys(tier.presets).map(Number)
    assert.equal(Object.values(tier.presets).reduce((a,b)=>a+b),100)
    for(const id of ids){
      assert(!seen.has(id)&&presets.some(p=>p.id===id&&!p.stagewear)&&!militaryPreset(id))
      seen.add(id)
    }
    const share=tier.weight/10000
    assert(Math.abs(observed(ids)-share)<4*Math.sqrt(share*(1-share)/50000),tier.name)
  }
  assert(observed([1,2,4,6,7,13])>.8)
  assert.deepEqual(Object.keys(infectedLocal).sort(),[...environments].sort())
  for(const [env,share] of Object.entries(infectedLocal)){
    assert(share>=0&&share<=100)
    if(env!=='military')assert(!Object.keys(occupations[env]).some(militaryPreset))
  }
  assert.equal(Object.values(occupations.military).reduce((a,b)=>a+b),10000)
  const novelty=[93,94,95,96,97,98,99,100]
  assert(distribution({stage:2,environment:'costume_shop'})(novelty)>.02)
  assert(distribution({stage:2,environment:'festival'})(novelty)>.005)
})

test('everyday outfits have varied muted layers with occasional stripes',()=>{
  const tops=[]
  for(let i=0;i<180;i++){
    const state=generateOutfit('Halcyon','person/'+i,{stage:0,degrees:16})
    if(!everyday(state.preset))continue
    for(const item of state.items){
      const slot=garments[item.id].slot
      assert.notEqual(slot,'jewellery')
      if(!['shirt','midlayer'].includes(slot))continue
      assert(['plain','stripe'].includes(item.pattern))
      const color=item.color,rgb=[color>>16,color>>8&255,color&255]
      assert(Math.max(...rgb)-Math.min(...rgb)<55)
      tops.push(item)
    }
  }
  assert(tops.filter(i=>i.pattern==='plain').length>.85*tops.length)
  assert(new Set(tops.map(i=>i.color)).size>100)
  assert(new Set(tops.map(i=>i.id)).size>=5)
})

test('station influence falls with distance, crosses a sector boundary and respects other workplaces',()=>{
  const point={id:'precinct',kind:'point',p:[[0,0]],box:[0,0,0,0],tags:{amenity:'police'}}
  const d={features:[point],doors:[{id:'home',tags:{building:'house'},p:[1,0]}]}
  const officers=[31,32,33,34,35]
  const at=(sector,x)=>distribution({...clothingContext(sector,'passerby',[x,0]),infected:true})(officers)
  const shares=[0,24,48,64].map(x=>at(d,x))
  assert(shares[0]>.48&&shares[1]>.27&&shares[1]<.42&&shares[2]>.08&&shares[2]<.19&&shares[3]<.006)
  const edge={doors:d.doors,nearbySites:nearbyVenues(venueIndex([point]),[20,-64,148,64])}
  assert.equal(at(edge,24),shares[1])
  for(const landuse of ['industrial','construction','farmland']){
    const zone={kind:'area',id:'district',p:[[-100,-100],[100,-100],[100,100],[-100,100]],tags:{landuse}}
    const sector={features:[point,zone]}
    assert.equal(clothingContext(sector,'wave/73',[83,0]).nearby,undefined)
    for(const x of [22,23,24]){
      const wave=clothingContext(sector,'wave/73',[x,0])
      assert.equal(wave.nearby,'police')
      assert.equal(wave.proximity,1-x/64)
    }
  }
  assert.equal(clothingContext(d,'home/resident',[2,0]).nearby,undefined)
  const clinic={features:[point],doors:[{id:'ward',p:[5,0],tags:{amenity:'clinic'}}]}
  const ward=clothingContext(clinic,'ward/front',[5,0])
  assert.equal(ward.environment,'hospital')
  assert(!ward.nearby)
  assert(distribution({...ward,stage:3})([101,102,103,37,38])>.55)
  assert(distribution({environment:'fire_station',stage:3})([36,37,40])>.59)
  assert.equal(catchment.police,64)
  for(const [id,expected] of [[31,'CIV-01'],[36,'CIV-04'],[101,'MED-02'],[102,'MED-01']]){
    const code=attireCode(1,'a',{preset:id})
    assert.equal(dutyRole('NBR-01',code),expected)
    assert.equal(fallbackOccupation('NBR-01',code),expected)
    assert.equal(dutyRole('MED-10',code),'MED-10')
  }
  assert.equal(dutyRole('CIV-01',1),'NBR-01')
  assert.equal(dutyRole('MED-07',4),'OFC-01')
})

test('soldiers require an actual military polygon at the final spawn and stay dressed while walking',()=>{
  const square=r=>[[-r,-r],[r,-r],[r,r],[-r,r]]
  const base={id:'base',kind:'area',p:square(20),holes:[square(5)],tags:{landuse:'military'}}
  const d={features:[base,{id:'post',kind:'point',p:[[25,0]],tags:{military:'checkpoint'}}]}
  const inside=[12,0],outside=[25,0],army=Array.from({length:20},(_,i)=>i+41)
  assert(inMilitaryZone(d,inside))
  assert(!inMilitaryZone(d,[0,0])&&!inMilitaryZone(d,outside))
  const g={seedInt:11,space:{get:()=>d}}
  const baseContext=clothingContext(d,'resident',inside)
  assert(distribution({...baseContext,stage:3})(army)>.75)
  for(const context of [clothingContext(d,'patrol',[0,0],'base'),clothingContext(d,'patrol',outside),
    {environment:'military',militaryZone:false},{nearby:'military'},{faction:'army'},
    {hazard:'chemical'},{environment:'ceremonial'}])assert.equal(distribution({...context,stage:2})(army),0)
  assert.throws(()=>generateOutfit(11,'a',{stage:1,preset:41}),/military zone/)
  for(let i=0;i<30;i++){
    const code=spawnAttire(g,d,'resident/'+i,inside,'CIV-04','base',outside)
    assert(!militaryPreset(code&1023))
  }
  const z={id:'guard',outfit:'NBR-01',p:outside,home:inside,attire:attireCode(11,'guard',{...baseContext,preset:41})}
  assert.equal(restoredAttire(g,d,z,z.home),z.attire)
  assert.equal(actorOutfit(g,z,true).preset,41)
  assert(!militaryPreset(restoredAttire(g,d,z,outside)&1023))
})

test('relocating a wave keeps its pursuers but checks the new deployment before assigning uniforms',()=>{
  const sector=flat()
  sector.features.push({kind:'area',p:[[-64,-64],[64,-64],[64,64],[-64,64]],tags:{landuse:'military'},id:'army'})
  const g=world({mode:'horde'},sector)
  g.readyAtSpawn()
  assert(g.enemies.some(z=>militaryPreset(z.attire&1023)))
  const identities=g.enemies.map(({id,outfit,hp})=>({id,outfit,hp}))
  const p=[0,0]
  g.relocate({town:'Field',p,centre:p})
  g.integrate(flat())
  g.readyAtSpawn(false,true)
  assert.deepEqual(g.enemies.map(({id,outfit,hp})=>({id,outfit,hp})),identities)
  assert(g.enemies.every(z=>!militaryPreset(z.attire&1023)))
})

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
  assert.equal(before.size,20,'the full daylight gathering')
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

test('atlas preview walkers retain attire across the street snapshot and dedicated frames',()=>{
  function streets(saved){
    const d=flat()
    const ways=[-2,-1,0,1,2].map(i=>line('path/'+i,[[-64,24*i],[64,24*i]],{highway:'footway'}))
    d.streets=streetPatch(ways,centerBox(d.origin,64))
    d.streets.residents=920
    const g=world({mode:'explore',saved},d)
    g.traffic=new RoadLife(g,saved,{preview:true})
    g.traffic.attach(d)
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
