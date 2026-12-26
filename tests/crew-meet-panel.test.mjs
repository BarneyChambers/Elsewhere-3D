import assert from 'node:assert/strict'
import test from 'node:test'
import {crewTab,conversation} from '../src/contact.js'
import {crewMeetCommand} from '../src/crew/meet-panel.js'
import {meeting,callIndex} from '../src/crew/meet-record.js'
import {journalClickGuard} from '../src/input-keys.js'
import {bindings} from '../src/key-bindings.js'
import {panel} from '../src/panels.js'
import {party,dawn,platform,service,tune} from './crew-party.mjs'
import {agree,arrive,discuss,split,steps} from './crew-meeting.mjs'

function book(t,g=split()){
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  const host={dataset:{},hidden:true,contains:()=>false,querySelectorAll:()=>[],querySelector:()=>null}
  const focus=[]
  const heading={focus:()=>focus.push('focus'),scrollIntoView:opts=>focus.push(opts.block)}
  globalThis.document={getElementById:id=>id==='meetHeading'?heading:host}
  const app={game:g,panelId:'journal',group:'Crew',settings:{},data:{},saves:0,resumed:0,
    save(){this.saves++},resume(){this.resumed++},show(id){this.panelId=id}}
  const press=value=>crewMeetCommand(app,panel,value)
  const confirm=()=>host.innerHTML.match(/data-do="crewMeet:(confirm\/\d+)"/)?.[1]
  panel(app)
  return {g,app,host,focus,press,confirm}
}

