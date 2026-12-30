import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {boatSites} from '../Elsewhere/src/boat-sites.js'
import {surveyWater} from '../Elsewhere/src/boat-water.js'
import {coastalPlaces,waterfront} from '../Elsewhere/src/coast.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,bounds,centerBox,dist,heading,normal,pad,sub,tile,tileAt} from '../src/geo.js'
import {boatSpawns,berthOrder} from '../src/boat-sites.js'
import {boatClearance,boatLanding} from '../src/boat-water.js'
import {boatAction,boatBook} from '../src/boats/book.js'
import {inspectBerth,checkedStep} from '../src/boats/landing.js'
import {boardBoat,exitBoat} from '../src/boats/gameplay.js'
import {atDestination} from '../src/itinerary.js'
import {rememberTrip,returnTrips} from '../src/map-return.js'
import {boatCode,boatOrder} from '../src/boats/catalogue.js'

// The inspected pair is the committed channel with its real atlas pin.
// Packaged play supplies the installed version and pin from separate fields.
const atlas='772f649d149312d1b16ad56086ea0d5ca19c7ff2'
const release={generator:GENERATOR_ID,atlas,source:'d420bbb92f4e206482925aa24d5033d5075c9c39'}
const pair={...release,pin:atlas}

function pier(seed,reverse){
  const world=new World(seed,{cacheScale:.05})
  const bay=coastalPlaces(world).find(f=>f.form==='bay')
  const piers=waterfront(world,bay).filter(f=>f.kind==='line'&&f.tags.man_made==='pier')
  const choices=boatSites(world,pad(bounds(piers.flatMap(f=>f.p)),14))
    .filter(s=>s.gate&&berthOrder(s)?.key==='dinghy')
  const source=choices.find(b=>b.site==='marina')??choices[0]
  const land=new Land(world),space=new Space(),keys=[]
  const [x,z,a,b]=centerBox(source.p,75)
  for(let i=tile(x);i<=tile(a);i++)for(let j=tile(z);j<=tile(b);j++)keys.push([i,j])
  const sectors=(reverse?keys.reverse():keys).map(([i,j])=>land.generate(i,j,0,'explore','coarse',0))
  for(const d of sectors)space.add(structuredClone(d))
  const spawn=boatSpawns(space,space.get(source.p)).find(row=>row.id===source.id)
  const p=spawn.boarding.p,yaw=heading(sub(spawn.p,p))
  function open(saved){
    const start=saved??{p,centre:p,yaw,seed,town:bay.name}
    const g=new Game(start,{mode:'explore',testKit:false,nonce:saved?.nonce,saved})
    for(const d of sectors)g.integrate(structuredClone(d))
    g.readyAtSpawn(false)
    g.updateContext()
    return g
  }
  const g=open(),boat=g.boats.get(spawn.id)
  assert.equal(g.prompt?.item,boat)
  assert.equal(g.prompt.action,'helm')
  const at=g.space.get(boat.p).boatSites.find(row=>row.id===boat.id)
  const water=surveyWater(world,boat.p)
  assert.equal(water.kind,'sea')
  return {g,boat,at,open,spawn,water}
}

