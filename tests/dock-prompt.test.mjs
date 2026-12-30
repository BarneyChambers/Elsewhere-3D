import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {coastalPlaces,waterfront} from '../Elsewhere/src/coast.js'
import {boatSites} from '../Elsewhere/src/boat-sites.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {Game} from '../src/game.js'
import {berthOrder,boatSpawns} from '../src/boat-sites.js'
import {add,bounds,centerBox,dist,heading,normal,pad,sub,tile} from '../src/geo.js'
import {locateBoats} from '../src/boats/locations.js'
import {boatApproach} from '../src/boats/berths.js'
import {bindings} from '../src/key-bindings.js'
import {playContext,HeldKeys,commandEvent} from '../src/input-keys.js'
import {useGameKey} from '../src/interaction-keys.js'
import {choiceIntent,cycleChoice} from '../src/interaction-choice.js'
import {useHint} from '../src/hud.js'
import {mapPlaces} from '../src/map-places.js'
import {readDockPrompt,pressDockPrompt,advanceDockPrompt,cancelDockPrompt} from '../src/boats/dock-prompt.js'
import {DriverInput} from '../src/drive-input.js'
import {padHelm,helmKey,helmHud} from '../src/boats/controls.js'

import {launchNearby} from '../src/boats/launch.js'
import {boatOrder} from '../src/boats/catalogue.js'
import {boatPlan} from '../src/boats/plan.js'
import {exitBoat} from '../src/boats/gameplay.js'
import {chooseSpawn} from '../src/spawn.js'
import {departures} from '../src/transit.js'
import {settingsContent} from '../src/panels.js'
import {loadEffort} from '../src/effort.js'
import {PlayClock,discardControls} from '../src/play-clock.js'
import {GamePointer,bindCaptureHint,pressSceneMouse,moveSceneMouse} from '../src/game-pointer.js'
import {loadDisplay} from '../src/display-options.js'
import {replayDockInput,validDockInput} from '../src/boats/dock-history.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Records,runId} from '../src/saves.js'
import {saveLocal} from '../src/run-session.js'
import {input,aimAt} from './fixture.mjs'

function atPier(seed,wet=false){
  const w=new World(seed,{cacheScale:.05}),port=coastalPlaces(w).find(t=>t.form==='bay')
  const piers=waterfront(w,port).filter(f=>f.kind==='line'&&f.tags.man_made==='pier')
  const boats=boatSites(w,pad(bounds(piers.flatMap(f=>f.p)),14))
    .filter(s=>s.gate&&berthOrder(s)?.key==='dinghy')
  const gate=boats.find(s=>s.site==='marina')??boats[0]
  assert.ok(gate)
  const terrain=new Land(w),space=new Space(),tiles=[]
  const [x,z,a,b]=centerBox(gate.p,75)
  for(let i=tile(x);i<=tile(a);i++)for(let j=tile(z);j<=tile(b);j++){
    const sector=terrain.generate(i,j,0,'explore','coarse',0)
    tiles.push(sector)
    space.add(structuredClone(sector))
  }
  const spawn=boatSpawns(space,space.get(gate.p)).find(v=>v.id===gate.id)
  const outside=boatPlan(spawn.order).beam*.5+.83
  const p=wet?add(spawn.p,normal(gate.u),gate.side*outside):spawn.boarding.p
  const yaw=heading(sub(spawn.p,p))
  const g=new Game({seed,town:port.name,p,centre:p,yaw},{mode:'explore',testKit:false})
  for(const sector of tiles)g.integrate(sector)
  g.readyAtSpawn(wet)
  g.updateContext()
  assert.equal(g.prompt?.action,'helm')
  assert.equal(g.prompt.item.id,spawn.id)
  if(wet)return {g,tiles,site:gate,start:p}
  return {g,planKey:JSON.stringify([w.generatorId,w.seed,'world',1]),role:gate.gate.id,
    actor:g.prompt.item.id,distance2:boatApproach(g,g.prompt.item).gap}
}

