import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../src/game.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {weapons,starterIds,defaultCombatKit} from '../src/field-kit.js'
import {equipmentHint,equipmentLeads,surfaceEquipment} from '../src/stock/locations.js'
import {stockFor,restricted} from '../src/local-stock.js'
import {selectGun} from '../src/field-state.js'
import {flat} from './fixture.mjs'

const start={p:[0,0],centre:[0,0],seed:'Halcyon',town:'Main',yaw:0}
function fresh(options){
  const g=new Game(start,options)
  g.integrate(flat())
  return g
}

test('fresh Survival starts unarmed, including a visit, while the two sandbox loadouts keep their presets',()=>{
  for(const g of [fresh(),fresh({mode:'survival'}),fresh({mode:'survival',visit:'nightfall'})]){
    assert.equal(g.testKit,false)
    assert.equal(g.bag.lantern,1)
    assert.ok(g.bag.beans&&g.bag.radio&&g.bag.water&&g.bag.bandage)
    assert.ok(!Object.keys(g.bag).some(restricted))
    assert.ok(!selectGun(g,'fw176'))
    assert.ok(!g.loan)
  }
  for(const mode of ['explore','horde']){
    assert.ok(defaultCombatKit(mode))
    const g=fresh({mode})
    assert.equal(g.bag.comet,1)
    assert.ok(g.testKit&&g.bag.ammo>=360)
    assert.ok(!fresh({mode,testKit:false}).bag.comet)
  }
  assert.equal(defaultCombatKit('survival'),false)
  assert.equal(defaultCombatKit(undefined),false)
})

test('a saved opt-in kit remains opt-in and a saved field pack cannot be silently restocked',()=>{
  for(const testKit of [false,true]){
    const g=fresh({mode:'survival',testKit})
    if(testKit){
      assert.ok(g.drop('comet'))
      assert.ok(g.give('ammo',-20))
      assert.ok(selectGun(g,'fw051'))
    }else assert.ok(g.give('fw051',1))
    const saved=validateSurvivor(structuredClone(g.snapshot()))
    const h=fresh({saved,testKit:!testKit})
    assert.equal(h.testKit,testKit)
    assert.deepEqual(h.bag,g.bag)
    assert.equal(h.loan,g.loan)
    assert.ok(!h.bag.comet)
  }
})

test('every issued weapon has a searchable, specific hint with correct depth tiers',()=>{
  for(const id of [...Object.keys(weapons),...starterIds,'sword','grenade','ammo']){
    const hint=equipmentHint(id)
    assert.ok(hint.length>4&&!hint.includes('undefined'),id)
  }
  assert.match(equipmentHint('comet'),/32 m/)
  assert.match(equipmentHint('fw180'),/40 m/)
  assert.match(equipmentHint('fw164'),/24 m/)
  assert.match(equipmentHint('fw109'),/Butcher/)
  assert.match(equipmentHint('fw116'),/Fire stations/)
  assert.match(equipmentHint('warden'),/relay/)
  assert.equal(equipmentHint('toString'),'')
})

test('a local lead is a matching unsearched business entrance, even if the item did not roll',()=>{
  const make=(id,z,extras={})=>({id,p:[0,z],kind:'food',place:'butcher',fitting:'rack',room:id,...extras})
  const shop=make('far',16),near=make('near',8),desk=make('desk',1,{fitting:'desk'})
  const closed=make('searched',-3),farm=make('other',6,{place:'farm'})
  const cache={searched:{fw109:1}},before=structuredClone(cache)
  const g={p:[0,0],cache,peekLoot(){assert.fail('do not preview')},space:{
    nearby:()=>[shop,closed,farm,desk,near],
    room:([,z])=>z===8?{id:'near',name:'Butcher shop',door:[3,9]}:undefined
  }}
  assert.ok(!stockFor(near,47).fw109)
  const leads=equipmentLeads(g)
  assert.deepEqual(leads.get('fw109'),{key:'near',distance:90,p:[3,9],name:'Butcher shop'})
  assert.equal(leads.get('fw145').key,'other')
  assert.ok(!leads.has('comet'))
  assert.deepEqual(cache,before)
  g.cache.near={}
  assert.equal(equipmentLeads(g).get('fw109').key,'far')
  assert.equal(surfaceEquipment({...near,pickup:'steak'}),undefined)
  assert.equal(surfaceEquipment({...near,metro:true}),undefined)
})

test('a marked relief shipment has priority over a farther sporting counter until first search',()=>{
  const site={id:'counter',name:'Arms',fitting:'shelf',issue:'sporting',p:[30,0]}
  const g={p:[0,0],cache:{},mission:{cache:'shipment',cachePos:[0,8],shipment:true},space:{nearby:()=>[site]}}
  assert.equal(equipmentLeads(g).get('warden').key,'shipment')
  g.mission.shipment=false
  assert.equal(equipmentLeads(g).get('warden').key,'counter')
  g.mission.shipment=true
  g.cache.shipment={}
  assert.equal(equipmentLeads(g).get('warden').key,'counter')
  assert.equal(equipmentLeads(g).get('ammo').key,'counter')
})