async function inspect(seed,reverse){
  const {g,boat,at,open,spawn,water}=pier(seed,reverse)
  const app={game:g,group:'Boats',panelId:'journal',show(id,options){this.target={id,options}}}
  const paint=()=>boatBook(app,g)
  const before=g.snapshot()
  const view=inspectBerth(g,boat,pair)
  assert.equal(view.receipt.cell,boat.id)
  assert.equal(view.receipt.rootEdge,at.gate.id)
  assert.deepEqual(view.step,spawn.boarding.p)
  assert.ok(view.receipt.depthMm<=Math.floor(at.depth*1000)&&view.receipt.depthMm<=water.depth*1000)
  assert.equal(view.receipt.requiredMm,Math.ceil(boat.plan.draft*1000)+300)
  assert.ok(view.receipt.stepMm<=1250&&view.receipt.shoreWalk)
  assert.deepEqual(checkedStep(g,view,pair),view.step)
  assert.deepEqual(g.snapshot(),before)
  assert.equal(boatClearance(g.space,boat.p,boat.yaw,boat.plan).reason,'obstacle')
  assert.equal(boatLanding(g.space,boat.p,boat.yaw,boat.plan),null)
  assert.match(paint(),/Mark dry step/)
  assert.match(paint(),/minimum depth/)
  assert.equal(app.boatBook.pier.boat,boat)
  const original=app.boatBook.pier
  const keep=[1,2],route={to:keep}
  g.marker=keep;g.route=route;g.routePlan=route
  function preserved(){
    assert.equal(g.marker,keep)
    assert.equal(g.route,route)
    assert.equal(g.routePlan,route)
    assert.equal(app.target,undefined)
  }

  // A stale or different world cannot act on a previously rendered button.
  for(const damaged of [{...pair,pin:'b'.repeat(40)},{...pair,source:'d'.repeat(40)},
    {...pair,generator:'other'},null]){
    assert.equal(checkedStep(g,original,damaged),undefined)
  }
  globalThis.GAME_FILES.atlasPin='f'.repeat(40)
  await boatAction(app,'step',paint)
  assert.doesNotMatch(paint(),/Mark dry step/)
  preserved()
  globalThis.GAME_FILES.atlasPin=atlas
  paint()
  app.online=true
  await boatAction(app,'step',paint)
  assert.doesNotMatch(paint(),/Mark dry step/)
  preserved()
  app.online=false
  paint()
  const sector=g.space.get(boat.p),owner=sector.seed
  sector.seed=owner+1
  assert.equal(inspectBerth(g,boat,pair),undefined)
  await boatAction(app,'step',paint)
  preserved()
  sector.seed=owner

  const walk=add(at.edge,normal(at.u),-at.side*2)
  const wall={type:'wall',id:'barrier',p:walk,u:at.u,w:4,d:.32,h:2,y:0}
  paint()
  const old=app.boatBook.pier
  g.structures.push(wall)
  g.reindex()
  assert.ok(g.space.solid(walk,0,.32))
  assert.equal(inspectBerth(g,boat,pair).reason,'return')
  await boatAction(app,'step',paint)
  assert.match(paint(),/No clear step/)
  assert.doesNotMatch(paint(),/Mark dry step/)
  assert.equal(app.boatBook.pier.boat,boat)
  preserved()
  const other=app.boatBook.other
  if(other){
    assert.notEqual(other.boat,boat)
    assert.ok(other.receipt.shoreWalk)
    assert.match(paint(),/Mark another boat/)
    await boatAction(app,'otherStep',paint)
    assert.deepEqual(g.marker,other.step)
    assert.equal(g.space.water(g.marker),false)
    g.marker=keep;g.route=route;g.routePlan=route;app.target=undefined
  }
  g.structures.pop()
  g.reindex()
  assert.equal(checkedStep(g,old,pair),undefined)

  // A different hull, even one placed after the panel opened, still blocks.
  const near={...boat,id:boat.id+'/other',p:add(boat.p,boat.u,3)}
  paint()
  g.boats.set(near.id,near)
  assert.equal(inspectBerth(g,boat,pair).reason,'approach')
  await boatAction(app,'step',paint)
  preserved()
  g.boats.delete(near.id)
  const position=boat.p
  paint()
  boat.p=add(boat.p,boat.u,1)
  assert.equal(inspectBerth(g,boat,pair),undefined)
  await boatAction(app,'step',paint)
  preserved()
  boat.p=position

  const prior=at.depth
  const limit=view.receipt.requiredMm
  at.depth=(limit-10)/1000
  assert.equal(inspectBerth(g,boat,pair).reason,'shallow')
  assert.match(paint(),/Too shallow/)
  assert.doesNotMatch(paint(),/Mark dry step/)
  preserved()
  at.depth=limit/1000
  assert.equal(inspectBerth(g,boat,pair).receipt.spareMm,0)
  at.depth=prior
  assert.match(paint(),/Mark dry step/)
  await boatAction(app,'step',paint)
  assert.deepEqual(app.target,{id:'map',options:{fieldMark:true}})
  assert.equal(g.route,null)
  assert.equal(g.routePlan,null)
  assert.deepEqual(g.marker,view.step)
  assert.notEqual(g.marker,app.boatBook.pier.step)
  assert.equal(g.space.water(g.marker),false)
  assert.ok(dist(g.marker,boat.p)>boat.plan.beam/2)

  assert.equal(boardBoat(g,boat),true)
  assert.equal(atDestination(g),false,'a helm inside the three metre waypoint radius is still on the water')
  assert.equal(atDestination({...g,marker:boat.p}),true,'an ordinary open-water waypoint still arrives')
  assert.deepEqual(inspectBerth(g,g.helm,pair).step,view.step)
  const snapshot=JSON.parse(JSON.stringify(g.snapshot()))
  const again=open(snapshot)
  assert.equal(again.helm.id,boat.id)
  assert.deepEqual(again.marker,view.step)
  assert.equal(atDestination(again),false)
  assert.deepEqual(inspectBerth(again,again.helm,pair).receipt,view.receipt)
  assert.equal(checkedStep(again,view,pair),undefined)
  assert.ok(exitBoat(again))
  assert.equal(again.swimming,false)
  assert.deepEqual(again.p,view.step)
  assert.equal(again.space.water(again.p),false)
  assert.ok(atDestination(again))
  assert.equal(atDestination({...again,swimming:true}),false)
  again.space.remove(tileAt(view.step))
  assert.equal(checkedStep(again,inspectBerth(g,g.helm,pair),pair),undefined)
  return {seed,otherStep:other?.receipt.cell??null,gate:at.gate.id,chartDepth:water.depth,berth:at.depth,reading:view.receipt,marker:g.marker,ashore:again.p}
}

