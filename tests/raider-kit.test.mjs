import test from 'node:test'
import assert from 'node:assert/strict'
import {hash} from '../src/geo.js'
import {items} from '../src/items.js'
import {guns} from '../src/field-kit.js'
import {validAttire,unpackAttire} from '../src/wardrobe/encounters.js'
import {driverLook,raiderLook,raiderLoot} from '../src/raider-kit.js'

test('a holdout has one leader, a sentry and a medic in larger crews',()=>{
  const seed=hash('Halcyon'),group='raid/8/92',ids=new Set()
  for(const [index,role] of ['leader','sentry','medic','sentry'].entries()){
    const a=raiderLook(seed,group,index)
    assert.equal(a.role,role)
    assert.equal(a.group,group)
    assert.equal(a.id,group+'/'+index)
    assert.equal(a.seed,hash(a.id,seed))
    assert.ok(validAttire(a.attire))
    ids.add(a.id)
    assert.deepEqual(raiderLook(seed,group,index),a)
  }
  assert.equal(ids.size,4)
})

test('a fleeing driver keeps the same identity and weapon outside the car',()=>{
  const a=driverLook(11,'street/8')
  assert.equal(a.id,'driver/street/8')
  assert.equal(a.role,'driver')
  assert.ok(validAttire(a.attire))
  assert.ok([65,68,69].includes(unpackAttire(a.attire).preset))
  assert.notEqual(a.seed,driverLook(11,'street/9').seed)
  const bag=raiderLoot(a)
  assert.ok(bag.service||bag.fuel)
  assert.equal(bag[a.gun],1)
  bag[a.gun]=0
  assert.equal(raiderLoot(driverLook(11,'street/8'))[a.gun],1)
})

test('searching each role recovers its actual gun and useful, legal survival stock',()=>{
  const profiles=new Set(),supplies=new Set()
  for(let seed=0;seed<120;seed++){
    const group='raid/'+seed+'/0'
    for(const a of [0,1,2,3].map(i=>raiderLook(seed,group,i)).concat(driverLook(seed,'street/7'))){
      const stock=raiderLoot(a)
      assert.deepEqual(stock,raiderLoot({...a,hp:0,travel:345,state:'dead'}))
      for(const [id,n] of Object.entries(stock)){
        assert.ok(items[id]&&!items[id].exclusive,id)
        assert.ok(Number.isSafeInteger(n)&&n>0&&n<=48)
        supplies.add(id)
      }
      assert.ok(guns[a.gun])
      assert.equal(stock[a.gun],1)
      assert.ok(stock.ammo>=8)
      assert.ok(stock.kit||stock.bandage)
      if(a.role==='leader'){
        assert.ok(stock.ammo>=18)
        assert.ok(stock.vest||stock.ruck)
      }
      if(a.role==='medic')assert.ok(stock.kit&&stock.serum)
      profiles.add(a.gun)
    }
  }
  assert.ok(profiles.size>=10)
  assert.ok(supplies.has('book')&&supplies.has('lure'))
})
