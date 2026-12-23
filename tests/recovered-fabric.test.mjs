import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {scale} from '../src/geo.js'
import {actionSlots} from '../src/hud.js'
import {packStamp,stamp} from '../src/inventory-art.js'
import {PeerMotion,pose} from '../src/peer-motion.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {moveAmount} from '../src/transfer-plan.js'
import {takeNearby} from '../src/vicinity.js'
import {visibleWardrobe,wearOutfit} from '../src/wardrobe/gameplay.js'
import {actorOutfit} from '../src/wardrobe/population.js'
import {garments} from '../src/wardrobe/catalogue.js'
import {headArt} from '../src/wardrobe/head-art.js'
import {protection} from '../src/wardrobe/loadout.js'
import {inventoryGear,issued,recoverable} from '../src/wardrobe/ratings.js'
import {dress,equip} from '../src/wardrobe/wardrobe.js'

const fabric=({color,pattern})=>({color,pattern})
const worn=(g,cut)=>visibleWardrobe(g).items.find(i=>i.id===cut)
const resume=g=>world({saved:validateSurvivor(structuredClone(g.snapshot()))})
function fallen(...ids){
  const tile=flat()
  tile.spawns=ids.map((id,i)=>({id:'clothes/'+id,p:[i,37]}))
  const g=world({testKit:false},tile)
  g.readyAtSpawn()
  g.p=[1,36]
  const looks=g.enemies.map(z=>actorOutfit(g,z,true))
  for(const z of g.enemies)g.horde.hurt(z,400)
  g.horde.prune(true)
  return {g,looks,drops:ids.map(id=>g.drops.find(d=>d.id==='drop/clothes/'+id))}
}

test('a striped polo keeps its original dry fabric on the ground, in the pack, on peers and through a save',()=>{
  const {g,looks,drops:[drop]}=fallen(305),id='found_polo'
  const original=looks[0].items.find(i=>i.id==='polo')
  assert.equal(original.pattern,'stripe')
  const art=packStamp(g,id,undefined,drop)
  assert(decodeURIComponent(art).includes('#'+scale(original.color,.78).toString(16).padStart(6,'0')))
  assert.notEqual(art,packStamp({fabrics:{[id]:{color:original.color,pattern:'plain'}}},id))
  assert.equal(moveAmount(g,drop,id,1),1)
  assert.deepEqual(fabric(worn(g,'polo')),fabric(original))
  assert.deepEqual(worn(g,'polo').condition,{})
  assert.equal(packStamp(g,id),art)
  const first=visibleWardrobe(g)
  assert.equal(visibleWardrobe(g),first)
  for(const dedicated of [false,true]){
    const peer=new PeerMotion()
    peer.add({...pose(g,false,dedicated),seq:1},0)
    const sample=peer.sample(0)
    assert(!sample.wear)
    assert.deepEqual(sample.wardrobe,first)
    if(dedicated){
      const delta={...pose(g,false,true),seq:2,stamp:100}
      delete delta.appearance
      peer.add(delta,100)
      assert.equal(peer.sample(250).wardrobe,sample.wardrobe)
      peer.add({...delta,seq:3,stamp:200,appearance:null},200)
      assert.equal(peer.sample(350).wardrobe,undefined)
    }
  }
  assert(g.drop(id))
  const pile=g.drops.at(-1)
  assert(!g.fabrics?.[id]&&!g.equip.shirt)
  assert(wearOutfit(g,dress(6,411)))
  const h=resume(g)
  assert.equal(packStamp(h,id,undefined,pile),art)
  assert.equal(takeNearby(h,pile.id,id),1)
  assert(!h.storedFabrics[pile.id])
  assert(wearOutfit(h,dress(1,7)))
  assert.deepEqual(fabric(worn(resume(h),'polo')),fabric(original))
})

test('identical cuts keep separate dyes while stacked, split cleanly and release the dye with the last copy',()=>{
  const {g,looks,drops:[first,second,last]}=fallen(12,70,131),id='found_jeans'
  const dyes=looks.map(look=>fabric(look.items.find(i=>i.id==='jeans')))
  assert.equal(new Set(dyes.map(row=>row.color)).size,3)
  assert.equal(g.wearFrom(first,id),1)
  const art=packStamp(g,id),state=visibleWardrobe(g)
  g.actionBar[0]=id
  const shortcut=actionSlots(g)
  assert.notEqual(art,packStamp(g,id,undefined,second))
  assert.equal(g.transfer(second,id),1)
  assert.equal(g.bag[id],2)
  assert.equal(visibleWardrobe(g),state)
  assert.deepEqual(g.fabrics[id],{...dyes[0],spares:[{...dyes[1],n:1}]})
  const stash={id:'camp/9',storage:true}
  g.cache[stash.id]={}
  assert.equal(g.transfer(stash,id,1,true),1)
  assert.deepEqual(g.fabrics[id],dyes[1])
  assert.deepEqual(fabric(worn(g,'jeans')),dyes[1])
  assert(g.drop(id))
  assert.deepEqual(g.storedFabrics[g.drops.at(-1).id][id],dyes[1])
  assert.equal(g.wearFrom(last,id),1)
  assert.deepEqual(fabric(worn(g,'jeans')),dyes[2])
  assert.notEqual(visibleWardrobe(g),state)
  assert.notEqual(actionSlots(g),shortcut)
  assert.equal(packStamp(g,id,undefined,stash),art)
  const h=resume(g)
  assert(h.give(id,-1))
  assert.equal(h.transfer(stash,id),1)
  assert(!h.storedFabrics[stash.id])
  assert(h.use(id))
  assert.deepEqual(fabric(worn(h,'jeans')),dyes[0])
})

