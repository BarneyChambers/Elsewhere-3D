import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items} from '../src/items.js'
import {personalAction,dressingChoice} from '../src/wellbeing.js'
import {conditionPanel} from '../src/wellbeing-panel.js'
import {carePreview,packCare,dressingOptions} from '../src/recovery-panel.js'
import {action,menuAction} from '../src/server-actions.js'
import {matchingGoods} from '../src/stock/guide.js'

function survivor(){
  const g=world({testKit:false})
  g.readyAtSpawn()
  g.health=31
  g.skills.care=800
  Object.assign(g.wellbeing,{hands:57,legs:26})
  g.bag={bandage:2,ankleWrap:1,wristSplint:1,ribBrace:1,kit:1}
  return g
}

test('preview respects first aid skill, precise targets, raw severity, current deficits and the limits of the bars',()=>{
  const g=survivor()
  const baseline=structuredClone(g.snapshot())
  assert.equal(carePreview(g,items.bandage),'Hands 57 → 9 · Health 31 → 54')
  assert.equal(carePreview(g,items.bandage,'legs'),'Legs 26 → 0 · Health 31 → 54')
  assert.match(packCare(g,items.ribBrace),/Keep for later.*Chest uninjured/)
  assert.match(packCare(g,items.wristSplint),/If used now.*Hands 57 → 0/)
  assert.deepEqual(g.snapshot(),baseline)
  Object.assign(g,{health:99.99,bleed:.6,pain:1})
  g.wellbeing.chest=.125
  assert.equal(carePreview(g,items.kit,'chest'),'Chest 1 → 0 · Health up by <1 · Pain 1 → 0 · Bleeding <1 → 0')
  assert.ok(personalAction(g,'dress/chest/kit'))
  assert.equal(g.heldItem,'kit')
  assert.equal(g.wellbeing.chest,.125)
  assert.ok(personalAction(g,'dress/chest/kit'))
  assert.deepEqual([g.wellbeing.chest,g.health,g.pain,g.bleed],[0,100,0,0])
  assert.equal(g.wellbeing.hands,57)
})

test('the comparison list only offers present supplies for this body part and excludes its primary button',()=>{
  const g=survivor()
  const options=dressingOptions(g,'legs','ankleWrap')
  assert.match(options,/Compare 2 other supplies/)
  assert.match(options,/personal:dress\/legs\/bandage/)
  assert.match(options,/Sterile bandage × 2/)
  assert.match(options,/Legs 26 → 0 · Health 31 → 54/)
  assert.match(options,/personal:dress\/legs\/kit/)
  assert.doesNotMatch(options,/wristSplint|ribBrace|ankleWrap/)
  assert.match(conditionPanel(g),/Ankle wrap for Legs/)
  g.bag={vaultSerum:1}
  const html=conditionPanel(g)
  assert.match(html,/Review reserve supply/)
  assert.doesNotMatch(html,/Trauma capsule for Legs/)
})

test('server and journal spend the requested dressing together and reject malformed or stale choices',()=>{
  const g=survivor(),h=survivor()
  const cmd=k=>action(h,menuAction('personal',k))
  const choice='dress/legs/kit'
  const wrong=['dress','dress/','dress/hands/','dress/chest/kit','dress/hands/ankleWrap','dress/legs/constructor',
    'dress/hands/__proto__','dress/legs/kit/again','dress/legs/kit/','dress/legs/water','dress/legs/vaultSerum']
  const before=structuredClone(h.snapshot())
  for(const k of wrong){
    assert.equal(dressingChoice(h,k),undefined,k)
    assert.equal(cmd(k),false,k)
  }
  assert.deepEqual(h.snapshot(),before)
  assert.deepEqual(dressingChoice(g,choice),{key:'legs',id:'kit'})
  assert.ok(personalAction(g,choice))
  assert.ok(cmd(choice))
  assert.equal(h.heldItem,'kit')
  assert.equal(h.wellbeing.legs,26)
  assert.ok(personalAction(g,choice))
  assert.ok(cmd(choice))
  assert.deepEqual(g.bag,h.bag)
  assert.deepEqual(g.wellbeing,h.wellbeing)
  assert.equal(h.wellbeing.legs,0)
  assert.equal(h.wellbeing.hands,57)
  assert.ok(!h.bag.kit&&h.bag.ankleWrap)
  assert.equal(cmd('dress/hands/kit'),false)
  assert.equal(h.bag.bandage,2)
})

test('looking up a problem finds treatments by their real effects and omits incompatible supports',()=>{
  const ids=query=>matchingGoods({query,group:'Care'}).map(({id})=>id)
  for(const [problem,id] of [['bleeding','fieldPad'],['leg injury','ankleWrap'],['fever','salve'],
    ['hand injury','wristSplint'],['stress','breather'],['sickness','travelDrops'],['strain','coldPack']])
    assert.ok(ids(problem).includes(id),problem+' → '+id)
  assert.ok(!ids('leg injury').includes('wristSplint'))
  assert.ok(!ids('bleeding').includes('fingerTape'))
})
