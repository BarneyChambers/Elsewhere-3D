import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {panel} from '../src/panels.js'
import {downloadJSON,downloadNotice,copyText,fullscreen} from '../src/browser-actions.js'
import {panelRequest,backupBody,exportProblem} from '../src/run-session.js'
import {downloadPack} from '../src/trail-library.js'
import {exportTrace} from '../src/performance-trace.js'
import {readWorldSave} from '../Elsewhere/src/saves.js'

const denied=()=>{throw Error('Access denied')}
function documentFor(t,doc){
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document=doc
}

test('a lost worker can export the same checkpoint offline without touching the survivor or local record',async()=>{
  const game=world({mode:'explore',nonce:373})
  game.p=[-0.61,15.72]
  const saved=structuredClone(game.snapshot())
  const previous=structuredClone(saved)
  game.p=[-113.67,81.88]
  const worker={seed:game.seed,worker:{},ask(op,{progress}){
    assert.equal(op,'save')
    assert.deepEqual(progress.p,game.p)
    this.worker=null
    throw Error('worker ended')
  }}
  const app={game,world:worker,panelId:'pause',saved}
  const live=await readWorldSave(await backupBody(app,null,panelRequest(app)))
  assert.deepEqual(live.progress.p,game.p)
  assert.equal(live.progress.nonce,373)
  assert.deepEqual(saved,previous)
  const old=await readWorldSave(await backupBody(app,saved,panelRequest(app)))
  assert.deepEqual(old.progress.p,previous.p)
  const menu=await readWorldSave(await backupBody({saved},null,()=>true))
  assert.deepEqual(menu.progress.p,previous.p)
})

test('leaving a screen cancels late fallback and a rejected save or mismatched map cannot be relabelled',async()=>{
  const game=world()
  let reject
  const app={game,world:{ask:()=>new Promise((_,r)=>{reject=r})},panelId:'pause'}
  const attempt=backupBody(app,null,panelRequest(app))
  app.panelId='map'
  reject(Error('worker ended'))
  assert.equal(await attempt,undefined)
  app.world={seed:game.seed,ask:()=>Promise.reject(Error('World generator mismatch'))}
  await assert.rejects(backupBody(app,null,()=>true),/generator mismatch/)
  app.world={worker:{},ask:()=>Promise.reject(Error('semantic error'))}
  await assert.rejects(backupBody(app,null,()=>true),/semantic error/)
  const stale={...game.snapshot(),savedGenerator:'1'.repeat(64)}
  await assert.rejects(backupBody(app,stale,()=>true),/matching game/)
  app.world={seed:'other',ask:assert.fail}
  await assert.rejects(backupBody(app,null,()=>true),/mismatch/)
  assert.match(exportProblem(Error('World generator mismatch')),/matching game/)
  assert.match(exportProblem(Error('needs gzip')),/compression/)
  assert.match(exportProblem(Error('32 MiB')),/file limit/)
  assert.doesNotMatch(exportProblem(Error('sensitive seed')),/sensitive/)
})

test('every download path removes transient anchors and releases URLs even if the browser rejects a click',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const urls=[],removed=[],added=[],clicked=[]
  const doc={
    body:{append(link){added.push(link.download)}},
    createElement:()=>({remove(){removed.push(this.download)},click(){clicked.push(this.download);denied()}})
  }
  documentFor(t,doc)
  let count=0
  t.mock.method(URL,'createObjectURL',()=>('blob:test-'+(++count)))
  t.mock.method(URL,'revokeObjectURL',url=>urls.push(url))
  assert.equal(downloadJSON(doc,'{}','backup.json'),false)
  assert.equal(downloadPack({trailPack:{data:{items:[]}}},doc),false)
  assert.equal(exportTrace({environment:{viewport:[12,23],pixelRatio:1,browser:'test'}}),false)
  assert.deepEqual(clicked,['backup.json','Elsewhere-trail.json','Elsewhere-3D-timings.json'])
  assert.deepEqual(removed,added)
  assert.deepEqual(removed,clicked)
  assert.equal(urls.length,0)
  t.mock.timers.tick(30000)
  assert.deepEqual(urls,['blob:test-1','blob:test-2','blob:test-3'])
  assert.match(downloadNotice(false,'backup.json'),/Allow downloads.*try again/)
})

