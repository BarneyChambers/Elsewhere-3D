import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {infected} from '../src/horde.js'
import {gathering} from '../src/outbreak.js'
import {outfits,profession,outfitLoot,rewards} from '../src/professions.js'
import {infectedStock} from '../src/local-stock.js'
import {items,recipes} from '../src/items.js'
import {checkContent,contentCatalogue} from '../tools/content-catalogue.mjs'
import {pocketLink,pocketOdds,pocketSources} from '../src/stock/pocket-guide.js'
import {sourceIndex} from '../src/stock/sources.js'
import {recordings} from '../src/recordings.js'
import {appraise,priceContext} from '../src/appraisal.js'
import {packing} from '../src/packing.js'
import {markView} from '../src/optics.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {takeNearby,vicinity} from '../src/vicinity.js'
import {flat,world} from './fixture.mjs'

test('all 200 sets differ irrespective of order, and only eight add exclusive rewards',()=>{
  const tables=new Set(),bonus=new Set()
  for(const [key,row] of Object.entries(outfits)){
    assert.equal(key,row.id)
    assert.equal(new Set(row.loot).size,3)
    assert(row.loot.every(id=>items[id]&&!items[id].exclusive))
    tables.add(row.loot.toSorted().join('/'))
    if(row.rare){
      const {id}=rewards[key]
      assert.equal(items[id].name,row.rare.name)
      assert.equal(items[id].exclusive,key)
      assert(!recipes.some(r=>r.id===id))
      bonus.add(id)
    }
    const seen=new Set()
    for(let i=0;i<150;i++){
      const loot=outfitLoot('table/'+i,18,key)
      assert.equal(Object.keys(loot).length,row.rare?2:1)
      const ordinary=Object.keys(loot).find(k=>!items[k].exclusive)
      assert.equal(loot[ordinary],1)
      if(row.rare)assert.equal(loot[rewards[key].id],1)
      seen.add(ordinary)
    }
    assert.deepEqual(seen,new Set(row.loot))
  }
  assert.equal(tables.size,200)
  assert.equal(bonus.size,8)
})

test('a million independent citizens share a single rare roll and 50/35/15 pockets',t=>{
  const seen=new Set(),counts=[0,0,0]
  let rare=0
  for(let i=0;i<1_000_000;i++){
    const id='citizen/'+i,job=profession(id,193),row=outfits[job]
    seen.add(job)
    if(row.rare)rare++
    const bag=outfitLoot(id,193,job)
    counts[row.loot.findIndex(k=>bag[k])]++
  }
  t.diagnostic(rare+' rare · ordinary slots '+counts.join(' / '))
  assert.equal(seen.size,200)
  assert(rare>=840&&rare<=1160)
  for(const [i,want] of [500000,350000,150000].entries())assert(Math.abs(counts[i]-want)<2500)
})

test('local businesses, routes and rural climate bias mixed crowds in every city family',()=>{
  function count(group,d){
    let locals=0
    for(let i=0;i<1000;i++)if(profession('local/'+i,383,d,[0,0]).startsWith(group))locals++
    return locals
  }
  for(const architecture of ['brick','panel','stone','tile','lantern','gallery','veranda','timber','glass','court']){
    const town=business=>({doors:[{id:'shop',tags:{},p:[0,3]}],rooms:[{id:'shop',business,architecture}]})
    const hospital=count('MED',town('hospital')),garage=count('GAR',town('car_repair'))
    assert(hospital>480&&hospital<800&&count('MED',town('apartments'))<100)
    assert(garage>480&&garage<800&&count('GAR',town('house'))<100)
  }
  assert(count('RNG',{env:{biome:'alpine'}})>480)
  assert(count('AGR',{env:{biome:'steppe'}})>480)
  assert(count('PST',{features:[{kind:'line',p:[[-60,6],[60,6]],tags:{highway:'primary'}}]})>480)
  for(const [shop,job] of [['car_repair','GAR-01'],['pharmacy','MED-05'],['bakery','KIT-04']]){
    const sector={features:[{kind:'point',p:[[0,0]],tags:{shop}}]}
    assert(count(job,sector)>190)
  }
})