function controls(g){
  const driver=new DriverInput(),buttons=Array.from({length:17},()=>({pressed:false,value:0}))
  const device={mapping:'standard',connected:true,buttons,axes:[0,0,0,0]}
  const commands=[]
  function poll(){
    padHelm(g,driver.poll([device],g.helm),code=>{
      commands.push(code)
      helmKey(g,code)
    })
  }
  g.padHints=true
  assert.match(helmHud(g).hint,/X Leave boat/)
  poll()
  buttons[2].pressed=true
  driver.deviceChanged(0)
  poll()
  assert.ok(g.helm)
  buttons[2].pressed=false
  poll()
  buttons[2].pressed=true
  poll()
  assert.deepEqual(commands,['KeyE'])
  assert.ok(!g.helm&&!g.swimming)
}

// An offered boarding action must stay with its own input route. No
// shortcut or disappearing role can issue an ordinary interact command.
function guardedUse(app){
  const g=app.game,offer=choiceIntent(g),interact=g.interact
  const choices=g.interactionChoices,old=g.dockInput
  const attempts=[]
  g.interact=()=>attempts.push(g.prompt.action)
  const send=(shortcut,id='use')=>{
    const raw={code:shortcut?'Enter':'F9',target:{id:'game'},shortcut}
    useGameKey(app,{action:{id},command:{shiftKey:false},offer,raw})
  }
  try{
    useGameKey(app,{command:{shiftKey:false},offer})
    useGameKey(app,{command:{shiftKey:false},offer,raw:{code:'F9',target:{id:'game'}}})
    assert.equal(g.dockInput,old)
    assert.deepEqual(attempts,[])
    send(true)
    g.interactionChoices=[]
    send(false)
    send(false,'other')
    assert.deepEqual(attempts,[])
    assert.equal(useHint(g,g.prompt,app.settings),'')
    assert.equal(g.dockInput,old)
  }finally{g.interactionChoices=choices;g.interact=interact}
}

