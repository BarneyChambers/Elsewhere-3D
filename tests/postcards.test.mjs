import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {postcards,collections,savedTrip,openAlbum,tripState,galleryHTML,browseAlbum,revealFormation} from '../src/postcards.js'
import {venueCards} from '../tools/venue-cards.mjs'
import {positionVisit,visitRun} from '../src/benchmark-camera.js'
import {buildingVisits} from '../src/venues/visits.js'
import {sectionArt} from '../src/formation-cards.js'
import {summary,runId} from '../src/saves.js'
import {Game,gameFormat} from '../src/game.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {worstTyre} from '../src/tyre-condition.js'
import {districts,pavingTypes} from '../src/regions.js'
import {Land} from '../src/tiles.js'
import {FieldMap} from '../src/map.js'
import {inspect} from '../src/inspection.js'
import {dist,tile} from '../src/geo.js'
import {advance} from './fixture.mjs'

const read=(id,suffix)=>readFileSync(new URL('../assets/postcards/'+id+'.'+suffix,import.meta.url))
const files=Object.fromEntries(postcards.map(({id})=>[id,{start:JSON.parse(read(id,'json')),picture:id}]))
test('postcards have a matching photograph, caption and independent starting equipment',()=>{
  assert.equal(Object.keys(files).length,postcards.length)
  assert.deepEqual(collections.map((_,i)=>postcards.filter(t=>t.shelf===i).length),
    [8,8,6,6,6,6,6,6,6,5,5,4,4,5,4,4,6,5,5,4,4,6,6,6,3,6])
  for(const {id,title,shelf} of postcards){
    const a=tripState(files,id,false,19),b=tripState(files,id,false,20),c=tripState(files,id,true,19)
    const html=galleryHTML({card:id,survival:false},files)
    assert(html.includes('data-do="visit:'+id+'"')&&html.includes('<h3>'+title+'</h3>'))
    const choices=[...html.matchAll(/<option value="(\d+)"( selected)?>/g)]
    assert.deepEqual(choices.map(m=>+m[1]),collections.map((_,i)=>i).filter(i=>(i>=13)===(shelf>=13)))
    assert.deepEqual(choices.filter(m=>m[2]).map(m=>+m[1]),[shelf])
    assert.equal(read(id,'webp').toString('ascii',8,12),'WEBP')
    assert.equal(a.format,gameFormat)
    assert.equal(a.mode,'explore')
    assert.equal(c.mode,'survival')
    assert.equal(c.bag.lantern,1)
    assert.equal(a.bag.lantern,undefined)
    for(const save of [a,c]){
      validateSurvivor(save,save.seed)
      const active=new Game(save,{mode:save.mode,nonce:save.nonce,saved:save})
      assert.equal(validateSurvivor(active.snapshot(),save.seed).postcard,id)
    }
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
  const stops=postcards.filter(card=>card.shelf===2||card.shelf===3)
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

test('High & low starts on foot beside each live survey, with a clear landing and camera',()=>{
  const world=new World('Halcyon'),land=new Land(world)
  const [house,,,station,,upper]=world.levelDestinations()
  const [,sink]=world.karstDestinations(),[,,marsh,,bar]=world.coastalDestinations()
  const places={uphill:house,wickhaven:station,upper,ponor:sink,flats:marsh,sands:bar}
  const stops=postcards.filter(card=>card.shelf===4)
  assert.equal(stops.length,6)
  for(const {id} of stops){
    const s=tripState(files,id,false,73),g=new Game(s,{mode:s.mode,nonce:s.nonce,saved:s})
    const f=places[id].feature
    assert.equal(s.seed,world.seed)
    assert.equal(s.bag.camera,1)
    assert.ok(dist(s.p,places[id].p)<(id==='flats'?150:20))
    const [x,y]=s.p.map(tile)
    g.integrate(land.generate(x,y,0))
    g.readyAtSpawn(true)
    assert.equal(g.space.water(g.p),false,id)
    assert.equal(g.space.room(g.p),null,id)
    assert.ok(dist(s.p,g.p)<.01,id)
    assert.deepEqual(g.space.safeSpot(g.p,.4,true,2),g.p,id)
    if(id==='wickhaven')assert.ok(g.space.nearby(g.p,'fixtures',4).some(t=>t.code==='A'&&t.level===0))
    if(id==='uphill')assert.ok(g.space.nearby(g.p,'doors',4).some(t=>t.id===f.id))
    if(id==='flats'||id==='sands')assert.equal(world.terrainAt(...g.p).delta,f.delta.id)
  }
})

test('port and university postcards put the player on the intended surface at a real feature',()=>{
  const world=new World('Halcyon'),land=new Land(world),site=world.university()
  for(const {id} of postcards.filter(c=>c.shelf===5)){
    const s=tripState(files,id,false,25),g=new Game(s,{mode:s.mode,nonce:s.nonce,saved:s})
    const d=land.generate(...s.p.map(tile),0)
    g.integrate(d)
    g.readyAtSpawn(true)
    assert.equal(g.seed,world.seed)
    assert.equal(g.space.water(g.p),false,id)
    assert.ok(dist(s.p,g.p)<.01,id)
    assert.deepEqual(g.space.safeSpot(g.p,.4,true,2),g.p,id)
    if(['trader','gantry','siding'].includes(id)){
      assert.ok(d.features.some(f=>f.id===world.containerPort().main.deck.id))
      assert.equal(g.y,world.containerPort().main.deck.structure.start)
    }else{
      assert.equal(world.universityAt(g.p)?.id,site.id)
      if(id==='library')assert.ok(dist(g.p,site.buildings.find(f=>f.campus.role==='library').campus.door)<4)
    }
  }
})

test('Water & stone starts have dry footing, a live landing and the market door within reach',()=>{
  const w=new World('Halcyon'),land=new Land(w),d=w.hydroStation(),l=w.lowlands(),a=w.monastery(),h=w.ghostTown()
  const places={crest:d.c,mill:l.mill.p[0],waterbus:l.stops[0].stop.p[0],fish:l.market.polder.door,
    abbey:a.entry.p[0],hauty:h.mill.ghost.door}
  const cards=postcards.filter(c=>c.shelf===6)
  assert.deepEqual(cards.map(c=>c.id),Object.keys(places))
  for(const {id} of cards){
    const s=tripState(files,id,false,25),g=new Game(s,{mode:s.mode,nonce:s.nonce,saved:s})
    g.integrate(land.generate(...s.p.map(tile),0))
    g.readyAtSpawn(true)
    g.updateContext()
    assert.equal(g.seed,w.seed)
    assert.equal(g.space.water(g.p,g.y),false,id)
    assert.ok(dist(s.p,g.p)<.01,id)
    assert.ok(dist(places[id],g.p)<({crest:37,mill:25,hauty:10}[id]||3),id)
    assert.deepEqual(g.space.safeSpot(g.p,.4,true,2),g.p,id)
    assert.equal(g.bag.camera,1)
    if(id==='crest')assert.equal(g.y,d.crest)
    if(id==='fish')assert.equal(g.prompt.item.id,l.market.id)
    if(id==='waterbus')assert.equal(g.prompt.item.id,l.stops[0].stop.id)
    if(id==='abbey')assert.equal(g.y,a.foot)
  }
})

test('all six waterfall starts have dry footing, face their own stream and open its map and survey',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const rows=w.waterfallDestinations()
  assert.deepEqual(rows.map(r=>r.feature.fall.type),postcards.filter(c=>c.shelf===7).map(c=>c.id))
  for(const {feature:f} of rows){
    const {type,lip,foot,pool,head,tail,width}=f.fall
    const s=tripState(files,type,false,29),g=new Game(s,{mode:s.mode,nonce:s.nonce,saved:s})
    g.integrate(land.generate(...s.p.map(tile),0))
    g.readyAtSpawn(true)
    assert.deepEqual(g.p,s.p)
    assert.deepEqual(g.space.safeSpot(g.p,.4,true,2),g.p,type)
    assert.equal(g.space.water(g.p,g.y),false,type)
    const toward=(foot[0]-g.p[0])*Math.sin(g.yaw)-(foot[1]-g.p[1])*Math.cos(g.yaw)
    assert.ok(toward>dist(foot,g.p)*.94,type)
    const entry=inspect(w,g.p).waterfall
    assert.equal(entry.id,f.id)
    assert.equal(entry.head-entry.tail,head-tail)
    assert.equal(entry.width,width)
    assert.equal(inspect(w,pool).waterfall.name,f.tags.name)
    const sector=land.generate(...lip.map(tile),0)
    const sheet=FieldMap.prototype.layers.call({},sector.features)
    assert.ok(sheet.falls.some(a=>a.id===f.id))
    assert.ok(sheet.falls.some(a=>a.id===f.channel))
  }
})

test('the three slot and three gorge starts retain their surveys, map points and dry footing',()=>{
  const w=new World('Halcyon'),land=new Land(w),rows=w.canyonDestinations()
  const stops=postcards.filter(c=>c.shelf===8)
  assert.equal(stops.length,6)
  const positions=['Dry wash','Dry wash','Rim','Rim','Middle terrace','Bank']
  for(const [i,{id}] of stops.entries()){
    const s=tripState(files,id,false,40),g=new Game(s,{mode:s.mode,nonce:s.nonce,saved:s})
    const row=rows[i],c=row.feature.canyon
    assert.equal(s.seed,w.seed)
    assert.deepEqual(s.p,row.p)
    const tileData=land.generate(...s.p.map(tile),0)
    const sheet=FieldMap.prototype.layers.call({},tileData.features)
    assert.ok(sheet.canyons.some(f=>f.id===row.feature.id))
    g.integrate(tileData)
    g.readyAtSpawn(true)
    assert.deepEqual(g.p,s.p,id)
    assert.equal(g.space.water(g.p,g.y),false,id)
    assert.deepEqual(g.space.safeSpot(g.p,.4,true,2),g.p,id)
    const survey=inspect(w,g.p).canyon
    assert.equal(survey.id,c.id)
    assert.equal(survey.place,positions[i])
    if(i!==0)assert.equal(Math.round(survey.depth),c.depth)
    assert.ok(Math.abs(g.y-survey.level-survey.rise)<.15)
  }
})

test('Meadow Way has a clear launch and a persistent garden fence, including a stranded older start',()=>{
  const state=tripState(files,'picket',false,53),land=new Land(new World(state.seed))
  const [i,j]=state.p.map(tile)
  const patches=[]
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)patches.push(land.generate(i+x,j+y,0,'coarse'))
  const resume=s=>{
    const g=new Game(s,{saved:s,mode:s.mode,nonce:s.nonce})
    for(const d of patches)g.integrate(structuredClone(d))
    g.readyAtSpawn(true)
    return g
  }
  for(const old of [false,true]){
    const start=structuredClone(state),id=start.driving
    if(old){
      start.p=[-3720937.522392641,8773157.375856124]
      start.vehicles[id].p=start.p.slice()
    }
    const g=resume(start),origin=g.p.slice()
    assert.equal(g.space.road(origin)?.name,'Meadow Way')
    assert.deepEqual(g.vehicles[id].p,origin)
    assert(!g.breaks.size)
    advance(g,1.34,{w:true})
    assert(dist(g.p,origin)>6&&g.vehicles[id].hp>90)
    assert(g.breaks.size>0)
    const back=resume(g.snapshot())
    assert.equal(back.driving,id)
    assert.deepEqual([...back.breaks.keys()],[...g.breaks.keys()])
    assert(dist(back.p,g.p)<.01)
  }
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


test('First broadcast repeats the Survival world with ordinary supplies and an independent slot',()=>{
  const a=tripState(files,'broadcast',true,211)
  const b=tripState(files,'broadcast',true,212)
  assert.equal(a.nonce,47)
  assert.equal(a.nonce,b.nonce)
  assert.notEqual(runId(a),runId(b))
  const fresh=new Game({...a,seed:a.seed},{mode:'survival',nonce:a.nonce,testKit:false})
  assert.equal(a.testKit,false)
  assert.deepEqual(a.rules,fresh.rules)
  assert.deepEqual(a.bag,fresh.bag)
  assert.equal(a.clock,fresh.clock)
  assert(!a.mission&&!a.partner)
  assert.equal(tripState(files,'broadcast',false,96).nonce,96)
})

function visitStreet(id){
  const saved=tripState(files,id,false,47)
  const g=new Game(saved,{mode:saved.mode,nonce:saved.nonce,saved})
  const land=new Land(new World(g.seed)),[i,j]=g.p.map(tile)
  for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++)g.integrate(land.generate(x,z,0,'explore'))
  g.readyAtSpawn(true)
  return g
}

test('After rush hour keeps the Loma Alta morning and parked cars, without civilian traffic',()=>{
  const g=visitStreet('rushhour')
  assert.equal(g.clock,480)
  assert(!g.space.water(g.p)&&!g.space.solid(g.p,g.y,.32))
  assert.ok(Object.keys(g.vehicles).length>0)
  const street=g.traffic
  assert.equal(street.cars.size,0)
  assert.equal(street.people.size,0)
  advance(g,1)
  assert.equal(street.cars.size+street.people.size,0)
})

test('Through the pass drives onto the actual N-297 tunnel floor from the viaduct',()=>{
  const g=visitStreet('viaduct'),car=g.vehicles[g.driving]
  const floor=g.space.publicFloor(g.p,g.y)
  assert.equal(floor?.kind,'viaduct')
  assert.equal(floor.id,files.viaduct.start.floor.id)
  assert.ok(Math.abs(floor.y-files.viaduct.start.floor.y)<.05)
  const start=car.p.slice()
  for(let i=0;i<300&&g.space.publicFloor(g.p,g.y)?.kind!=='tunnel';i++)advance(g,1/30,{w:true},30)
  assert(dist(car.p,start)>50)
  assert.equal(g.space.publicFloor(g.p,g.y)?.kind,'tunnel')
  assert.equal(car.hp,100)
  assert(!car.airborne)
  assert.equal(car.surface,'asphalt')
  assert.equal(g.snapshot().floor.id,g.space.publicFloor(g.p,g.y).id)
})

test('an album remembers the chosen trip per shelf, volume and family until closed',()=>{
  const data={card:'club',survival:false}
  const formations=[{model:'barchan-dune',family:'wind'},{model:'yardang',family:'wind'},{model:'adit',family:'human'}]
  const go=(cmd,key)=>browseAlbum(data,cmd,key,formations)
  go('pickCard','vesper')
  go('tripMode','survival')
  go('shelf','1')
  assert.equal(data.card,'forest')
  go('shelf','0')
  assert.equal(data.card,'vesper')
  go('volume','13')
  assert.equal(data.card,postcards.find(t=>t.shelf===13).id)
  go('shelf','17')
  const other=postcards.filter(t=>t.shelf===17).at(-1)
  go('pickCard',other.id)
  go('surveyCard')
  assert.equal(data.model,'barchan-dune')
  go('surveyCard','yardang')
  go('sectionCard')
  go('surveyFamily','adit')
  assert.equal(data.profile,false)
  go('surveyFamily','barchan-dune')
  assert.equal(data.model,'yardang')
  assert.equal(data.profile,true)
  go('volume','13')
  assert.equal(data.card,other.id)
  go('volume','0')
  assert.equal(data.card,'vesper')
  assert.equal(data.survival,true)
  assert.equal(data.model,undefined)
  const html=galleryHTML(data,files,formations)
  assert.match(html,/data-do="pickCard:vesper" aria-pressed="true"/)
  assert.match(html,/data-do="tripMode:survival" aria-pressed="true"/)
  assert.match(html,/data-do="visit:vesper"/)
  go('surveyCard')
  assert.equal(data.model,'yardang')
  assert.equal(data.profile,true)
  const fresh={}
  browseAlbum(fresh,'shelf','0',formations)
  assert.equal(fresh.card,'club')
})

test('switching between photo and section reveals the last selection without moving the whole sheet',()=>{
  const card={offsetTop:798,offsetHeight:80}
  const list={querySelector:()=>card,clientHeight:300,scrollHeight:888,scrollTop:0}
  const root={querySelector:()=>list}
  revealFormation(root)
  assert.ok(list.scrollTop>0&&list.scrollTop+list.clientHeight>=878)
  list.scrollTop=588
  revealFormation(root)
  assert.equal(list.scrollTop,588)
  card.offsetTop=5
  revealFormation(root)
  assert.ok(list.scrollTop<=5)
  revealFormation({querySelector:()=>null})
})

test('single-site families display field context and the current family name without a duplicate photograph',()=>{
  for(const [model,heading] of [['adit','Modified ground'],['lava-tube','Volcanic and geothermal']]){
    const card={model,heading,title:model,family:model,picture:'photo',seed:'Travel',rock:'rock',centre:[1,2],
      text:'Survey',change:'Look for the roof',needs:[],processes:['weathering']}
    const html=galleryHTML({model},files,[card])
    assert.equal(html.split('src="photo"').length,2)
    assert.match(html,/surveyOnly/)
    assert.doesNotMatch(html,/tripThumb/)
    assert.ok(html.includes('aria-hidden="true">'+heading+'</span>'))
    for(const cmd of ['surveyVisit:','surveyFly:'])assert.ok(html.includes(cmd+model))
  }
})

test('terrain sections disclose the displayed height scale and explain the dune in walking terms',()=>{
  const card={model:'barchan-dune',family:'wind',heading:'Wind and drylands',title:'Barchan dune',
    picture:'dune',seed:'Halcyon',centre:[5,6],rock:'sand',text:'Stoss',change:'Change',
    needs:['open fetch'],processes:['saltation'],span:297,rows:Array.from({length:97},(_,k)=>[k===48?27.8:0,0])}
  const html=galleryHTML({model:card.model},files,[card])
  for(const term of ['gentle windward','steep, sheltered','tips of the crescent','stoss'])assert.ok(html.includes(term))
  assert.ok(!html.includes('open fetch'))
  const section=sectionArt(card)
  for(const term of ['Distance 297 m','Elevation 27.8 m','Vertical range 27.8 m','Vertical scale ×2.54'])
    assert.ok(section.includes(term))
  assert.match(sectionArt({...card,span:594}),/Vertical scale ×5.08/)
  const equal={...card,span:576,rows:[[137,0],[0,0]]}
  assert.match(sectionArt(equal),/Vertical scale ×1.00/)
})

test('each building has two different photographs and launches at its surveyed point',()=>{
  const cards=venueCards(),photos=new Set()
  assert.equal(cards.length,100)
  assert.equal(cards.length,buildingVisits.size)
  assert.equal(new Set(cards.map(c=>c.id)).size,cards.length)
  assert.equal(new Set(cards.map(c=>c.text)).size,cards.length)
  for(const {id,title,group,text,point,seed,picture,inside} of cards){
    assert.ok(title&&group&&text&&seed,id)
    for(const [view,url] of [['approach',picture],['inside',inside]]){
      assert.ok(url.startsWith('data:image/webp;base64,'),id)
      const bytes=readFileSync(new URL('../assets/venues/'+id+'-'+view+'.webp',import.meta.url))
      assert.equal(bytes.toString('ascii',8,12),'WEBP')
      assert.equal(url.split(',')[1],bytes.toString('base64'),id)
      assert(!photos.has(url),id+' '+view)
      photos.add(url)
    }
    const visit=visitRun('building-'+id)
    assert.equal(visit.seed,seed)
    assert.equal(visit.mode,'explore')
    assert.deepEqual(visit.point,point)
    assert.notEqual(visit.point,point)
    assert.equal(visit.visit,'building-'+id)
    assert.ok(Number.isInteger(visit.nonce))
  }
  assert.equal(visitRun('building-unknown'),undefined)
})

test('the building picker remembers a visit per type, apart from landforms and ordinary trips',()=>{
  const data={card:'vesper',survival:true}
  const formations=[{model:'yardang',family:'wind'}]
  const cards=venueCards().map(c=>({...c,picture:c.id+'-front',inside:c.id+'-room'}))
  const go=(cmd,key)=>browseAlbum(data,cmd,key,formations,cards)
  const html=()=>galleryHTML(data,files,formations,cards)
  assert.match(html(),/data-do="buildingCard"/)
  go('surveyCard')
  go('sectionCard')
  go('buildingCard')
  assert.equal(data.building,cards[0].id)
  assert.equal(data.model,undefined)
  assert.equal(html().match(/<option value=/g).length,new Set(cards.map(c=>c.group)).size)
  go('buildingCard','friday')
  assert.match(html(),/src="friday-front"/)
  go('buildingView')
  assert.match(html(),/src="friday-room"/)
  go('buildingGroup','bunker')
  go('buildingCard','mall')
  go('buildingGroup','bell-gable')
  assert.equal(data.building,'friday')
  go('buildingGroup','bunker')
  assert.equal(data.building,'mall')
  assert.match(html(),/data-do="buildingVisit:mall"/)
  go('surveyCard')
  assert.equal(data.model,'yardang')
  assert.equal(data.profile,true)
  assert.equal(data.building,undefined)
  go('volume','0')
  assert.match(html(),/data-do="visit:vesper"/)
  assert.equal(data.survival,true)
  go('buildingCard')
  assert.equal(data.building,'mall')
  assert.match(html(),/src="mall-room"/)
  go('buildingView')
  for(const id of ['dairy','mill']){
    go('buildingCard',id)
    assert.ok(html().includes('data-do="buildingVisit:'+id+'"'))
  }
  assert.doesNotMatch(galleryHTML({card:'club'},files,formations),/buildingCard/)
})

test('a bunker and a mall in Northwick keep different titles through save, load and Continue',()=>{
  const cards=venueCards(),land=new Land(new World('Halcyon'))
  const names=[]
  for(const id of ['bunker','mall']){
    const key='building-'+id,options=visitRun(key),{seed,point}=options
    const g=new Game({seed,town:'Northwick',p:point,centre:point,yaw:0},options)
    g.integrate(land.generate(...point.map(tile),0,'explore'))
    positionVisit(g,key)
    const first=g.snapshot()
    const saved=validateSurvivor(first,seed)
    const resumed=new Game(saved,{mode:saved.mode,nonce:saved.nonce,saved})
    const entry=summary(resumed.snapshot())
    assert.equal(resumed.walkView,true)
    resumed.walkView=false
    assert.equal(validateSurvivor(resumed.snapshot(),seed).walkView,false)
    assert.throws(()=>validateSurvivor({...saved,walkView:'yes'},seed))
    assert.deepEqual(openAlbum(entry,cards),{card:'club',survival:false,building:id})
    assert.equal(entry.postcard,key)
    assert.equal(entry.id,runId(first))
    assert.equal(entry.town,'Northwick')
    names.push(savedTrip(entry,cards).title)
  }
  assert.deepEqual(names,['Underground bunker','Shopping mall'])
  assert.equal(savedTrip({postcard:'club'},cards).title,'Motor Club')
  assert.equal(savedTrip({postcard:'building-unknown'},cards),undefined)
  assert.equal(savedTrip({}),undefined)
  assert.deepEqual(openAlbum({postcard:'building-unknown'},cards),openAlbum(null,cards))
  assert.deepEqual(openAlbum({postcard:'club'},cards),{card:'club',survival:false})
})
