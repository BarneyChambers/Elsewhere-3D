import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,advance} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {journeys,changeRule,journeyName,standardRules,rulesPanel,validRules} from '../src/world-rules.js'
import {station,listen,bindFieldNotes,fieldAction,fieldLog,writeNote,recallNote,outlook} from '../src/field-log.js'
import {utilityCutoff} from '../src/household.js'
import {FieldMap} from '../src/map.js'
import {returnTrips} from '../src/map-return.js'
import {forecast} from '../src/climate.js'

const resume=g=>world({saved:validateSurvivor(structuredClone(g.snapshot()))})
test('survival defaults, custom controls and old worlds stay independent across save slots',()=>{
  const a=world(),b=world({rules:journeys['Open roads']})
  assert.equal(utilityCutoff(a,'water'),8*1440)
  assert.equal(utilityCutoff(b,'water'),Infinity)
  assert.deepEqual(resume(b).rules,b.rules)
  const old=a.snapshot()
  delete old.rules
  const c=world({saved:validateSurvivor(old)})
  assert.equal(utilityCutoff(c,'power'),Infinity)
  assert.equal(utilityCutoff(c,'water'),Infinity)
  assert.equal(utilityCutoff(world({mode:'explore'}),'power'),Infinity)
  const custom=changeRule(standardRules,'water','0')
  assert(validRules(custom))
  assert.match(rulesPanel(custom,true),/Custom/)
  assert.equal(journeyName(changeRule(custom,'preset','Last light')),'Last light')
  assert.equal(changeRule(custom,'needs','999'),custom)
  assert.equal(utilityCutoff(world({rules:custom}),'water'),0)
  assert.throws(()=>validateSurvivor({...old,rules:{...custom,learning:-1}}),/settings/)
  assert.throws(()=>validateSurvivor({...old,rules:{...custom,population:'0'}}),/settings/)
  const before=a.food
  a.advance(60);b.advance(60)
  assert(Math.abs(before-a.food-2*(before-b.food))<1e-8)
  a.train('cook',4);b.train('cook',4)
  assert.equal(b.skills.cook,a.skills.cook*2)
})
test('encounter reduction uses stable individual identities across streaming orders',()=>{
  function visit(population,reverse=false){
    const g=world({rules:{...standardRules,population}})
    const t=flat(0,1)
    g.integrate(t)
    g.aim={p:[0,0],axis:[0,0,-1],y:2,fov:78,aspect:1.6}
    t.spawns=Array.from({length:20},(_,i)=>({id:'place'+i,p:[i*2-20,80]}))
    if(reverse)t.spawns.reverse()
    g.horde.seedArea(t)
    return g.enemies.map(z=>z.id).sort()
  }
  assert.equal(visit(0).length,0)
  assert.equal(visit(1).length,20)
  const half=visit(.5)
  assert(half.length>0&&half.length<20)
  assert.deepEqual(visit(.5,true),half)
})
test('zero infected also clears both relay waves and leaves the broadcast playable',()=>{
  const g=world({rules:{...standardRules,population:0},benchmark:true})
  g.readyAtSpawn()
  const f=g.drops.find(d=>d.id===g.mission.cache)
  g.openLoot(f)
  for(const [id,n] of Object.entries(g.cache[f.id]))g.transfer(f,id,n)
  g.p=g.mission.tower.slice()
  g.activateRelay()
  assert.equal(g.mission.phase,2)
  g.mission.timer=.1
  advance(g,.2)
  assert(g.mission.half)
  assert.equal(g.enemies.length,0)
  assert.equal(g.mission.phase,3)
})
test('each local programme teaches once, follows the weather and requires a carried receiver',()=>{
  const g=world()
  g.clock=719
  assert.equal(station(g).skill,'forage')
  assert.match(fieldLog(g),/First light/)
  const next=outlook(g)[1]
  assert.equal(next.time,899)
  assert.equal(next.sky,forecast(g.seedInt,899,g.p).sky)
  assert(g.use('radio'))
  assert.match(g.messages.at(-1).text,/J → Field/)
  assert(listen(g))
  const b=resume(g)
  assert(!listen(b))
  b.advance(1)
  assert.equal(station(b).skill,'cook')
  delete b.bag.radio
  assert(!listen(b))
  b.give('radio')
  assert(listen(b))
  assert.equal(b.skills.cook,5)
  assert(!listen(world({mode:'explore'})))
  assert.throws(()=>validateSurvivor({...g.snapshot(),stats:{...g.stats,broadcast:2}}),/radio/)
})
test('field notes keep independent coordinates and escaped names through edits, map selection and reload',()=>{
  const g=world()
  g.marker=[-75,210]
  assert(writeNote(g,'Camp','  <Hill & bay>  '))
  g.marker[0]=40
  assert(writeNote(g,'Water','Well'))
  assert(!writeNote(g,'Other','Bad'))
  assert(!writeNote(g,'Food','  '))
  assert.match(fieldLog(g),/&lt;Hill &amp; bay&gt;/)
  const b=resume(g)
  b.route=[[12,1]]
  assert(recallNote(b,0))
  assert.deepEqual(b.marker,[-75,210])
  assert.equal(b.route,null)
  const map=new FieldMap({game:b,data:{fieldMark:true}})
  assert.deepEqual(map.center,b.marker)
  assert.match(map.html(),/markField/)
  assert(writeNote(b,'Trail','Old path',0))
  assert.deepEqual(b.fieldNotes[0],{kind:'Trail',text:'Old path',p:[-75,210]})
  assert(recallNote(b,1,true))
  assert.equal(b.fieldNotes.length,1)
  assert.throws(()=>validateSurvivor({...g.snapshot(),fieldNotes:[{kind:'toString',p:[0,0],text:'test'}]}),/field notes/)
  assert.throws(()=>validateSurvivor({...g.snapshot(),fieldNotes:Array(49).fill(g.fieldNotes[0])}),/field notes/)
})

