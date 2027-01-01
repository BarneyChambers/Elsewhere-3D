import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {add,basis,heading,sub,tile} from '../src/geo.js'
import {advance,aimAt,fillPockets} from './fixture.mjs'
import {bakeState,breakfast,counterGoods,covered,extra,stale,trayStatus} from '../src/bakery/stock.js'
import {bakeReading,breakfastLink,ovenStrip} from '../src/bakery/panel.js'
import {pantry} from '../src/bakery/pantry.js'
import {teaMenu} from '../src/food/tearoom.js'
import {items,recipeFor} from '../src/items.js'
import {renderCraft} from '../src/recipe-panel.js'
import {confirmRecipe,recipeQuote} from '../src/recipe-quote.js'
import {moveAmount} from '../src/transfer-plan.js'
import {stockFor} from '../src/local-stock.js'
import {withinReach} from '../src/vicinity.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {standardRules} from '../src/world-rules.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {CoopWorld} from '../src/coop-world.js'
import {checkpoint,restoreCheckpoint,validateCheckpoint} from '../src/coop-save.js'
import {action,menuAction} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {counterModel} from '../src/item-models/counter.js'
import {roomStock,roomBatch} from '../src/interior.js'
import {STRIDE,T} from '../src/mesh.js'
import {walkingGrid} from '../src/floor-space.js'
import {sample} from '../tools/interior-samples.js'

const wire=v=>JSON.parse(JSON.stringify(v))
const seed='Halcyon',p=[160.86236,462.42084],base='p0/0/0/ward/2l~aababb/lot1-2'
let sector
function shop({saved,mode='explore',power=-1}={}){
  sector??=new Land(new World(seed)).generate(...p.map(tile),0,'explore','coarse')
  const g=new Game({seed,p:sector.origin,centre:p,yaw:0,town:'Dartcombe'},
    {saved,mode,nonce:320812,testKit:false,rules:{...standardRules,population:0,power}})
  const data=structuredClone(sector)
  g.integrate(data)
  g.readyAtSpawn(true)
  if(!saved)g.clock=752
  const room=data.rooms.find(r=>r.id===base),plan=room.workplace.bakehouse
  const oven=room.fittings.find(f=>f.machine==='bakery')
  const counter=room.fittings.find(f=>f.stock===plan.stock)
  const stove=data.fixtures.find(f=>f.id===room.id+'/oven')
  const box=data.containers.find(f=>f.id===plan.drawer)
  const shelf=data.containers.find(f=>f.id===room.stockKeys[plan.stock])
  const bench=data.containers.find(f=>f.room===room.id&&f.fitting==='bench')
  function stand(f=box){
    const piece=f===stove?oven:counter
    g.p=basis(piece.p,piece.u)(f===box?.5:f===shelf?-.42:0,piece.d*.5+1.72)
    g.y=room.y
    aimAt(g,f.p,f.y)
    g.yaw=g.camYaw
    assert.equal(g.room?.id,base)
    assert.equal(g.prompt?.item?.id,f.id)
  }
  if(!saved)stand()
  return {g,data,room,plan,box,counter,oven,stove,bench,shelf,stand}
}
const snapshot=g=>validateSurvivor(wire(g.snapshot()))
const deliver=(g,box,id,n=1)=>assert.equal(moveAmount(g,box,id,n,true),n,id)

