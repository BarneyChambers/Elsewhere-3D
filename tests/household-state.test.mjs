import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {View} from '../src/renderer.js'
import {standardRules} from '../src/world-rules.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {applyFrame,encodeFrame} from '../src/server-frame.js'
import {action} from '../src/server-actions.js'
import {CoopWorld} from '../src/coop-world.js'
import {fits,packing} from '../src/packing.js'
import {vicinity} from '../src/vicinity.js'
import {groundName} from '../src/stock/loose.js'
import {panel} from '../src/panels.js'
import {insulation} from '../src/climate.js'
import {householdState,wardrobePlan,searchedWardrobe} from '../src/household/packing.js'
import {pressReading} from '../src/household/reading.js'
import {layerDifference,wardrobeNote} from '../src/household/comparison.js'
import {pressWear,swapButton} from '../src/household/swap.js'
import {advance,aimAt} from './fixture.mjs'

const seed='Salt-1XQQGTC',block=new Land(new World(seed)).generate(0,1,0,'survival','coarse')
const potter=[61.39015403433098,127.40950053522897]
const guest=[35.6758391841782,151.095651652139]
const wire=data=>JSON.parse(JSON.stringify(data))
function at(p=potter,saved){
  const start={seed,town:'Louvault',p,centre:p,yaw:0}
  const g=new Game(start,{mode:'survival',nonce:320812,testKit:false,rules:{...standardRules,population:0},saved})
  const sector=structuredClone(block)
  g.integrate(sector)
  g.readyAtSpawn(true)
  const base=g.space.room(p),room=g.space.level(base,p===potter?2:1)
  const f=room.containers.find(c=>c.fitting==='wardrobe'&&Math.hypot(p[0]-c.p[0],p[1]-c.p[1])<2)
  if(!saved){g.p=p.slice();g.y=room.y}
  aimAt(g,f.p,f.y)
  g.yaw=g.camYaw
  assert.equal(g.room,room)
  const state=(previous,reduced)=>householdState(g,room,previous,reduced)
  const bay=scene=>scene.bays.find(b=>b.plan.id===f.id)
  return {g,f,base,room,sector,state,bay}
}

test('the real reach animation opens a fitted cabinet exactly once and its mesh stays cached between changes',()=>{
  const {g,f,room,base,sector,bay}=at()
  const v=Object.assign(Object.create(View.prototype),{origin:sector.origin,quality:2,count:0,
    interiors:new Map(),flightFloors:new WeakMap(),scene:new Scene(),
    tiles:new Map([[sector.key,{d:{rooms:[base]},group:{visible:true}}]])})
  const draw=()=>{v.count++;v.roomDetails(g,[]);return v.interiors.get(room)}
  const searched=g.stats.searched,preview=g.peekLoot
  g.peekLoot=()=>assert.fail('rendering tried to preview the wardrobe')
  const before=draw(),plan=bay(before.household).plan
  assert.equal(plan.activity,'ceramics')
  assert.equal(plan.phase,1)
  assert.equal(plan.f.type,'wardrobe')
  assert.equal(plan.bed.type,'bed')
  assert.equal(bay(before.household).goods,null)
  for(let i=0;i<5;i++)assert.equal(draw(),before)
  assert.equal(groundName(g,f),'Wardrobe')
  assert.equal(g.prompt.item,f)
  assert.match(g.prompt.label,/Wardrobe/)
  assert.equal(pressReading(g,f),'')
  assert(!Object.hasOwn(g.cache,f.id))
  g.peekLoot=preview
  const seen=vicinity(g).find(entry=>entry.f===f)
  assert(seen?.bag.found_satinShirt)
  assert.equal(draw(),before)
  assert(!Object.hasOwn(g.cache,f.id))
  let opened
  g.onPanel=(id,source)=>{opened={id,source}}
  g.interact()
  assert.equal(draw(),before)
  advance(g,1.2)
  assert.deepEqual(opened,{id:'loot',source:f})
  assert.equal(g.stats.searched,searched+1)
  const after=draw(),stock=bay(after.household)
  assert.notEqual(after.mesh,before.mesh)
  assert.equal(draw(),after)
  assert.equal(stock.plan,plan)
  assert.deepEqual(stock.goods.map(o=>o.key),['found_satinShirt','found_tightPants'])
  assert.equal(stock.goods[0].color,g.storedFabrics[f.id].found_satinShirt.color)
  assert.equal(g.transfer(f,'found_satinShirt'),1)
  const partial=draw()
  assert.notEqual(partial.mesh,after.mesh)
  assert.deepEqual(bay(partial.household).goods,[stock.goods[1]])
  assert.equal(draw(),partial)
  v.quality=0
  const low=draw()
  assert(low.household.reduced)
  assert.deepEqual(bay(low.household).goods,[stock.goods[1]])
  assert.equal(draw(),low)
  assert.equal(g.transfer(f,'found_tightPants'),1)
  const empty=draw()
  assert.notEqual(empty.mesh,low.mesh)
  assert.deepEqual(bay(empty.household).goods,[])
  assert.equal(draw(),empty)
  assert.equal(g.stats.searched,searched+1)
})