test('a gathering retains its workplace through offset changes, streaming and saves',()=>{
  const tile=()=>{
    const d=flat()
    d.seed=51
    d.features=[{kind:'point',p:[[41,4]],id:'ward',tags:{amenity:'hospital'}}]
    d.cluster=gathering(d)
    return d
  }
  const g=world({},tile())
  g.readyAtSpawn()
  const jobs=()=>Object.fromEntries(g.enemies.map(z=>[z.id,z.outfit]))
  const residents=jobs()
  assert.equal(Object.keys(residents).length,20)
  assert(Object.values(residents).filter(job=>job.startsWith('MED')).length>10)
  g.clock=1200
  g.horde.seedArea()
  const before=jobs()
  assert.equal(Object.keys(before).length,200)
  assert(Object.values(before).filter(job=>job.startsWith('MED')).length>90)
  g.p=[0,250];g.horde.prune()
  assert.equal(g.enemies.length,0)
  const d=tile()
  // Even if placement has to move past another frontage, this crowd
  // belongs to the ward that originally drew it together.
  d.features.push({kind:'point',p:[[48,4]],id:'workshop',tags:{shop:'car_repair'}})
  g.p=[0,0];g.horde.seedArea(d)
  assert.deepEqual(jobs(),before)
  const snapshot=structuredClone(g.snapshot())
  const h=world({saved:validateSurvivor(snapshot)})
  assert.deepEqual(Object.fromEntries(h.enemies.map(z=>[z.id,z.outfit])),before)
  snapshot.enemies[0].outfit='constructor'
  assert.throws(()=>validateSurvivor(snapshot),/infected/)
  delete snapshot.enemies[0].outfit
  const old=world({saved:validateSurvivor(snapshot)})
  old.readyAtSpawn(true)
  assert(outfits[old.enemies[0].outfit])
})

function settle(g,id,outfit){
  const z=infected(id,[0,-1.5],g.seedInt,false,outfit)
  delete z.gear
  g.enemies.push(z)
  g.horde.hurt(z,200)
  g.horde.prune(true)
  return g.drops.find(f=>f.id==='drop/'+id)
}
test('forced rare drops survive a full bag, a partial transfer, a native save and a second visit',async()=>{
  for(const [key,{id}] of Object.entries(rewards)){
    const g=world({testKit:false})
    g.readyAtSpawn()
    const f=settle(g,'forced/'+key,key)
    assert.equal(appraise(g,id,priceContext(g)).label,'Super rare')
    assert(f.name.includes(outfits[key].role))
    assert(g.records.at(-1).text.includes(items[id].name))
    assert.equal(f.outfit,key)
    const loot=vicinity(g).find(s=>s.f.id===f.id).bag
    const regular=outfits[key].loot.find(k=>loot[k])
    assert.equal(takeNearby(g,f.id,regular),1)
    for(const k of Object.keys(loot))if(items[k].slot==='blade')assert.equal(takeNearby(g,f.id,k),1)
    g.bag={coins:99*12}
    assert.equal(packing(g).used,12)
    assert.equal(takeNearby(g,f.id,id),0)
    assert.deepEqual(g.cache[f.id],{[id]:1})
    g.p=[0,25]
    assert.equal(vicinity(g).length,0)
    const bytes=await saveWorld(new World(g.seed),{camera:{x:0,y:0,z:17},progress:g.snapshot()})
    const h=world({saved:validateSurvivor((await readWorldSave(bytes)).progress)})
    h.p=[0,0]
    assert.deepEqual(h.cache[f.id],{[id]:1})
    assert(h.give('coins',-99))
    assert.equal(takeNearby(h,f.id,id),1)
    assert.equal(takeNearby(h,f.id,id),0)
    assert.equal(takeNearby(h,f.id,regular),0)
    assert.equal(h.bag[id],1)
    assert.deepEqual(h.peekLoot(f),{})
    assert(!h.drops.some(d=>d.id===f.id))
  }
})