test('rolled outerwear uses its fitted dye and print alongside any independent garment drop',()=>{
  for(const [n,id,other] of [[30,'jacket'],[201,'coat','found_leggings'],[290,'vest','found_combatPants'],[22,'jacket']]){
    const tile=flat()
    tile.spawns=[{id:'clothes/'+n,p:[0,37]}]
    tile.features.push({kind:'area',p:[[-64,-64],[64,-64],[64,64],[-64,64]],tags:{landuse:'military'},id:'army'})
    const g=world({testKit:false},tile)
    g.readyAtSpawn()
    const z=g.enemies[0],cut=inventoryGear[id],base=actorOutfit(g,z,true)
    assert.equal(z.gear,id)
    g.horde.hurt(z,400)
    g.horde.prune(true)
    const drop=g.drops.find(d=>d.id==='drop/'+z.id)
    const rows=g.storedFabrics[drop.id]
    if(n===22){
      assert.equal(base.preset,52)
      assert(!rows?.[id],'a hidden jacket has no displayed dye to recover')
      continue
    }
    const original=fabric(equip(base,cut).items.find(i=>i.id===cut))
    if(other)assert.deepEqual(rows[other],fabric(base.items.find(i=>i.id===inventoryGear[other])))
    assert.deepEqual(rows[id],original)
    const art=packStamp(g,id,undefined,drop)
    if(n===30){
      assert.equal(original.pattern,'woodland')
      assert(decodeURIComponent(art).includes('patternUnits'))
    }
    assert.match(stamp(id),/background-image:url\(data:image\/svg\+xml,/)
    assert.equal(art,packStamp({fabrics:{[id]:original}},id))
    assert.equal(g.wearFrom(drop,id),1)
    const h=resume(g)
    assert.deepEqual(fabric(worn(h,cut)),original)
    assert.equal(packStamp(h,id),art)
    if(other)assert.deepEqual(h.storedFabrics[drop.id][other],rows[other])
  }
})

test('older finds freeze on first drop and invalid swatches cannot replace real inventory or condition',()=>{
  const g=world({testKit:false}),id='found_hoodie'
  assert(g.give(id)&&g.use(id))
  const old=structuredClone(g.snapshot())
  delete old.storedFabrics
  const h=world({saved:validateSurvivor(old)}),before=fabric(worn(h,'hoodie'))
  assert(h.drop(id))
  const drop=h.drops.at(-1)
  assert(wearOutfit(h,dress(7,90)))
  assert.equal(h.wearFrom(drop,id),1)
  assert.deepEqual(fabric(worn(h,'hoodie')),before)
  const saved=h.snapshot()
  for(const bad of [null,[],{[id]:{...before,color:0x1000000}},{[id]:{...before,pattern:'none'}},
    {[id]:{...before,condition:{}}},{water:before},{found_jeans:before}])
    assert.throws(()=>validateSurvivor({...saved,fabrics:bad}),/fabric/)
  assert.throws(()=>validateSurvivor({...saved,storedFabrics:{[drop.id]:{[id]:before}}}),/fabric/)
})

test('dedicated stock shares the source dye and keeps carried fabric private and authoritative',()=>{
  const {g,looks,drops:[drop]}=fallen(15),id='trainers'
  const shoes=fabric(looks[0].items.find(i=>i.id==='trainers'))
  const state=new SharedState(g),guest=world({testKit:false}),client=world({testKit:false}),tx={},rx={}
  state.bind('host',g)
  state.bind('guest',guest)
  guest.p=g.p.slice()
  const initial=makeFrame(guest,tx)
  const invalid=structuredClone(initial)
  invalid.stock.find(([key])=>key===drop.id)[6][id].pattern='none'
  assert.throws(()=>applyFrame(client,invalid,rx),/Invalid actor/)
  assert(applyFrame(client,initial,rx))
  assert.deepEqual(client.storedFabrics[drop.id][id],shoes)
  assert.equal(takeNearby(guest,drop.id,id),1)
  assert(!g.fabrics&&!g.storedFabrics[drop.id]?.[id])
  const next=makeFrame(guest,tx),bad=structuredClone(next)
  bad.pack.fabrics[id].color=-1
  assert.throws(()=>applyFrame(client,bad,rx),/Invalid actor/)
  assert(applyFrame(client,next,rx))
  assert.deepEqual(fabric(worn(client,id)),shoes)
  const {personal,shared}=state.checkpointGroup()
  validateGroup(g,personal,shared)
  assert.deepEqual(restoreState(g,personal.guest,shared).fabrics[id],shoes)
  assert(!personal.host.fabrics&&!shared.fabrics)
  assert(guest.drop(id))
  assert(applyFrame(client,makeFrame(guest,tx),rx))
  assert(!client.fabrics)
  assert.deepEqual(g.storedFabrics[guest.drops.at(-1).id][id],shoes)
  const latest=state.checkpointGroup()
  validateGroup(g,latest.personal,latest.shared)
  assert.deepEqual(restoreState(g,latest.personal.host,latest.shared).storedFabrics,g.storedFabrics)
})

test('a naturally spawned chef yields the toque, jacket, checked trousers and clogs worn in the field',()=>{
  const tile=flat(),key='chef/233'
  tile.spawns=[{id:key,p:[0,37]}]
  const g=world({testKit:false},tile)
  g.readyAtSpawn()
  g.p=[0,36]
  const z=g.enemies[0],before=actorOutfit(g,z,true)
  assert.equal(before.preset,19)
  const parts={toque:'head',chefJacket:'body',workPants:'legs',clogs:'feet'}
  assert.deepEqual(before.items.map(i=>i.id),Object.keys(parts))
  assert.equal(before.items[2].pattern,'check')
  g.horde.hurt(z,400)
  g.horde.prune(true)
  const drop=g.drops.find(f=>f.id==='drop/'+key)
  for(const piece of before.items){
    const id='found_'+piece.id,look=fabric(piece)
    assert.equal(g.cache[drop.id][id],1)
    assert.deepEqual(g.storedFabrics[drop.id][id],look)
    const art=packStamp(g,id,undefined,drop)
    assert.equal(takeNearby(g,drop.id,id),1)
    assert.equal(takeNearby(g,drop.id,id),0)
    assert.equal(g.equip[parts[piece.id]],id)
    assert.equal(packStamp(g,id),art)
    assert.deepEqual(fabric(worn(g,piece.id)),look)
  }
  const h=resume(g)
  for(const piece of before.items)assert.deepEqual(fabric(worn(h,piece.id)),fabric(piece))
  for(const dedicated of [false,true]){
    const peer=new PeerMotion()
    peer.add({...pose(h,false,dedicated),seq:1},0)
    assert.deepEqual(peer.sample(0).wardrobe,visibleWardrobe(h))
  }
})

test('sealed helmets cannot stack with masks or glasses, even via transfers or a forged save',()=>{
  const g=world({testKit:false}),helm='found_motoHelmet',eyes='found_spectacles',face='found_gasMask'
  g.readyAtSpawn()
  const f=g.addDrop(g.p,'dropped',null,{[helm]:1,[eyes]:1,[face]:1})
  assert.equal(g.wearFrom(f,eyes),1)
  assert.equal(g.wearFrom(f,helm),0)
  assert.equal(g.wearFrom(f,face),0)
  assert.equal(g.cache[f.id][helm],1)
  assert.equal(takeNearby(g,f.id,helm),1)
  assert.equal(g.bag[helm],1)
  assert.equal(g.equip.eyes,eyes)
  assert(!g.equip.head)
  assert(!g.use(helm))
  const bad=structuredClone(g.snapshot())
  bad.equip.head=helm
  assert.throws(()=>validateSurvivor(bad),/incompatible equipment/)
  assert(g.use(eyes)&&g.use(helm))
  assert.equal(g.equip.head,helm)
  assert.equal(g.wearFrom(f,face),0)
  assert(worn(resume(g),'motoHelmet'))
})

test('every regular hat, helmet, pair of glasses and mask has a distinct drawing and a working slot',()=>{
  const slots={headwear:'head',helmet:'head',eyewear:'eyes',faceCovering:'face',respirator:'face'}
  const drawings=new Set()
  const g=world({testKit:false})
  g.readyAtSpawn()
  for(const {id:cut,slot,stagewear} of Object.values(garments)){
    if(!slots[slot]||stagewear)continue
    const piece=recoverable.get(cut)
    assert.equal(piece.slot,slots[slot],cut)
    const id=piece.id,art=stamp(id)
    assert(art.includes('image/svg+xml'),id)
    assert(!drawings.has(art),id)
    drawings.add(art)
    assert(g.give(id,1)&&g.use(id),id)
    assert.equal(g.equip[slots[slot]],id)
    assert(worn(g,cut),id)
    assert(g.use(id)&&g.give(id,-1),id)
  }
  assert.equal(drawings.size,Object.keys(headArt).length)
  assert(drawings.size>=89)
  const helmet='found_combatHelmet',torso=issued.vest.mitigation
  assert(issued.found_beanie.insulation>0)
  assert.equal(protection({head:'found_toque'}),0)
  assert.equal(protection({head:helmet,armour:'vest'}),torso+(1-torso)*issued[helmet].mitigation)
  assert(protection({head:helmet,armour:'vest'})>torso)
})