test('a lodger keeps their own things after leaving a shared floor, saving and regenerating the building',()=>{
  const {g,f,bay,state,room}=at(guest)
  const original=bay(state()).plan
  assert(original.f.wing&&original.f.wing===original.bed.wing)
  assert.equal(original.activity,'travel')
  assert.equal(original.phase,2)
  assert.equal(original.people,1)
  assert.equal(wardrobePlan(g,f),original)
  assert(!searchedWardrobe(g,f))
  g.reveal(f)
  assert.equal(g.transfer(f,'found_jumper'),1)
  const partial=bay(state())
  assert.equal(partial.goods.length,2)
  assert.match(pressReading(g,f),/Ask for me at the pier/)
  const copy=at(guest,validateSurvivor(wire(g.snapshot())))
  const restored=copy.bay(copy.state())
  assert.deepEqual(restored.goods,partial.goods)
  assert.equal(restored.plan.seed,original.seed)
  assert.equal(restored.plan.bed.wing,original.bed.wing)
  assert.equal(pressReading(g,f),pressReading(copy.g,copy.f))
  const stale={...f,room:room.id+'/elsewhere'}
  assert.equal(pressReading(g,stale),'')
  assert.equal(wardrobeNote(g,stale,'vest'),'')
  assert.equal(pressReading(g,{...f,fitting:'fridge'}),'')
  for(const id of Object.keys(copy.g.cache[f.id]))assert.equal(copy.g.transfer(copy.f,id),1)
  const empty=at(guest,validateSurvivor(wire(copy.g.snapshot())))
  assert.deepEqual(empty.bay(empty.state()).goods,[])
  assert.equal(empty.bay(empty.state()).plan.seed,original.seed)
  assert.notEqual(empty.g.prompt?.item.id,f.id)
  assert(!Object.hasOwn(empty.g.storedFabrics,f.id))
  assert.deepEqual(Object.keys(empty.g.cache[f.id]),[])
})

test('dedicated stock pages erase predictions and carry partial dyes, empty slots and late joins',()=>{
  const server=at(),client=at(),tx={},rx={}
  const g=client.g,key=client.f.id
  g.serverReplica=true
  g.cache[key]={coat:1}
  const predicted=client.state()
  const transmit=()=>{
    const frame=JSON.parse(encodeFrame(server.g,tx).raw)
    assert(applyFrame(g,frame,rx))
    return frame
  }
  transmit()
  const closed=client.state(predicted)
  assert.equal(client.bay(closed).goods,null)
  assert(!searchedWardrobe(g,client.f))
  server.g.reveal(server.f)
  const full=transmit(),shown=client.state(closed)
  assert.deepEqual(client.bay(shown).goods,server.bay(server.state()).goods)
  assert.equal(server.g.transfer(server.f,'found_tightPants'),1)
  transmit()
  const partial=client.state(shown)
  assert.notEqual(partial,shown)
  assert.deepEqual(client.bay(partial).goods,server.bay(server.state()).goods)
  assert(!applyFrame(g,full,rx))
  assert.equal(client.state(partial),partial)
  assert.equal(server.g.transfer(server.f,'found_satinShirt'),1)
  transmit()
  assert.deepEqual(client.bay(client.state(partial)).goods,[])
  const late=at()
  late.g.serverReplica=true
  assert(applyFrame(late.g,JSON.parse(encodeFrame(server.g,{}).raw),{}))
  assert.deepEqual(late.bay(late.state()).goods,[])
})

test('untouched floors cache geometry, in-place dye changes repaint it, and an old address ages only once',()=>{
  const {g,f,bay,state}=at()
  g.reveal(f)
  const current=state()
  g.cache[f.id]=structuredClone(g.cache[f.id])
  g.storedFabrics[f.id]=structuredClone(g.storedFabrics[f.id])
  g.cache.elsewhere={coat:1}
  for(let i=0;i<100;i++)assert.equal(state(current),current)
  g.storedFabrics[f.id].found_satinShirt.color=0x8eaeac
  const changed=state(current)
  assert.notEqual(changed,current)
  assert.equal(bay(changed).goods[0].color,0x8eaeac)
  g.cache[f.id].found_satinShirt++
  assert.notEqual(state(changed),changed)
  g.cache[f.id].found_satinShirt--
  g.clock+=24*60*19
  const old=state(changed)
  assert(old.dusty)
  assert.equal(bay(old).plan,bay(changed).plan)
  assert.deepEqual(bay(old).goods,bay(changed).goods)
  g.clock+=24*60*100
  assert.equal(state(old),old)
  delete g.cache[f.id]
  assert.equal(bay(state(old)).goods,null)
})