function observe(seed,shiftKey=false,previousIntent){
  const previous=bindings.save()
  try{
    const {g,actor,role,planKey,distance2}=atPier(seed)
    const offer=g.prompt,intent=choiceIntent(g)
    const boats=locateBoats(g),eligible=boats.filter(b=>boatApproach(g,b))
    assert.deepEqual(eligible.map(b=>b.id),[actor])
    const app={game:g,playing:true,panelId:'',settings:{mute:true}}
    const label=()=>mapPlaces(g,g.p,{},[],'','vehicles').find(p=>
      p.p.every((v,i)=>v===offer.item.boarding.p[i]))?.name
    assert.ok(bindings.assign('use',0,'F9').ok)
    const stored=bindings.save()
    assert.ok(bindings.assign('use',0,'KeyW').conflicts.length)
    assert.deepEqual(bindings.save(),stored)
    bindings.load(JSON.parse(JSON.stringify(stored)))
    guardedUse(app)
    const inspected=readDockPrompt(g,offer,app.settings)
    assert.ok(inspected?.ok,inspected?.reason)
    assert.equal(inspected.receipt.planKey,planKey)
    assert.equal(inspected.receipt.audio,null)
    const hud=useHint(g,offer,app.settings),map=label()
    assert.equal(inspected.receipt.icon,'splash')
    assert.equal(hud,'<kbd>F9</kbd> 🌊 '+offer.label)
    assert.equal(map,'F9 🌊 '+offer.label+' · Dry landing')
    // The same local hull can remain in view across an input generation
    // change. It needs another HUD inspection before its key may appear.
    const displayedAt=g.nonce,prior=g.dockInput
    g.nonce++
    assert.ok(!label().includes('F9'),'a previous input generation leaked its key onto the map')
    assert.equal(useHint(g,offer,app.settings),hud)
    assert.equal(label(),map)
    g.nonce=displayedAt
    assert.ok(!label().includes('F9'))
    assert.equal(useHint(g,offer,app.settings),hud)
    const mistyped={...offer,tier:offer.tier+1}
    const choices=g.interactionChoices
    g.interactionChoices=choices.map(item=>item===offer?mistyped:item)
    g.prompt=mistyped
    assert.ok(!label().includes('F9'),'unconfirmed priority changed')
    g.interactionChoices=choices
    g.prompt=offer
    assert.equal(useHint(g,offer,app.settings),hud)
    assert.equal(label(),map)
    assert.equal(label(),map)
    assert.equal(g.dockInput,prior)
    assert.ok(!g.helm)
    bindings.capturing=true
    assert.ok(!label().includes('F9'))
    bindings.endRemap()
    assert.equal(useHint(g,offer,app.settings),hud)
    assert.equal(label(),map)
    assert.ok(bindings.assign('use',0,'KeyE').ok)
    assert.ok(!label().includes('F9'))
    bindings.load(stored)
    assert.equal(useHint(g,offer,app.settings),hud)
    const keys=new HeldKeys(),node=new EventTarget(),focus=[]
    // Headless focus sink. No browser or pointer capture is needed.
    node.id='game'
    node.focus=options=>focus.push(options)
    function key(code='F9',control=node){
      const raw=Object.assign(new Event('keydown',{cancelable:true}),{code})
      control.dispatchEvent(raw)
      return raw
    }
    const denied=[]
    function deny(raw,expected,command=intent){
      const result=pressDockPrompt(app,raw,command)
      assert.equal(result.reason,expected)
      assert.ok(!result.accepted&&!g.helm)
      denied.push(result.reason)
    }
    app.panelId='map'
    deny(key(),'hidden_layer')
    app.panelId=''
    node.isContentEditable=true
    deny(key(),'captured_input')
    node.isContentEditable=false
    assert.equal(focus.length,0)
    deny(key('KeyE'),'binding_conflict')
    deny(key(),'focus_changed',previousIntent??'')
    assert.equal(pressDockPrompt({...app,online:{}},key(),intent),undefined)
    // A toggle has a focus owner before the second press. Confirmation
    // from another control must abandon the offer and return to the first.
    const otherControl=new EventTarget(),beforeToggle=focus.length
    otherControl.id='options'
    otherControl.focus=()=>assert.fail('Moved focus to the rejected confirmation')
    const toggle={...app,settings:{...app.settings,dockMode:1}}
    assert.ok(pressDockPrompt(toggle,key(),intent).pending)
    const changed=key('F9',otherControl)
    assert.deepEqual(pressDockPrompt(toggle,changed,intent),{accepted:false,reason:'focus_changed'})
    assert.equal(pressDockPrompt(toggle,changed,intent).reason,'repeat')
    assert.deepEqual(focus.slice(beforeToggle),[{preventScroll:true}])
    assert.equal(cancelDockPrompt(g),false)
    assert.ok(!g.helm&&!g.dockInput)
    // The gangway is still clear, but another generated boat now overlaps
    // the bow. The physical boarding check must refuse the accepted press.
    let saves=0
    g.onSave=()=>saves++
    const boat=offer.item,other=[...g.boats.values()].find(b=>b!==boat)
    const home=other.p,refusedAt=focus.length
    try{
      other.p=add(boat.p,boat.u,(boat.plan.length+other.plan.length)/2-.45)
      g.reindex()
      assert.ok(boatApproach(g,boat))
      const attempt=key()
      assert.deepEqual(pressDockPrompt(app,attempt,intent),{accepted:false,reason:'unavailable'})
      assert.ok(g.messages.some(m=>m.text==='Another boat is in the way'))
      assert.equal(pressDockPrompt(app,attempt,intent).reason,'repeat')
      assert.deepEqual(focus.slice(refusedAt),[{preventScroll:true}])
      assert.ok(!g.helm&&!g.dockInput)
      assert.equal(saves,0)
    }finally{other.p=home;g.reindex()}
    const before=focus.length,raw=Object.assign(key(),{shiftKey}),action=bindings.resolve(playContext(g),raw)
    const event=commandEvent(raw,action)
    assert.equal(action.id,'use')
    assert.equal(event.code,'KeyE')
    assert.ok(keys.press(raw.code,event.code)&&!keys.press(raw.code,event.code))
    const generation=g.nonce
    const result=pressDockPrompt(app,raw,intent)
    assert.ok(result.accepted,result.reason)
    assert.equal(result.event.actor,actor)
    assert.equal(result.event.role,role)
    const priority=g.dockInput.context.candidates.find(c=>c.actor===actor).priority
    assert.equal(priority,0-offer.tier)
    assert.deepEqual(result.receipt,{...inspected.receipt,edge:result.event.edge})
    assert.equal(g.helm.id,actor)
    assert.equal(pressDockPrompt(app,raw,intent).reason,'repeat')
    assert.equal(saves,1)
    assert.equal(keys.release(raw.code),'KeyE')
    assert.equal(playContext(g),'boat')
    controls(g)
    assert.equal(focus.length,before+1)
    assert.deepEqual(focus.at(-1),{preventScroll:true})
    assert.equal(saves,2)
    assert.deepEqual(bindings.save(),stored)
    // A saved hull may still be reachable, but the old choice can no longer
    // supply a generated gate's prompt or a cached boarding label on the map.
    assert.ok(offer.item.modified&&!offer.item.boarding)
    assert.equal(readDockPrompt(g,offer,app.settings),undefined)
    assert.equal(useHint(g,offer,app.settings),'<kbd>F9</kbd> '+offer.label)
    assert.ok(!mapPlaces(g,g.p,{},[],'','vehicles').some(p=>p.name.startsWith('F9 ')))
    return {seed,actor,role,intent,planKey,distance2,generation,priority,hulls:boats.length,eligible:eligible.length,
      hud,map,denied,saves,restored:focus.length-before,receipt:result.receipt}
  }finally{bindings.load(previous)}
}

