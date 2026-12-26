import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,aimAt} from './fixture.mjs'
import {rect} from '../src/geo.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {militaryCase} from '../src/military-cases.js'
import {militaryCases} from '../src/stock/military.js'
import {stockFor} from '../src/local-stock.js'
import {items} from '../src/items.js'
import {stackSize} from '../src/packing.js'
import {guns} from '../src/field-kit.js'
import {issue} from '../src/stock/equipment.js'
import {equipmentHint,equipmentLeads} from '../src/stock/locations.js'
import {sourceIndex,supplyLeads,surfaceGoods} from '../src/stock/sources.js'
import {stopOdds} from '../src/stock/stop-odds.js'
import {takeNearby,wearSet,withinReach} from '../src/vicinity.js'
import {outfitPlan} from '../src/wardrobe/dressing.js'
import {protection} from '../src/wardrobe/loadout.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {checkSource} from '../tools/stock-audit.mjs'

const area={id:'p0/0/0/military',kind:'area',tags:{landuse:'military'}}
const premium=[...issue.deep,...issue.bottom]
function fixture(slot,owned=true,key=slot==='command'?'hq':'south/'+slot,site=area){
  const tile=flat()
  tile.base=new Batch()
  tile.near=new Batch()
  tile.owns=()=>owned
  tile.label=()=>true
  tile.obstacle=(p,u,w,d,y,h,entity)=>{
    const shape=rect(p,u,w,d)
    for(const [i,a] of shape.entries())tile.solids.push({a,b:shape[(i+1)%4],shape,entity,r:.055,y,h})
  }
  tile.loot=(id,p,y,kind,name,room,info)=>tile.containers.push({id,p,y,kind,name,room,...info})
  militaryCase(tile,site,key,slot,[0,-1.6],0,[1,0])
  return tile
}

test('each military case has one searchable, solid, bounded shell and an unobstructed approach',()=>{
  for(const slot of Object.keys(militaryCases)){
    const tile=fixture(slot),other=fixture(slot,false)
    assert.equal(other.base.n+other.near.n+other.solids.length+other.containers.length,0)
    const [f]=tile.containers
    assert.equal(tile.containers.length,1)
    assert.deepEqual(f,fixture(slot).containers[0])
    assert.equal(tile.solids.length,4)
    assert.ok(tile.solids.every(s=>s.entity===f.id))
    for(const m of [tile.base,tile.near]){
      const {data,indices}=m.bake()
      assert.ok(data.length&&data.every(Number.isFinite))
      assert.ok(indices.length/3<200)
      for(let i=0;i<data.length;i+=STRIDE){
        assert.ok(Math.abs(data[i])<=.671&&Math.abs(data[i+2]+1.6)<=.331)
        assert.ok(data[i+1]>=0&&data[i+1]<.75)
      }
    }
    const g=world({testKit:false},tile)
    assert.ok(withinReach(g,f))
    aimAt(g,f.p,f.y)
    assert.equal(g.prompt?.item?.id,f.id)
    assert.ok(!Object.hasOwn(g.cache,f.id))
  }
})

