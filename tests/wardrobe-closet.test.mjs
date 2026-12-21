import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {closetPanel,changeOutfit,closetInput} from '../src/wardrobe/closet.js'
import {visibleWardrobe,readAppearance} from '../src/wardrobe/gameplay.js'
import {dress,damage,serialize,deserialize} from '../src/wardrobe/wardrobe.js'
import {slots,presets} from '../src/wardrobe/catalogue.js'

test('the journal offers every look, preserves edits and leaves inventory in control',()=>{
  const g=world({testKit:false})
  const inventory=structuredClone(g.bag)
  for(const {name} of presets)assert(closetPanel(g).includes(name),name)
  assert(changeOutfit(g,'preset',{preset:1,seed:14}))
  for(const slot of slots)assert(closetPanel(g).includes('value="'+slot+'"'),slot)
  const previous=g.wardrobe
  assert(changeOutfit(g,'piece',{slot:'footwear',side:'left',piece:'combatBoots',color:'#2652bb',
    material:'leather',pattern:'plain'}))
  assert(g.wardrobe.items.some(i=>i.id==='combatBoots'&&i.side==='left'&&i.color===0x2652bb))
  assert(g.wardrobe.items.some(i=>i.id==='trainers'&&i.side==='right'))
  assert(!previous.items.some(i=>i.id==='combatBoots'))
  assert.deepEqual(g.bag,inventory)
  const saved=validateSurvivor(structuredClone(g.snapshot()))
  const h=world({saved})
  assert.deepEqual(h.wardrobe,g.wardrobe)
  h.equip.feet='boots'
  assert(visibleWardrobe(h).items.some(i=>i.id==='workBoots'))
  assert(changeOutfit(h,'piece',{slot:'footwear',side:'left',piece:''}))
  assert(!h.wardrobe.items.some(i=>i.id==='combatBoots'))
  assert(changeOutfit(h,'reset'))
  assert.equal(h.wardrobe,undefined)
  assert.equal(h.equip.feet,'boots')
})
test('the studio link includes the selected rig and exact custom outfit without save data',()=>{
  const g=world({outfit:'female-mechanic'})
  g.wardrobe=damage(dress(1,98),'shirt','torn',.7,'rightElbow')
  const href=closetPanel(g).match(/href="(\.\/Wardrobe\.html[^"]+)"/)[1].replaceAll('&amp;','&')
  const link=new URL(href,'file:///dist/Elsewhere%203D.html')
  const params=new URLSearchParams(link.hash.slice(1))
  assert.equal(link.pathname,'/dist/Wardrobe.html')
  assert.deepEqual([...params.keys()],['rig','look'])
  assert.equal(params.get('rig'),g.outfit)
  assert.deepEqual(deserialize(params.get('look')),g.wardrobe)
})

test('a showcase export transfers condition and survives recolouring and multiplayer encoding',()=>{
  const messages=[]
  const g={serverReplica:true,sendWardrobe:code=>messages.push(code)}
  const saved=damage(dress(1,88),'shirt','torn',.77,'rightElbow')
  assert(changeOutfit(g,'import',{code:serialize(saved)}))
  assert.deepEqual(readAppearance(messages[0]),saved)
  assert(changeOutfit(g,'piece',{slot:'shirt',piece:'tee',color:'#a09d75',material:'cotton',pattern:'stripe'}))
  const tee=readAppearance(messages[1]).items.find(i=>i.id==='tee')
  assert.equal(tee.condition.torn,.77)
  assert.equal(tee.zone,'rightElbow')
  assert.equal(tee.pattern,'stripe')
  assert(changeOutfit(g,'reset'))
  assert.deepEqual(messages.slice(2),[''])
})
test('bad imports, illegal wearing combinations and offline replicas leave the wardrobe alone',()=>{
  const g={wardrobe:dress(85)}
  const original=g.wardrobe
  assert.throws(()=>changeOutfit(g,'import',{code:'<script></script>'}))
  assert.throws(()=>changeOutfit(g,'piece',{slot:'headwear',piece:'fedora',color:'#fefefe',
    material:'wool',pattern:'plain'}),/incompatible/)
  assert.throws(()=>changeOutfit(g,'preset',{preset:21,seed:14.5}))
  g.serverReplica=true
  assert(!changeOutfit(g,'reset'))
  assert.equal(g.wardrobe,original)
})

test('the journal uses carried names and explains gear hidden under a dress',t=>{
  const old=globalThis.document,fields={closetEditor:{},closetSlot:{value:'footwear'}}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  globalThis.document={getElementById:id=>fields[id]}
  const g=world({mode:'explore'})
  g.equip={feet:'boots',legs:'found_jeans'}
  g.bag={boots:1,found_jeans:1}
  g.wardrobe=dress(1,17,-1)
  const note=slot=>{
    fields.closetSlot.value=slot
    closetInput(g,'closetSlot')
    return fields.closetEditor.innerHTML.split('</p>')[0]
  }
  assert.match(note('footwear'),/Walking boots · From backpack/)
  assert.match(note('trousers'),/Jeans · From backpack/)
  g.wardrobe=dress(91,0,-1)
  assert.match(note('trousers'),/Equipped · Jeans · Hidden by/)
  assert.equal(g.equip.legs,'found_jeans')
})