// Dispatch only real generated choices and the live key and timing owners.
// No pointer lock or browser focus result is inferred by this test.
function mappedApp(g,dockMode,dockTiming=1){
  const settings={mute:true,...loadEffort(JSON.parse(JSON.stringify({dockMode,dockTiming})))}
  const app={game:g,settings,playing:true,panelId:'',keys:new HeldKeys(),wheel:new DriverInput(),input:{}}
  const target=new EventTarget()
  target.id='game'
  const clock=new PlayClock()
  let now=0
  function press(){
    const raw=Object.assign(new Event('keydown',{cancelable:true}),{code:'F9'})
    target.dispatchEvent(raw)
    const action=bindings.resolve(playContext(g),raw)
    assert.equal(action.id,'use')
    assert.ok(app.keys.press(raw.code,commandEvent(raw,action).code))
    return pressDockPrompt(app,raw,choiceIntent(g))
  }
  function release(){
    app.keys.release('F9')
    cancelDockPrompt(g,'F9')
  }
  function advance(ms){
    let answer
    while(ms>0){
      const step=Math.min(ms,50)
      ms-=step
      answer=advanceDockPrompt(app,clock.frame(now+=step),target)
      if(answer?.accepted)break
    }
    return answer
  }
  return {app,press,release,advance,target}
}

async function dockSave(records,g){
  const [entry]=await records.list(runId(g))
  return validateSurvivor(await records.get(entry))
}

// Turn until the angular score favours the farther tender in the same
// aim tier. Reversing the offers must not transfer the visible target.
function competingAim(g,moored,tender,settings){
  const yaw=g.camYaw
  for(let i=0;i<48;i++){
    g.camYaw=yaw+i*Math.PI/24
    g.updateContext()
    const [far,near]=g.interactionChoices.filter(c=>c.action==='helm')
    if(far?.item!==tender||near?.item!==moored||far.tier!==near.tier)continue
    assert.equal(g.prompt,near)
    const read=()=>readDockPrompt(g,g.prompt,settings)
    const prompt=read()
    assert.ok(prompt.ok)
    assert.equal(prompt.receipt.actor,moored.id)
    g.interactionChoices.reverse()
    assert.deepEqual(read(),prompt)
    assert.equal(readDockPrompt(g,far,settings).reason,'focus_changed')
    return near.tier
  }
  assert.fail('Expected overlapping boarding offers')
}