test('downloads handle URL failures, say what to check, and never claim a written file',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  let body,link
  const doc={createElement:()=>({click(){link=this.download},remove(){}})}
  const create=t.mock.method(URL,'createObjectURL',denied)
  t.mock.method(URL,'revokeObjectURL',()=>{})
  assert.equal(downloadJSON(doc,'{}','first.json'),false)
  create.mock.mockImplementation(blob=>{body=blob;return 'blob:retry'})
  assert.equal(downloadJSON(doc,'{"seed":"Δ"}','retry.json'),true)
  assert.equal(link,'retry.json')
  assert.equal(body.type,'application/json')
  assert.equal(await body.text(),'{"seed":"Δ"}')
  assert.match(downloadNotice(true,link),/Check downloads for retry.json/)
  t.mock.timers.tick(30000)
})

function editable(value=''){
  return {value,isConnected:true,focus(){this.focused=true},select(){this.selected=this.value},setAttribute(k,v){this[k]=v}}
}
test('clipboard denial and timeout select the exact field without translating, trimming or re-encoding it',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const link='#seed=港のあかり&x=-0.006&y=21.30000&key=001'
  for(const browser of [{},{get clipboard(){return denied()}},{clipboard:{writeText:denied}},
    {clipboard:{writeText:()=>Promise.reject(Error('denied'))}},{clipboard:{writeText:()=>new Promise(()=>{})}}]){
    const field=editable(link),note={isConnected:true}
    const ready=copyText(field,note,'Done',browser)
    t.mock.timers.tick(5000)
    await ready
    assert.equal(field.focused,true)
    assert.equal(field.selected,link)
    assert.match(note.textContent,/Ctrl\+C/)
  }
})

test('only the selected private invitation is exposed when copying is unavailable',async()=>{
  const field={isConnected:true,value:'guest two',ownerDocument:{createElement:()=>editable()}}
  const note={isConnected:true,append(node){this.input=node}}
  await copyText(field,note,'Done',{})
  assert.equal(note.input.readOnly,true)
  assert.equal(note.input.translate,false)
  assert.equal(note.input.selected,'guest two')
  assert.equal(note.input['aria-label'],'Private invitation to copy')
  assert.doesNotMatch(note.textContent,/guest two/)
})

test('superseded, changed and detached clipboard targets cannot steal focus or overwrite a newer result',async()=>{
  let reject
  const field=editable('view 1'),note={isConnected:true}
  const slow={clipboard:{writeText:()=>new Promise((_,r)=>{reject=r})}}
  const first=copyText(field,note,'Older',slow)
  await copyText(field,note,'Newest',{clipboard:{writeText:value=>assert.equal(value,'view 1')}})
  reject(Error('late'))
  await first
  assert.equal(note.textContent,'Newest')
  const changed=copyText(field,note,'Earlier',slow)
  field.value='view 2'
  reject(Error('late'))
  await changed
  const detached=copyText(field,note,'Previous menu',slow)
  field.isConnected=false
  reject(Error('late'))
  await detached
  assert.equal(note.textContent,'Newest')
  assert.equal(field.focused,undefined)
})

test('fullscreen denial leaves a retry in context and a rejected exit explains the native escape key',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const doc={documentElement:{}}
  for(const fail of [undefined,denied,()=>Promise.reject(Error('blocked')),()=>new Promise(()=>{})]){
    doc.documentElement.requestFullscreen=fail
    const pending=fullscreen(doc)
    t.mock.timers.tick(5000)
    assert.match(await pending,/Fullscreen unavailable.*Retry.*window/)
    assert.equal(doc.fullscreenElement,undefined)
  }
  doc.documentElement.requestFullscreen=()=>{doc.fullscreenElement=doc.documentElement}
  assert.equal(await fullscreen(doc),'')
  doc.exitFullscreen=denied
  assert.match(await fullscreen(doc),/Press Escape/)
  doc.exitFullscreen=()=>{doc.fullscreenElement=null}
  assert.equal(await fullscreen(doc),'')
})

test('backup notices remain distinct from checkpoint receipts and cancellation choices',t=>{
  const host={querySelectorAll:()=>[]}
  documentFor(t,{getElementById:()=>host})
  const game=world()
  for(const panelId of ['saveFailed','saves','pause','travelFailed']){
    const data=panelId==='saves'?[]:{message:'Unable to load',storage:true,request:{}}
    panel({panelId,game,data})
    assert.match(host.innerHTML,/role="status" id="exportStatus"/)
    assert.equal((host.innerHTML.match(/id="exportStatus"/g)||[]).length,1)
    if(panelId!=='saves'){
      assert.match(host.innerHTML,/id="saveStatus"/)
      assert.match(host.innerHTML,/data-do="resume"/)
      assert.match(host.innerHTML,/data-do="export"/)
    }
  }
})

