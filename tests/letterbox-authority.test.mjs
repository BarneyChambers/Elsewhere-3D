import assert from 'node:assert/strict'
import test from 'node:test'
import {applyShared,checkpoint,restoreCheckpoint} from '../src/coop-save.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {findsPanel} from '../src/journal-panel.js'
import {trailMenu} from '../src/letterbox/book.js'
import {boxAction,command} from '../src/letterbox/play.js'
import {currentSheet} from '../src/letterbox/sites.js'
import {action,keyAction} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {complete,face,field,order,start,submit,wire} from './letterbox-fixture.mjs'

test('a dedicated walker reads the authoritative revision once, without spending another player’s supplies',()=>{
  const server=field(),guest=field(),client=field()
  const tx={},changes=[],rx={refresh:reason=>changes.push(reason)}
  start(client)
  client.serverReplica=true
  const app={game:client,panelId:'journal',group:'Finds',online:{dedicated:true}}
  const legacy=wire(makeFrame(server,tx))
  delete legacy.trailBoxes
  assert.ok(applyFrame(client,legacy,rx))
  assert.equal(client.trailBoxes,undefined)
  const relay=()=>{
    const frame=wire(makeFrame(server,tx))
    assert.ok(applyFrame(client,frame,rx))
    assert.deepEqual(client.trailBoxes,wire(server.trailBoxes))
    assert.deepEqual(client.bag,wire(server.bag))
    return frame
  }
  const {sheet}=currentSheet(client)
  const msg=order(client,'start',sheet.key)
  assert.deepEqual(Object.keys(msg),['cmd','k'])
  assert.equal(boxAction(client,msg.k),false)
  trailMenu(app,()=>assert.fail('local prediction'),'letterbox',msg.k)
  assert.equal(client.trailBoxes,undefined)
  assert.equal(action(server,{...msg,k:msg.k+'/5'}),false)
  assert.equal(action(server,{...msg,k:msg.k+'0'}),false)
  assert.ok(action(server,msg))
  assert.equal(action(server,msg),false)
  relay()
  assert.equal(relay().trailBoxes,undefined)
  face(server,'red')
  face(client,'red')
  const key=keyAction('KeyE',false,choiceIntent(client))
  let opened
  client.onPanel=(id,data)=>{opened={id,...data}}
  assert.ok(client.interact(false,key.choice))
  assert.equal(opened.letterbox,'red')
  assert.equal(client.trailBoxes.job.mask,0)
  assert.ok(action(server,key))
  assert.equal(action(server,key),false)
  relay()
  assert.equal(client.trailBoxes.job.mask,1)
  const take=order(client,'pack','tin')
  assert.equal(action(server,take),false)
  face(server,'tin')
  face(client,'tin')
  assert.ok(action(server,take))
  assert.equal(action(server,take),false)
  relay()
  assert.equal(client.trailBoxes.pages.length,1)
  assert.ok(changes.filter(s=>s==='trailBoxes').length>=3)
  const {personal,shared}=wire(checkpoint(server,true))
  assert.equal(shared.trailBoxes,undefined)
  applyShared(guest,shared)
  assert.equal(guest.trailBoxes,undefined)
  assert.deepEqual(restoreCheckpoint(server,personal,shared).trailBoxes,personal.trailBoxes)
  delete server.trailBoxes
  assert.ok(applyFrame(client,wire(makeFrame(server,tx)),rx))
  assert.equal(client.trailBoxes,undefined)
})

test('an untrusted save or journal delta cannot manufacture a sealed page, extra reply, stock or remote stop',()=>{
  const g=field(),client=field()
  for(let i=0;i<3;i++)complete(g,i)
  submit(g,'leave',1)
  start(g,3)
  const saved=wire(g.snapshot()),frame=wire(makeFrame(g))
  const b=saved.trailBoxes,[first,second,third]=b.pages
  const fail=trailBoxes=>{
    assert.throws(()=>validateSurvivor({...saved,trailBoxes}),/trail boxes/)
    assert.throws(()=>applyFrame(client,{...frame,trailBoxes},{}),/Invalid actor update/)
    assert.equal(client.trailBoxes,undefined)
  }
  for(const patch of [{revision:1},{revision:2**34},{pages:null},{pages:[first,first]},
    {pages:[first,second]},{pages:[{...first,reply:'pack'},second,third]},
    {pages:[first,second,{...third,reply:'leave'}]},{pages:Array(10).fill(first)},
    {pages:[{...first,day:-1}]},{pages:[{...first,choice:'keep'}]},{pages:[{...first,mask:0}]},
    {pages:[{...first,stock:'kit'}]},{stock:'scrap'},{job:null}])fail({...b,...patch})
  const {origin,red}=b.job
  for(const patch of [{origin:null},{mask:4},{mask:1.5},{key:first.key},{kind:'constructor'},{kind:'fake'},
    {key:-1},{name:'\n'},{name:'w'.repeat(81)},{payout:10},{reply:'leave'},{blue:red},{tin:origin},
    {red:{...red,p:[2**42,7]}},{red:{...red,y:red.y+134}},{red:{...red,p:[0]}},
    {tin:{...b.job.tin,kerb:true}},{origin:{...origin,p:first.origin.p}}])fail({...b,job:{...b.job,...patch}})
  g.trailBoxes.job.name='<img src=x> & West'
  g.trailBoxes.pages[0].name='</option><b>Unsafe</b>'
  const html=findsPanel(g)
  assert.ok(html.includes('&lt;img src=x&gt; &amp; West'))
  assert.ok(html.includes('&lt;/option&gt;&lt;b&gt;Unsafe&lt;/b&gt;'))
  assert.doesNotMatch(html,/<img|<b>Unsafe/)
})

test('abandoned slips and all malformed journal orders are inert, including after a later revisit',()=>{
  const g=field()
  complete(g,0)
  const job=start(g,1)
  face(g,'red')
  const before=wire(g.trailBoxes)
  for(const k of ['','__proto__','read/red',null,1,{},command(g,'read','tin'),command(g,'pack','red'),
    command(g,'read','blue'),command(g,'read','red/'),command(g,'__proto__','red'),command(g,'leave','0')])
    assert.equal(boxAction(g,k),false)
  assert.deepEqual(g.trailBoxes,before)
  const stale=order(g,'read','red')
  assert.ok(action(g,order(g,'discard',job.key)))
  const copy=field(validateSurvivor(wire(g.snapshot())))
  start(copy,1)
  face(copy,'red')
  assert.equal(action(copy,stale),false)
  assert.equal(copy.trailBoxes.job.mask,0)
})
