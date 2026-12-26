import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {buildOrder,orderCode} from '../src/coach/catalogue.js'
import {spawnCar} from '../src/exploration-cars.js'
import {Game} from '../src/game.js'
import {add,dist,facing,heading,sub,tile} from '../src/geo.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {items} from '../src/items.js'
import {trailBook,trailMenu} from '../src/letterbox/book.js'
import {reading} from '../src/letterbox/chart.js'
import {boxObjects} from '../src/letterbox/mesh.js'
import {prints,stores} from '../src/letterbox/prints.js'
import {scoutLetters} from '../src/letterbox/scout.js'
import {seekCover} from '../src/letterbox/shelter.js'
import {currentSheet,sheetAt,spacing} from '../src/letterbox/sites.js'
import {localHistory} from '../src/letterbox/stories.js'
import {tripState} from '../src/postcards.js'
import {action,keyAction} from '../src/server-actions.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Land} from '../src/tiles.js'
import {standardRules} from '../src/world-rules.js'
import {aimAt,flat,input} from './fixture.mjs'
import {complete,face,field,order,start,submit,wire} from './letterbox-fixture.mjs'

test('a survival walker can take a single flask instead of the normal parcel and drink it with ordinary provisions',()=>{
  const g=field(undefined,'survival')
  start(g)
  g.energy=0
  const weather=trailBook(g)
  assert.match(weather,/After 90 minutes outdoors/)
  assert.match(weather,/Energy 9%/)
  assert.match(weather,/Walking restores energy/)
  assert.doesNotMatch(weather,/Rest before a long walk/)
  g.energy=90
  submit(g,'read','blue')
  face(g,'tin')
  const coffee=order(g,'flask','tin'),stock=order(g,'pack','tin')
  assert.match(trailBook(g),/Pack Camp coffee/)
  const bag=wire(g.bag)
  g.bag.scrap=999
  assert.equal(action(g,coffee),false)
  assert.doesNotMatch(trailBook(g),/Pack Camp coffee/)
  g.bag=bag
  const water=g.bag.water
  assert.ok(action(g,coffee))
  assert.equal(action(g,stock),false)
  assert.equal(action(g,coffee),false)
  assert.equal(g.bag.brew,1)
  assert.equal(g.bag.water,water)
  assert.equal(g.trailBoxes.pages[0].choice,'flask')
  const copy=field(validateSurvivor(wire(g.snapshot())),'survival')
  assert.equal(copy.bag.brew,1)
  copy.energy=20;copy.warmth=30
  assert.ok(copy.use('brew'))
  assert.equal(copy.energy,20+items.brew.energy)
  assert.equal(copy.warmth,30+items.brew.warmth)
  assert.equal(copy.bag.brew,undefined)
  const free=field()
  start(free);submit(free,'read','red');face(free,'tin')
  assert.equal(action(free,order(free,'flask','tin')),false)
  assert.doesNotMatch(trailBook(free),/Pack Camp coffee|Check weather/)
  assert.throws(()=>validateSurvivor({...wire(free.snapshot()),trailBoxes:wire(g.trailBoxes)}),/trail boxes/)
})

test('the printed one-sign bearing is sufficient to reveal a hidden tin without consulting its coordinates',()=>{
  const g=field()
  const job=start(g)
  for(const k of ['red','blue']){
    const degrees=Number(reading(g,job[k].p,job.tin.p,true).slice(0,3))
    const u=facing(degrees*Math.PI/180)
    const miss=distance=>dist(add(job[k].p,u,distance),job.tin.p)
    const text=reading(g,job[k].p,job.tin.p,false)
    const [,lo,hi]=text.match(/ · (\d+)–(\d+) m/)
    assert.ok(miss((Number(lo)+Number(hi))/2)<5.2)
  }
  submit(g,'read','blue')
  const html=trailBook(g),hint=html.match(/From the sign to the tin<br>\s*(\d+)° \w+ · (\d+)–(\d+) m/)
  assert.ok(hint)
  const p=job.blue.p,axis=facing(+hint[1]*Math.PI/180),target=add(p,axis,(Number(hint[2])+Number(hint[3]))/2)
  for(let i=0;i<1200&&dist(g.p,target)>.28;i++){
    g.camYaw=heading(sub(target,g.p))
    g.update(1/24,{...input,w:true})
  }
  const objects=[];boxObjects(g,objects)
  const tin=objects.find(s=>s.k==='tin')
  assert.ok(tin)
  assert.ok(dist(tin.p,g.p)<6)
  assert.doesNotMatch(trailBook(g),/Map tin/)
})

