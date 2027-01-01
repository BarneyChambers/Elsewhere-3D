import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {items,preparations} from '../src/items.js'
import {carePlan,nextDressing,dressingOrder} from '../src/care.js'
import {sourceIndex} from '../src/stock/sources.js'
import {specialties} from '../src/stock/specialties.js'
import {quickAid,bindAction,useAction,useHeld} from '../src/action-bar.js'
import {personalAction} from '../src/wellbeing.js'
import {conditionPanel} from '../src/wellbeing-panel.js'
import {action} from '../src/server-actions.js'
import {contentCatalogue} from '../tools/content-catalogue.mjs'
import {validateContent} from '../tools/content-validation.mjs'

function player(bag){
  const g=world({mode:'survival',testKit:false})
  g.readyAtSpawn()
  g.bag={...bag}
  return g
}

test('field supplies have purposeful sources and actual effects for every recipe and direct pickup',()=>{
  const sources=sourceIndex()
  for(const [line,ids] of Object.entries({
    dentist:['gauze'],paediatric:['plasters','comfortTin'],boxing:['fingerTape','wristSplint','chestWrap'],
    ambulance:['rescueRoll','fieldPad','ribBrace','shinBrace','foilSheet'],prescriptions:['travelDrops','feverStrip'],
    sports:['boostGel','muscleRub','ankleWrap','coldPack'],alpine:['heatPouch','fieldTonic']
  }))for(const id of ids){
    const table=specialties[line]
    assert.ok(table.stock[id]&&sources.get(id).get('Specialists').has(table.name),line+' / '+id)
  }
  const aids=Object.values(items).filter(it=>it.group==='Care')
  assert.ok(aids.length>=28)
  assert.ok(preparations.filter(r=>r.skill==='care').length>=15)
  for(const it of aids){
    const g=player({[it.id]:1})
    Object.assign(g,{health:32,bleed:3,pain:80,mood:28,energy:12,warmth:8,illness:68,infection:88})
    Object.assign(g.wellbeing,{hands:40,legs:52,chest:68,strain:72,stress:85})
    const plan=carePlan(g,it)
    assert.ok(plan.useful&&sources.get(it.id)?.size,it.id)
    const old={...g},w={...g.wellbeing}
    assert.ok(g.use(it.id),it.id)
    assert.ok(!g.bag[it.id])
    for(const [key,delta] of Object.entries(plan.stats))assert.equal(g[key],old[key]+delta,it.id+' / '+key)
    for(const [key,delta] of Object.entries(plan.condition))assert.equal(g.wellbeing[key],w[key]+delta,it.id+' / '+key)
    assert.ok(g.health<=100&&g.health>=32&&g.bleed>=0&&g.infection>=0)
  }
})

test('an injury support follows its own body part and refuses healthy or unrelated targets without spending',()=>{
  for(const it of Object.values(items).filter(i=>i.site)){
    const g=player({[it.id]:2}),other=it.site==='legs'?'hands':'legs'
    Object.assign(g.wellbeing,{[other]:98,stress:91,strain:84})
    g.pain=37
    assert.equal(nextDressing(g,other),undefined)
    assert.equal(g.use(it.id),false)
    g.wellbeing[it.site]=32
    assert.equal(nextDressing(g,it.site),it.id)
    assert.equal(g.use(it.id,{area:other}),false)
    assert.equal(g.use(it.id,{area:'constructor'}),false)
    assert.equal(g.bag[it.id],2)
    assert.equal(g.pain,37)
    assert.ok(!g.skills.care)
    assert.ok(g.use(it.id))
    assert.equal(g.wellbeing[it.site],0)
    assert.equal(g.wellbeing[other],98)
    assert.equal(g.bag[it.id],1)
    assert.ok(!g.use(it.id))
    assert.equal(g.bag[it.id],1)
  }
})

