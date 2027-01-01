import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {postDesk,postAction} from '../src/relief/work.js'
import {opens,alignPosts,day,receiptLimit,validPostRun} from '../src/relief/book.js'
import {cashLimit,signedRun} from '../src/relief/dispatches.js'
import {postPanel} from '../src/relief/panel.js'
import {yardFor,benches} from '../src/relief/yard.js'
import {yardPrint} from '../src/relief/yard-print.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {action,menuAction} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {tradeAction} from '../src/trade-school.js'

const wire=o=>JSON.parse(JSON.stringify(o))
function game(saved){
  const land=flat()
  land.fieldwork={materials:{clay:3,sand:1,gravel:2,rush:2}}
  const g=world({mode:'survival',testKit:false,saved},land)
  g.readyAtSpawn(false)
  return g
}
const find=(g,action,id)=>postDesk(g).offers.find(w=>w.action===action&&(id===undefined||w.id===id))
function sign(g,verb,id){
  const w=find(g,verb,id)
  assert.ok(w,verb)
  assert.equal(w.reason,'')
  assert.ok(postAction(g,w.key))
  assert.ok(validPostRun(g.postRun,g.clock))
  assert.equal(postAction(g,w.key),false,'stale offer')
}
function morning(g){
  g.clock=opens(g.postRun)+.25
  g.food=g.water=g.energy=g.warmth=100
  g.updateContext()
}

function started(){
  const g=game()
  sign(g,'start')
  for(const id of [0,2,0]){
    assert(!find(g,'yard'))
    assert(!find(g,'gather'))
    assert.match(find(g,'draw','wood').reason,/3 handovers/)
    sign(g,'stores',id)
    morning(g)
  }
  return g
}

test('three signatures open four illustrated trades. Raw or prepared goods share the daily handover',()=>{
  const g=started()
  assert.equal(new Set(benches.map(yardPrint)).size,4)
  assert.equal(find(g,'draw','wood').cost,1)
  sign(g,'draw','wood')
  for(let i=0;i<8;i++){
    const y=yardFor(g.postRun.count),kind=i<4?0:1,id=kind?y.prepared:y.id
    assert.equal(y,benches[i%4])
    assert.match(find(g,'yard',kind).reason,/Need/)
    assert.ok(g.give(id,kind?1:2))
    const page=postPanel(g,'yard'),order=find(g,'yard',kind),before=g.postRun,at=g.clock
    assert.ok(page.includes(y.title)&&page.includes(y.task)&&page.includes(yardPrint(y)))
    assert.doesNotMatch(page,/NaN|undefined|Infinity/)
    assert.equal(order.minutes,kind?15:55)
    assert.equal(order.reward,1)
    if(before.stamps===cashLimit)assert.match(postPanel(g,order.key),/Extra stamps/)
    const carry=find(g,'carry')
    sign(g,'yard',kind)
    assert.equal(g.clock-at,order.minutes)
    assert.equal(g.postRun.count,before.count+1)
    assert.equal(g.postRun.stamps,Math.min(cashLimit,before.stamps+1))
    assert.equal(g.bag[id],undefined)
    assert.equal(g.postRun.log.at(-1).load,kind)
    assert.equal(g.postRun.log.at(-1).method,'yard')
    assert.ok(postPanel(g,'book').includes(y.reply))
    assert.equal(postAction(g,carry.key),false)
    assert(!find(g,'gather')&&!find(g,'yard')&&!find(g,'stores'))
    morning(g)
  }
  assert.deepEqual(game(validateSurvivor(wire(g.snapshot()))).postRun,wire(g.postRun))
})

test('gathering on the slip quotes the same square and day as Trades. It creates no stamp or automatic handover',()=>{
  const g=started()
  const old=find(g,'gather'),before=wire(g.postRun)
  assert.equal(old.amount,3)
  assert.match(postPanel(g,old.key),/daily gathering/)
  g.clock+=day
  assert.equal(postAction(g,old.key),false)
  const delayed=find(g,'gather')
  assert.equal(delayed.reason,'')
  g.bag={radio:120}
  assert.ok(find(g,'gather').reason)
  assert.equal(postAction(g,delayed.key),false)
  g.bag={}
  g.clock=Math.ceil(g.clock/day)*day-5
  const at=g.clock
  assert.match(postPanel(g,find(g,'gather').key),/tomorrow/)
  sign(g,'gather')
  assert.deepEqual(g.postRun,before)
  assert.equal(g.bag.clay,3)
  assert.equal(g.clock,at+10)
  assert.equal(tradeAction(g,'sand'),false)
  const fresh=game(validateSurvivor(wire(g.snapshot())))
  assert.equal(tradeAction(fresh,'clay'),false)
  sign(fresh,'yard',0)
  assert.equal(fresh.bag.clay,1)
  assert.equal(fresh.postRun.stamps,before.stamps+1)
})

