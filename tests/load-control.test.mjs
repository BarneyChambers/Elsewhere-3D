import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {LoadControl,launchDraft,roomStart,startAgain,loadProblem,prepareView,stageHud} from '../src/load-control.js'
import {loading} from '../src/hud.js'
import {panel} from '../src/panels.js'
import {runId} from '../src/saves.js'

test('touch players see the input requirement before launch and can pause from the live HUD',t=>{
  const host={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>host}
  t.after(()=>{delete globalThis.document})
  panel({panelId:'new',mode:'explore',outfit:'hiker',fitting:{mount(){}}})
  assert.match(host.innerHTML,/class="touchOnly"[^>]*>[^<]*keyboard and mouse[\s\S]*data-do="begin"/i)
  const shell=readFileSync(new URL('../src/shell.html',import.meta.url),'utf8')
  const hud=shell.slice(shell.indexOf('<div id="hud"'),shell.indexOf('<main id="home"'))
  assert.match(hud,/<button [^>]*data-do="pause"[^>]*>Pause<\/button>/)
  const css=readFileSync(new URL('../src/ui.css',import.meta.url),'utf8')
  assert.match(css,/\.touchOnly\{display:none\}/)
  assert.match(css,/@media\(pointer:coarse\)\s*\{\s*\.touchOnly\{display:block\}/)
  assert.match(css,/#touchPause\{[^}]*pointer-events:auto/)
})

test('status updates keep a single focused cancel button and expose the true progress',t=>{
  const source=readFileSync(new URL('../src/shell.html',import.meta.url),'utf8')
  assert.match(source,/id="loadDetail" role="status"/)
  assert.match(source,/id="loadTrack" role="progressbar"[^>]+aria-valuemax="100"/)
  assert.match(source,/id="cancelLoad" data-do="cancelLoad" hidden/)
  const title={},status={},track={setAttribute(k,v){this[k]=v},firstElementChild:{style:{}}}
  let focus=0
  const button={hidden:true,focus(){focus++}},screen={hidden:true}
  const ui={loading:screen,loadName:title,loadDetail:status,loadTrack:track,cancelLoad:button,loadClock:{}}
  globalThis.document={getElementById:id=>ui[id]}
  t.after(()=>{delete globalThis.document})
  const control=new LoadControl(button)
  const changes=[]
  loading('Ridge',.06,'Finding the village')
  const first=control.begin('Cancel loading',true,error=>changes.push(error))
  for(const progress of [.21,.423,.866,.945])loading('صباح <Lake>',progress,'Loading terrain')
  assert.equal(title.textContent,'صباح <Lake>')
  assert.equal(status.textContent,'Loading terrain')
  assert.equal(screen.hidden,false)
  assert.equal(track['aria-valuenow'],95)
  assert.equal(track.firstElementChild.style.width,'95%')
  loading('Ridge',.95,'Compiling shaders · 32 of 38 ready',16)
  assert.equal(status.textContent,'Compiling shaders · 32 of 38 ready')
  assert.equal(ui.loadClock.textContent,' · 16s')
  loading('Ridge',.96,'Preparing the first frame…')
  assert.equal(ui.loadClock.textContent,'')
  assert.equal(focus,1)
  assert.equal(control.stop(),true)
  assert.equal(control.stop(),false)
  assert.deepEqual(changes,[undefined])
  assert.equal(first.aborted,true)
  assert.equal(button.hidden,true)
  const second=control.begin('Cancel travel',false,assert.fail)
  control.finish(first)
  assert.equal(focus,1)
  assert.equal(button.textContent,'Cancel travel')
  assert.equal(button.hidden,false)
  control.finish(second)
  assert.equal(control.stop(),false)
  assert.equal(second.aborted,false)
  assert.equal(button.hidden,true)
})

test('a generation failure offers retry and main menu, keeping internal error details off screen',t=>{
  const host={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>host}
  t.after(()=>{delete globalThis.document})
  const control=new LoadControl({})
  const first=control.begin('Cancel loading',false,error=>panel({panelId:'startFailed',data:{problem:loadProblem(error)}}))
  assert.equal(control.stop(Error('file:///synthetic/corrupt/worker.js')),true)
  assert.equal(first.aborted,true)
  assert.match(host.innerHTML,/role="alert">The map generator/)
  assert.doesNotMatch(host.innerHTML,/synthetic/)
  assert.match(host.innerHTML,/data-do="retryStart"/)
  assert.match(host.innerHTML,/data-do="quit"/)
  assert.match(loadProblem(Error('World generator mismatch')),/matching game/)
  assert.match(loadProblem(Error('Preparing the world took too long')),/busy tabs/)
  assert.match(loadProblem(Error('WebGL context')),/quality/)
  assert.match(loadProblem(Error('Image decoding')),/scene asset/)
})

test('storage retries reacquire by identity and file retries retain their own clean mutable payload',()=>{
  const original={seed:'Ακτή',mode:'survival',nonce:82,slot:'local',p:[50,-13],bag:{water:2}}
  const start={seed:original.seed,saved:original}
  const local=startAgain({...start,release:assert.fail})
  assert.deepEqual(local,{id:runId(original)})
  const copy=startAgain(start)
  original.bag.water--
  original.p[0]=412
  assert.equal(copy.options.saved.bag.water,2)
  assert.deepEqual(copy.options.saved.p,[50,-13])
  assert.equal(copy.options.saved.nonce,82)
})

test('a late rig failure and one superseded start cannot replace the newest outfit',async()=>{
  const app={world:{}},seen=[]
  let finish
  const first=prepareView(app,()=>new Promise((_,reject)=>{finish=reject;seen.push('old')}))
  app.world={}
  const middle=prepareView(app,assert.fail)
  app.world={}
  const last=prepareView(app,async()=>seen.push('new'))
  assert.deepEqual(seen,['old'])
  finish(Error('decode failed'))
  await Promise.all([assert.rejects(first,/decode failed/),middle,last])
  assert.deepEqual(seen,['old','new'])
  assert.equal(app.viewInit,null)
})

test('preparing the HUD leaves the loading screen in control through cancellation and a retry',()=>{
  const classes=new Set()
  const hud={hidden:true,inert:false,classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)}}
  const first=new AbortController()
  const release=stageHud(hud,first.signal)
  assert(hud.hidden&&hud.inert)
  assert(classes.has('preparing'))
  first.abort()
  assert(hud.hidden&&!hud.inert)
  assert.equal(classes.size,0)
  assert.throws(()=>stageHud(hud,first.signal),{name:'AbortError'})
  // The first frame may resolve after a second load has begun.
  const done=stageHud(hud)
  release()
  assert(hud.hidden&&hud.inert)
  assert(classes.has('preparing'))
  done()
  assert(hud.hidden&&!hud.inert)
  assert.equal(classes.size,0)
  hud.inert=true
  stageHud(hud)()
  assert(hud.inert)
  hud.hidden=false
  assert.equal(stageHud(hud),undefined)
  assert.equal(classes.size,0)
})

