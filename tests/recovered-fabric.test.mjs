import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {scale} from '../src/geo.js'
import {actionSlots} from '../src/hud.js'
import {packStamp} from '../src/inventory-art.js'
import {PeerMotion,pose} from '../src/peer-motion.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {moveAmount} from '../src/transfer-plan.js'
import {takeNearby} from '../src/vicinity.js'
import {visibleWardrobe,wearOutfit} from '../src/wardrobe/gameplay.js'
import {actorOutfit} from '../src/wardrobe/population.js'
import {dress} from '../src/wardrobe/wardrobe.js'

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
  assert(!g.fabrics?.[id]&&!g.equip.body)
  assert(wearOutfit(g,dress(6,411)))
  const h=resume(g)
  assert.equal(packStamp(h,id,undefined,pile),art)
  assert.equal(takeNearby(h,pile.id,id),1)
  assert(!h.storedFabrics[pile.id])
  assert(wearOutfit(h,dress(1,7)))
  assert.deepEqual(fabric(worn(resume(h),'polo')),fabric(original))
})

test('identical cuts keep separate dyes until stacked, split cleanly and release the dye with the last copy',()=>{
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
  assert.deepEqual(g.fabrics[id],dyes[0])
  const stash={id:'camp/9',storage:true}
  g.cache[stash.id]={}
  assert.equal(g.transfer(stash,id,1,true),1)
  assert(g.drop(id))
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