test('every fresh search supplies its full kit and shows only eligible goods in local guidance',()=>{
  for(const [slot,line] of Object.entries(militaryCases)){
    const [f]=fixture(slot).containers,odds=stopOdds()(f),seen=new Set()
    const publicIds=surfaceGoods(f)
    assert.equal(new Set(line.ids).size,line.ids.length)
    for(let seed=1;seed<=320;seed++){
      const bag=stockFor(f,seed)
      checkSource(f,bag)
      assert.deepEqual(bag,stockFor(f,seed,10))
      assert.ok(Object.keys(bag).length>=7)
      for(const [id,n] of Object.entries(bag)){
        seen.add(id)
        assert.ok(publicIds.includes(id)&&odds(id)[n]>0,id)
        assert.ok(!items[id].risk&&!items[id].spoiled,id)
      }
      if(slot==='arms'){
        const weapons=Object.keys(bag).filter(id=>guns[id])
        assert.equal(weapons.length,3)
        assert.ok(bag.ammo>=weapons.reduce((n,id)=>n+guns[id].size,0))
        for(const group of [issue.service,issue.precision,issue.support])assert.ok(group.some(k=>bag[k]))
      }
      if(slot==='gear')assert.ok(bag.ruck&&bag.found_plateCarrier&&bag.found_webbing)
      if(slot==='aid')assert.ok(bag.kit>=3&&bag.serum>=3&&bag.bandage>=4)
      if(slot==='rations')assert.ok(bag.water>=6&&bag.stew>=3&&bag.porridge>=3)
      if(slot==='command'){
        assert.ok(bag.vaultRation===2&&bag.ammo>=240&&bag.found_heavyPlate&&bag.found_heavyHelmet)
        assert.equal(premium.filter(k=>bag[k]).length,1)
      }else assert.ok(!bag.vaultRation&&!premium.some(k=>bag[k]))
      assert.ok(!bag.vaultSerum)
    }
    assert.deepEqual(seen,new Set(publicIds))
    for(const id of seen)assert.ok([...sourceIndex().get(id).values()].some(labels=>[...labels].some(s=>s.includes('Military'))),id)
  }
  const [hq]=fixture('command').containers
  const g={p:[0,0],space:{nearby:()=>[hq]},cache:{},peekLoot(){assert.fail('peeked at command stock')}}
  for(const id of premium){
    assert.match(equipmentHint(id),/Military command/)
    assert.equal(equipmentLeads(g).get(id).key,hq.id)
    assert.deepEqual(stopOdds()(hq)(id),[.75,.25])
  }
  assert.equal(supplyLeads(g).get('vaultRation').key,hq.id)
  assert.ok(!equipmentLeads(g).has('vaultRation'))
  g.cache[hq.id]={}
  assert.equal(supplyLeads(g).size,0)
})

test('vehicle posts issue one pocket stack per fitted weapon and advertise only their own reloads',()=>{
  const ids=['fw172','fw174']
  for(const [key,issued] of [['centre/3',[ids[0]]],['inner3/0',[ids[0]]],['inner0/0',ids],
    ['inner1/2',[ids[1]]],['centre/0',[]],['inner0/3',[]],['inner3/0/arms/extra',[]]]){
    const [f]=fixture('arms',true,key+'/arms').containers
    const g={p:[0,0],space:{nearby:()=>[f]},cache:{}}
    const bag=stockFor(f,124),odds=stopOdds()(f)
    checkSource(f,bag)
    assert.equal(bag.ammo,192)
    assert.equal(bag.grenade,3)
    assert.equal(Object.keys(bag).filter(id=>guns[id]).length,3)
    for(const id of ids){
      const count=issued.includes(id)?stackSize(id):0
      assert.equal(bag[id]??0,count)
      assert.equal(odds(id)[count],1)
      assert.equal(surfaceGoods(f).includes(id),!!count)
      assert.equal(equipmentLeads(g).get(id)?.key,count?f.id:undefined)
      assert.throws(()=>checkSource(f,{...bag,[id]:count+1}),new RegExp(id))
    }
    for(const id of issue.demolition)if(!issued.includes(id))assert.ok(!(id in bag))
    g.cache[f.id]={}
    assert.equal(equipmentLeads(g).size,0)
  }
  assert.match(equipmentHint('fw172'),/Motor Pool/)
  assert.match(equipmentHint('fw174'),/Field Hospital/)
})