test('Dartcombe keeps its public bakery stock, recipes and till beside a separate empty bread box',()=>{
  const {g,room,plan,box,counter,shelf,stand,bench}=shop()
  assert.equal(plan.cases.length,6)
  assert.equal(plan.drawer,room.id+'/breadBox')
  assert.equal(box.storage,true)
  assert.equal(box.capacity,6)
  assert.deepEqual(stockFor(box,g.seedInt),{})
  assert.equal(shelf.id,base+'/shelf')
  assert.equal(shelf.counter,true)
  assert.equal(shelf.storage,undefined)
  assert.deepEqual(breakfast(room),['bread','yeastPinwheel','appleShrub'])
  assert(withinReach(g,box))
  const expected=choiceIntent(g)
  stand(shelf)
  assert.equal(g.interact(false,expected),false)
  assert.equal(g.cache[box.id],undefined)
  stand(box)
  let opened
  g.onPanel=(key,f)=>{opened={key,f}}
  g.interact()
  advance(g,1.45)
  assert.equal(opened?.key,'loot')
  assert.equal(opened.f.id,box.id)
  assert.deepEqual(g.cache[box.id],{})
  assert.equal(g.cache[shelf.id],undefined)
  const html=bakeReading(g,box)
  assert.match(html,/Morning tray · 0 \/ 3/)
  assert.match(html,/Room temperature/)
  for(const id of breakfast(room)){
    assert(html.includes('data-do="breakfast:'+id+'"'))
    assert(breakfastLink(g,box,id))
  }
  assert(!breakfastLink(g,box,'fire'))
  assert.equal(ovenStrip(g,'Sewing'),'')
  stand(shelf)
  g.reveal(shelf)
  assert.deepEqual(g.cache[shelf.id],stockFor(shelf,g.seedInt))
  assert.match(bakeReading(g,shelf),/brass frame/)
  assert.match(bakeReading(g,bench),/Deck oven/)
  assert.equal(moveAmount(g,shelf,'water',1,true),0)
  // The same registration point upstairs must operate another box.
  const upper=g.space.level(room,1),up=upper.containers.find(f=>f.fitting==='breadBox')
  assert(up&&up.id!==box.id&&upper.workplace.bakehouse.drawer===up.id)
  assert(!upper.workplace.bakehouse.oven)
  g.y=upper.y
  g.p=basis(counter.p,counter.u)(.43,1.38)
  g.updateContext()
  assert.equal(g.room?.id,upper.id)
  assert(!breakfastLink(g,box,'bread'))
  assert.equal(bakeReading(g,box),'')
  assert(!withinReach(g,box))
})

test('a real deck offers ordinary cooking over the full face, never through the body or after an outage',()=>{
  const {g,room,oven,stove,stand}=shop({mode:'survival',power:1})
  stand(stove)
  assert.equal(g.hob,stove)
  for(const h of [.52,1.12,1.71]){
    aimAt(g,stove.p,room.y+h)
    assert.equal(g.prompt?.item,stove)
  }
  let panel
  g.onPanel=(key,data)=>{panel={key,data}}
  g.interact()
  assert.deepEqual(panel,{key:'craft',data:{group:'Cooking',inspectItem:'bread',recipeCount:1}})
  assert(g.give('flour',1)&&g.give('yeast',1))
  const r=recipeFor('bread',g)
  const quote=recipeQuote(g,r)
  assert(!quote.reason&&quote.token)
  const page=renderCraft({group:'Cooking',selected:'bread',game:g},g)
  assert.match(page,/Deck oven/)
  assert.match(page,/data-do="recipe:yeastPinwheel"/)
  assert.match(page,/data-do="group:All"/)
  assert.match(page,/data-do="make:bread"/)
  const old=g.bag.water
  assert(confirmRecipe(g,'make',quote.token))
  assert(!confirmRecipe(g,'make',quote.token))
  assert.equal(g.bag.bread,2)
  assert.equal(g.bag.water,old-1)
  assert(!g.bag.yeast&&!g.bag.flour)
  assert.equal(g.perishable.bread,g.clock+items.bread.perish)
  g.p=basis(oven.p,oven.u)(0,-1.38)
  aimAt(g,stove.p,stove.y)
  assert(!g.canUseService(stove))
  assert.notEqual(g.prompt?.item,stove)
  stand(stove)
  g.clock=1440
  g.updateContext()
  assert(!g.atFire&&!g.hob)
  assert.match(g.prompt.label,/Deck oven · No power/)
  panel=null
  g.interact()
  assert.equal(panel,null)
  assert(g.give('powerStation',1)&&g.use('powerStation'))
  assert.equal(g.hob,stove)
  assert.ok(g.floorSupply[room.id]>g.clock)
  g.unlit={[room.id]:true}
  assert(g.atFire)
})