test('scouting uses loaded dry ground, respects previous starts, preserves the active map pin and accepts a deliberate replacement',()=>{
  const g=field()
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    if(i===0&&j===0)continue
    const d=flat(i,j)
    d.env={biome:'wetland',name:'The north reed band'}
    g.integrate(d)
  }
  complete(g,0)
  g.marker=[0,30];g.route={name:'test'};g.directions={way:3}
  const view={},app={game:g,letterView:view,show:id=>{app.page=id}}
  trailMenu(app,()=>{},'boxScout')
  const scout=view.scout
  assert.ok(scout.routes.length&&scout.routes.length<=2)
  assert.deepEqual(g.marker,[0,30])
  const {sheet,trace,back}=scout.routes[0]
  assert.ok(!back&&trace.metres>75)
  assert.equal(sheet.kind,'marsh')
  assert.ok(dist(sheet.origin.p,g.trailBoxes.pages[0].origin.p)>=spacing)
  assert.equal(sheetAt(g,sheet.origin.p,sheet.origin.y).sheet.key,sheet.key)
  assert.match(trailBook(g,{},view),/Map start · Reed islands/)
  assert.equal(g.trailBoxes.job,undefined)
  assert.equal(action(g,order(g,'start',sheet.key)),false)
  trailMenu(app,()=>{},'boxLead','0/0')
  assert.equal(app.page,undefined)
  assert.ok(view.boxStatus.includes('Scout again'))
  trailMenu(app,()=>{},'boxScout')
  trailMenu(app,()=>{},'boxLead',scout.revision+'/0')
  assert.equal(app.page,'map')
  assert.deepEqual(g.marker,sheet.origin.p)
  assert.equal(g.route,null)
  assert.equal(g.directions,null)
  const before=g.marker.slice()
  g.p=sheet.origin.p;g.y=sheet.origin.y;g.updateContext()
  assert.ok(action(g,order(g,'start',sheet.key)))
  assert.equal(scoutLetters(g),undefined)
  assert.deepEqual(g.marker,before)
})

test('a genuine abbey shelter check shows local weather and an actual walk through the selected door',()=>{
  const id='abbey'
  const opening=JSON.parse(readFileSync(new URL('../assets/postcards/abbey.json',import.meta.url)))
  const s=tripState({[id]:{start:opening}},id,true,118)
  s.rules={...standardRules,population:0}
  const g=new Game(s,{mode:'survival',nonce:s.nonce,saved:s})
  const land=new Land(new World(s.seed))
  for(let i=tile(s.p[0]-74);i<=tile(s.p[0]+74);i++)for(let j=tile(s.p[1]-74);j<=tile(s.p[1]+74);j++)
    g.integrate(land.generate(i,j,0,'survival'))
  g.readyAtSpawn(true)
  const here=currentSheet(g)
  assert.ok(action(g,order(g,'start',here.sheet.key)))
  g.rain=.7
  const book=wire(g.trailBoxes),before=wire(g.snapshot())
  const cover=seekCover(g),view={cover},app={game:g,letterView:view,show:id=>{app.page=id}}
  assert.equal(cover.name,'Pilgrims’ Lodge')
  const html=trailBook(g,{},view)
  assert.match(html,/warmth\/h at rest/)
  assert.match(html,/Map entrance/)
  assert.match(html,/Review Condition/)
  assert.deepEqual(wire(g.snapshot()),before)
  g.space.blocked.add(cover.door)
  trailMenu(app,()=>{},'boxLead','cover')
  assert.equal(app.page,undefined)
  assert.equal(view.cover.site,undefined)
  g.space.blocked.delete(cover.door);view.cover=cover
  trailMenu(app,()=>{},'boxLead','cover')
  assert.equal(app.page,'map')
  assert.deepEqual(g.marker,cover.site.p)
  for(const target of cover.trace.points.slice(1)){
    for(let n=0;n<20&&dist(g.p,target)>.2;n++){
      g.camYaw=heading(sub(target,g.p))
      g.update(1/24,{...input,w:true})
    }
  }
  const door=g.space.nearby(g.p,'doors',2.6).find(d=>d.id===cover.door)
  assert.ok(door)
  aimAt(g,door.p,door.y+1)
  assert.equal(g.prompt?.action,'door')
  assert.ok(action(g,keyAction('KeyE',false,choiceIntent(g))))
  for(let i=0;i<15;i++)g.update(1/24,input)
  for(let i=0;i<25&&!g.room;i++)g.update(1/24,{...input,w:true})
  assert.equal(g.room?.name,cover.name)
  assert.deepEqual(g.trailBoxes,book)
})

test('ordinary cycling and motorcycle controls stay in front of nearby stamp choices',()=>{
  for(const kind of ['citybike','superbike']){
    const g=field()
    start(g)
    face(g,'red')
    const build=buildOrder('Light rain',kind)
    const {v,error}=spawnCar(g,build.variant,build.scheme,orderCode(build),'side')
    assert.ok(!error,error)
    g.updateContext()
    assert.equal(g.prompt?.item,v)
    assert.equal(g.prompt.action,'car')
    assert.ok(action(g,keyAction('KeyE',false,choiceIntent(g))))
    assert.ok(g.board?.bike)
    assert.equal(g.trailBoxes.job.mask,0)
    assert.equal(action(g,order(g,'read','red')),false)
  }
})

test('field settings vary the postmark and stock, even where one biome covers the whole journey',()=>{
  const g=field(),d=g.space.get(g.p)
  for(const [biome,kind,stock] of [
    ['tundra','cold','coat'],['upland','rise','bedroll'],['rainforest','canopy','herbs'],
    ['savanna','savanna','cloth'],['desert','scrub','water'],['wetland','marsh','line']
  ]){
    d.env.biome=biome
    assert.equal(currentSheet(g).sheet.kind,kind)
    assert.equal(stores(kind)[stock],kind==='scrub'?2:1)
  }
  for(const entry of Object.values(prints))assert.ok(items[entry.stock],entry.stock)
  const list=Array.from({length:9},(_,i)=>({kind:'wood',name:'The old post '+i}))
  const notes=list.map((_,i)=>localHistory(list,i,prints.wood.margin))
  assert.equal(new Set(notes).size,9)
  assert.ok(notes[1].includes('The old post 0')&&notes[1].includes('The old post 1'))
  assert.ok(notes[8].includes('The old post 0')&&notes[8].includes('The old post 8'))
})
