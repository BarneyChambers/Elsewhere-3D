import test from 'node:test'
import assert from 'node:assert/strict'
import {pockets,stackSize} from '../src/packing.js'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {actionKeys,keyCaps,binding,bindAction,validBar,useAction,useHeld,quickAid} from '../src/action-bar.js'
import {actionSlots,quietControls,wakeControls} from '../src/hud.js'
import {bindNearby} from '../src/inventory.js'
import {ammoReadout} from '../src/vitals.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {takeNearby,collectNearby} from '../src/vicinity.js'
import {world} from './fixture.mjs'

const press=(g,key)=>useAction(g,actionKeys.indexOf(key))
const keys=html=>Array.from(html.matchAll(/<b>([^<]+)<\/b>/g),m=>m[1])

test('the HUD and Tab show every key in order after waiting, aiming, switching and running out',()=>{
  const g=world()
  const bar=g.actionBar.slice()
  assert.equal(bar.length,13)
  assert.equal(new Set(bar).size,13)
  assert.deepEqual(keys(actionSlots(g)),keyCaps)
  assert.deepEqual(keys(actionSlots(g,true)),keyCaps)
  assert.equal(actionSlots(g,true).match(/data-zone="bar"/g).length,13)
  assert.equal(binding(g,'grouse'),'8')
  assert(press(g,'Digit8'))
  const ready=actionSlots(g)
  assert.match(ready,/slot active.*8 · Grouse/)
  g.time=91;g.focus=true;g.firstPerson=true
  assert.equal(actionSlots(g),ready)
  assert(g.give('water',-2))
  assert(!press(g,'Digit1'))
  assert.match(actionSlots(g),/slot missing" aria-label="1 · Spring water · 0"/)
  assert.deepEqual(g.actionBar,bar)
  assert(g.give('water'))
  assert.match(actionSlots(g),/1 · Spring water · 1/)
  assert(bindAction(g,2,null))
  assert.deepEqual(keys(actionSlots(g)),keyCaps)
  assert.match(actionSlots(g),/slot empty" aria-label="3 · Empty"/)
  assert(!press(g,'Digit3'))
})

test('manual moves swap occupied keys and clearing never discards the underlying items',()=>{
  const g=world(),bag={...g.bag}
  assert(bindAction(g,0,'warden'))
  assert.equal(binding(g,'water'),'7')
  assert.equal(binding(g,'warden'),'1')
  assert(press(g,'Digit1'))
  assert.equal(g.equip.gun,'warden')
  assert(bindAction(g,0,null))
  assert.deepEqual(g.bag,bag)
  assert.equal(g.equip.gun,'warden')
  assert.equal(binding(g,'warden'),undefined)
  assert(!press(g,'Digit1'))
  assert(bindAction(g,0,'radio'))
  assert.equal(binding(g,'radio'),'1')
  assert(!bindAction(g,2,'scrap'))
  assert(!bindAction(g,2,'apple'))
  assert(!bindAction(g,-1,null))
  assert(!bindAction(g,13,'torch'))
  assert(!bindAction(g,6,'constructor'))
  assert.deepEqual(g.bag,bag)
  g.water=44
  assert(press(g,'Digit7'))
  assert.equal(g.water,44)
  assert(useHeld(g))
  assert.equal(g.water,82)
  assert(bindAction(g,12,'torch'))
  assert.equal(binding(g,'grenade'),'5')
  assert(press(g,'KeyG')&&g.torch)
  assert(!g.effects.toss)
  assert(press(g,'Digit5')&&g.effects.toss)
})

test('accepted pickups, direct equipment and Take all fill only empty slots in actual receipt order',()=>{
  const g=world({testKit:false})
  g.bag={}
  const demo=g.addDrop([0,-1],'dropped',null,{wood:1,warden:1,water:1,sword:1,courier:1,grenade:1})
  assert.deepEqual(g.actionBar.slice(5),Array(8).fill(null))
  assert.equal(takeNearby(g,demo.id,'wood'),1)
  assert.equal(takeNearby(g,demo.id,'sword'),1)
  assert.equal(takeNearby(g,demo.id,'courier',1,true),1)
  assert.equal(collectNearby(g,demo.id),3)
  assert.deepEqual(g.actionBar.slice(5,10),['sword','courier','warden','grenade',null])
  assert(bindAction(g,1,null))
  const more=g.addDrop([0,-1],'dropped',null,{warden:1,falcon:1})
  assert.equal(collectNearby(g,more.id),2)
  assert.equal(binding(g,'falcon'),'2')
  assert.equal(g.actionBar.filter(k=>k==='warden').length,1)
  assert.deepEqual(g.actionBar.slice(5,10),['sword','courier','warden','grenade',null])
})

test('a rejected pickup cannot reserve a binding, and a full action bar never displaces another item',()=>{
  const g=world({testKit:false})
  g.bag={coins:pockets*stackSize('coins')}
  const crate=g.addDrop([0,1],'dropped',null,{falcon:1})
  const before=g.actionBar.slice()
  assert.equal(takeNearby(g,crate.id,'falcon'),0)
  assert.deepEqual(g.actionBar,before)
  const h=world()
  assert(bindAction(h,5,'radio'))
  const full=h.actionBar.slice()
  const duplicate=h.addDrop([0,1],'dropped',null,{courier:1})
  assert.equal(takeNearby(h,duplicate.id,'courier'),1)
  assert.deepEqual(h.actionBar,full)
})

test('dragging from Vicinity takes the real item and assigns only the chosen slot',()=>{
  const g=world({testKit:false})
  const f=g.addDrop([0,-1],'dropped',null,{warden:1,wood:1,water:2})
  const source={f,bag:g.cache[f.id]}
  assert(!bindNearby(g,1,'wood',source))
  assert.equal(source.bag.wood,1)
  assert(bindNearby(g,1,'warden',source))
  assert.equal(g.bag.warden,1)
  assert.equal(binding(g,'warden'),'2')
  assert.equal(g.actionBar[5],null)
  assert(!bindNearby(g,0,'warden',source))
  assert(bindNearby(g,0,'water',source,true))
  assert.equal(source.bag.water,1)
})

test('layout including cleared and depleted choices survives native export and rejects invalid references',async()=>{
  const g=world()
  g.readyAtSpawn()
  assert(bindAction(g,1,null)&&bindAction(g,3,'grouse')&&g.give('water',-2))
  const saved=validateSurvivor(g.snapshot())
  const data=await saveWorld(new World(g.seed),{camera:{x:0,y:0,z:16},progress:saved})
  const h=world({saved:validateSurvivor((await readWorldSave(data)).progress)})
  assert.deepEqual(h.actionBar,g.actionBar)
  assert(bindAction(h,0,'torch'))
  assert.notDeepEqual(h.actionBar,g.actionBar)
  const old=structuredClone(saved)
  delete old.actionBar
  assert.equal(binding(world({saved:validateSurvivor(old)}),'grouse'),'8')
  for(const bad of [null,[],['x'],Array(13).fill('water'),Array(13).fill('constructor'),Array(13).fill('wood')]){
    assert(!validBar(bad))
    assert.throws(()=>validateSurvivor({...saved,actionBar:bad}),/action bar/)
  }
})

test('switch prompts follow the new key and fall back to Tab after clearing',()=>{
  const g=world()
  g.equip.gun='warden';g.loaded={courier:2,warden:0};g.bag.ammo=2
  assert(bindAction(g,2,'courier'))
  assert.match(ammoReadout(g).message,/<kbd>3<\/kbd> Switch/)
  assert(bindAction(g,2,null))
  assert.match(ammoReadout(g).message,/<kbd>Tab<\/kbd> Switch/)
})

test('only learned controls fade while on foot and a new choice, danger or input brings them back',()=>{
  const g=world(),settings={motion:true}
  const quiet=()=>quietControls(g,settings)
  g.time=75
  assert(!quiet())
  g.time+=9
  assert(quiet())
  const saved=actionSlots(g)
  wakeControls(g)
  assert(!quiet())
  g.time+=8
  assert(quiet())
  assert.equal(actionSlots(g),saved)
  g.prompt={action:'search',item:{id:'box'}}
  assert(!quiet())
  g.time+=8
  assert(quiet())
  g.prompt={action:'search',item:{id:'second'}}
  assert(!quiet())
  g.time+=9
  g.horde.nearest=4
  assert(!quiet())
  g.horde.nearest=80
  assert(!quiet())
  g.time+=7
  assert(quiet())
  g.driving='a'
  assert(!quiet())
  g.time+=12
  assert(quiet(),'learned driver hints can fade, the gauge is never a quick slot')
  g.driving=null
  assert(!quiet())
  g.time+=12
  g.bleed=1
  assert(!quiet())
  g.bleed=0
  g.time+=12
  assert(quiet())
  settings.fadeControls=false
  assert(!quiet())
  settings.fadeControls=true
  g.time=0
  assert(!quiet())
})

test('repeat taps keep a full survivor’s bandage and water, even after a fractional clock tick',()=>{
  const g=world({mode:'survival',testKit:false})
  assert(press(g,'Digit3'))
  for(let i=0;i<2;i++)assert.equal(useHeld(g),false)
  assert.match(g.messages.at(-1).text,/Sterile bandage kept/)
  assert.equal(g.bag.bandage,2)
  assert.equal(g.skills.care,undefined)
  assert.equal(press(g,'Digit1'),true)
  assert(useHeld(g))
  assert.equal(g.water,100)
  assert.equal(useHeld(g),false)
  g.advance(.5)
  assert.ok(g.water<100&&Math.round(g.water)===100)
  assert.equal(useHeld(g),false)
  assert.match(g.messages.at(-1).text,/Already hydrated/)
  assert.equal(g.bag.water,1)
  assert.equal(g.bag.empty,1)
  g.water=99
  assert.ok(useHeld(g))
  assert.equal(g.water,100)
  assert.equal(g.bag.empty,2)
})

test('a health deficit, bleeding or any injured area alone permits use of the held bandage',()=>{
  for(const reason of ['health','bleed','hands','legs','chest']){
    const g=world({mode:'survival',testKit:false})
    if(reason==='health')g.health=95
    else if(reason==='bleed')g.bleed=2
    else g.wellbeing[reason]=32
    assert.ok(press(g,'Digit3'),reason)
    assert.equal(g.bag.bandage,2)
    assert.ok(useHeld(g),reason)
    assert.equal(g.health,100)
    assert.equal(g.bleed,0)
    assert.equal(g.wellbeing.hands+g.wellbeing.legs+g.wellbeing.chest,0)
    assert.equal(useHeld(g),false)
    assert.equal(g.bag.bandage,1)
    assert.equal(g.skills.care,2)
  }
})

test('quick aid never drains a fallback dressing after the previous one healed the survivor',()=>{
  const g=world({mode:'survival',testKit:false})
  Object.assign(g.bag,{bandage:1,wrap:1,kit:1})
  Object.assign(g,{health:92,bleed:1,pain:0})
  assert(quickAid(g))
  assert.equal(g.health,100)
  assert.equal(g.bleed,0)
  assert(!g.bag.bandage)
  for(let i=0;i<3;i++)assert(!quickAid(g))
  assert.equal(g.bag.wrap,1)
  assert.equal(g.bag.kit,1)
  assert.match(g.messages.at(-1).text,/Cloth wrap kept/)
  assert(g.use('wrap'),'explicit backpack use')
  assert(!quickAid(g))
  assert.match(g.messages.at(-1).text,/First aid kit kept/)
  g.pain=8
  assert(quickAid(g))
  assert.equal(g.pain,0)
  assert(!quickAid(g))
  assert(!g.bag.kit)
})

test('rebound dressings remain available for each real injury and kits can relieve pain',()=>{
  for(const id of ['bandage','wrap','kit'])for(const reason of ['health','bleed','hands','legs','chest','pain']){
    const g=world({mode:'survival',testKit:false})
    g.bag[id]=2
    assert(bindAction(g,0,id))
    assert(press(g,'Digit1'))
    assert(!useHeld(g))
    if(reason==='health')g.health=97
    else if(reason==='bleed'||reason==='pain')g[reason]=1
    else g.wellbeing[reason]=.1
    const useful=reason!=='pain'||id==='kit'
    assert.equal(useHeld(g),useful,id+' / '+reason)
    assert(!useHeld(g))
    assert.equal(g.bag[id],useful?1:2)
    assert(g.use(id),'explicit backpack use')
  }
})
