import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {bounds,rect} from '../src/geo.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {reserve} from '../src/underworld-reserves.js'
import {addStock} from '../src/local-stock.js'
import {items} from '../src/items.js'
import {stamp} from '../src/inventory-art.js'
import {appraise} from '../src/appraisal.js'
import {withinReach,takeNearby} from '../src/vicinity.js'
import {SharedState,restoreState} from '../src/shared-state.js'

const slots=['aid','supply','relic','arsenal']
const deep=['fw186','fw187'],bottom=['fw100','fw180']
function bunker(depth=40,type='bunker',owned=true){
  const tile=flat(),p=rect([0,0],[1,0],40,16)
  tile.underground=[{p,box:bounds(p),id:'landing',structure:{start:-depth},clearance:4}]
  tile.owns=()=>owned
  tile.base=new Batch()
  tile.near=new Batch()
  tile.label=()=>true
  tile.loot=(id,p,y,kind,name,room,info)=>tile.containers.push({id,p,y,kind,name,room,...info})
  const branch={id:'stop0/branch1',code:'B-14',depth,type}
  for(const [i,slot] of slots.entries())reserve(tile,branch,slot,[i*4,0],-depth,[.8,.6])
  return tile
}

test('one sector owns each case, its shell, fittings and stable search identity',()=>{
  const tile=bunker(),other=bunker(40,'bunker',false)
  assert.equal(other.containers.length+other.base.n+other.near.n,0)
  assert.deepEqual(tile.containers.map(f=>f.stock),slots)
  assert.equal(new Set(tile.containers.map(f=>f.id)).size,slots.length)
  assert.deepEqual(tile.containers,bunker().containers)
  for(const m of [tile.base,tile.near]){
    const {data}=m.bake()
    assert.ok(data.length&&data.every(Number.isFinite))
    for(let i=1;i<data.length;i+=STRIDE)assert.ok(data[i]>=-40&&data[i]<-39)
  }
})

test('branch supplies reflect their service and final manifests scale with descent',()=>{
  const stocks=new Set()
  for(const type of ['bunker','power','lab','depot','drain','military']){
    let prior=0
    for(const depth of [16,24,32,40]){
      const d=bunker(depth,type),g=world({},d)
      const [aid,supply,relic,arms]=d.containers.map(f=>{
        const bag=g.peekLoot(f)
        assert.deepEqual(bag,g.peekLoot(f))
        for(const [id,n] of Object.entries(bag)){
          assert.ok(items[id]&&Number.isSafeInteger(n)&&n>0,id)
          assert.ok(stamp(id).includes('painted'),id)
        }
        return bag
      })
      stocks.add(JSON.stringify(supply))
      assert.ok(aid.kit&&aid.water&&supply.cell&&supply.ammo)
      assert.ok(relic.ruck&&relic.serum&&arms.grenade&&arms.vest)
      assert.ok(arms.ammo>prior)
      prior=arms.ammo
      const guns=Object.keys(arms).filter(id=>items[id].slot==='gun')
      assert.ok(guns.length>=(depth>=32?2:1))
      assert.equal(guns.some(id=>deep.includes(id)),depth>=32)
      assert.equal(guns.some(id=>bottom.includes(id)),depth===40)
      assert.equal(!!relic.vaultRation,depth>=32)
      assert.equal(!!relic.vaultSerum,depth===40)
      if(depth>=32)assert.ok(arms.ammo>150)
      for(const bag of [aid,supply])assert.ok(!bag.vaultRation&&!bag.vaultSerum)
    }
  }
  assert.ok(stocks.size>=6)
})

test('shallow metro rolls cannot bypass the reserve even with a lucky base crate',()=>{
  const base={fw100:1,fw180:1,fw186:1,fw187:1}
  for(const stock of ['metro','civilDefence','response','vaultArms','vaultRescue']){
    for(let seed=1;seed<=200;seed++){
      const bag=addStock({id:'stop/slot1',metro:true,kind:'crate',stock},base,seed)
      assert.ok([...deep,...bottom,'vaultRation','vaultSerum'].every(id=>!bag[id]))
    }
  }
  const above=addStock({id:'surface',kind:'crate'},base,7)
  for(const id of Object.keys(base))assert.ok(!above[id],id)
})

test('two survivors share the deep cache once, keep the rewards and can use both after a restore',()=>{
  const config={seed:'Unit',mode:'survival',nonce:0},state=new SharedState(config)
  const d=bunker(),host=world({testKit:false},d),guest=world({testKit:false},bunker())
  state.bind('host',host)
  state.bind('guest',guest)
  const relic=d.containers[2]
  host.p=guest.p=[8,1]
  assert.equal(withinReach(host,relic),false)
  host.y=guest.y=-40
  const ids=['vaultRation','vaultSerum']
  for(const id of ids){
    const n=host.peekLoot(relic)[id]
    assert.equal(appraise(host,id,{ticket:{}}).label,'Super rare')
    assert.equal(takeNearby(host,relic.id,id,n),n)
    assert.equal(takeNearby(guest,relic.id,id),0)
  }
  const {personal,shared}=JSON.parse(JSON.stringify(state.checkpoint('host')))
  const restored=world({saved:restoreState(config,personal,shared)},bunker())
  for(const id of ids)assert.ok(restored.bag[id]&&!restored.peekLoot(relic)[id])
  Object.assign(restored,{health:10,infection:82,bleed:3,food:5,water:8,warmth:10,energy:5})
  assert.ok(restored.use('vaultSerum'))
  assert.ok(restored.health>=80&&!restored.infection&&!restored.bleed)
  assert.ok(restored.use('vaultRation'))
  assert.ok(restored.food>=70&&restored.water>=50&&restored.warmth>=45&&restored.energy>=35)
})