test('Dartcombe morning shift on foot from the door, around the cases, bake, return, pack and save',()=>{
  const {g,room,box,stove}=shop()
  const aisle=basis(room.door,room.u)
  const menu=breakfast(room)
  g.p=aisle(0,.87)
  assert(g.give('pack')&&g.use('pack'))
  for(const k of ['flour','yeast','flour','yeastSpread','butter','apple','maltVinegar','sugar'])assert(g.give(k),k)
  function walk(x,z){
    const p=aisle(x,z)
    for(let i=0;i<135;i++){
      const d=sub(p,g.p)
      if(Math.hypot(...d)<.073)return
      g.camYaw=g.yaw=heading(d)
      advance(g,1/60,{w:true})
      assert.equal(g.room?.id,base)
    }
    assert.fail('Blocked on the way to '+x+', '+z)
  }
  function open(f){
    let result
    aimAt(g,f.p,f.y)
    assert.equal(g.prompt?.item,f)
    g.onPanel=key=>{result=key}
    g.interact()
    advance(g,1.5)
    assert.equal(result,f===box?'loot':'craft')
  }
  const path=[[-3.71,1.8],[0,1.8],[0,7.03],[2.5,7.03],[2.5,10.45],[.28,10.45]]
  walk(0,1.8)
  walk(...path[0])
  open(box)
  assert.deepEqual(pantry(g,0).needed,{})
  assert.match(bakeReading(g,box),/Move to heat/)
  for(const waypoint of path.slice(1))walk(...waypoint)
  open(stove)
  for(const id of menu){
    const recipe=recipeFor(id,g)
    assert(confirmRecipe(g,'make',recipeQuote(g,recipe).token),id)
    assert.equal(g.bag[id],recipe.n)
  }
  for(const waypoint of path.slice(0,-1).reverse())walk(...waypoint)
  open(box)
  for(const id of menu)deliver(g,box,id)
  const copy=shop({saved:snapshot(g)})
  assert.equal(trayStatus(copy.g,copy.room),7)
  for(const id of menu){
    assert.equal(moveAmount(copy.g,copy.box,id,1),1)
    assert.equal(copy.g.bag[id],recipeFor(id,copy.g).n)
  }
  assert.equal(trayStatus(copy.g,copy.room),0)
})

test('a fully stocked pack still needs space for the drink and agrees with the ordinary quote',()=>{
  const {g,box}=shop()
  g.reveal(box)
  for(const id of ['apple','maltVinegar','sugar','thread'])assert(g.give(id,2),id)
  fillPockets(g)
  const quote=recipeQuote(g,recipeFor('appleShrub',g))
  assert.match(quote.reason,/Pockets full/)
  assert(bakeReading(g,box).includes(quote.reason))
  deliver(g,box,'thread',2)
  assert.match(bakeReading(g,box),/Ready to make/)
})