test('an Exploration signal names Crew while the journal keeps immediate access to Condition',t=>{
  const host={querySelectorAll:()=>[]}
  documentFor(t,{getElementById:()=>host})
  const game=world({mode:'explore'})
  game.partner={name:'Jo'}
  assert.match(game.objective().hint,/J.*Crew.*Signal from Jo/)
  assert.equal(game.objective().journal,'Crew')
  panel({panelId:'journal',game})
  assert.match(host.innerHTML,/active" data-do="group:Condition"/)
  assert.match(host.innerHTML,/group:Crew" aria-description="Companion request">Crew<span class="crewSignal"/)
  game.partner=null
  assert.equal(game.objective().journal,undefined)
})

test('journal sections share the same frame and tab order, with a separate shortcut to Training',t=>{
  const host={querySelectorAll:()=>[],querySelector:key=>key==='.savedMarks'?{}:null}
  documentFor(t,{getElementById:()=>host})
  const game=world({mode:'explore'})
  let order
  for(const group of ['Condition','Field','Team','Album','Skills','Wildlife','Log','Statistics']){
    panel({panelId:'journal',group,game})
    const html=host.innerHTML
    assert.match(html,/class="sheet wide journalSheet"/)
    const tabs=html.split('<div class="journalPage">')[0]
    assert.notEqual(tabs,html)
    const names=Array.from(tabs.matchAll(/data-do="group:([^"]+)"/g),m=>m[1])
    order??=names
    assert.deepEqual(names,order)
    assert.equal(tabs.match(/aria-current="page"/g)?.length,1)
    assert.ok(tabs.includes('class="active" data-do="group:'+group+'" aria-current="page"'))
    if(group==='Condition')assert.match(html,/data-do="training"/)
    if(group==='Skills')assert.match(html,/id="training" tabindex="-1">Training<.*Circuit · .*<h3>Background/s)
  }
})

test('wildlife remembers the chosen plate across Album and Log for this survivor only',t=>{
  const host={querySelectorAll:()=>[]}
  documentFor(t,{getElementById:()=>host})
  const game=world({mode:'explore'})
  for(const [selected,group,plate] of [['bat','Album',/Plate 10 .*After dark/],['red-fox','Log',/Plate 03 .*Woodland & gardens/]]){
    panel({panelId:'journal',group:'Wildlife',game,selected})
    const before=host.innerHTML
    assert.match(before,plate)
    assert.ok(before.includes('data-do="select:'+selected+'" aria-pressed="true"'))
    panel({panelId:'journal',group,game})
    panel({panelId:'journal',group:'Wildlife',game})
    assert.equal(host.innerHTML,before)
  }
  panel({panelId:'journal',group:'Wildlife',game:world({mode:'explore'})})
  assert.match(host.innerHTML,/Plate 01 .*Roadside/)
})

test('marked shop survey leads with the tenant and readable building, preserving raw data and entrance index',t=>{
  const host={querySelectorAll:()=>[]}
  documentFor(t,{getElementById:()=>host})
  const data={shop:{name:'Jo & Co',id:'branch',address:'42 South St'},terrain:{name:'Field',elevation:0},p:[0,0],seed:'Unit',
    features:[{name:'Nearer',id:'other',d:0,tags:{}},{name:'42 South St',id:'branch',d:.2,
      tags:{building:'commercial','building:levels':'4','elsewhere:fabric':'<long>'},
      arrival:{p:[1,0],distance:1,label:'Street entrance'}}]}
  panel({panelId:'inspect',game:world(),data})
  const html=host.innerHTML
  assert.match(html,/id="panelTitle">Jo &amp; Co/)
  assert.match(html,/<details open><summary>42 South St.*Floors.*4.*markEntrance:1.*<details class="technical"><summary>Technical details.*elsewhere:fabric.*&lt;long&gt;.*Nearer/)
  assert.equal(data.features[0].id,'other')
})

test('solo pause keeps the visible action order through the export and exit choices',t=>{
  const host={querySelectorAll:()=>[]}
  documentFor(t,{getElementById:()=>host})
  for(const mode of ['survival','explore']){
    const game=world({mode})
    panel({panelId:'pause',game})
    assert.match(host.innerHTML,/class="sheet soloPause"/)
    const order=Array.from(host.innerHTML.matchAll(/data-do="([^"]+)"/g),m=>m[1])
    assert.deepEqual(order,['close','resume','flight','photo',...(mode==='explore'?['photo:sky']:[]),
      'atlas','guide','settings','recovery','export','home'])
    assert.match(host.innerHTML,/Save and quit.*Save files include/)
  }
})