test('a fresh Boat Yard shows the checked boat, keeps a chosen design and remembers the dry step by name',async()=>{
  const previous=globalThis.GAME_FILES
  globalThis.GAME_FILES={atlasPin:atlas,release}
  try{
    const {g,boat}=pier('00',false)
    const app={game:g,panelId:'journal',group:'Boats',show(){}}
    const paint=()=>boatBook(app,g)
    assert.ok(paint().includes('#boat='+boatCode(boat.order)),'the first preview matches the nearby hull and finish')
    assert.equal(app.lastBoat,undefined)
    const chosen=boatOrder(33,{key:'skiff'})
    app.lastBoat=chosen
    app.boatBook=null
    assert.ok(paint().includes('#boat='+boatCode(chosen)))
    assert.equal(app.boatBook.pier.boat,boat)
    await boatAction(app,'pick-trimaran',paint)
    assert.equal(app.boatBook.order.key,'trimaran')
    const old=g.marker=[1,2]
    rememberTrip(g,'Old destination')
    g.navigator={path:[old]}
    g.resumeRoute={marker:old,mode:'walk'}
    await boatAction(app,'step',paint)
    assert.equal(g.navigator,null)
    assert.equal(g.resumeRoute,null)
    assert.ok(rememberTrip(g).includes(boat.plan.name))
    assert.match(rememberTrip(g),/dry step/i)
    assert.ok([...returnTrips(g)].some(trip=>trip.name==='Old destination'))
    assert.equal(app.boatBook.order.key,'trimaran')
  }finally{
    if(previous===undefined)delete globalThis.GAME_FILES
    else globalThis.GAME_FILES=previous
  }
})

test('the Boat Yard checks a live dry pier, refusals keep the old marker and a restored helm lands on the same step',async t=>{
  const previous=globalThis.GAME_FILES
  globalThis.GAME_FILES={atlasPin:atlas,release}
  try{
    const rows=[]
    for(const seed of ['0','00'])rows.push(await inspect(seed,false))
    for(const row of rows.reverse()){
      assert.deepEqual(await inspect(row.seed,true),row)
      t.diagnostic('PIER_RETURN '+JSON.stringify(row))
    }
    assert.notEqual(rows[0].gate,rows[1].gate)
  }finally{
    if(previous===undefined)delete globalThis.GAME_FILES
    else globalThis.GAME_FILES=previous
  }
})
