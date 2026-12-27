import assert from 'node:assert/strict'
import {advance,flat,world} from '../tests/fixture.mjs'
import {startRoadWork} from '../src/road-recovery.js'
import {remainingLitres} from '../src/petrol.js'
import {infectedStock} from '../src/local-stock.js'
import {profession} from '../src/professions.js'
import {infectedGear} from '../src/infected-gear.js'
import {attireCode,unpackAttire} from '../src/wardrobe/encounters.js'
import {presets} from '../src/wardrobe/catalogue.js'
import {infectedLocal,clothingKey,selectPreset,dutyRole} from '../src/wardrobe/distributions.js'
import {costumeFor} from '../src/wardrobe/costume-loot.js'
import {recoveredGarments} from '../src/wardrobe/population.js'
import {deposits} from '../src/trade-goods.js'
import {tradeAction} from '../src/trade-school.js'
import {costOf,quote} from '../src/trade.js'
import {items,preparations} from '../src/items.js'
import {roomFor} from '../src/packing.js'
import {sewAtTable} from '../src/wardrobe/pattern-book.js'

// Each encounter runs on a controlled first-day survivor. Record the ID and
// local conditions so an artist can repeat the clothing roll. Never grant
// the desired costume, role, gear or pocket item in advance.
export function encounterExamples(){
  const g=world({testKit:false}),seed=g.seedInt
  const drops={},seen=new Set(),looks=new Set()
  function inspect(id,context){
    const job=profession(id,seed)
    const attire=attireCode(seed,id,{...context,occupation:job,infected:true})
    const preset=unpackAttire(attire).preset,outfit=dutyRole(job,attire)
    const actor={id,attire,outfit,gear:infectedGear(id,seed)}
    const pocket=infectedStock(id,seed,outfit)
    const key=preset+'/'+(actor.gear??'')
    if(looks.has(key)&&Object.keys(pocket).every(k=>Object.hasOwn(drops,k)))return
    const costume=costumeFor(preset)
    const pieces=costume?undefined:recoveredGarments(g,actor)
    const f=g.addDrop(g.p,'infected',id,null,g.y,null,actor.gear,outfit,costume,pieces)
    const bag=g.cache[f.id]
    for(const [k,n] of Object.entries(bag)){
      const part=costume?.id===k?'costume':actor.gear===k||pieces?.[k]?'worn':items[k].slot==='blade'?'melee':'pocket'
      drops[k]??={kind:'infected',part,actor:id,seed:g.seed,context,outfit,preset,n}
    }
    looks.add(key)
    seen.add(preset)
  }
  for(const environment of Object.keys(infectedLocal)){
    const attempts=environment==='military'?48000:1300
    for(let i=0;i<attempts;i++){
      inspect(environment+i,{environment,degrees:[-9,20,34][i%3],rural:i%4===0,
        coast:true,climate:i%4===1?'desert':undefined})
    }
  }
  // Prefilter rare costume candidates. Run the full roll, including any
  // rare occupational override, before crediting a drop.
  for(let i=0;i<1000000&&seen.size<presets.length;i++){
    const id='fancy/'+i,preset=selectPreset({infected:true},clothingKey(seed,id))
    if(costumeFor(preset)&&!seen.has(preset))inspect(id,{})
  }
  assert.deepEqual(presets.filter(p=>!seen.has(p.id)).map(p=>p.name),[],'Missing infected presets')
  return {drops,presets:seen.size}
}