test('the existing Crew page previews two checked paths without changing the game or pin. Confirmation is explicit',t=>{
  const {g,app,host,focus,press,confirm}=book(t),a=g.partner
  g.marker=[18,42]
  const old=structuredClone(a)
  assert.match(host.innerHTML,/value="Crew" selected/)
  assert.match(host.innerHTML,/crewMeet:half/)
  assert.doesNotMatch(host.innerHTML,/crewMeet:camp|crewMeet:confirm/)
  press('half')
  const one=confirm()
  assert(one)
  assert.match(host.innerHTML,/role="img" aria-label="Two checked walks/)
  assert.match(host.innerHTML,/aria-live="polite"/)
  assert.match(host.innerHTML,/meetYou/)
  assert.match(host.innerHTML,/meetThem/)
  assert.match(host.innerHTML,/You · 12 m/)
  assert.match(host.innerHTML,/West &lt;Field&gt; &amp; Pier/)
  assert.doesNotMatch(host.innerHTML,/<Field>|NaN|undefined/)
  assert.deepEqual(focus,['focus','nearest'])
  assert.deepEqual(a,old)
  assert.deepEqual(g.marker,[18,42])
  press('dismiss');press('half')
  const two=confirm()
  assert(two&&two!==one)
  press(one)
  assert.deepEqual(a,old)
  app.group='Finds';press(two);app.group='Crew'
  app.panelId='contact';press(two);app.panelId='journal'
  assert.deepEqual(a,old)
  press(two);press(two)
  assert.equal(app.saves,1)
  assert.equal(app.resumed,1)
  assert.equal(meeting(a).phase,'walking')
  assert.deepEqual(g.marker,[18,42])
  const key=callIndex(a)
  press('route/'+key)
  assert.equal(app.panelId,'map')
  assert.deepEqual(g.marker,meeting(a).site.p)
  assert.deepEqual(g.route[0],g.p)
  assert.deepEqual(g.route.at(-1),g.marker)
  assert.equal(g.routePlan,null)
  assert.equal(g.directions,null)
  arrive(g);discuss(g)
  app.panelId='journal';g.marker=null
  const stamp=callIndex(a)
  press('visit/0/'+key)
  press('visit/0/'+stamp+'/other')
  assert.equal(g.marker,null)
  press('visit/0/'+stamp)
  assert.deepEqual(g.marker,a.passbook.meetings.history[0].site.p)
})

test('a remote order is sent just once. The client cannot move a partner while awaiting a host response',t=>{
  const {g,app,press,confirm,host}=book(t),sent=[]
  g.serverReplica=true
  app.online={dedicated:true,command:m=>{sent.push(m);return true}}
  const a=g.partner
  press('half')
  const old=confirm()
  g.y=3.4
  press(old)
  assert.match(host.innerHTML,/Someone moved/)
  assert(!sent.length)
  g.y=0
  press('half')
  a.p[1]+=1
  press(confirm())
  assert.match(host.innerHTML,/Someone moved/)
  assert(!sent.length)
  press('half')
  const key=confirm()
  press(key);press(key)
  assert.equal(sent.length,1)
  assert.equal(sent[0].cmd,'crewMeet')
  assert.equal(sent[0].source,a.id)
  assert.equal(app.resumed,1)
  assert.equal(app.saves,0)
  assert(!meeting(a))
  assert(a.passbook.watch.open)
})

test('the press guard covers preview, acceptance and the face-to-face decision without swallowing keyboard activation',()=>{
  for(const [from,to] of [
    ['crewMeet:half','crewMeet:confirm/3'],['crewMeet:camp','crewMeet:confirm/4'],
    ['crewMeet:confirm/3','crewMeet:stop/5'],['contactAction:meethold/3','contactAction:meetwalk/3']
  ]){
    const guard=journalClickGuard()
    const at=(timeStamp,detail=1)=>({timeStamp,detail,clientX:142,clientY:87})
    assert(!guard(from,at(0)))
    assert(guard(to,at(117)))
    assert(!guard(to,at(118,0)))
    assert(!guard(to,at(1200)))
  }
})

test('the next job and remapped controls stay intelligible when walking, stopped, and at the agreed spot',t=>{
  t.after(()=>bindings.load())
  assert(bindings.assign('use',0,'F2').ok)
  assert(bindings.assign('journal',0,'F4').ok)
  const g=dawn(party(1))
  tune(g,0);split(g)
  assert.match(g.objective().hint,/Meet .* · F4 Crew/)
  g.p=[400,400]
  assert.match(g.objective().hint,/Locate .* · F4 Crew/)
  g.p=[25,10]
  agree(g)
  assert.match(crewTab(g),/Paused · First light/)
  assert.doesNotMatch(crewTab(g),/Talk to .* to move a blocked stop/)
  g.p=[400,400]
  steps(g)
  assert.match(g.objective().hint,/F4 · Crew/)
  assert.match(crewTab(g),/Cancel and hold position/)
  g.p=[25,10]
  agree(g,'retry');arrive(g)
  assert.match(g.objective().hint,/F2 · Talk nearby/)
  assert.match(crewTab(g),/Talk with F2/)
  g.p=g.partner.p.slice()
  assert.match(conversation(g),/contactAction:meetwalk/)
  assert.doesNotMatch(conversation(g),/contactAction:lightMove|contactAction:follow/)
  discuss(g)
  assert.doesNotMatch(crewTab(g),/Paused · First light/)
})

test('station panel explains the cancellation before showing the leave-on-watch confirmation',t=>{
  const {g,app,host}=book(t,split(dawn(party()),[4,12]))
  agree(g)
  app.panelId='departures'
  app.data={trips:[service],selected:service,fixture:platform,title:platform.name}
  panel(app)
  assert.match(host.innerHTML,/Travel alone to cancel/)
  assert.match(host.innerHTML,/data-do="crewWait:ask"/)
  assert.doesNotMatch(host.innerHTML,/data-do="crewWait:confirm"/)
  app.data.leaveCrew=g.partner.id
  panel(app)
  assert.match(host.innerHTML,/data-do="crewWait:cancel"/)
  assert.match(host.innerHTML,/data-do="crewWait:confirm"/)
  assert.match(host.innerHTML,/will stay where they are/)
})