function reloadAtHelm(g,saved,tiles){
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  const calls=[],doc={activeElement:null,getElementById:id=>id==='game'?canvas:null}
  const canvas={id:'game',tagName:'CANVAS',isConnected:true,ownerDocument:doc,
    focus(options){calls.push(options);doc.activeElement=this}}
  function reopen(){
    const game=new Game({seed:g.seed,p:saved.p,town:g.town,centre:g.centre,yaw:g.yaw},
      {mode:'explore',testKit:false,saved:structuredClone(saved)})
    for(const d of tiles.toReversed())game.integrate(structuredClone(d))
    game.readyAtSpawn(true)
    assert.equal(game.helm?.id,saved.helm)
    return game
  }
  try{
    globalThis.document=doc
    const cold=reopen(),retry=replayDockInput(cold)
    assert.deepEqual(retry.receipt,saved.dockInput.receipt)
    assert.deepEqual(retry.events,[])
    assert.equal(calls.length,0)
    helmKey(cold,'KeyE')
    assert.ok(!cold.helm)
    assert.equal(doc.activeElement,canvas)
    assert.deepEqual(calls,[{preventScroll:true}])
    const interrupted=reopen(),control={id:'settings',ownerDocument:doc}
    doc.activeElement=control
    helmKey(interrupted,'KeyE')
    assert.ok(!interrupted.helm)
    assert.equal(doc.activeElement,control)
    assert.equal(calls.length,1)
    const stale=reopen()
    doc.activeElement=null
    doc.getElementById=()=>({...canvas})
    helmKey(stale,'KeyE')
    assert.ok(!stale.helm)
    assert.equal(doc.activeElement,null)
    assert.equal(calls.length,1)
    return {cold,retry,focused:canvas.id}
  }finally{
    if(old)Object.defineProperty(globalThis,'document',old)
    else delete globalThis.document
  }
}

// Only the device is simulated. Use the game's live drag, message,
// binding and boarding paths during the same uncommitted key press.
async function deniedDrag(app,target){
  const g=app.game,offer=choiceIntent(g),held=app.input
  const page=Object.assign(new EventTarget(),{activeElement:target,hasFocus:()=>true,pointerLockElement:null})
  target.ownerDocument=page
  app.pointer=new GamePointer(target)
  app.shortcuts={active:false}
  Object.assign(app.settings,loadDisplay({textScale:200,hudScale:200}),{captureMouse:true,hints:true,sensitivity:1})
  bindCaptureHint(app)
  const turns=[]
  for(const mode of ['promise','event']){
    let calls=0
    target.requestPointerLock=()=>{
      calls++
      if(mode==='promise')return Promise.reject(new Error('denied'))
    }
    const previous=g.messages.at(-1)
    assert.equal(pressSceneMouse(app),false)
    assert.ok(app.pointer.requested)
    if(mode==='event')page.dispatchEvent(new Event('pointerlockerror'))
    await Promise.resolve()
    assert.equal(calls,1)
    assert.equal(app.pointer.requested,false)
    assert.equal(page.pointerLockElement,null)
    const hint=g.messages.at(-1)
    assert.notEqual(hint,previous)
    assert.equal(hint.text,'Mouse capture unavailable. Drag on the scene to look around.')
    assert.equal(hint.until,g.time+5)
    const yaw=g.camYaw
    const drag=(movementX,buttons)=>moveSceneMouse(app,{target,movementX,movementY:0,buttons})
    drag(12,1)
    const turn=g.camYaw-yaw
    assert.ok(Math.abs(turn-.0288)<1e-10)
    drag(-12,1)
    drag(12,0)
    assert.equal(app.dragDistance,24)
    assert.ok(Math.abs(g.camYaw-yaw)<1e-10)
    assert.ok(!app.dragging&&!held.tap&&!held.primary)
    g.updateContext()
    assert.equal(choiceIntent(g),offer)
    assert.equal(app.input,held)
    assert.equal(app.keys.held.get('F9'),'KeyE')
    assert.equal(page.activeElement,target)
    assert.ok(!g.helm&&!g.dockInput)
    turns.push({mode,turn:Math.round(turn*1e6)/1e6,focus:page.activeElement.id})
  }
  assert.equal(app.settings.mute,true)
  return {turns,text:app.settings.textScale,hud:app.settings.hudScale}
}

