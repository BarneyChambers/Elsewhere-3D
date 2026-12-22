import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items} from '../src/items.js'
import {actionKeys,bindAction,riskyShortcut} from '../src/action-bar.js'
import {canRecover,conditionAdvice,consumptionWarning} from '../src/condition-guide.js'
import {conditionPanel} from '../src/wellbeing-panel.js'

test('every risky food offers an exact preview before use and permits a free cancellation',()=>{
  for(const i of Object.values(items).filter(i=>i.risk)){
    const g=world({testKit:false})
    g.food=25;g.water=20;g.illness=10
    g.give(i.id)
    assert.ok(bindAction(g,0,i.id))
    const before=structuredClone(g.snapshot())
    assert.equal(riskyShortcut(g,0),i.id)
    const text=consumptionWarning(g,i)
    const amount=Math.min(100,10+i.risk)
    assert.ok(text.includes(amount+' / 100'),i.name)
    assert.equal(text.includes('Health will fall'),amount>45)
    assert.ok(text.includes(i.id==='dirty'?'Purify':i.id==='spoiled'?'compost':'Cook'))
    assert.deepEqual(g.snapshot(),before)
    assert.ok(g.use(i.id))
    assert.equal(g.illness,amount)
    assert.equal(riskyShortcut(g,0),undefined)
  }
  const g=world()
  g.give('dirty')
  const lure=actionKeys.indexOf('KeyG')
  assert.ok(bindAction(g,lure,'dirty'))
  assert.equal(riskyShortcut(g,lure,true),undefined)
  assert.equal(consumptionWarning(g,items.water),'')
})

test('journal warnings follow actual injury, sickness, fever, cold, treatment and recovery',()=>{
  const g=world({testKit:false})
  g.health=52;g.food=80;g.water=80
  assert.ok(canRecover(g))
  g.advance(1)
  assert.ok(g.health>52)
  g.bleed=1
  const old=g.health
  g.advance(1)
  assert.ok(g.health<old)
  assert.match(conditionPanel(g),/Bleeding prevents sleep/)
  g.use('bandage')
  assert.equal(g.bleed,0)
  g.infection=54.99
  g.advance(1)
  assert.ok(!canRecover(g))
  assert.match(conditionPanel(g),/Fever begins in/)
  g.infection=99.89
  const health=g.health
  g.advance(1)
  assert.ok(g.health<health)
  assert.match(conditionPanel(g),/Fever is draining/)
  g.give('serum',2)
  assert.ok(g.use('serum')&&g.use('serum'))
  assert.equal(g.infection,0)
  g.illness=45
  assert.ok(canRecover(g))
  g.give('dirty')
  assert.ok(g.use('dirty'))
  assert.match(conditionPanel(g),/Illness is draining/)
  g.give('tonic')
  assert.ok(g.use('tonic')&&canRecover(g))
  g.swimming=true;g.warmth=.2
  g.advance(2)
  assert.equal(g.warmth,0)
  assert.match(conditionPanel(g),/Cold exposure/)
  g.swimming=false;g.give('tea')
  g.mood=15
  assert.ok(g.use('tea')&&g.warmth>0&&g.mood>15)
  assert.match(conditionPanel(g),/Mood has no effect/)
  assert.ok(canRecover(g))
  assert.doesNotMatch(conditionAdvice(g).join(' '),/Fever|Cold exposure|is draining/)
})

test('exploration never claims passive damage or healing',()=>{
  const g=world({testKit:false,mode:'explore'})
  g.infection=100;g.illness=65;g.health=52
  g.advance(3)
  assert.equal(g.health,52)
  assert.doesNotMatch(conditionAdvice(g).join(' '),/draining|is recovering/)
  assert.match(consumptionWarning(g,items.dirty),/damage is off/)
})

test('fever predictions use the game clock and carry rounded hours into days',()=>{
  const g=world({mode:'horde',testKit:false})
  for(const [infection,expected] of [[9,'2 in-game days and 1 hour'],[55.3,'1 in-game day'],[98,'1 in-game hour'],[99,'30 in-game minutes'],[99.89,'1 in-game minute']]){
    g.infection=infection
    assert.ok(conditionAdvice(g).includes('Infection grows. Fever begins in about '+expected+'.'),infection)
  }
})