test('a room carries its own wardrobe without rewriting the single-player draft',()=>{
  const draft=Object.freeze({outfit:'hiker',dna:'my-look',human:'my-starter'})
  const settings=Object.freeze({mode:'explore',seed:'Cabins'})
  const profile=Object.freeze({outfit:'female-mechanic',human:'room-look'})
  const app=Object.freeze({...draft,online:{settings,profile,restore(){return null}}})
  assert.deepEqual(roomStart(app.online),{...settings,outfit:'female-mechanic',testKit:true,saved:null})
  assert.equal(launchDraft(app,settings.seed).outfit,draft.outfit)
  const saved={outfit:'fisherman',human:'returning'}
  assert.deepEqual(roomStart({settings:{mode:'survival'},profile,restore:()=>saved}),
    {mode:'survival',outfit:'female-mechanic',testKit:false,saved})
})

test('a cancelled setup keeps its rolled seed, survivor and options, independent of the active save',t=>{
  const host={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>host}
  t.after(()=>{delete globalThis.document})
  const app={seed:'',mode:'horde',outfit:'female-mechanic',siege:true,testKit:false,rememberLook:true,
    storedLook:{outfit:'hiker'},saved:{seed:'Another'},nonce:777,game:{}}
  const draft=launchDraft(app,'CoffeeBeans')
  assert.equal(draft.outfit,'female-mechanic')
  assert.deepEqual(draft.storedLook,app.storedLook)
  for(const key of ['saved','nonce','game'])assert(!Object.hasOwn(draft,key))
  panel({panelId:'new',...draft,fitting:{mount(){}}})
  assert.match(host.innerHTML,/data-do="mode:horde" aria-pressed="true"/)
  assert.match(host.innerHTML,/value="CoffeeBeans"/)
  assert.match(host.innerHTML,/id="siege" type="checkbox" checked/)
  assert.match(host.innerHTML,/id="rememberLook" type="checkbox" checked/)
  assert.doesNotMatch(host.innerHTML,/id="testKit" type="checkbox" checked/)
  assert.match(host.innerHTML,/data-do="roll"/)
})

test('restoring a draft retains shared view identity, rules and the chosen appearance',()=>{
  const point=[11.19,-14.15],link={point,seed:'Here',view:{yaw:82}}
  const app={point,link,mode:'explore',rules:{population:.5},rulesOpen:true,dna:'current',outfit:'hiker'}
  const draft=launchDraft(app,link.seed)
  app.link=app.point=null
  app.dna=undefined
  assert.equal(draft.link.point,draft.point)
  assert.equal(draft.link.view.yaw,82)
  assert.equal(draft.rules.population,.5)
  assert.equal(draft.rulesOpen,true)
  assert.equal(draft.dna,'current')
})
