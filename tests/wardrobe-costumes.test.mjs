import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {items} from '../src/items.js'
import {stamp} from '../src/inventory-art.js'
import {appraise} from '../src/appraisal.js'
import {CoopWorld} from '../src/coop-world.js'
import {packAction,action} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {infectedStock} from '../src/professions.js'
import {garmentAction,garmentPanel} from '../src/garment-care.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {costumes,hasPiece} from '../src/wardrobe/costume-loot.js'
import {clothingKey,selectPreset} from '../src/wardrobe/distributions.js'
import {generateOutfit,actorOutfit} from '../src/wardrobe/population.js'
import {dress,equip,serialize} from '../src/wardrobe/wardrobe.js'
import {appearanceCode} from '../src/wardrobe/gameplay.js'
import {closetPanel,changeOutfit} from '../src/wardrobe/closet.js'

const clone=x=>JSON.parse(JSON.stringify(x))
const start=()=>world({testKit:false})

test('all twenty sets are attainable by infected, independently of everyday novelty and rare occupations',()=>{
  assert.equal(costumes.length,20)
  assert.equal(new Set(costumes.map(c=>stamp(c.id))).size,20)
  const g=start(),seen=new Set(),context={infected:true}
  let n=0
  for(let i=0;i<1000000;i++){
    const id='fancy/'+i,key=clothingKey(g.seedInt,id)
    const chosen=selectPreset(context,key)
    if(chosen<121)continue
    n++
    assert(selectPreset({environment:'costume_shop'},key)<121)
    assert(selectPreset({infected:true,stage:-1},key)<121)
    assert(selectPreset({infected:true,rare:true,occupation:'MED-01'},key)<121)
    assert.equal(generateOutfit('Unit',id,{stage:4}).preset,chosen)
    seen.add(chosen)
  }
  assert(n>=70&&n<=135,n)
  assert.deepEqual(seen,new Set(costumes.map(c=>c.preset)))
  for(const {id,preset,pieces} of costumes){
    assert.equal(items[id].costume,preset)
    assert.equal(appraise(g,id,{ticket:{}}).label,'Super rare')
    assert(pieces.length>0)
    assert(!g.use(id))
    assert(g.give(id)&&g.use(id))
    assert.equal(g.wardrobe.preset,preset)
    assert.equal(g.bag[id],1)
    assert(pieces.every(k=>hasPiece(g,k)))
    assert(g.give(id,-1))
    assert.equal(g.wardrobe,undefined)
  }
})

function encounter(){
  const tile=flat()
  // Stable actor ID discovered by population sampling. Use the real spawn,
  // death and drop paths, including the original occupation and gear.
  tile.spawns=[{id:'fancy/15007',p:[0,37]}]
  const g=world({testKit:false},tile)
  g.readyAtSpawn()
  const z=g.enemies[0]
  assert.equal(actorOutfit(g,z,true).preset,139)
  g.p=[0,36]
  g.horde.hurt(z,400)
  g.time+=46
  g.horde.prune()
  g.horde.prune()
  const expected=infectedStock(z.id,g.seedInt,z.outfit)
  if(z.gear)expected[z.gear]=(expected[z.gear]||0)+1
  const source=g.drops.find(d=>d.id==='drop/'+z.id)
  assert.match(source.name,/Super rare/)
  assert.deepEqual(g.cache[source.id],{...expected,costume139:1})
  return {g,source}
}

test('a recovered costume survives save, clothing care, swapping, server commands and replica reconciliation',()=>{
  const {g,source}=encounter(),key='costume139'
  const replica=start()
  replica.readyAtSpawn()
  assert(!action(g,packAction('use',key)))
  assert(!action(g,{cmd:'wardrobe',appearance:appearanceCode(dress(139))}))
  assert(!closetPanel(g).includes('value="139"'))
  const take=packAction('take',key,source)
  assert(action(g,take))
  assert(!action(g,take))
  assert(closetPanel(g).includes('value="139"'))
  assert(action(g,packAction('use',key)))
  assert.equal(g.wardrobe.preset,139)
  applyFrame(replica,clone(makeFrame(g)))
  assert.equal(replica.bag[key],1)
  assert.deepEqual(replica.wardrobe,g.wardrobe)
  g.speed=4;g.rain=.8;g.advance(10)
  const r=g.garments[key]
  assert(r.wet>0&&r.dirt>0&&r.wear>0)
  assert(garmentPanel(g).includes('wash/costume139'))
  assert(changeOutfit(g,'preset',{preset:1,seed:0}))
  const h=world({saved:validateSurvivor(clone(g.snapshot()))})
  assert(h.use(key))
  const condition=()=>h.wardrobe.items.find(i=>i.id==='dinosaurHead').condition
  assert.equal(condition().dirty,r.dirt/100)
  assert.equal(condition().wet,r.wet/100)
  assert(h.give('thread')&&h.give('soap'))
  assert(garmentAction(h,'wash/'+key))
  assert.equal(condition().wet,1)
  assert.equal(condition().dirty,0)
  assert(garmentAction(h,'cloth/'+key))
  assert.equal(condition().worn,0)
  const saved=validateSurvivor(clone(h.snapshot()))
  assert.deepEqual(world({saved}).wardrobe,h.wardrobe)
  delete saved.bag[key]
  assert.throws(()=>validateSurvivor(saved),/costume ownership/)
  assert(h.drop(key))
  assert.equal(h.wardrobe,undefined)
})

test('changing the base preset or pasting a custom piece cannot bypass ownership',()=>{
  const g=start()
  g.readyAtSpawn()
  const mixed=equip(dress(1),'jesterHat')
  assert.throws(()=>changeOutfit(g,'import',{code:serialize(mixed)}),/Missing costume/)
  assert(!action(g,{cmd:'wardrobe',appearance:appearanceCode(mixed)}))
  assert(g.give('costume140'))
  assert(changeOutfit(g,'preset',{preset:1,seed:1040}))
  assert(g.use('costume140'))
  assert.equal(g.wardrobe.seed,1040)
  assert(changeOutfit(g,'import',{code:serialize(mixed)}))
  assert(hasPiece(g,'fishnets'))
  assert(g.drop('costume140'))
  assert.deepEqual(g.wardrobe,dress(1))
  assert(!hasPiece(g,'fishnets'))
  assert(g.give('costume121'))
  assert(hasPiece(g,'fishnets'))
  assert(!hasPiece(g,'jesterHat'))
})

test('a private co-op guest receives one real set from the host and can wear it',()=>{
  const {g:a,source}=encounter(),b=start()
  b.readyAtSpawn()
  b.p=a.p.slice()
  const guest=new CoopWorld(b,{host:false,send:packet=>host.receive(clone(packet))})
  const host=new CoopWorld(a,{host:true,send:packet=>guest.receive(clone(packet))})
  const player=g=>({p:g.p,y:g.y,name:'Friend',paused:false})
  const step=()=>{guest.update(.13,player(a));host.update(.13,player(b))}
  step()
  const shared=b.drops.find(d=>d.name==='Shared supplies')
  assert(shared)
  b.transfer(shared,'costume139')
  b.transfer(shared,'costume139')
  step()
  assert.equal(b.bag.costume139,1)
  assert.equal(a.cache[source.id].costume139,undefined)
  assert(b.use('costume139'))
  assert.equal(b.wardrobe.preset,139)
})