test('search compares real insulation, weather loss, space and incompatible gear without changing the pack',t=>{
  const {g,f}=at()
  g.reveal(f)
  g.equip.feet='boots'
  const before=wire([g.cache,g.bag,g.equip,g.storedFabrics])
  assert.match(wardrobeNote(g,f,'found_satinShirt'),/Green · plain · When worn · \+1 insulation/)
  assert.equal(wardrobeNote(g,f,'coat'),'')
  assert.match(layerDifference(g,'pack'),/Pocket limit \+180 · Carry limit \+80 kg/)
  assert.match(layerDifference(g,'trainers'),/Footstep radius 100% → 64% · More effort to run/)
  assert.equal(layerDifference(g,'water'),'')
  assert.deepEqual(wire([g.cache,g.bag,g.equip,g.storedFabrics]),before)
  const previous=globalThis.document,language=globalThis.GAME_FILES
  t.after(()=>{
    if(previous)globalThis.document=previous
    else delete globalThis.document
    if(language)globalThis.GAME_FILES=language
    else delete globalThis.GAME_FILES
  })
  const dom={}
  globalThis.document={getElementById:()=>dom}
  globalThis.GAME_FILES={language:{messages:{
    'household.wardrobe':'خزانة الملابس',
    'household.ceramics.wrap':'陶器と包み紙 & しるし',
    'household.warmth':'保温 {value}',
    'household.worn':'{effects} عند ارتدائه'
  }}}
  panel({game:g,panelId:'loot',data:f})
  assert.match(dom.innerHTML,/خزانة الملابس/)
  assert.match(dom.innerHTML,/陶器と包み紙 &amp; しるし/)
  assert.match(dom.innerHTML,/保温 \+1 عند ارتدائه/)
  assert.match(dom.innerHTML,/data-do="take:found_satinShirt"/)
  globalThis.GAME_FILES.language.messages={'household.ceramics.wrap':'<b>bad markup</b>'}
  assert.match(pressReading(g,f),/price of posting/)
  g.equip={body:'coat'}
  g.garments.coat={dirt:0,wear:0,wet:100}
  const swap=layerDifference(g,'jacket')
  assert.match(swap,/In place of Insulated coat/)
  assert.match(swap,/Rain cover 78% → 0%/)
  assert.equal(insulation(g),15*(1-.003*75))
  assert.equal(layerDifference(g,'coat'),'')
  g.equip={suit:'found_weddingDress'}
  assert.match(layerDifference(g,'cargo'),/before wearing/)
})

const shoes='found_slippers'
function fitted(){
  const fixture=at(guest),{g,f}=fixture
  g.bag.boots=1
  g.equip.feet='boots'
  g.reveal(f)
  const app={panelId:'loot',game:g,data:f,resume(){app.panelId=''}}
  const offer=(id=shoes)=>swapButton(g,f,id).match(/data-do="pressWear:([^"]+)"/)?.[1]
  const draw=()=>{app.drawn=true}
  const accept=key=>pressWear(app,draw,key)
  return {...fixture,app,offer,accept}
}

test('choose one known dye, keep the boots and leave the rest of the traveller’s outfit for later',()=>{
  const {g,f,app,offer,accept}=fitted()
  const dye=wire(g.storedFabrics[f.id][shoes])
  const button=swapButton(g,f,shoes)
  assert.match(button,/Slippers · Keep Walking boots in your pack/)
  assert(!offer('found_jumper'))
  const key=offer()
  assert(key)
  assert(accept(key))
  assert(app.drawn)
  assert.equal(app.panelId,'loot')
  assert(!accept(key))
  assert(!offer())
  assert.deepEqual(wire(g.cache[f.id]),{found_jumper:1,vest:1})
  const {g:h}=at(guest,validateSurvivor(wire(g.snapshot())))
  assert.equal(h.bag[shoes],1)
  assert.equal(h.equip.feet,shoes)
  assert.equal(h.bag.boots,1)
  assert.deepEqual(h.fabrics[shoes],dye)
  assert.deepEqual(h.cache[f.id],g.cache[f.id])
  assert(!h.storedFabrics[f.id]?.[shoes])
})