test('mixed dates, packing and spoilage change the visible tray without rendering mutating the stock',()=>{
  const {g,room,box}=shop()
  const [bread,bite,cup]=breakfast(room)
  g.reveal(box)
  for(const id of [bread,bite,cup]){
    assert(g.give(id,1))
    assert.match(bakeReading(g,box),new RegExp('data-do="stow:'+id+'"'))
    deliver(g,box,id)
    assert(!bakeReading(g,box).includes('data-do="stow:'+id+'"'))
  }
  assert.equal(trayStatus(g,room),7)
  assert.match(bakeReading(g,box),/Tray ready to pack/)
  assert.match(bakeReading(g,box),/Use within 16 h 00 min/)
  const initial=bakeState(g,room)
  assert.equal(bakeState(g,room,initial),initial)
  assert.notEqual(bakeState(g,room,initial,true),initial)
  const date=g.storedExpiry[box.id].bread
  g.clock+=30
  assert(g.give('bread',1))
  deliver(g,box,'bread')
  assert.deepEqual(g.storedExpiry[box.id].bread,[[date,1],[date+30,1]])
  assert.equal(trayStatus(g,room),7|extra)
  const saved=snapshot(g),copy=shop({saved})
  assert.equal(trayStatus(copy.g,copy.room),7|extra)
  assert.equal(moveAmount(copy.g,copy.box,'bread',1),1)
  assert.equal(copy.g.perishable.bread,date)
  assert.equal(trayStatus(copy.g,copy.room),7)
  assert.equal(moveAmount(copy.g,copy.box,'bread',1),1)
  assert.equal(trayStatus(copy.g,copy.room),6)
  g.clock=date+1
  const contents=structuredClone(g.cache[box.id])
  assert.equal(trayStatus(g,room),1|stale)
  const changed=bakeState(g,room,initial)
  assert.notEqual(changed,initial)
  assert.equal(changed.tray,1|stale)
  assert.equal(initial.tray,7)
  assert.deepEqual(g.cache[box.id],contents)
  g.checkStorage(box.id)
  assert.deepEqual(g.cache[box.id],{bread:1,spoiled:3})
  assert.equal(bakeState(g,room,changed),changed)
  assert.match(bakeReading(g,box),/Spoiled food/)
})