function noteForm(g,preview){
  const edit={},cancel={},marks={querySelectorAll:()=>[edit]},text={value:''},kind={value:'Camp'}
  const position={},inputs={'.savedMarks':marks,'#noteText':text,'#noteKind':kind,'#notePosition':position,'[data-do="cancelEdit"]':cancel}
  bindFieldNotes(g,{querySelector:key=>inputs[key]},preview)
  return {text,kind,edit,cancel,marks,position}
}
test('recalling the current address keeps directions and a new address keeps the old return point',()=>{
  const g=world()
  g.marker=[22,3]
  writeNote(g,'Camp','Riverbank')
  writeNote(g,'Water','Spring',undefined,[-9,40])
  const path=g.route=[[0,0],g.marker]
  const plan=g.routePlan={p:path,mode:'walk',metres:22,seconds:16}
  g.navigator={path}
  g.directions={next:g.marker}
  assert.ok(recallNote(g,0))
  assert.equal(g.route,path)
  assert.equal(g.routePlan,plan)
  assert.equal(g.navigator.path,path)
  assert.equal(g.directions.next,g.marker)
  assert.ok(recallNote(g,1))
  assert.deepEqual(g.marker,[-9,40])
  for(const key of ['route','routePlan','navigator','directions'])assert.equal(g[key],null)
  assert.deepEqual([...returnTrips(g)].find(t=>t.mode==='walk').p,[22,3])
})
test('a preview draft keeps its own coordinates while routes, tabs and new views change',()=>{
  const g=world(),app={game:g},preview={name:'<B & C>',p:[-3,41]}
  const marker=g.marker=[90,0],route=g.route=[[0,0],marker]
  const form=noteForm(g,preview)
  assert.match(fieldLog(g,null,preview),/Viewing · &lt;B &amp; C&gt; · -3, 41/)
  assert.equal(form.position.textContent,'Viewing · <B & C> · -3, 41')
  form.text.value='Well';form.kind.value='Water';form.text.oninput()
  preview.p[0]=20
  assert.match(fieldLog(g,null,preview),/Draft location · -3, 41/)
  assert.equal(noteForm(g).position.textContent,'Draft location · -3, 41')
  assert.ok(fieldAction(app,'writeNote'))
  assert.equal(g.marker,marker)
  assert.equal(g.route,route)
  assert.deepEqual(resume(g).fieldNotes,[{kind:'Water',text:'Well',p:[-3,41]}])
  const next=noteForm(g)
  next.text.value='Tent';next.text.oninput()
  g.marker=[8,5]
  next.text.oninput()
  assert.equal(next.position.textContent,'Draft location · 90, 0')
  next.text.value='';next.text.oninput()
  assert.equal(next.position.textContent,'At the map waypoint · 8, 5')
  assert.ok(next.cancel.hidden)
})
test('new drafts survive journal rebuilds and stay out of saves and other survivors',()=>{
  const g=world(),app={game:g}
  const {text,kind,edit,cancel}=noteForm(g)
  assert(cancel.hidden)
  text.value='Bat <by shop>'
  text.oninput()
  kind.value='Water'
  kind.oninput()
  assert(edit.disabled&&!cancel.hidden)
  assert.match(fieldLog(g),/<option selected>Water<.*value="Bat &lt;by shop&gt;".*<span>Save<\/span>/)
  assert.doesNotMatch(fieldLog(resume(g)),/Bat &lt;/)
  assert.doesNotMatch(fieldLog(world()),/Bat &lt;/)
  assert(fieldAction(app,'writeNote'))
  assert.equal(g.fieldNotes.length,1)
  assert.equal(g.fieldNotes[0].text,'Bat <by shop>')
  assert.equal(g.fieldNotes[0].kind,'Water')
  assert.match(fieldLog(g),/value=""/)
  assert(!noteForm(g).edit.disabled)
})
test('updates retain the mark and category across rebuilds, invalid submissions and other removals',()=>{
  const g=world(),app={game:g}
  writeNote(g,'Camp','Crow')
  g.marker=[8,30]
  writeNote(g,'Camp','Hare')
  fieldAction(app,'editNote',1)
  const {text,kind}=noteForm(g)
  text.value=' '
  text.oninput()
  assert(!fieldAction(app,'writeNote'))
  assert.match(fieldLog(g),/value=" ".*<span>Update<\/span>/)
  text.value='Hare in woods';kind.value='Trail';text.oninput()
  fieldAction(app,'editNote',0)
  fieldAction(app,'removeNote',1)
  assert(!fieldAction(app,'deleteNote',1))
  fieldAction(app,'removeNote',0)
  assert(fieldAction(app,'deleteNote',0))
  assert.match(fieldLog(g),/Editing mark · 8, 30.*<option selected>Trail<.*value="Hare in woods"/)
  assert.equal(g.fieldNotes[0].text,'Hare')
  assert(fieldAction(app,'writeNote'))
  assert.deepEqual(g.fieldNotes,[{kind:'Trail',text:'Hare in woods',p:[8,30]}])
  fieldAction(app,'editNote',0)
  text.value='Abandon this';text.oninput()
  fieldAction(app,'cancelEdit')
  assert.match(fieldLog(g),/value="".*<span>Save<\/span>.*<p>Hare in woods<\/p>/)
})
test('removal requires a separate confirmation for the same mark, including on repeated input',()=>{
  const g=world(),app={game:g}
  for(const name of ['Crow','Bat','Hare'])writeNote(g,'Camp',name)
  const {marks}=noteForm(g)
  let stopped=0
  marks.onclick({detail:2,stopPropagation(){stopped++}})
  marks.onkeydown({key:'Enter',repeat:true,preventDefault(){stopped++}})
  assert.equal(stopped,2)
  assert(!fieldAction(app,'removeNote',2))
  assert.match(fieldLog(g,app.selected),/class="markRemoval"><button [^>]*removeNote:2.*Keep note.*deleteNote:2.*Delete note/)
  assert(!fieldAction(app,'removeNote',2))
  assert.doesNotMatch(fieldLog(g,app.selected),/Delete note/)
  assert(!fieldAction(app,'deleteNote',2))
  fieldAction(app,'removeNote',2)
  assert(!fieldAction(app,'deleteNote',1))
  assert.equal(g.fieldNotes.length,3)
  fieldAction(app,'removeNote',2)
  assert(fieldAction(app,'deleteNote',2))
  assert(!fieldAction(app,'deleteNote',1))
  assert.deepEqual(g.fieldNotes.map(n=>n.text),['Crow','Bat'])
})