test('a swap is specific to its source, reach, current garment and dye, and rechecks pockets',()=>{
  const {g,f,app,offer,accept}=fitted()
  const key=offer(),start=g.p
  assert(key)
  g.p=[start[0]+4,start[1]]
  assert(!accept(key))
  g.p=start
  app.panelId='pack'
  assert(!accept(key))
  app.panelId='loot'
  g.bag.trainers=1
  g.equip.feet='trainers'
  assert(offer())
  assert(!accept(key))
  g.equip.feet='boots'
  g.storedFabrics[f.id]=structuredClone(g.storedFabrics[f.id])
  const found=g.storedFabrics[f.id][shoes]
  found.color^=1
  assert(!accept(key))
  found.color^=1
  assert.equal(offer(),key)
  g.bag={boots:1,radio:120}
  assert.equal(packing(g).used,packing(g).limit)
  assert(!offer())
  assert(!accept(key))
  assert.equal(g.cache[f.id][shoes],1)
  assert.equal(g.equip.feet,'boots')

  // With the satchel all 180 slots are full. Wearing the larger pack
  // now makes room for the satchel even though Take cannot fit the pack.
  g.cache[f.id]={pack:1}
  delete g.storedFabrics[f.id]
  g.equip={back:'satchel'}
  g.bag={satchel:1,radio:180}
  assert.equal(fits(g,'pack',1),0)
  assert(accept(offer('pack')))
  assert.equal(g.equip.back,'pack')
  assert.equal(g.bag.satchel,1)
  assert.equal(app.panelId,'')
})

test('a dedicated Wear never predicts a new outfit or duplicates a request while the server decides',()=>{
  const {g,f,app,offer,accept}=fitted(),host=fitted(),tx={},sent=[]
  g.serverReplica=true
  const online=app.online={dedicated:true,replica:{ack:0},seq:0,command(packet){
    sent.push(wire(packet));this.seq++;return true
  }}
  const sync=()=>assert(applyFrame(g,JSON.parse(encodeFrame(host.g,tx).raw),online.replica))
  sync()
  const key=offer()
  assert(key)
  assert(accept(key))
  assert(!accept(key))
  assert.equal(sent.length,1)
  assert.equal(g.equip.feet,'boots')
  assert.equal(g.cache[f.id][shoes],1)
  const stand=host.g.p
  host.g.p=[stand[0]+4,stand[1]]
  assert(!action(host.g,sent[0]))
  host.g.p=stand
  assert.equal(host.g.transfer(host.f,'vest'),1)
  online.replica.ack=1
  sync()
  assert.equal(offer(),key)
  assert(accept(key))
  assert(action(host.g,sent[1]))
  assert(!action(host.g,sent[0]))
  online.replica.ack=2
  sync()
  assert(!accept(key))
  assert.equal(sent.length,2)
  assert.equal(g.equip.feet,shoes)
  assert.equal(g.bag[shoes],1)
  assert.deepEqual(g.fabrics,host.g.fabrics)
  const late=fitted()
  late.g.serverReplica=true
  assert(applyFrame(late.g,JSON.parse(encodeFrame(host.g,{}).raw),{}))
  assert(!late.offer())
  assert.equal(late.g.equip.feet,shoes)
  assert.deepEqual(late.g.fabrics,g.fabrics)
})

test('private guests wait for a real receipt and lose a fair race for the last pair',()=>{
  for(const rival of [false,true]){
    const a=fitted(),b=fitted()
    const client=new CoopWorld(b.g,{host:false,send:packet=>leader.receive(wire(packet))})
    const leader=new CoopWorld(a.g,{host:true,send:packet=>client.receive(wire(packet))})
    const pose=g=>({p:g.p,y:g.y,name:'Friend',paused:false})
    const step=()=>{client.update(.13,pose(a.g));leader.update(.13,pose(b.g))}
    step()
    const key=b.offer()
    assert(key)
    b.accept(key)
    b.accept(key)
    assert.equal(client.pending.size,1)
    assert.equal(b.g.equip.feet,'boots')
    const dye=wire(a.g.storedFabrics[a.f.id][shoes])
    if(rival)assert(a.accept(a.offer()))
    step()
    step()
    assert.equal(client.pending.size,0)
    assert.equal(b.g.equip.feet,rival?'boots':shoes)
    assert.equal(a.g.equip.feet,rival?shoes:'boots')
    assert.deepEqual((rival?a:b).g.fabrics[shoes],dye)
    assert(!b.offer())
    assert(!b.g.cache[b.f.id][shoes])
    assert.equal((a.g.bag[shoes]||0)+(b.g.bag[shoes]||0),1)
  }
})