test('a parking warden can yield actual currency, and travel settles the fall only once',()=>{
  const g=world()
  let id
  for(let i=0;i<50;i++)if(outfitLoot('warden/'+i,g.seedInt,'CIV-06').coins){id='warden/'+i;break}
  assert(id)
  const z=infected(id,[0,-1.5],g.seedInt,false,'CIV-06')
  g.enemies.push(z);g.horde.hurt(z,200)
  g.relocate({p:[0,0],centre:[0,0],town:'Field'})
  g.integrate(flat());g.readyAtSpawn(false,true)
  assert.equal(takeNearby(g,'drop/'+id,'coins'),1)
  assert.equal(takeNearby(g,'drop/'+id,'coins'),0)
  assert.equal(g.bag.coins,1)
})

test('relocating an active horde keeps the same individuals, including any special outfit',()=>{
  const g=world({mode:'horde'})
  g.readyAtSpawn()
  g.enemies[3].outfit='MED-10'
  g.enemies[11].hp=14
  const people=()=>g.enemies.map(({id,outfit,gear,model,hp})=>({id,outfit,gear,model,hp}))
  const before=people()
  g.relocate({p:[0,0],centre:[0,0],town:'Hill'})
  validateSurvivor(g.snapshot())
  g.integrate(flat());g.readyAtSpawn(false,true)
  assert.deepEqual(people(),before)
  validateSurvivor(g.snapshot())
})

test('all eight finds have usable effects, with a saved tuning profile, a chime and repeat harvests',()=>{
  const g=world({testKit:false})
  g.bag=Object.fromEntries(Object.values(rewards).map(r=>[r.id,1]))
  const sounds=[]
  g.sound=(...a)=>sounds.push(a)
  assert(g.use('skylark')&&g.use('routezero'))
  assert.equal(packing(g).limit,48)
  g.marker=[0,-36];g.route=[[0,0],[0,-14],[0,-36]]
  assert(g.use('ridgeline'))
  assert.match(g.records.at(-1).text,/36 m/)
  g.pitch=.12
  assert(g.use('keeper')&&markView(g))
  assert.match(g.records.at(-1).text,/0°/)
  g.glasses=0
  assert(g.use('departure'))
  g.clock=1049
  assert(g.advance(3))
  assert.equal(g.stats.chimed,g.day)
  assert.equal(sounds.filter(([name])=>name==='clock').length,2)
  g.mood=25;g.energy=30
  assert(g.use('pier'))
  assert.equal(sounds.at(-1)[4].item,'pier')
  assert(g.use('pier'))
  assert.equal(g.energy,45);assert.equal(g.mood,50)
  const plot={id:'camp/1',type:'plot',created:g.clock,y:0,p:[0,-1],u:[1,0],w:1.92,d:1.32,h:.25}
  g.structures.push(plot)
  assert(g.use('winterpear')&&!g.bag.winterpear)
  for(let i=1;i<=2;i++){
    g.clock+=1081;g.useBuild(plot)
    assert.equal(g.bag.pear,3*i)
  }
  g.driving='car'
  const car=g.vehicles.car={id:'car',p:[1,0],y:0,yaw:0,u:[1,0],model:0,v:0,hp:100,fuel:42}
  assert(g.use('redline'))
  car.setup=[1,1,1,1,1]
  assert(g.use('redline')&&!car.setup)
  const h=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert(h.use('redline'))
  assert.deepEqual(h.vehicles.car.setup,[1,1,1,1,1])
})