test('threat, last-minute shortage, dispatch or death during a shift cannot sign a held offer',()=>{
  const g=started()
  sign(g,'gather')
  const order=find(g,'yard',0),start=g.clock
  g.enemies.push({hp:100,p:g.p})
  assert.equal(postAction(g,order.key),false)
  g.enemies.pop()
  assert.ok(g.give('clay',-2))
  assert.equal(postAction(g,order.key),false)
  assert.equal(g.clock,start)
  assert.ok(g.give('clay'))
  sign(g,'carry')
  assert.equal(postAction(g,order.key),false)
  sign(g,'return')
  assert.equal(postAction(g,order.key),false)
  const before=wire(g.postRun)
  g.health=.001;g.bleed=8;g.food=0
  assert.equal(postAction(g,find(g,'yard',0).key),false)
  assert.ok(g.health<=0)
  assert.deepEqual(g.postRun,before)
  assert.equal(g.bag.clay,2)
})

test('the host resolves one gathering trip and shift using only validated keys. Replicas receive the bag and receipt together',()=>{
  const host=started(),client=game(),rx={},tx={}
  client.serverReplica=true
  const sync=()=>applyFrame(client,wire(makeFrame(host,tx)),rx)
  assert.ok(sync())
  for(const verb of ['gather','yard']){
    const {key}=find(client,verb)
    assert.equal(postAction(client,key),false)
    assert.equal(action(host,menuAction('postWork',key+'1')),false)
    const request=menuAction('postWork',key)
    assert.ok(action(host,request))
    assert.equal(action(host,request),false)
    assert.ok(sync())
    assert.deepEqual(client.postRun,wire(host.postRun))
    assert.deepEqual(client.bag,wire(host.bag))
  }
  assert.equal(client.bag.clay,1)
  assert.equal(client.postRun.count,4)
  assert.equal(client.postRun.stamps,7)
})

test('receipts enforce opening day, work duration, one-stamp pay, valid loads and a closed schema',()=>{
  const g=started(),at=opens(g.postRun)
  sign(g,'gather');sign(g,'yard',0)
  const reject=edit=>{
    const saved=wire(g.snapshot()),b=saved.postRun
    edit(b,b.log.at(-1))
    assert.equal(validPostRun(b,saved.clock),false)
    assert.throws(()=>validateSurvivor(saved))
  }
  reject(b=>{b.log[0].method='yard'})
  reject((b,r)=>{r.load=2})
  reject((b,r)=>{r.at=at+54})
  reject((b,r)=>{r.load=1;r.at=at+14})
  reject((b,r)=>{r.amount=1})
  reject(b=>{b.stamps++})
})

test('after old cards roll off the book still aligns once to an earlier co-op clock and resumes at the next opening',()=>{
  const g=started()
  while(g.postRun.count<signedRun*2+2){
    assert.ok(g.give(yardFor(g.postRun.count).prepared))
    sign(g,'yard',1)
    morning(g)
  }
  const book=wire(g.postRun),last=book.log.at(-1).at
  assert.equal(book.log.length,receiptLimit)
  assert.ok(book.count>receiptLimit)
  const h=game(validateSurvivor(wire(g.snapshot())))
  h.clock=400.75
  alignPosts(h)
  assert.deepEqual(h.postRun,{...book,offset:last-400})
  alignPosts(h)
  assert.ok(validPostRun(h.postRun,h.clock))
  assert(!find(h,'yard'))
  morning(h)
  assert.ok(h.give(yardFor(book.count).prepared))
  sign(h,'yard',1)
  assert.equal(h.postRun.count,book.count+1)
})
