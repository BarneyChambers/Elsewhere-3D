import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {collections,souvenirIds} from '../src/souvenirs.js'
import {journalPoint} from '../src/finds.js'
import {keepsakePanel} from '../src/keepsake-panel.js'
import {checkpoint,applyShared,restoreCheckpoint} from '../src/coop-save.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'

const wire=data=>JSON.parse(JSON.stringify(data))
const start=()=>{
  const g=world({testKit:false,mode:'survival',nonce:42})
  g.readyAtSpawn()
  return g
}
const reading={id:'reading/shelf',room:'reading',name:'Reading room',kind:'library',place:'civic',venue:'reading',fitting:'shelf',p:[1,0]}
const snapshot=g=>validateSurvivor(wire(g.snapshot()))

test('looking and opening never count, and only a successful transfer records a first find',()=>{
  const g=start()
  assert.equal(g.peekLoot(reading).bookOwl,1)
  g.stockContainer(reading)
  assert.ok(!g.keepsakes)
  const bag=g.bag
  g.bag={wood:3000}
  assert.equal(g.transfer(reading,'bookOwl'),0)
  assert.ok(!g.keepsakes)
  g.bag=bag
  g.p=[1.5,8];g.clock=1589.9;g.street='Owl Lane'
  assert.equal(g.transfer(reading,'bookOwl'),1)
  const first={p:[1.5,8],minute:1589,where:'Owl Lane'}
  assert.deepEqual(g.keepsakes,{bookOwl:first})
  assert.ok(g.give('bookOwl',-1))
  g.p[0]=8;g.street='Ferry Road';g.clock+=500
  const before=g.records.length
  assert.ok(g.give('bookOwl'))
  assert.equal(g.records.length,before)
  assert.deepEqual(g.keepsakes.bookOwl,first)
  assert.ok(g.give('bookOwl',-1))
  const now=world({saved:snapshot(g)})
  assert.equal(now.bag.bookOwl,undefined)
  assert.deepEqual(now.keepsakes.bookOwl,first)
  const pos=journalPoint(now,'kbookOwl')
  assert.deepEqual(pos,first.p)
  pos[1]=0
  assert.deepEqual(now.keepsakes.bookOwl,first)
  assert.equal(journalPoint(now,'kconstructor'),null)
  assert.match(keepsakePanel(now),/First found[\s\S]*Day 2 at 02:29[\s\S]*Owl Lane/)
})

test('an old save recovers only items actually carried and never invents an original address',()=>{
  const state=snapshot(start())
  state.bag.wayBell=1
  state.cache[reading.id]={bookOwl:1}
  delete state.keepsakes
  const g=world({saved:validateSurvivor(wire(state))})
  assert.deepEqual(g.keepsakes,{wayBell:true})
  assert.equal(journalPoint(g,'kwayBell'),null)
  assert.match(keepsakePanel(g),/Already in your pack/)
  assert.deepEqual(snapshot(g).keepsakes,{wayBell:true})
})

test('all sets survive removal and a full journal, with one entry per ID and one completion per set',()=>{
  const g=start()
  for(const [i,set] of collections.entries()){
    for(const {id} of set.pieces){
      assert.ok(g.give(id))
      assert.ok(g.give(id,-1))
      g.clock+=1
    }
    assert.ok(g.records.at(-1).text.startsWith('Completed '+set.title))
    assert.equal(Object.keys(g.keepsakes).length,(i+1)*10)
  }
  const saved=snapshot(g)
  assert.equal(Object.keys(saved.keepsakes).length,souvenirIds.size)
  const html=keepsakePanel(g)
  assert.match(html,/10 \/ 10 sets complete/)
  assert.match(html,/Trumpet mute/)
  assert.equal((html.match(/class="keepTile"/g)??[]).length,10)
  assert.match(keepsakePanel(g,'wingBadge'),/Winged bonnet badge/)
  assert.equal((html.match(/class="keepTab"/g)??[]).length,collections.length)
  assert.ok(!JSON.stringify(saved.keepsakes).includes('Trumpet mute'))
  const client=start()
  assert.ok(applyFrame(client,wire(makeFrame(g)),{}))
  assert.deepEqual(client.keepsakes,g.keepsakes)
})

test('a shared emptied shelf never copies another survivor’s collection into the second seat',()=>{
  const a=start(),b=start()
  a.stockContainer(reading)
  assert.equal(a.transfer(reading,'bookOwl'),1)
  b.give('moonGlobe')
  const {personal,shared}=wire(checkpoint(a,true))
  assert.equal(shared.keepsakes,undefined)
  assert.deepEqual(personal.keepsakes,a.keepsakes)
  applyShared(b,shared)
  assert.equal(b.cache[reading.id].bookOwl,undefined)
  assert.equal(b.keepsakes.bookOwl,undefined)
  assert.ok(b.keepsakes.moonGlobe)
  assert.deepEqual(restoreCheckpoint(a,personal,shared).keepsakes,a.keepsakes)
})

test('dedicated corrections clear predicted discoveries, reject damaged channels and give the next confirmed pickup',()=>{
  const server=start(),client=start(),tx={},rx={}
  client.give('bookOwl')
  assert.ok(client.keepsakes.bookOwl)
  assert.ok(applyFrame(client,wire(makeFrame(server,tx)),rx))
  assert.ok(!client.keepsakes)
  server.give('windFish')
  const next=wire(makeFrame(server,tx))
  assert.ok(next.keepsakes.windFish)
  assert.equal(makeFrame(server,tx).keepsakes,undefined)
  const saved=snapshot(server)
  for(const bad of [[],{book:true},{windFish:false},{windFish:{}},{constructor:true},
    ...[{p:[1]},{p:[2**40,0]},{minute:-1},{minute:.5},{where:'x'.repeat(45)},{where:4},{where:'a\nb'},{extra:1}]
      .map(change=>({windFish:{...server.keepsakes.windFish,...change}}))]){
    assert.throws(()=>validateSurvivor({...saved,keepsakes:bad}),/keepsakes|record names/i)
    assert.throws(()=>applyFrame(client,{...next,keepsakes:bad},rx))
    assert.ok(!client.keepsakes)
  }
  assert.ok(applyFrame(client,next,rx))
  assert.deepEqual(client.keepsakes,server.keepsakes)
  assert.equal(client.bag.windFish,1)
})

test('the story shows escaped sign text, the original minute, the right building and no private search result',()=>{
  const g=start()
  g.street='<b>Star & Moon</b>'
  g.clock=127
  g.give('starWheel')
  const html=keepsakePanel(g)
  assert.match(html,/Astronomy school/)
  assert.match(html,/Day 1 at 02:07/)
  assert.match(html,/&lt;b&gt;Star &amp; Moon&lt;\/b&gt;/)
  assert.doesNotMatch(html,/<b>Star/)
  assert.match(html,/data-do="findGoods:starWheel"/)
  assert.match(html,/data-do="journalMap:kstarWheel"/)
  assert.doesNotMatch(keepsakePanel(g,'toyIron'),/journalMap:/)
})