async function competing(seed,select){
  const {g,tiles,site,start}=atPier(seed,true)
  assert.ok(g.swimming)
  const moored=g.prompt.item
  g.camYaw=heading(sub(moored.p,site.edge))
  const move=launchNearby(g,boatOrder(g.seedInt,{key:'pram'}))
  assert.ok(move.boat,move.error)
  assert.ok(exitBoat(g)&&g.swimming)
  for(let i=0;i<140&&dist(g.p,start)>.1;i++){
    g.camYaw=heading(sub(start,g.p))
    g.walk({...input,w:true,slow:true},1/30)
  }
  assert.ok(dist(g.p,start)<.1)
  aimAt(g,moored.p,moored.waterY+1)
  const hits=g.interactionChoices.filter(o=>o.action==='helm').map(o=>
    ({id:o.item.id,gap:boatApproach(g,o.item).gap}))
  assert.deepEqual(hits.map(r=>r.id),[moored.id,move.boat.id])
  const {app,press,release,advance,target}=mappedApp(g,select?1:2)
  // Sample the actual midpoint of the two open gangways. Where the two
  // squared gaps are bit-identical the generated pier role sorts first.
  const shore=boatApproach(g,moored).p,launch=boatApproach(g,move.boat).p
  const position=g.p,yaw=g.camYaw
  g.p=shore.map((v,i)=>(v+launch[i])/2)
  const equal=boatApproach(g,moored).gap===boatApproach(g,move.boat).gap
  if(equal){
    assert.ok(site.gate.id<move.boat.id)
    competingAim(g,moored,move.boat,app.settings)
  }
  g.p=position;g.camYaw=yaw
  const tier=competingAim(g,moored,move.boat,app.settings)
  assert.ok(hits[0].gap<hits[1].gap)
  const memory=new Map(),storage={
    getItem:k=>memory.get(k)??null,
    setItem(k,v){if(this.full)throw Error('Storage full');memory.set(k,v)}
  }
  app.records=new Records({list:async()=>[],put:async()=>false},storage)
  assert.ok(await saveLocal(app,g))
  const earlier=await dockSave(app.records,g)
  assert.ok(!earlier.dockInput&&!earlier.helm)
  let publishing,saves=0
  g.onSave=()=>{saves++;publishing=saveLocal(app,g)}
  const key=bindings.save()
  assert.ok(bindings.assign('use',0,'KeyW').conflicts.length)
  assert.equal(press().reason,'binding_conflict')
  release()
  assert.deepEqual(bindings.save(),key)
  bindings.cancelRemap()
  assert.equal(press().reason,'remap_cancelled')
  release()
  bindings.endRemap()
  assert.ok(!g.dockInput&&!g.helm)
  assert.ok(press().pending)
  discardControls(app)
  assert.equal(advance(700),undefined)
  assert.equal(saves,0)
  assert.ok(press().pending)
  if(select){
    release()
    assert.match(useHint(g,g.prompt,app.settings),/Confirm/)
    assert.ok(cancelDockPrompt(g))
    assert.ok(cycleChoice(g))
  }else{
    assert.equal(advance(349).receipt.remainingMs,1)
    release()
    assert.equal(advance(50),undefined)
  }
  assert.equal(saves,0)
  const chosen=select?move.boat:moored
  assert.equal(g.prompt.item,chosen)
  const hud=useHint(g,g.prompt,app.settings)
  const map=mapPlaces(g,g.p,{},[],'','vehicles').find(p=>dist(p.p,chosen.p)<.01)
  assert.equal(map.name,hud.replace('<kbd>','').replace('</kbd>',''))
  const marked=()=>mapPlaces(g,g.p,{},[],'','vehicles').find(p=>dist(p.p,chosen.p)<.01)?.name
  const candidatesBefore=g.interactionChoices
  g.interactionChoices=[...candidatesBefore].reverse()
  assert.equal(marked(),map.name)
  g.interactionChoices=candidatesBefore
  assert.equal(marked(),map.name)
  storage.full=true
  const armed=press()
  assert.equal(armed.pending,true)
  assert.equal(armed.receipt.audio,null)
  // The open map cannot turn an old idle label into a newly armed one.
  assert.notEqual(marked(),map.name)
  const holding=useHint(g,g.prompt,app.settings)
  assert.equal(marked(),holding.replace('<kbd>','').replace('</kbd>',''))
  assert.equal(saves,0)
  const pointer=await deniedDrag(app,target)
  let accepted
  if(select){
    release()
    assert.ok(!advance(800))
    accepted=press()
  }else{
    assert.equal(advance(349).receipt.remainingMs,1)
    assert.doesNotMatch(marked(),/Hold/)
    const countdown=useHint(g,g.prompt,app.settings)
    assert.match(countdown,/Hold 1 ms/)
    assert.equal(marked(),countdown.replace('<kbd>','').replace('</kbd>',''))
    assert.equal(saves,0)
    accepted=advance(1)
  }
  assert.ok(accepted?.accepted,accepted?.reason)
  assert.equal(accepted.event.actor,chosen.id)
  assert.equal(g.helm,chosen)
  assert.equal(saves,1)
  assert.deepEqual(g.dockInput.receipt,accepted.receipt)
  assert.equal(g.dockInput.state.revision,1)
  const candidates=g.dockInput.context.candidates.filter(c=>c.eligible)
  assert.equal(candidates.length,2)
  for(const {id,gap} of hits){
    const row=candidates.find(c=>c.actor===id)
    assert.equal(row.priority,select&&id===chosen.id?1:0-tier)
    assert.equal(row.distance2,gap)
    assert.equal(row.role,id===moored.id?site.gate.id:id)
  }
  assert.equal(await publishing,false)
  assert.deepEqual(await dockSave(app.records,g),earlier)
  release()
  storage.full=false
  assert.deepEqual(replayDockInput(g).events,[])
  assert.ok(await saveLocal(app,g))
  const saved=await dockSave(app.records,g)
  assert.deepEqual(saved.dockInput,g.dockInput)
  assert.equal(saved.helm,chosen.id)
  const tampered=structuredClone(saved)
  tampered.dockInput.receipt.actor=select?moored.id:move.boat.id
  assert.equal(validDockInput(tampered),false)
  assert.throws(()=>validateSurvivor(tampered))
  assert.equal(validDockInput({...saved,seed:seed==='00'?'0':'00'}),false)

  for(const damage of [r=>r.context.generation++,r=>r.context.capture=true,
    r=>r.state.revision++,r=>r.context.candidates.find(q=>q.actor===r.input.actor).eligible=false]){
    const corrupt=structuredClone(saved)
    damage(corrupt.dockInput)
    assert.equal(validDockInput(corrupt),false)
  }
  const {cold,retry,focused}=reloadAtHelm(g,saved,tiles)
  assert.equal(saves,1)
  assert.equal(cold.dockInput.state.revision,2)
  assert.equal(cold.dockInput.state.focus,'game')
  assert.deepEqual(replayDockInput(cold).events,[])
  assert.ok(validDockInput(validateSurvivor(cold.snapshot())))
  return {seed,hits,pointer,actor:chosen.id,role:accepted.event.role,edge:accepted.event.edge,hud,map:map.name,
    mode:accepted.receipt.mode,heldMs:g.dockInput.context.heldMs,saves,
    tier,equal,focused,restored:retry.next.revision,exit:cold.dockInput.state.revision,repeated:retry.events.length}
}


