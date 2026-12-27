import test from 'node:test'
import assert from 'node:assert/strict'
import {InstancedBufferAttribute,Matrix4,Scene} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {infected} from '../src/horde.js'
import {bags,garments,infectedGear,wornGear} from '../src/infected-gear.js'
import {InfectedPacks} from '../src/infected-wear.js'
import {appraise,priceContext} from '../src/appraisal.js'
import {items} from '../src/items.js'
import {packing} from '../src/packing.js'
import {infectedMelee,infectedStock,outfitLoot} from '../src/professions.js'
import {contents} from '../src/stock/supplies.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {moveAmount} from '../src/transfer-plan.js'
import {takeNearby} from '../src/vicinity.js'
import {visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {actorOutfit,uniformWithGear} from '../src/wardrobe/population.js'
import {recoverable,issued} from '../src/wardrobe/ratings.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {world,flat,advance,aimAt} from './fixture.mjs'

test('one in ten fallen infected has a separate melee roll without replacing any pocket or prize',t=>{
  const g=world({testKit:false}),seen=new Set()
  let armed=0
  for(let i=0;i<10000;i++){
    const ref='street/'+i,outfit=i%2?'MED-10':'KIT-01'
    const drop=g.addDrop(g.p,'infected',ref,null,0,null,null,outfit)
    const loot=g.cache[drop.id],pockets=outfitLoot(ref,g.seedInt,outfit)
    const extra=Object.keys(loot).filter(k=>!pockets[k])
    assert.ok(extra.length<=1)
    if(extra.length){
      const [id]=extra
      assert.equal(items[id].slot,'blade')
      seen.add(id);armed++
      assert.equal(loot[id],1)
      assert.equal(infectedStock(ref,g.seedInt,'NBR-01')[id],1)
      assert.equal(contents(ref,'infected',g.seedInt)[id],1)
      pockets[id]=1
    }
    assert.deepEqual(loot,pockets)
  }
  t.diagnostic(armed+' melee weapons in 10,000 drops')
  assert.ok(armed>900&&armed<1100)
  assert.deepEqual(seen,new Set(infectedMelee))
})

const choices=[...bags,...Object.keys(garments)]

test('a stable minority of infected carry gear, with a bias towards bags near vehicles',()=>{
  let total=0,motorists=0,residents=0
  const seen=new Set()
  for(let i=0;i<10000;i++){
    const id='spot/'+i,key=infectedGear(id,4)
    assert.equal(key,infected(id,[0,-3],4).gear)
    if(key){seen.add(key);total++}
    if(bags.includes(infectedGear(id+'/occupant',4)))motorists++
    if(bags.includes(infectedGear(id+'/resident',4)))residents++
  }
  assert.deepEqual(seen,new Set(choices))
  assert(total>1450&&total<2150)
  assert(motorists>residents*2)
})

test('each visible wearable survives a world save, adds to pockets and can be worn exactly once',async()=>{
  const g=world(),known=new Map()
  g.readyAtSpawn()
  for(let i=0;i<5000&&known.size<choices.length;i++){
    const z=infected('actor/'+i,[known.size*3,-1.19],g.seedInt)
    if(z.gear&&!known.has(z.gear))known.set(z.gear,z)
  }
  assert.equal(known.size,choices.length)
  g.enemies=[...known.values()]
  for(const z of g.enemies)g.horde.hurt(z,143)
  advance(g,1.61)
  const data=await saveWorld(new World(g.seed),{camera:{x:0,y:0,z:16},progress:g.snapshot()})
  const saved=(await readWorldSave(data)).progress
  for(const key of choices){
    const copy=world({saved:structuredClone(saved)})
    copy.readyAtSpawn(true)
    const z=copy.enemies.find(a=>a.gear===key)
    assert.equal(wornGear(copy,z),key)
    const f=copy.drops.find(d=>d.id==='drop/'+z.id)
    assert.equal(f.gear,key)
    assert.equal(copy.cache[f.id][key],1)
    const reference=world()
    reference.addDrop(z.p,'infected',z.id)
    assert.deepEqual(copy.cache[f.id],{...reference.cache[f.id],[key]:1})
    assert(items[key].slots>0&&appraise(copy,key,priceContext(copy)).unit>0)
    copy.p=[z.p[0],0]
    aimAt(copy,f.p,f.y)
    assert(copy.prompt?.label.includes(items[key].name))
    assert.equal(copy.wearFrom(f,key),1)
    assert.equal(copy.equip[items[key].slot],key)
    assert.equal(wornGear(copy,z),undefined)
    assert.equal(copy.wearFrom(f,key),0)
    assert.equal(copy.transfer(f,key),0)
    advance(copy,1.5)
    assert(!copy.cache[f.id]?.[key])
  }
})

function encounter(ids){
  const tile=flat()
  tile.spawns=ids.map((id,i)=>({id,p:[2*(i%12),37+2*Math.floor(i/12)]}))
  const g=world({testKit:false},tile)
  g.readyAtSpawn()
  return g
}

test('fallen infected leave each complete worn cut once with its actual dye and pattern',()=>{
  const ids=Array.from({length:144},(_,i)=>'clothes/'+i)
  // This costume includes ordinary shoes. Keep the folded set intact.
  const g=encounter([...ids,'fancy/15007']),actors=[]
  g.clock+=60*1440 // Late infection can leave an incomplete pair of shoes.
  // Cycle through the complete sample in daylight-sized groups.
  while(g.enemies.length&&actors.length<=ids.length){
    actors.push(...g.enemies)
    for(const z of g.enemies)g.horde.hurt(z,400)
    g.horde.prune(true)
    g.horde.seedArea()
  }
  g.horde.prune(true)
  assert.equal(actors.length,ids.length+1)
  assert.equal(new Set(actors.map(z=>z.id)).size,actors.length)
  assert.equal(g.drops.filter(f=>f.outfit).length,actors.length)
  const counts={}
  let incomplete=0
  for(const z of actors){
    const expected=infectedStock(z.id,g.seedInt,z.outfit),loot=g.cache['drop/'+z.id]
    if(z.gear)expected[z.gear]=(expected[z.gear]||0)+1
    const state=uniformWithGear(actorOutfit(g,z,true),z.gear)
    if(z.id==='fancy/15007')expected.costume139=1
    else for(const layer of state.items){
      const piece=recoverable.get(layer.id)
      if(!piece||piece.id===z.gear)continue
      if(layer.side!=='both'){incomplete++;continue}
      const {id,slot}=piece
      assert(!items[id].exclusive&&!items[id].costume)
      assert.deepEqual(g.storedFabrics['drop/'+z.id]?.[id],{color:layer.color,pattern:layer.pattern},z.id+'/'+id)
      expected[id]=(expected[id]||0)+1
      counts[slot]=(counts[slot]||0)+1
    }
    assert.deepEqual(loot,expected,z.id)
  }
  assert(incomplete>0)
  assert(counts.legs>100&&counts.feet>75&&counts.body+counts.shirt+counts.mid>100&&counts.head>0,JSON.stringify(counts))
})

test('taking jeans from the loot panel fills empty legs once, even with full pockets, and survives a save',async()=>{
  const g=encounter(['clothes/12']),z=g.enemies[0],id='found_jeans'
  g.p=[0,36]
  g.wardrobe=dress(6) // Cosmetic shorts leave the inventory slot free.
  g.horde.hurt(z,400)
  advance(g,1.6)
  const f=g.drops.find(d=>d.id==='drop/'+z.id)
  const {used,limit}=packing(g)
  assert(g.give('radio',limit-used))
  assert.equal(moveAmount(g,f,id,1),1)
  assert.equal(moveAmount(g,f,id,1),0)
  assert.equal(g.equip.legs,id)
  assert.equal(g.bag[id],1)
  assert(!packing(g).order.includes(id))
  assert(visibleWardrobe(g).items.some(i=>i.id==='jeans'))
  assert(!visibleWardrobe(g).items.some(i=>i.id==='cargoShorts'))
  const data=await saveWorld(new World(g.seed),{camera:{x:0,y:0,z:16},progress:g.snapshot()})
  const h=world({saved:validateSurvivor((await readWorldSave(data)).progress)})
  h.readyAtSpawn(true)
  h.horde.prune(true)
  assert.equal(takeNearby(h,f.id,id),0)
  assert.equal(h.equip.legs,id)
  assert.equal(h.bag[id],1)
  assert(visibleWardrobe(h).items.some(i=>i.id==='jeans'))
  assert(h.drop(id))
  assert.equal(h.equip.legs,undefined)
  assert.equal(h.bag[id],undefined)
  assert.deepEqual(visibleWardrobe(h),dress(6))
})

test('Vicinity wears recovered clothes after the body leaves and packs a second cut without swapping',()=>{
  const g=encounter(['clothes/12','clothes/13','clothes/15'])
  for(const z of g.enemies)g.horde.hurt(z,400)
  g.horde.prune(true)
  g.p=[1,36]
  assert.equal(takeNearby(g,'drop/clothes/12','found_jeans'),1)
  assert.equal(g.equip.legs,'found_jeans')
  assert.equal(takeNearby(g,'drop/clothes/12','found_jeans'),0)
  assert.equal(takeNearby(g,'drop/clothes/13','found_skinnyJeans'),1)
  assert.equal(g.equip.legs,'found_jeans')
  assert(packing(g).order.includes('found_skinnyJeans'))
  assert(g.use('found_jeans'))
  assert.equal(g.equip.legs,undefined)
  assert(g.use('found_skinnyJeans'))
  assert(visibleWardrobe(g).items.some(i=>i.id==='skinnyJeans'))
  g.p=[4,36]
  assert.equal(takeNearby(g,'drop/clothes/15','trainers'),1)
  assert.equal(g.equip.feet,'trainers')
})

test('leaving the area before a fall finishes keeps a single recoverable pack',()=>{
  const g=world(),z=infected('depart',[0,-2],g.seedInt)
  z.gear='ruck';g.enemies=[z]
  g.horde.hurt(z,155)
  g.p=[0,219]
  g.horde.prune()
  g.horde.prune()
  assert(!g.enemies.length)
  assert.equal(g.drops.filter(d=>d.gear==='ruck').length,1)
  assert.equal(g.cache['drop/depart'].ruck,1)
  assert.equal(g.drops.find(d=>d.gear==='ruck').kind,'dropped')
})

test('three shared pack meshes follow the blended torso and release all instances on the next frame',()=>{
  const data=new Float32Array(16*3)
  for(let i=0;i<3;i++)new Matrix4().makeTranslation(i,0,0).toArray(data,i*16)
  const live={rigs:[{joints:[{name:'Spine01'}]}],texture:{image:{data}},stride:16}
  const view={scene:new Scene()},packs=new InfectedPacks(view,live,250)
  const cross=new InstancedBufferAttribute(new Float32Array([2,.25,0]),3)
  const matrix=new Matrix4().makeTranslation(8,0,-1)
  matrix.elements[7]=.5
  const actual=new Matrix4()
  assert.equal(view.scene.children.length,bags.length)
  for(let i=0;i<250;i++)packs.add(bags[i%bags.length],0,matrix,cross,0)
  packs.flush()
  let count=0
  for(const mesh of view.scene.children){
    assert(mesh.visible)
    assert(mesh.geometry.index.count/3<1100)
    assert(mesh.geometry.attributes.position.array.every(Number.isFinite))
    mesh.getMatrixAt(0,actual)
    assert.equal(actual.elements[12],8.875)
    const a=actual.elements
    assert(Math.abs(a[14]+1.3*a[6]-.113*a[10]+1.15)<.04)
    assert.equal(actual.elements[15],2)
    count+=mesh.count
  }
  assert.equal(count,250)
  assert.equal(matrix.elements[7],.5)
  const bag=view.scene.children[0]
  bag.getMatrixAt(0,actual)
  const full=actual.clone()
  assert.equal(full.elements[3],0)
  packs.begin()
  matrix.elements[15]=.25
  packs.add(bags[0],0,matrix,cross,0)
  matrix.elements[15]=0
  packs.add(bags[0],0,matrix,cross,0)
  packs.flush()
  assert.equal(bag.count,1,'a hidden carrier leaves no floating luggage')
  bag.getMatrixAt(0,actual)
  assert.equal(actual.elements[3],.75,'carry the hidden fraction in the rigid instance row')
  actual.elements[3]=0
  assert.deepEqual(actual,full,'partial coverage keeps the pack anchored at its original scale')
  packs.begin();packs.flush()
  assert(view.scene.children.every(m=>!m.visible&&!m.count))
})

test('recovered chest armour follows the padded vest rule and ordinary clothing stays unarmoured',()=>{
  assert.equal(issued.vest.mitigation,.65*.6)
  assert.equal(issued.found_plateCarrier.mitigation,.99*.6)
  assert.equal(issued.found_tee.mitigation,undefined)
  assert.equal(issued.found_jeans.mitigation,undefined)
})