test('the command exception cannot be acquired from a civilian shelf, other slot or invalid case',()=>{
  const [hq]=fixture('command').containers
  for(const tile of [fixture('command',true,'south'),fixture('aid',true,'hq'),fixture('unknown'),
    fixture('command',true,'hq',{...area,tags:{landuse:'residential'}})]){
    assert.equal(tile.containers.length+tile.solids.length+tile.base.n+tile.near.n,0)
  }
  for(const change of [{kind:'home'},{militarySite:'other'},{military:'constructor'},{military:'arms'},
    {id:hq.id+'/extra'},{storage:true},{room:'farm',fitting:'shelf'},{metro:true}]){
    const f={...hq,...change}
    assert.deepEqual(stockFor(f,9),{})
    assert.ok(!surfaceGoods(f)?.length)
    assert.throws(()=>checkSource(f,stockFor(hq,9)),/invalid military/)
  }
  const [arms]=fixture('arms').containers
  for(const id of [...premium,'vaultRation','vaultSerum','comet']){
    assert.throws(()=>checkSource(arms,{...stockFor(arms,9),[id]:1}),new RegExp(id))
  }
  assert.throws(()=>checkSource(hq,{...stockFor(hq,9),vaultSerum:1}),/vaultSerum/)
})

test('military outfits fit fresh survivors and the shared command cache stays claimed after save and restore',()=>{
  const config={seed:'Unit',mode:'survival',nonce:0}
  for(const slot of ['gear','command']){
    const state=new SharedState(config),tile=fixture(slot),[f]=tile.containers
    const host=world({testKit:false},tile),guest=world({testKit:false},fixture(slot))
    state.bind('host',host)
    state.bind('guest',guest)
    const bag=host.peekLoot(f),plan=outfitPlan(host,f,bag)
    assert.equal(plan.reason,'')
    assert.equal(plan.ids.length,slot==='gear'?8:3)
    assert.equal(wearSet(host,f.id,plan.key),plan.ids.length)
    assert.ok(protection(host.equip)>.6)
    assert.equal(wearSet(guest,f.id,plan.key),0)
    for(const id of plan.ids)assert.ok(host.fabrics[id]&&!guest.peekLoot(f)[id])
    if(slot==='command'){
      const gun=premium.find(id=>bag[id])
      assert.equal(takeNearby(host,f.id,gun,1,true),1)
      assert.equal(takeNearby(host,f.id,'ammo',240),240)
      assert.equal(takeNearby(host,f.id,'vaultRation',2),2)
      assert.equal(takeNearby(guest,f.id,gun),0)
      assert.equal(guest.peekLoot(f).serum,2)
    }
    const {personal,shared}=JSON.parse(JSON.stringify(state.checkpoint('host')))
    const restored=world({saved:restoreState(config,personal,shared)},fixture(slot))
    assert.deepEqual(restored.peekLoot(f),host.peekLoot(f))
    assert.deepEqual(restored.fabrics,host.fabrics)
    assert.deepEqual(restored.equip,host.equip)
    if(slot==='command')assert.ok(restored.bag.vaultRation===2&&restored.bag.ammo===240)
  }
})

test('military branches increase every reserve while preserving the depth gates',()=>{
  for(const depth of [16,24,32,40])for(const stock of ['aid','supply','arsenal','relic']){
    const f={kind:'crate',id:'post/'+stock,stock,metro:true,depth,reserve:'military'}
    const bag=stockFor(f,123),ordinary=stockFor({...f,reserve:'depot'},123)
    checkSource(f,bag)
    assert.ok(Object.values(bag).reduce((a,b)=>a+b)>Object.values(ordinary).reduce((a,b)=>a+b))
    assert.equal(!!bag.vaultSerum,stock==='relic'&&depth===40)
    assert.equal(!!bag.vaultRation,stock==='relic'&&depth>=32)
    assert.equal(issue.deep.some(id=>bag[id]),stock==='arsenal'&&depth>=32)
    assert.equal(issue.bottom.some(id=>bag[id]),stock==='arsenal'&&depth===40)
    if(stock==='arsenal')assert.ok(issue.support.some(id=>bag[id])&&issue.precision.some(id=>bag[id]))
  }
})