function departuresCheck(seed){
  const world=new World(seed,{cacheScale:.06}),land=new Land(world)
  const levels=world.cityLevels(),stop=levels.find(f=>f.transit?.kind==='station')
  const lift=levels.find(f=>f.transit?.kind==='lift'&&f.stationId===stop.id)
  const p=lift.p[0]
  const g=new Game({...chooseSpawn(world,1,p),seed},{mode:'explore',testKit:false})
  g.integrate(land.generate(...p.map(tile),0,'explore','coarse'))
  g.readyAtSpawn(false,true)
  const entry=g.space.get(p).fixtures.find(f=>f.type==='transit'&&f.id===lift.id&&Math.abs(f.y-g.y-1.29)<1.15)
  assert.ok(entry)
  g.firstPerson=true
  aimAt(g,entry.p,entry.y)
  for(let i=0;i<25&&g.prompt?.item!==entry&&dist(g.p,entry.p)>1.18;i++){
    g.walk({...input,w:true,slow:true},1/30)
    aimAt(g,entry.p,entry.y)
  }
  assert.equal(g.prompt?.item,entry)
  const {app,press,release,advance}=mappedApp(g,2,2)
  guardedUse(app)
  const service=[]
  g.onPanel=(id,fixture)=>{
    assert.equal(id,'departures')
    assert.equal(fixture,entry)
    app.panelId=id
    app.data={fixture}
    service.push(departures(world,fixture))
  }
  const hud=useHint(g,g.prompt,app.settings)
  assert.match(hud,/F9.*🚆.*600 ms/)
  assert.ok(press().pending)
  assert.equal(advance(599).receipt.remainingMs,1)
  app.panelId='map'
  assert.equal(advance(1).reason,'focus_changed')
  release()
  assert.equal(service.length,0)
  app.panelId=''
  assert.ok(press().pending)
  assert.equal(advance(599).receipt.remainingMs,1)
  assert.equal(service.length,0)
  const answer=advance(1)
  assert.ok(answer.accepted,answer.reason)
  assert.equal(answer.receipt.icon,'train')
  assert.equal(answer.receipt.audio,null)
  release()
  assert.equal(service.length,1)
  const board=service[0]
  assert.equal(board.id,stop.id)
  assert.ok(board.trips.length)
  assert.equal(g.dockInput.state.revision,2)
  assert.equal(g.dockInput.state.focus,'game')
  assert.ok(validDockInput(validateSurvivor(g.snapshot())))
  app.panelId=''
  app.settings.dockMode=1
  assert.ok(press().pending)
  release()
  assert.ok(press().accepted)
  release()
  assert.equal(service.length,2)
  assert.equal(g.dockInput.state.revision,4)
  assert.equal(g.dockInput.context.requestId,2)
  assert.ok(validDockInput(validateSurvivor(g.snapshot())))
  return {seed,p,at:g.p,fixture:entry.id,control:entry.p,height:entry.y,hud,
    revision:g.dockInput.state.revision,station:board.id,service:board.kind,trips:board.trips.length}
}