test('the local card and drawing share all sixteen complete menu pairs and use actual recipes and models',()=>{
  const {g,room,box,plan}=shop()
  g.reveal(box)
  assert.equal(Object.keys(teaMenu).length,16)
  assert(counterGoods.length<=64)
  for(const id of counterGoods.slice(3)){
    const mesh=counterModel(id,true)
    assert(mesh?.indices.length,id)
    for(let j=1;j<mesh.data.length;j+=STRIDE)assert(mesh.data[j]<=.193,id)
  }
  const notes=new Set()
  for(const [code,[cup,bite]] of Object.entries(teaMenu)){
    room.marketRegion=code
    const wanted=breakfast(room)
    assert.deepEqual(wanted,['bread',bite,cup])
    g.cache[plan.drawer]={bread:1,[bite]:1,[cup]:1}
    const html=bakeReading(g,box)
    notes.add(html.match(/bakeNote" dir="auto">([^<]+)/)[1])
    for(const id of wanted){
      assert.equal(recipeFor(id,g).skill,'cook')
      assert(html.includes(items[id].name))
      const mesh=counterModel(id,true)
      for(let j=1;j<mesh.data.length;j+=STRIDE)assert(mesh.data[j]+1.131<1.29,id+' clears upper tray')
    }
    assert.equal(trayStatus(g,room),7)
  }
  assert.equal(notes.size,16)
})

test('a bakery draw sees only already opened stacks and dates and stays inside the workplace budgets',()=>{
  const {g,room,plan,box,shelf}=shop()
  g.peekLoot=()=>assert.fail('The renderer cannot examine an unopened container')
  g.checkStorage=()=>assert.fail('The renderer cannot age storage')
  const sealed=bakeState(g,room)
  assert.equal(sealed.cases[plan.stock],-1)
  for(let i=0;i<500;i++)assert.equal(bakeState(g,room,sealed),sealed)
  assert(!Object.hasOwn(g.cache,shelf.id))
  g.cache[shelf.id]={bread:1,pie:1}
  const known=bakeState(g,room,sealed)
  g.cache[shelf.id]={bread:1}
  const less=bakeState(g,room,known)
  assert.notEqual(known.cases,less.cases)
  g.cache[shelf.id]={}
  const empty=bakeState(g,room,less)
  assert.equal(empty.cases[plan.stock],0)
  g.cache[box.id]={bread:1,appleShrub:1,yeastPinwheel:1}
  for(const stock of plan.cases)g.cache[room.stockKeys[stock]]={bread:1,eggs:1,pastry:1,pie:1}
  const mesh=opts=>roomBatch(room,false,undefined,0,roomStock(room,g.cache),{...opts,bakery:bakeState(g,room,null,opts.reduced)})
  const full=mesh({}),dark=mesh({outage:true,dark:true}),reduced=mesh({reduced:true}),coarse=mesh({coarse:true,reduced:true})
  assert(full.indices.length<65000*3)
  assert(coarse.indices.length<10500*3)
  assert(coarse.indices.length<reduced.indices.length&&reduced.indices.length<full.indices.length)
  const light=m=>m.data.reduce((n,v,i)=>n+Number(i%STRIDE===8&&v===T.light),0)
  assert(light(full)>light(dark))
  for(const m of [full,dark,reduced,coarse]){
    assert(m.data.every(Number.isFinite))
    assert(m.indices.every(i=>i<m.data.length/STRIDE))
  }
  assert.equal(bakeState(g,room).tray,7)
  assert(!bakeState(g,{workplace:{kind:'butcher'}}))
})

test('across the eighty inspection floors the fitted service point has a walkable reach in every layout',()=>{
  const layouts=new Set()
  for(let i=0;i<80;i++){
    const {room:r,door}=sample('bakery',i),plan=r.workplace.bakehouse
    const grid=walkingGrid(r,add(r.door,door.out,-.87))
    assert(grid.walk(r.fittings,r.pockets))
    const piece=r.fittings.find(f=>f.type==='displayCase'&&f.stock===plan.stock)
    assert(piece&&plan.drawer===r.id+'/breadBox')
    const aisle=grid.approach(piece)
    assert(aisle)
    assert(grid.approach(piece,.502)||grid.landing(aisle,plan.p,piece),r.id+' '+i)
    layouts.add(r.workplace.system)
  }
  assert.equal(layouts.size,3)
})

test('browser partners keep their own bread and dates when sharing shelves or handing over leadership',()=>{
  const a=shop(),b=shop()
  for(const {g,box} of [a,b])g.reveal(box)
  assert(a.g.give('bread',1)&&b.g.give('pie',1))
  deliver(a.g,a.box,'bread')
  deliver(b.g,b.box,'pie')
  a.g.cache[a.shelf.id]={sugar:1}
  const peer=g=>({p:g.p,y:g.y,name:'Baker',paused:false})
  let sent
  const guest=new CoopWorld(b.g,{host:false,send(){}})
  const host=new CoopWorld(a.g,{host:true,send:packet=>{sent=wire(packet);guest.receive(sent)}})
  guest.update(.13,peer(a.g))
  host.update(.13,peer(b.g))
  assert(sent.stock.some(([key])=>key===a.shelf.id))
  assert(!sent.stock.some(([key])=>key===a.box.id))
  assert.deepEqual(b.g.cache[b.box.id],{pie:1})
  assert.deepEqual(b.g.cache[b.shelf.id],{sugar:1})
  const one=checkpoint(a.g,true),two=checkpoint(b.g,false),id=a.box.id
  assert(!Object.hasOwn(one.shared.cache,id))
  assert(!Object.hasOwn(one.shared.storedExpiry,id))
  assert.deepEqual(one.personal.cache[id],{bread:1})
  assert.deepEqual(two.personal.cache[id],{pie:1})
  const back=restoreCheckpoint(b.g,wire(two.personal),wire(one.shared))
  assert.deepEqual(back.cache[id],{pie:1})
  assert.deepEqual(back.storedExpiry[id],two.personal.storedExpiry[id])
  assert.throws(()=>validateCheckpoint(a.g,null,{...one.shared,cache:{[id]:{bread:1}}}))
})

test('dedicated stock and exact source checks reject stale, wrong-case, duplicate and overweight transfers',()=>{
  const {g,box,shelf,room,stand}=shop()
  assert(g.give('bread',1))
  const put=menuAction('stow','bread',box)
  assert(!action(g,put))
  g.openLoot(box)
  assert(!action(g,menuAction('stow','bread',shelf)))
  assert(action(g,put))
  assert(!action(g,put))
  const client=shop()
  client.g.serverReplica=true
  assert.equal(trayStatus(client.g,client.room),covered)
  const frame=wire(makeFrame(g))
  assert.equal(frame.panel.data.fitting,'breadBox')
  assert.equal(frame.panel.data.capacity,box.capacity)
  assert(applyFrame(client.g,frame,{}))
  assert.equal(trayStatus(client.g,client.room),1)
  assert.equal(client.g.storedExpiry[box.id].bread,g.storedExpiry[box.id].bread)
  client.stand(client.stove)
  assert.equal(trayStatus(client.g,client.room),covered)
  g.cache[box.id].flour=20
  const before=g.bag.water
  assert(!action(g,menuAction('stow','water',box)))
  assert.equal(g.bag.water,before)
  delete g.cache[box.id].flour
  const take=menuAction('take','bread',box)
  g.p=room.center
  g.updateContext()
  assert(!action(g,take))
  stand()
  assert(action(g,take))
  assert(!action(g,take))
})

test('a shared last bag of flour cannot cover two batches, but one bake can also supply olive toast',()=>{
  const {g,room,box}=shop()
  g.reveal(box)
  assert(g.give('flour',1))
  const before=pantry(g,0)
  assert.deepEqual(before.conflicts,{flour:1})
  assert.match(bakeReading(g,box),/For all three, bring extra Baker’s flour × 1/)
  assert(g.give('flour',1))
  assert.deepEqual(pantry(g,0).conflicts,{})
  room.marketRegion='es'
  assert(!pantry(g,0).needed.bread)
  assert(g.give('bread',1))
  assert.equal(pantry(g,0).needed.bread,1)
  deliver(g,box,'bread')
  const one=pantry(g,trayStatus(g,room))
  assert.equal(one.needed.bread,1)
  assert.equal(one.places.length,0,'the only loaf is already spoken for')
  assert(g.give('bread',1))
  deliver(g,box,'bread')
  assert.equal(pantry(g,trayStatus(g,room)).places[0].list.bread,1)
})

test('pantry bearings share the fridge clock and never roll unseen supplies or read a different shop or floor',()=>{
  const {g,room,box,data,shelf}=shop()
  g.reveal(box)
  const fridge=data.containers.find(f=>f.room===room.id&&f.fitting==='fridge')
  const up=g.space.level(room,1)
  g.cache[up.id+'/shelf']={bread:4}
  g.cache[fridge.id]={butter:2}
  g.fridges[fridge.id]={checked:g.clock-120}
  g.storedExpiry[fridge.id]={butter:[[g.clock-96,1],[g.clock-60,1]]}
  const prior=wire([g.cache,g.fridges,g.storedExpiry])
  g.peekLoot=()=>assert.fail('never roll supplies from a hint')
  const seen=pantry(g,0)
  assert.equal(seen.places.length,1)
  assert.equal(seen.places[0].f.id,fridge.id)
  assert.deepEqual(seen.places[0].list,{butter:1})
  assert.match(bakeReading(g,box),/Seen on this floor/)
  assert.deepEqual(wire([g.cache,g.fridges,g.storedExpiry]),prior)
  assert(!Object.hasOwn(g.cache,shelf.id))
  g.checkStorage(fridge.id)
  assert.deepEqual(g.cache[fridge.id],{butter:1,spoiled:1})
  assert.deepEqual(pantry(g,0).places[0].list,{butter:1})
  g.clock+=121
  assert.equal(pantry(g,0).places.length,0)
  assert.equal(pantry(g,7),undefined)
  assert.equal(pantry(g,covered),undefined)
})