test('work clothes stay separate from each job’s carried object, with useful finds for all regions',()=>{
  const pool=new Set(),sources=sourceIndex()
  for(const row of Object.values(outfits))for(const id of row.loot){
    pool.add(id)
    assert(items[id].weight<=1&&!items[id].slot&&!items[id].souvenir&&!items[id].costume,id)
    assert(sources.get(id).get('Infected pockets').has(row.role),id)
  }
  for(const job of Object.values(outfits)){
    if(job.loot.includes('shiftSheet'))assert(job.id.startsWith('MED-'))
    if(job.loot.includes('tyreTag'))assert(['GAR-08','REC-03','PST-04'].includes(job.id))
    if(job.loot.includes('patchedApron'))assert(['NBR-08','GAR-03','EDU-04'].includes(job.id))
  }
  assert(pool.size>=200)
  for(const {id} of recordings)assert(pool.has(id))
  for(const [job,key] of Object.entries({'MED-08':'dentalCard','MED-09':'petCard','KIT-01':'menuCard',
    'KIT-04':'flourOrder','GAR-02':'repairOrder','GAR-08':'tyreTag','AIR-03':'baggageTag','AGR-10':'seedList',
    'RTL-04':'patternBook','PST-02':'parcelSlip','MFG-09':'clockWorks','REC-05':'boutCard'})){
    assert(outfits[job].loot.includes(key),job)
  }
})

test('a fallen cook has exactly one pocket roll alongside a single copy of each visible layer',()=>{
  const g=world({testKit:false})
  const pieces={found_chefJacket:{color:0x224564,pattern:'plain'},found_toque:{color:0xf1dfd1,pattern:'plain'}}
  for(let i=0;i<24;i++){
    const ref='chef/'+i
    const f=g.addDrop(g.p,'infected',ref,null,g.y,null,null,'KIT-01',null,pieces)
    assert.deepEqual(g.peekLoot(f),{...infectedStock(ref,g.seedInt,'KIT-01'),found_chefJacket:1,found_toque:1})
    assert.equal(g.storedFabrics[f.id].found_chefJacket.color,0x224564)
  }
  const prior=g.drops[0]
  g.cache[prior.id]={herbs:1}
  assert.deepEqual(g.peekLoot(prior),{herbs:1})
})

test('bad pockets are rejected before publishing a draft even if every key is a real item',()=>{
  for(const id of ['comet','ammo','found_toque','lightMast','vaultSerum','wayBell','plasters','deskFan']){
    const draft=contentCatalogue()
    draft.occupations.groups[0].outfits[0].loot[1]=id
    assert.throws(()=>checkContent(draft),/loot/,id)
  }
  const clone=contentCatalogue()
  const rows=clone.occupations.groups[0].outfits
  rows[1].loot=rows[0].loot.toReversed()
  assert.throws(()=>checkContent(clone),/loot/)
})

test('a public pocket card and its links describe each roll without depending on cached belongings',()=>{
  assert.equal(pocketOdds({kind:'cabinet',outfit:'KIT-01'}),'')
  assert.equal(pocketOdds({kind:'infected',outfit:'constructor'}),'')
  assert.equal(pocketSources('comet'),'')
  for(const job of Object.values(outfits)){
    const source={kind:'infected',outfit:job.id},card=pocketOdds(source)
    assert(card.includes(job.role))
    assert(!pocketLink(source,'comet'))
    assert(!pocketLink(source,''))
    for(let i=0;i<3;i++){
      const id=job.loot[i],rate=[50,35,15][i]+'%'
      assert(pocketLink(source,id))
      assert(card.includes('data-do="findGoods:'+id+'"'))
      assert(card.includes('<strong>'+rate+'</strong>'))
      const guide=pocketSources(id)
      assert(guide.includes(job.role+' · '+rate))
      assert(guide.includes('data-piece="'+id+'" aria-current="true"'))
    }
    if(job.rare){
      assert(card.includes('Bonus'))
      assert(pocketLink(source,rewards[job.id].id))
    }else assert(!card.includes('Bonus'))
  }
})