test('the journal, backpack and room authority select the same supply and save the result',()=>{
  const g=player({wristSplint:1,ankleWrap:1,gauze:1,bandage:1})
  Object.assign(g.wellbeing,{hands:74,legs:57,chest:12})
  const commands=['hands','legs','chest']
  const h=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  h.readyAtSpawn()
  const html=conditionPanel(g)
  for(const [i,id] of ['wristSplint','ankleWrap','bandage'].entries()){
    const target=commands[i]
    assert.equal(nextDressing(g,target),id)
    assert.ok(html.includes(items[id].name+' for '+target[0].toUpperCase()+target.slice(1)))
    assert.ok(personalAction(g,'dress/'+target))
    assert.ok(action(h,{cmd:'personal',k:'dress/'+target}))
    assert.equal(g.heldItem,id)
    assert.equal(h.heldItem,id)
    assert.equal(g.bag[id],1)
    assert.ok(personalAction(g,'dress/'+target))
    assert.ok(action(h,{cmd:'personal',k:'dress/'+target}))
    assert.deepEqual(h.bag,g.bag)
    assert.deepEqual(h.wellbeing,g.wellbeing)
    assert.ok(!g.bag[id])
  }
  assert.equal(g.wellbeing.legs,9)
  assert.equal(g.wellbeing.chest,0)
  assert.equal(g.wellbeing.hands,0)
  assert.ok(!action(h,{cmd:'personal',k:'dress/constructor'}))
  const saved=validateSurvivor(h.snapshot())
  assert.deepEqual(saved.wellbeing,g.wellbeing)
})

test('quick aid prioritises bleeding, skips useless rolls and preserves supports and reserve capsules',()=>{
  const g=player({wristSplint:1,kit:1,bandage:1,vaultSerum:1,feverStrip:1})
  g.bleed=1
  g.wellbeing.hands=91
  assert.equal(nextDressing(g,'hands'),'bandage')
  assert.ok(quickAid(g))
  assert.equal(g.wellbeing.hands,43)
  assert.equal(g.bleed,0)
  assert.equal(nextDressing(g,'hands'),'wristSplint')
  assert.ok(g.holdItem('wristSplint'))
  assert.ok(personalAction(g,'dress/hands'))
  g.pain=16;g.bag.wrap=1
  assert.ok(quickAid(g))
  assert.equal(g.pain,0)
  assert.equal(g.bag.wrap,1)
  g.infection=74
  assert.ok(!quickAid(g))
  assert.equal(g.bag.feverStrip,1)
  assert.equal(g.bag.vaultSerum,1)
  for(const id of dressingOrder)assert.ok(items[id].bleed&&items[id].injury&&!items[id].exclusive)
})

test('bound field supplies and deliberate uses are capped and cannot be farmed for experience',()=>{
  const g=player({fieldTonic:2,coldPack:1,feverStrip:1,wrap:1})
  assert.ok(g.use('wrap'))
  assert.ok(!g.skills.care)
  Object.assign(g,{energy:98,warmth:98})
  g.wellbeing.strain=9
  assert.ok(bindAction(g,0,'fieldTonic'))
  assert.ok(useAction(g,0))
  assert.equal(g.warmth,98)
  assert.ok(useHeld(g))
  assert.equal(g.warmth,100)
  assert.equal(g.energy,100)
  assert.equal(g.wellbeing.strain,0)
  assert.equal(g.bag.fieldTonic,1)
  assert.ok(!useHeld(g))
  assert.ok(!g.use('fieldTonic')&&!g.use('coldPack')&&!action(g,{cmd:'use',k:'feverStrip'}))
  assert.equal(g.skills.care,2)
  g.infection=38
  assert.ok(!action(g,{cmd:'use',k:'feverStrip'}))
  assert.ok(g.holdItem('feverStrip'))
  assert.ok(action(g,{cmd:'use',k:'feverStrip'}))
  assert.equal(g.infection,10)
})

test('care rows reject bad effects, unknown targets and supports masquerading as quick aid',()=>{
  for(const [id,changes] of [
    ['plasters',{heal:-1}],['gauze',{injury:42.1}],['fingerTape',{site:'constructor'}],
    ['ankleWrap',{bleed:1}],['bandage',{exclusive:'reserve40'}],['comfortTin',{stress:101}]
  ]){
    const data=contentCatalogue()
    Object.assign(data.items[id],changes)
    assert.throws(()=>validateContent(data),new RegExp('items.'+id))
  }
})