function settingsCheck(){
  const settings={mute:true,...loadEffort({dockMode:2,dockTiming:2})}
  const html=settingsContent(settings)
  assert.match(html,/Boarding and departures/)
  assert.match(html,/data-option="dockMode"[^>]*>[^]*?selected>Assisted hold/)
  assert.match(html,/data-option="dockTiming"[^>]*>[^]*?selected>600 ms/)
  assert.equal(loadEffort({dockMode:3}).dockMode,0)
  assert.equal(loadEffort({dockTiming:-1}).dockTiming,1)
}

function returnToBoat(seed){
  const {g,role,actor}=atPier(seed)
  const {app,press,release}=mappedApp(g,1)
  const first=g.prompt
  const select=()=>{
    assert.ok(press().pending)
    release()
    assert.equal(g.helm,null)
    const result=press()
    release()
    assert.ok(result.accepted,result.reason)
    return result.event
  }
  const dock=select()
  assert.equal(dock.role,role)
  assert.equal(dock.actor,actor)
  assert.ok(exitBoat(g))
  g.updateContext()
  assert.equal(readDockPrompt(g,first,app.settings),undefined)
  assert.equal(g.prompt?.item.id,actor)
  const fresh=readDockPrompt(g,g.prompt,app.settings)
  assert.ok(fresh?.ok,fresh?.reason)
  assert.match(fresh.label,/Select, then confirm/)
  assert.equal(fresh.shortcut,'F9')
  assert.equal(fresh.receipt.audio,null)
  const restored=select()
  assert.notEqual(restored.edge,dock.edge)
  assert.equal(restored.role,actor)
  assert.equal(restored.actor,actor)
  assert.equal(g.dockInput.state.revision,3)
  assert.ok(validDockInput(validateSurvivor(g.snapshot())))
  assert.deepEqual(replayDockInput(g).events,[])
  assert.ok(exitBoat(g))
  assert.equal(g.dockInput.state.revision,4)
  assert.ok(validDockInput(validateSurvivor(g.snapshot())))
  return {actor,first:role,again:restored.role,revision:g.dockInput.state.revision}
}

async function accessChecks(){
  const previous=bindings.save()
  try{
    assert.ok(bindings.assign('use',0,'F9').ok)
    settingsCheck()
    const rows=[]
    for(const seed of ['0','00','00','0']){
      const row={dock:await competing(seed,seed==='00'),service:departuresCheck(seed),again:returnToBoat(seed)}
      if(rows.length>=2)assert.deepEqual(row,rows[3-rows.length])
      rows.push(row)
    }
    assert.ok(rows.some(r=>r.dock.equal))
    return {order:rows.map(r=>r.dock.seed),worlds:rows.slice(0,2),restored:true}
  }finally{bindings.load(previous)}
}

test('the reachable local pier shares one remapped use label, refuses hidden input and restores focus ashore',()=>{
  const a=observe('0'),b=observe('00',true,a.intent)
  assert.notEqual(a.actor,b.actor)
  assert.notEqual(a.role,b.role)
})

test('a real launch competes at the generated pier and accessible service presses survive interruptions',async t=>{
  t.diagnostic(JSON.stringify(await accessChecks()))
})