// These fixtures test the executable transactions. The path resolver has
// a separate job to prove each input has a source before crediting outputs.
export function gatherExamples({seed,sector,materials}){
  const rows={}
  for(const id of deposits){
    const site=flat()
    site.fieldwork={materials}
    const g=world({testKit:false},site)
    g.bag={}
    assert.ok(tradeAction(g,id),id)
    assert.deepEqual(g.bag,{[id]:materials[id]})
    rows[id]={kind:'gather',seed,sector,n:g.bag[id]}
  }
  return rows
}
export function verifyOffers(offers){
  const g=world({testKit:false})
  for(const [id,row] of Object.entries(offers)){
    g.bag={coins:costOf(id)}
    const {delta,error}=quote(g,{shelf:{[id]:row.n}},id)
    assert.ok(!error,id+' · '+error)
    assert.ok(g.exchange(delta),id)
    assert.deepEqual(g.bag,{[id]:1},id)
  }
}
export function checkedRecipes(){
  const g=world({testKit:false})
  g.bag={water:2,crock:1}
  assert.ok(tradeAction(g,'fill'))
  assert.deepEqual(g.bag,{empty:2,waterjar:1})
  const bank=flat()
  bank.features.push({id:'lake',kind:'area',tags:{natural:'water'},box:[1,-6,9,6],p:[[1,-6],[9,-6],[9,6],[1,6]]})
  const shore=world({testKit:false},bank)
  shore.bag={empty:1}
  assert.ok(shore.use('empty'))
  assert.deepEqual(shore.bag,{dirty:1})
  const camp=world({testKit:false})
  camp.bag={fire:1}
  assert.ok(camp.use('fire'))
  assert.ok(camp.advance(420))
  assert.ok(camp.useBuild(camp.structures[0],true))
  assert.deepEqual(camp.bag,{coldFire:1})
  const yard=world({testKit:false})
  const donor=yard.vehicles.donor={id:'donor',model:0,p:[2,0],u:[0,-1],yaw:0,v:0,y:0,hp:100,fuel:25}
  const litres=remainingLitres(donor)
  yard.bag={scrap:1};yard.cache['boot/donor']={};yard.reindex()
  assert(startRoadWork(yard,yard.boot(),'draw'))
  advance(yard,4)
  assert.deepEqual(yard.bag,{roadTin:1})
  assert(Math.abs(litres-remainingLitres(donor)-1)<.000001)
  const actions=[{kind:'pack',id:'coldFire',n:1,cost:{fire:1}},
    {kind:'fill',id:'roadTin',n:1,cost:{scrap:1},station:'vehicle'},
    {kind:'fill',id:'waterjar',n:1,cost:{water:2,crock:1}},
    {kind:'fill',id:'dirty',n:1,cost:{empty:1},station:'shore'}]
  for(const r of preparations){
    const tile=flat()
    tile.containers.push({id:'Tools',kind:'tools',fitting:'bench',p:[0,-1],y:1,name:'Workbench'})
    const cook=world({testKit:false},tile),key=r.key??r.id
    cook.structures.push({type:'fire',p:[1,0],y:0,until:cook.clock+90})
    const cost={...r.cost}
    if(r.lesson){
      cook.bag={book:1}
      assert.ok(tradeAction(cook,'read/'+r.lesson),key)
      cost.book=(cost.book||0)+1
    }
    cook.bag={}
    assert.ok(!roomFor(cook,r.cost),key+' ingredients exceed the starting pack')
    cook.bag={...r.cost}
    assert.ok(cook.craft(key),key)
    assert.deepEqual(cook.bag,{[r.id]:r.n},key)
    const sewing=r.bench&&sewAtTable(r)
    if(sewing){
      const room=flat()
      room.containers.push({id:'Machine',displayLine:'sewingRoom',fitting:'table',p:[0,-1],y:1})
      const tailor=world({testKit:false},room)
      tailor.bag={...r.cost}
      assert.ok(tailor.craft(key),key+' at sewing table')
      assert.deepEqual(tailor.bag,{[r.id]:r.n},key)
    }
    actions.push({kind:'make',key,id:r.id,n:r.n,cost,lesson:r.lesson,sewing,
      station:r.fire?'heat':r.bench?'workbench':'hand'})
  }
  return actions
}

// Test physical acquisition separately from availability. A heavy piece
// that adds capacity when equipped can be impossible to put in a bare pack.
export function checkTransfers(){
  const equipFirst=[]
  let equipped=0
  for(const [id,{slot}] of Object.entries(items)){
    function take(wear){
      const g=world({testKit:false})
      g.bag={}
      const source=g.addDrop(g.p,'dropped',null,{[id]:1})
      const n=wear?g.wearFrom(source,id):g.transfer(source,id)
      assert.equal((g.bag[id]||0)+(g.cache[source.id]?.[id]||0),1,id)
      if(n){
        assert.equal(g.bag[id],1,id)
        assert.ok(g.load<=g.capacity,id)
        if(wear)assert.equal(g.equip[slot],id)
      }
      return n
    }
    if(!take(false)){
      assert.ok(slot,'No pickup for '+id)
      equipFirst.push(id)
    }
    if(slot){
      assert.equal(take(true),1,id)
      equipped++
    }
  }
  return {equipped,equipFirst}
}
