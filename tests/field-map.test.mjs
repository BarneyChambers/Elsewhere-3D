import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {gzipSync} from 'node:zlib'
import {usableRoute} from '../Elsewhere/src/routing.js'
import {Atlas,FieldMap,coordinates,atlasPosition,mapReference} from '../src/map.js'
import {mapPlaces,relativePlace} from '../src/map-controls.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {World} from '../Elsewhere/src/world.js'
import {mapRecords} from '../src/tiles.js'
import {streetFeatures} from '../src/street-lots.js'
import {inShape,water,dist} from '../src/geo.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {seedToken} from '../Elsewhere/src/world-depth/seed.js'

test('pedal bikes use the cycle graph while the walking planner offers accessible routes',()=>{
  const v={id:'bike/road~EB1-citybike-0183cdcb6e606f11-38',model:9}
  const game={p:[0,0],vehicles:{pedal:v,car:{id:'taxi',model:2}}}
  const map=new FieldMap({game})
  assert.equal(map.mode,'walk')
  assert.match(map.html(),/value="wheelchair".*Step-free/)
  assert.match(map.html(),/value="cycle".*Cycle/)
  map.mode='wheelchair'
  map.setRoute({p:[[0,0],[150,0]],metres:150,seconds:150})
  assert.match(map.routeStatus(),/Step-free.*150 m.*3 min/)
  assert.equal(new FieldMap({game}).mode,'wheelchair')
  game.driving='pedal'
  const bike=new FieldMap({game})
  assert.equal(bike.mode,'cycle')
  assert.match(bike.html(),/Cycle route/)
  assert.doesNotMatch(bike.html(),/Drive route/)
  bike.setRoute(null)
  assert.equal(game.route,null)
  game.driving='car'
  const car=new FieldMap({game})
  assert.equal(car.mode,'drive')
  assert.match(car.html(),/Drive route/)
})

test('pinned vehicle headings use the cycle design or nickname instead of the shared car model',()=>{
  const title=data=>new FieldMap({game:{p:[0,0],street:'Lane',town:'Lake'},data}).title
  const bike=orderVehicle(buildOrder('Lake 104','citybike'))
  const moto=orderVehicle(buildOrder('Lake 104','superbike'))
  assert.equal(title({motor:bike}),'City bicycle')
  assert.equal(title({motor:moto}),'Superbike')
  assert.equal(title({ad:moto}),'Superbike')
  assert.equal(title({motor:{...moto,nick:'Berry'}}),'Berry')
  assert.equal(title({shop:{name:'Grocer'}}),'Grocer')
  assert.equal(title(),'Lane')
})

test('the Motor book map shows bicycle condition without a fuel gauge',()=>{
  const note=v=>new FieldMap({game:{p:[0,0]},data:{motor:{hp:86.4,fuel:100,...v}}})
    .html().match(/id="mapNote"[^>]*>([^<]+)/)[1]
  const cycle=note({id:'bike/road~EB1-citybike-0183cdcb6e606f11-38',model:9})
  assert.match(cycle,/ · 87% condition$/)
  assert.doesNotMatch(cycle,/fuel/)
  assert.match(note({id:'taxi',model:2,fuel:31.2}),/ · 31.2% fuel · 87% condition$/)
})

test('map labels isolate long names and preserve signs without displaying negative zero',()=>{
  const town='أرض '.repeat(40)+'Å & 船'
  const tag=mapReference(town,'MixedCase <script>',[-12.9999,-.004])
  assert(tag.includes('<bdi translate="no">'+town.replace('&','&amp;')+'</bdi>'))
  assert(tag.includes('<bdi translate="no">MixedCase &lt;script&gt;</bdi>'))
  assert(tag.includes('<bdi dir="ltr" translate="no">X -13.0 m  Y 0.0 m</bdi>'))
  assert(coordinates([-.095,-35000.521],2).includes('X -0.10 m  Y -35000.52 m'))
})

function atlasHost(t,globals={}){
  const nodes={where3d:{},atlasActions:{},atlas:{}}
  let receive
  for(const [key,value] of Object.entries({
    ...globals,document:{getElementById:id=>nodes[id]},
    addEventListener:(name,call)=>{if(name==='message')receive=call}
  })){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=value
  }
  return {nodes,receive:e=>receive(e)}
}

test('the embedded atlas requires a matching generator before enabling travel or sharing progress',t=>{
  const {nodes,receive}=atlasHost(t),sent=[]
  const atlas=new Atlas({game:{seed:'Field',snapshot:()=>({seed:'Field'})}})
  const source={postMessage:q=>sent.push(q)}
  atlas.frame={contentWindow:source}
  const view=generator=>receive({source,data:{source:'elsewhere-atlas',seed:'Field',x:1,y:2,generator}})
  for(const id of [undefined,'mismatch']){
    view(id)
    assert.equal(atlas.view,null)
    assert.equal(nodes.atlasActions.innerHTML,'')
    assert.match(nodes.where3d.innerHTML,/generator/)
    assert.equal(sent.length,0)
  }
  view(GENERATOR_ID)
  assert.equal(atlas.view.seed,'Field')
  assert.doesNotMatch(nodes.where3d.innerHTML,/Field/)
  assert.match(nodes.where3d.innerHTML,/Destination.*X 1.0 m.*Y 2.0 m/)
  assert.match(nodes.atlasActions.innerHTML,/Travel to centre/)
  assert.equal(sent.length,1)
  assert.equal(sent[0].generator,GENERATOR_ID)
  assert.equal(sent[0].planKey,JSON.stringify([GENERATOR_ID,'Field','world',1]))
  const previous=atlas.view
  const foreign={...previous,seed:'Other',planKey:sent[0].planKey}
  receive({source,data:foreign})
  assert.equal(atlas.view,previous)
  source.atlasView=()=>foreign
  assert.equal(atlas.destination(),null)
  delete source.atlasView
  const select=(seed,revision,lakeStage='current')=>receive({source,data:{
    source:'elsewhere-atlas',seed,revision,lakeStage,x:1,y:2,generator:GENERATOR_ID
  }})
  select('Other',2)
  select('Field',3)
  select('Field',3)
  assert.equal(sent.length,2)
  assert.equal(sent[1].revision,3)
  assert.equal(sent[1].progress.seed,'Field')
  select('Field',4,'high')
  assert.equal(atlas.view,null)
  assert.equal(sent.length,2)
  select('Field',5)
  assert.equal(sent[2].revision,5)
  view('different')
  assert.equal(atlas.view,null)
  assert.equal(nodes.atlasActions.innerHTML,'')
})

// Run the pinned viewer's own bridge with the real game host, independent
// of a browser. Delay replies to exercise an A → B → A load between them.
test('the pinned atlas previews edits and keeps file progress separate from the live survivor',async t=>{
  const source=readFileSync(new URL('../Elsewhere/app/embedded.js',import.meta.url),'utf8')
  const {nodes,receive}=atlasHost(t,{
    location:{protocol:'file:'},GAME_FILES:{atlas:gzipSync(source).toString('base64')}
  })
  const replies=[],handlers={},controls=[],overlay=[]
  const parent={postMessage:data=>receive({source:child,data:structuredClone(data)})}
  const child={parent,postMessage:data=>replies.push(structuredClone(data))}
  const box={getBoundingClientRect:()=>({left:720,right:80,height:56})}
  const bar={...box,firstElementChild:box,children:[box]}
  const frame={dataset:{},contentWindow:child,closest:()=>nodes.atlas,
    getBoundingClientRect:()=>({width:960,left:0,right:960})}
  nodes.atlas.querySelector=q=>q==='iframe'?frame:q==='.atlasbar'?bar:q==='#where3d'?box:{focus:()=>controls.push(q)}
  const state={seed:'Field & Lake',x:210.2537,y:-150.6228,z:14.9}
  let nonce=0,closed=0
  const game={seed:state.seed,snapshot:()=>({seed:game.seed,p:[13,19],nonce:++nonce})}
  const atlas=new Atlas({game,close:()=>closed++})
  await atlas.show(state.seed,[state.x,state.y],state.z)
  assert.equal(frame.dataset.atlas,'1')
  assert.equal(frame.dataset.survivor,game.seed)
  assert.equal(frame.dataset.link,'')
  assert.deepEqual(Object.fromEntries(new URLSearchParams(frame.dataset.viewport)),
    {seed:game.seed,ew1:seedToken(game.seed),ewWorld:JSON.stringify([GENERATOR_ID,game.seed,'world',1]),
      x:'210.2537',y:'-150.6228',z:'14.9'})
  assert.equal(frame.srcdoc,source)
  assert(!nodes.atlas.innerHTML.includes(game.seed))

  const body={classList:{contains:()=>false}},map={style:{},focus:()=>controls.push('map')}
  const listen=(name,fn)=>handlers[name]=fn
  const seed={value:game.seed,addEventListener:listen}
  const inputs={seed,'share-view':{},'seed-form':{requestSubmit(){state.seed=seed.value;bridge.worldChanged()}}}
  const scene={window:child,frame,GENERATOR_ID,usableRoute,state,journey:null,travelMode:'walk',map,routeMode:false,active:'',
    lookupWorld:{lakeStage:'current'},worldProgress:null,screen:p=>p,jumpTo:(x,y,z)=>Object.assign(state,{x,y,z}),
    addEventListener:listen,requestAnimationFrame:fn=>fn(),ResizeObserver:class{observe(){} disconnect(){}},
    vp:{insertBefore:el=>overlay.push(el)},$:id=>inputs[id],
    document:{body,activeElement:body,createElement:()=>({style:{}}),head:{append(){}},
      documentElement:{style:{setProperty(){}},classList:{toggle(){}}}}}
  const bridge=runInNewContext(frame.srcdoc+'\nconnectAtlas(frame)',scene)
  const deliver=data=>handlers.message({source:parent,data})
  bridge.worldChanged()
  bridge.sync()
  assert.deepEqual(controls,['map'])
  const stale=replies.shift()
  assert.throws(()=>bridge.progress(),/Waiting for the survivor/)
  for(const value of ['Pine',game.seed]){
    seed.value=value
    handlers.input()
    assert.match(nodes.atlasActions.innerHTML,/Preview seed/)
    assert.doesNotMatch(nodes.atlasActions.innerHTML,/pinAtlas/)
    assert.equal(atlas.destination(),null)
    const command=replies.shift()
    assert.equal(command.action,'applySeed')
    deliver(command)
    assert.equal(atlas.current().seed,value)
    assert.match(nodes.atlasActions.innerHTML,value===game.seed?/Travel to centre/:/Play at centre/)
  }
  deliver(stale)
  assert.throws(()=>bridge.progress(),/Waiting for the survivor/)
  assert(overlay[0].hidden)
  const fresh=replies.shift()
  assert.equal(fresh.revision,3)
  deliver(fresh)
  assert.equal(bridge.progress().nonce,2)
  assert.equal(overlay[0].hidden,false)
  scene.worldProgress={seed:game.seed,nonce:88}
  assert.equal(bridge.progress().nonce,88)
  scene.journey=runInNewContext("({mode:'indoor',p:[[1,2]],legs:[{},{}]})")
  bridge.sync()
  assert.match(nodes.atlasActions.innerHTML,/Follow route/)
  const pinned=atlas.current()
  assert.equal(Object.getPrototypeOf(pinned.plan),Object.prototype)
  assert.notEqual(pinned.journey,scene.journey.p)
  assert.equal(pinned.journey,pinned.plan.p)
  atlas.send('focus',{x:144,y:-210})
  deliver(replies.shift())
  assert.deepEqual([atlas.current().x,atlas.current().y,atlas.current().z],[144,-210,17.4])

  const key=(key,extra={})=>handlers.keydown({target:map,key,preventDefault(){},stopImmediatePropagation(){},...extra})
  key('Tab')
  key('Tab',{shiftKey:true})
  assert.deepEqual(controls,['map','[data-do="travel"]','[data-do="close"]'])
  scene.routeMode=true
  key('Escape')
  scene.routeMode=false
  key('Escape',{target:{matches:()=>true}})
  key('Escape',{repeat:true})
  assert.equal(closed,0)
  key('Escape')
  assert.equal(closed,1)

  // Until the next paint the host's buttons still describe the old stage.
  scene.lookupWorld.lakeStage='low'
  bridge.worldChanged()
  assert.equal(atlas.destination(),null)
  bridge.sync()
  assert.equal(atlas.view,null)
  assert.equal(nodes.atlasActions.innerHTML,'')
  assert.equal(replies.length,0)
})


test('all quadrants share the signed, grouped start readout without negative zero',()=>{
  for(const x of [-2457442.7,2457442.7])for(const y of [-645090.4,645090.4]){
    const label=atlasPosition(x,y)
    assert(label.includes('X '+(x<0?'-':'')+'2,457,442.7 m'))
    assert(label.includes('Y '+(y<0?'-':'')+'645,090.4 m'))
    assert.doesNotMatch(label,/ m [EWNS]/)
  }
  assert.doesNotMatch(atlasPosition(-.0001,-0),/-0/)
})

test('activation samples the last pan, previews pending edits and remembers only the confirmed menu view',t=>{
  const nodes={atlas:{}},sent=[]
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document={getElementById:id=>nodes[id]}
  const atlas=Object.create(Atlas.prototype)
  atlas.app={}
  const original={seed:'Leaf',x:0,y:0,z:16.5,generator:GENERATOR_ID}
  const latest={...original,x:124.084,y:-98.555,z:14.87}
  atlas.view=original
  atlas.frame={contentWindow:{atlasView:()=>latest,postMessage:q=>sent.push(q)},remove(){}}
  assert.deepEqual(atlas.destination(),latest)
  latest.pending=true
  assert.equal(atlas.destination(),null)
  assert.equal(sent[0].action,'applySeed')
  atlas.hide()
  assert.deepEqual(atlas.menuCamera,{seed:'Leaf',x:124.084,y:-98.555,z:14.87})
  assert.equal(atlas.current(),null)
  atlas.view=original
  atlas.app.game={seed:'Other'}
  atlas.hide()
  assert.equal(atlas.menuCamera.z,14.87)
})

function field(t,controls=false){
  const frames=new Map(),labels=[],ink=[],strokes=[],changes=[]
  let id=0,draws=0
  const ctx=new Proxy({
    measureText(s){labels.push(s);return {width:45}},
    fillText(text,x,y){ink.push({text,x,y})},
    stroke(){strokes.push(this.strokeStyle)}
  },{get:(o,key)=>o[key]??(()=>{})})
  const canvas=new Proxy({
    clientWidth:958,clientHeight:580,
    getContext(){draws++;return ctx},
    setPointerCapture(){}
  },{set(o,key,v){
    if(key==='width'||key==='height')changes.push([key,v])
    o[key]=v;return true
  }})
  const nodes={fieldmap:canvas,mapNote:{},routestatus:{},fieldmode:{},fieldfloor:{}}
  if(controls)Object.assign(nodes,{mapStep:{value:'25'},mapControls:{},mapPosition:{},mapPlace:{},mapUpdates:{},
    mapGroup:{},mapPinPlace:{},mapPreview:{},mapResume:{},mapSelection:{},mapLegend:{},
    mapCommand:{setAttribute(k,v){this[k]=v}}})
  const globals={
    document:{getElementById:id=>nodes[id]},
    Path2D:class{moveTo(){}lineTo(){}closePath(){}addPath(){}},
    requestAnimationFrame:fn=>{frames.set(++id,fn);return id},
    cancelAnimationFrame:id=>frames.delete(id)
  }
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=value
  }
  const game={p:[0,0],camYaw:0,town:'Mill',space:{sectors:new Map()},horde:{reports:()=>[]},
    planes:new Map(),vehicles:{},structures:[],caravans:{},objective:()=>({})}
  const app={game,panelId:'map'}
  const map=app.map=new FieldMap(app)
  map.rect=[-5000,-5000,5000,5000];map.extent=[]
  const step=()=>{const fns=[...frames.values()];frames.clear();for(const fn of fns)fn()}
  map.bind()
  return {app,map,game,canvas,frames,step,draws:()=>draws,changes,strokes,labels,ink,nodes}
}

test('keyboard map has native alternatives, a distinct focus target and a single quiet status',t=>{
  const {map,nodes,canvas,game,step,frames}=field(t,true)
  t.mock.timers.enable({apis:['setTimeout']})
  const html=map.html()
  assert.match(html,/id="fieldmap" tabindex="0"[^>]+aria-describedby="mapKeys mapPosition routestatus"/)
  assert.match(html,/id="mapUpdates" role="status" aria-atomic="true"/)
  assert.match(html,/aria-label="Move north"/)
  assert.match(html,/data-map="place"/)
  const key=(code,extra={})=>{
    let consumed=false
    canvas.onkeydown({code,...extra,preventDefault(){consumed=true},stopPropagation(){}})
    return consumed
  }
  for(const code of ['Tab','Escape','KeyM'])assert.equal(key(code),false)
  for(const flag of ['ctrlKey','altKey','metaKey','isComposing','defaultPrevented'])assert.equal(key('Equal',{[flag]:true}),false)
  for(let i=0;i<4;i++)assert(key('ArrowUp',{repeat:i>0}))
  assert.equal(frames.size,1)
  step()
  assert.match(nodes.mapPosition.innerHTML,/100 m north/)
  assert.equal(nodes.mapUpdates.textContent,undefined)
  t.mock.timers.tick(250)
  assert.match(nodes.mapUpdates.textContent,/100 m north/)
  const last=nodes.mapUpdates.textContent
  for(let i=0;i<20;i++)map.draw()
  assert.equal(nodes.mapUpdates.textContent,last)
  const initial=map.k
  assert(key('NumpadAdd'))
  assert(map.k>initial)
  assert(key('Minus'))
  assert(Math.abs(map.k-initial)<1e-9)
  key('Home')
  assert.deepEqual(map.center,game.p)
  key('ArrowUp')
  key('ArrowRight')
  key('Enter')
  assert.deepEqual(game.marker,[25,-25])
  assert.notEqual(game.marker,map.center)
  assert.match(nodes.mapUpdates.textContent,/Waypoint set.*35 m north east/)
  nodes.mapStep.value='1'
  key('ArrowDown')
  key('Enter',{repeat:true})
  assert.deepEqual(map.center,[25,-24])
  assert.deepEqual(game.marker,[25,-25])
  key('Delete')
  assert.equal(game.marker,null)
  assert.equal(game.route,null)
  t.mock.timers.tick(300)
  assert.match(nodes.mapUpdates.textContent,/Waypoint cleared/)
  key('ArrowLeft')
  map.dispose()
  t.mock.timers.tick(300)
  assert.match(nodes.mapUpdates.textContent,/Waypoint cleared/)
  assert.equal(nodes.mapControls.onclick,null)
})

test('the place list reports compass distance, escapes labels and keeps a selection when the map rerenders',t=>{
  const {map,game,nodes}=field(t,true)
  game.partner={name:'Teammate',p:[0,2],health:98}
  game.objective=()=>({title:'Relay <check>',p:[0,-25]})
  map.zoom=1.45
  game.fieldNotes=[{p:[-8,0],kind:'place',text:'Old <school> & hall'}]
  map.extent=[{kind:'point',tags:{shop:'books',name:'Mill'},p:[[6,0]]}]
  map.draw()
  const places=nodes.mapPlace.innerHTML
  assert.match(places,/Relay &lt;check&gt; · 25 m north/)
  assert.match(places,/Teammate · 2 m south/)
  assert.match(places,/Old &lt;school&gt; &amp; hall · 8 m west/)
  assert.match(places,/Mill · 6 m east/)
  assert.doesNotMatch(places,/<school>/)
  nodes.mapPlace.value=map.controls.places.find(p=>p.name==='Mill').key
  map.center=[30,0];map.draw()
  nodes.mapControls.onclick({target:{closest:()=>({dataset:{map:'place'}})}})
  assert.deepEqual(game.marker,[6,0])
  assert.deepEqual(map.center,[6,0])
  assert.equal(nodes.routestatus.innerHTML,'Mill · 6 m east')
  assert.equal(relativePlace([0,0],[0,0]),'Here')
  assert.equal(relativePlace([0,0],[-2000,2000]),'2.8 km south west')
  const labels=Array.from({length:80},(_,i)=>({p:[i+1,0],text:String(i)}))
  const local=mapPlaces({p:[0,0]},[0,0],{},labels)
  assert.equal(local.length,32)
  assert.deepEqual(local[0].p,[1,0])
  assert.deepEqual(mapPlaces({p:[0,0]},[80,0],{},labels)[0].p,[80,0])
})

test('retained route errors explain how to retry, and a later pin wins over pending searches',async t=>{
  const {map,app,game,nodes}=field(t,true),replies=[]
  app.world={ask:(op,args)=>new Promise((resolve,reject)=>replies.push({op,args,resolve,reject}))}
  await map.navigate()
  assert.match(nodes.mapUpdates.textContent,/Select a place/)
  map.pin([0,-28])
  const bad=map.navigate()
  assert.match(nodes.routestatus.innerHTML,/Calculating route/)
  replies[0].resolve(null)
  await bad
  map.draw()
  assert.match(nodes.routestatus.innerHTML,/No route.*Waypoint kept/)
  assert.deepEqual(game.marker,[0,-28])
  const error=map.navigate()
  replies[1].reject(new Error('Invalid <coordinate>'))
  await error
  assert.match(nodes.routestatus.innerHTML,/Try again.*&lt;coordinate&gt;/)
  assert.match(nodes.mapUpdates.textContent,/Try again.*<coordinate>/)
  const stale=map.navigate(),fuel=map.findFuel()
  map.pin([0,10])
  replies[2].resolve({p:[[0,0],[0,-28]]})
  replies[3].resolve({p:[5,5],id:'bay',name:'Fuel'})
  await Promise.all([stale,fuel])
  assert.deepEqual(game.marker,[0,10])
  assert.equal(game.route,null)
  const first=map.navigate(),last=map.navigate()
  assert.equal(replies[5].args.mode,'walk')
  replies[5].resolve({p:[[0,0],[0,5],[0,10]]})
  await last
  replies[4].reject(new Error('Stale'))
  await first
  assert.match(nodes.routestatus.innerHTML,/Following route · 10 m.*10 m south/)
  assert.doesNotMatch(nodes.routestatus.innerHTML,/Stale/)
  assert.equal(game.route.length,3)
})

test('aircraft search pins the closest free helicopter at its landing site and keeps airport travel separate',async t=>{
  const {map,app,game,nodes}=field(t,true)
  const hub={p:[180,0],terminal:true,stand:'C1',plane:'Prism 70',name:'County Airport'}
  const calls=[]
  app.world={ask:async(op,args)=>{calls.push([op,args]);return hub}}
  game.mode='explore'
  for(const [id,x] of [['own',4],['occupied',7],['flying',9],['other',125],['landed',56]]){
    game.planes.set(id,{id,type:'kestrel',yaw:0,p:[x,0],airborne:id==='flying',
      modified:id==='landed',standPos:[580,0]})
  }
  game.pilot=game.planes.get('own')
  game.driverOf=id=>id==='occupied'?'guest':null
  await map.findAirport()
  assert.deepEqual(calls[0],['airport',{p:game.p,terminal:false,departed:['landed']}])
  assert.deepEqual(game.marker,[56,0])
  assert.deepEqual(map.center,game.marker)
  assert.equal(map.source,undefined)
  assert.match(nodes.mapNote.innerHTML,/Kestrel UH-7 · 56 m east/)
  assert.match(nodes.mapNote.innerHTML,/findTerminal/)
  assert.doesNotMatch(nodes.mapNote.innerHTML,/flyFromStand/)
  game.planes.get('landed').p[0]=215
  assert.deepEqual(game.marker,[56,0])
  game.pilot=null
  await map.findAirport(true)
  assert.equal(calls[1][1].terminal,true)
  assert.equal(map.source.airfield,hub)
  assert.deepEqual(game.marker,hub.p)
  assert.match(nodes.mapNote.innerHTML,/Stand C1.*flyFromStand/)
  hub.p=[2,0]
  await map.findAirport()
  assert.deepEqual(game.marker,[2,0])
  app.world={ask:async()=>null}
  await map.findAirport()
  assert.equal(map.source,undefined)
  assert.deepEqual(game.marker,[4,0])
})

test('a person on foot needs a whole can, while a driver can reach the last few drops',async t=>{
  const {map,app,game,nodes}=field(t,true)
  const dry={id:'street/1',name:'Sunray',p:[36,0],reserve:135}
  const stocked={id:'street/2',name:'Comet',p:[93,0],reserve:80}
  game.garages={[dry.id]:{fuel:43.99}}
  const queries=[]
  app.world={ask:async(op,q)=>{
    assert.equal(op,'garage')
    queries.push(q)
    return q.excluded?.includes(dry.id)?stocked:dry
  }}
  await map.findFuel(true)
  assert.deepEqual(game.marker,stocked.p)
  assert.match(nodes.mapNote.innerHTML,/Take a can on foot · 1.4 kg · 0.44 tanks/)
  assert.deepEqual(queries[0].excluded,[dry.id])
  await map.findFuel(false)
  assert.deepEqual(game.marker,dry.p)
  assert.equal(queries[1].excluded,undefined)
  game.garages[dry.id].fuel=44
  game.serverReplica=true
  await map.findFuel(true)
  assert.deepEqual(game.marker,dry.p)
  assert.match(nodes.mapNote.innerHTML,/Check current stock at the pump/)
})

test('parts search still leads to an out-of-petrol workshop and skips full pumps with no cases',async t=>{
  const {map,app,game,nodes}=field(t,true)
  const near={id:'town/a/carpark',name:'Sunray',p:[24,0],reserve:135,limit:1}
  const dry={id:'town/b/carpark',name:'Petrel',p:[35,0],reserve:80,limit:3}
  game.garages={[near.id]:{fuel:117,repairs:0},[dry.id]:{fuel:0,repairs:1}}
  const queries=[]
  app.world={ask:async(op,q)=>{
    assert.equal(op,'garage')
    queries.push(q)
    return [near,dry].find(f=>!q.excluded?.includes(f.id))
  }}
  await map.findRepairs()
  assert.deepEqual(game.marker,dry.p)
  assert.match(nodes.mapNote.innerHTML,/Petrel · 35 m · 1 repair left · Face either pump/)
  assert.deepEqual(queries[0].excluded,[near.id])
  await map.findFuel(true)
  assert.deepEqual(game.marker,near.p)
  assert.deepEqual(queries[1].excluded,[dry.id])
  game.serverReplica=true
  await map.findRepairs()
  assert.deepEqual(game.marker,dry.p)
  assert.match(nodes.mapNote.innerHTML,/Check stock at the pump/)
  game.garages[dry.id].repairs=0
  await map.findRepairs()
  assert.match(nodes.mapNote.innerHTML,/No stocked exchange/)
  assert.deepEqual(game.marker,dry.p)
})

test('a late parts reply respects a newer pin and retries after a concurrent withdrawal',async t=>{
  const {map,app,game}=field(t,true)
  const a={id:'road/a/carpark',name:'Comet',p:[51,0],limit:1}
  const b={id:'road/b/carpark',name:'Sunray',p:[81,0],limit:1}
  game.garages={}
  let resolve
  app.world={ask:async(op,q)=>q.excluded?.includes(a.id)?b:new Promise(finish=>{resolve=finish})}
  const first=map.findRepairs()
  map.pin([10,11])
  resolve(a)
  await first
  assert.deepEqual(game.marker,[10,11])
  const second=map.findRepairs()
  game.garages[a.id]={fuel:0,repairs:0}
  resolve(a)
  await second
  assert.deepEqual(game.marker,b.p)
})

test('fuel search targets a stocked Motor Pool lane, honours saved reserves and compares nearby civilian stops',async t=>{
  const {map,app,game,nodes}=field(t,true)
  const bay=(side,x)=>({type:'garage',station:'mx/fuel/'+side,id:'mx/fuel/'+side+'/pump',
    p:[x,3],centre:[x,0],name:'MX field service · '+side,reserve:200})
  const a=bay('A',12),b=bay('B',18)
  game.garages={[a.station]:{fuel:0}}
  game.space.sectors.set('0:0',{fixtures:[a,b],containers:[]})
  const stop={id:'town',name:'Sunray',p:[36,0],reserve:135}
  app.world={ask:async()=>stop}
  await map.findFuel()
  assert.deepEqual(game.marker,b.centre)
  assert.deepEqual(map.center,b.centre)
  assert.match(nodes.mapNote.innerHTML,/MX field service · B · 18 m · 2.00 tanks left/)
  game.garages[b.station]={fuel:0}
  await map.findFuel()
  assert.deepEqual(game.marker,stop.p)
  game.garages[a.station].fuel=75
  stop.p=[6,0]
  await map.findFuel()
  assert.deepEqual(game.marker,stop.p)
  game.garages.town={fuel:0}
  await map.findFuel()
  assert.deepEqual(game.marker,a.centre)
  assert.match(nodes.mapNote.innerHTML,/0.75 tanks left/)
  app.world={ask:async()=>null}
  await map.findFuel()
  assert.deepEqual(game.marker,a.centre)
})

test('a late airport response cannot pin a helicopter that took off or replace a newer waypoint',async t=>{
  const {map,app,game,nodes}=field(t,true)
  let finish
  app.world={ask:()=>new Promise(resolve=>{finish=resolve})}
  const v={id:'airlift',type:'kestrel',p:[14,0],yaw:0}
  game.planes.set(v.id,v)
  const first=map.findAirport()
  v.airborne=true
  finish(null)
  await first
  assert.match(nodes.mapNote.innerHTML,/No flyable aircraft/)
  assert.equal(game.marker,undefined)
  v.airborne=false
  const second=map.findAirport()
  map.pin([13,12])
  finish(null)
  await second
  assert.deepEqual(game.marker,[13,12])
})

test('closing the map while directions are pending leaves the marker and objective alone',async t=>{
  const {map,app,game,nodes}=field(t,true)
  let finish
  app.world={ask:()=>new Promise(resolve=>{finish=resolve})}
  map.pin([0,10])
  const request=map.navigate()
  const announcement=nodes.mapUpdates.textContent
  app.panelId='journal'
  finish({p:[[0,0],[0,10]],metres:10,seconds:30})
  await request
  assert.equal(game.route,null)
  assert.deepEqual(game.marker,[0,10])
  assert.equal(nodes.mapUpdates.textContent,announcement)
})

test('changing mode rejects outdated directions and announces the current route',async t=>{
  const {map,game,app,nodes}=field(t,true),answers=[]
  app.world={ask:(op,args)=>new Promise(resolve=>answers.push({args,resolve}))}
  map.pin([0,10])
  const first=map.navigate()
  nodes.fieldmode.value='wheelchair'
  nodes.fieldmode.onchange()
  assert.doesNotMatch(nodes.routestatus.innerHTML,/Calculating/)
  const second=map.navigate()
  assert.deepEqual(answers.map(a=>a.args.mode),['walk','wheelchair'])
  answers[1].resolve({p:[[0,0],[0,10]],metres:10,seconds:30})
  await second
  answers[0].resolve({p:[[0,0],[0,100]],metres:100,seconds:70})
  await first
  assert.equal(game.routePlan.mode,'wheelchair')
  assert.equal(game.routePlan.p,game.route)
  assert.match(nodes.routestatus.innerHTML,/Step-free.*10 m.*1 min.*10 m south/)
  assert.match(nodes.mapUpdates.textContent,/Step-free.*10 m.*1 min/)
  map.clearPin()
  assert.equal(game.routePlan,null)
})

test('the map announces the next boarding in plain text and keeps protected journey details usable',async t=>{
  const {map,game,app,nodes}=field(t,true)
  const p=[[0,0],[0,12],[0,200],[0,250]]
  const from={name:'Mill <A>',platform:'3',p:p[1]},to={name:'Pier & Park',p:p[2]}
  const legs=[
    {role:'access',mode:'walk',p:p.slice(0,2),metres:12,seconds:10},
    {role:'ride',mode:'rail',p:p.slice(1,3),metres:188,seconds:360,wait:300,
      from,to,stops:[from,to],ref:'L2',direction:to.name},
    {role:'egress',mode:'walk',p:p.slice(2),metres:50,seconds:60}
  ]
  app.world={ask:async(op,q)=>{assert.equal(q.mode,'transit');return {p,legs,mode:'transit'}}}
  map.pin(p.at(-1))
  nodes.fieldmode.value='transit'
  nodes.fieldmode.onchange()
  await map.navigate()
  assert.equal(game.route,legs[0].p)
  assert.match(nodes.mapUpdates.textContent,/Walk 12 m to Mill <A>.*L2.*5 min estimated wait/)
  assert.doesNotMatch(nodes.mapUpdates.textContent,/<details|&lt;|<summary/)
  const source=nodes.routestatus.innerHTML
  assert.match(source,/Walk 12 m to Mill &lt;A&gt;/)
  assert.match(source,/<details.*<summary>.*<ol>.*platform 3.*Pier &amp; Park/)
  assert.doesNotMatch(source,/<A>/)
  map.draw()
  assert.equal(nodes.routestatus.innerHTML,source)
  map.pin([0,8])
  assert.doesNotMatch(nodes.routestatus.innerHTML,/details|L2/)
  assert.equal(game.routePlan,null)
})

test('changing mode clears the previous route while preserving the destination',t=>{
  const {map,game}=field(t)
  const choice=document.getElementById('fieldmode')
  game.marker=[150,80]
  map.routeTicket=3
  map.setRoute({p:[[0,0],game.marker],metres:170,seconds:90})
  choice.value='cycle'
  choice.onchange()
  assert.equal(map.mode,'cycle')
  assert.equal(map.routeTicket,4)
  assert.equal(game.route,null)
  assert.equal(game.routePlan,null)
  assert.deepEqual(game.marker,[150,80])
})

test('switching floors discards a late path and announces a floor-specific failure while retaining the pin',async t=>{
  const {map,app,nodes,game}=field(t,true),answers=[]
  app.world={ask:(op,args)=>new Promise(resolve=>answers.push({op,args,resolve}))}
  game.space.publicFloor=()=>({kind:'arcade'})
  map.pin([6,8])
  const first=map.navigate()
  nodes.fieldfloor.value='1'
  nodes.fieldfloor.onchange()
  assert.doesNotMatch(nodes.routestatus.innerHTML,/Calculating/)
  const second=map.navigate()
  assert.deepEqual(answers.map(r=>r.args.floors),[{startLevel:-1,endLevel:0},{startLevel:-1,endLevel:1}])
  answers[1].resolve(null)
  await second
  answers[0].resolve({p:[[0,0],[6,8]],metres:10,seconds:10})
  await first
  assert.equal(game.route,null)
  assert.deepEqual(game.marker,[6,8])
  assert.match(nodes.routestatus.innerHTML,/floors.*Waypoint kept.*4 m/)
  assert.match(nodes.mapUpdates.textContent,/floors.*Waypoint kept.*4 m/)
})

test('floor controls read the actual start level and cancel an earlier route when edited',t=>{
  const {map,game}=field(t)
  const mode=document.getElementById('fieldmode'),floor=document.getElementById('fieldfloor')
  assert.equal(map.floorSelection(),undefined)
  game.space.publicFloor=()=>({kind:'arcade'})
  assert.deepEqual(map.floorSelection(),{startLevel:-1,endLevel:0})
  game.marker=[9,3]
  map.setRoute({p:[[0,0],game.marker],metres:12,seconds:12})
  floor.value='1'
  floor.onchange()
  assert.deepEqual(map.floorSelection(),{startLevel:-1,endLevel:1})
  assert.equal(map.routeTicket,1)
  assert.equal(game.route,null)
  assert.deepEqual(game.marker,[9,3])
  mode.value='cycle'
  mode.onchange()
  assert.ok(floor.hidden)
  assert.equal(map.floorSelection(),undefined)
  mode.value='wheelchair'
  mode.onchange()
  assert.ok(!floor.hidden)
  assert.deepEqual(map.floorSelection(),{startLevel:-1,endLevel:1})
})

test('local map pans and zooms once per frame and pins the latest view before repaint',t=>{
  const {app,map,game,canvas,frames,step,draws,changes}=field(t)
  const at=(x,y)=>({offsetX:x,offsetY:y,pointerId:1})
  const wheel=()=>canvas.onwheel({deltaY:-64,preventDefault(){}})
  const k=map.k
  canvas.onpointerdown(at(120,80))
  for(let i=1;i<=8;i++)canvas.onpointermove(at(120+i*3,80+i))
  canvas.onpointerup(at(144,88))
  assert.deepEqual(map.center,[-24/k,-8/k])
  assert.equal(frames.size,1);assert.equal(draws(),1)
  step();assert.equal(draws(),2)
  wheel();wheel()
  assert.equal(frames.size,1)
  const scale=580/294*(1.28*Math.exp(.0832)*Math.exp(.0832))
  canvas.onpointerdown(at(490,300));canvas.onpointerup(at(490,300))
  assert.deepEqual(game.marker,[-24/k+11/scale,-8/k+10/scale])
  step();assert.equal(draws(),3)
  assert.deepEqual(changes,[['width',1916],['height',1160]])
  canvas.clientHeight=500;map.draw()
  assert.deepEqual(changes.slice(2),[['height',1000]])
  wheel();app.panelId='journal';step()
  assert.equal(draws(),4)
})

test('map keeps strokes crossing the viewport and refreshes labels with each extent',t=>{
  const {map,strokes,labels}=field(t)
  map.zoom=1.45
  const stop=(name,x)=>({kind:'point',tags:{shop:'books',name},p:[[x,0]]})
  map.extent=[
    {kind:'line',tags:{highway:'primary'},p:[[-1000,0],[1000,0]]},
    {kind:'line',tags:{highway:'secondary',width:20},p:[[-80,105],[80,105]]},
    stop('Mill',5),stop('Outside',1000)
  ]
  map.draw()
  assert.equal(strokes.filter(s=>s==='#787764').length,2)
  assert.deepEqual(labels,['Mill'])
  map.extent=[stop('Station',0)];map.draw()
  assert.deepEqual(labels,['Mill','Station'])
})

test('a map detail error keeps the marker and the next movement retries cleanly',async t=>{
  const {map,game,nodes,app,step}=field(t,true)
  let count=0
  app.world={ask:async op=>{
    assert.equal(op,'field')
    if(++count===1)throw Error('Tiles <unavailable>')
    return []
  }}
  map.pin([8,0])
  map.rect=null;map.draw()
  await Promise.resolve();await Promise.resolve()
  assert.match(nodes.mapUpdates.textContent,/Move or zoom to retry/)
  assert.match(nodes.routestatus.innerHTML,/Tiles &lt;unavailable&gt;/)
  map.controls.act('west');step();await Promise.resolve()
  assert.equal(count,2)
  assert.doesNotMatch(nodes.routestatus.innerHTML,/unavailable/)
  assert.deepEqual(game.marker,[8,0])
  map.dispose()
})

test('pending local data follows the latest pan and cannot overwrite a replaced map',async t=>{
  const {app,map,draws}=field(t),requests=[]
  app.world={ask:(op,{box})=>new Promise(resolve=>requests.push({op,box,resolve}))}
  map.rect=null;map.draw()
  map.center=[1200,1900];map.draw()
  assert.equal(requests.length,1)
  requests[0].resolve([]);await Promise.resolve()
  assert.equal(requests.length,2)
  const next=requests[1],b=next.box
  assert.equal(next.op,'field')
  assert.deepEqual([(b[0]+b[2])/2,(b[1]+b[3])/2],map.center)
  const previous=draws()
  app.map={};next.resolve([]);await Promise.resolve()
  assert.equal(draws(),previous)
})

test('leaving a world drops its field map even with a pan and a worker reply in flight',async t=>{
  const {app,map,game,frames,canvas,draws}=field(t)
  let reply
  app.world={ask:()=>new Promise(resolve=>{reply=resolve})}
  map.rect=null;map.draw()
  canvas.onwheel({deltaY:-32,preventDefault(){}})
  assert.equal(frames.size,1)
  assert.equal(map.g,game)
  map.dispose()
  assert.equal(app.map,null)
  assert.equal(map.g,null)
  assert.equal(frames.size,0)
  for(const name of ['onkeydown','onpointerdown','onpointermove','onpointerup','onpointercancel','onwheel'])assert.equal(canvas[name],null)
  const next=app.map=new FieldMap(app)
  next.rect=[-5000,-5000,5000,5000];next.extent=[]
  next.bind()
  const drawCount=draws()
  map.dispose()
  reply([])
  await Promise.resolve()
  assert.equal(draws(),drawCount)
  assert.equal(map.extent,null)
  assert.equal(app.map,next)
  assert.equal(typeof canvas.onwheel,'function')
})

test('the Claymoor chart leaves water between the piers and keeps the cut by the light open',t=>{
  const {map,game,strokes,canvas}=field(t)
  const w=new World('Halcyon'),box=map.rect=[333200,32750,334500,33700]
  map.extent=mapRecords(streetFeatures(w,box),box)
  game.p=map.center=[333838,33291]
  const sheet=map.layers(map.extent)
  assert.equal(sheet.marinas.length,1)
  for(const p of [game.p,[333814,33310],[333782,33328],[333742,33318]]){
    assert.ok(inShape(p,sheet.marinas[0]))
    assert.ok(water(sheet.land.filter(f=>inShape(p,f)).at(-1).tags))
  }
  for(const across of [437,590,698]){
    map.zoom=canvas.clientWidth*294/(canvas.clientHeight*across)
    strokes.length=0
    map.draw()
    assert.ok(strokes.includes('#8fcce17a'),'outline only')
    assert.ok(strokes.includes('#efc382'),'pier')
  }
  const [outer,inner]=sheet.harbour.filter(f=>f.kind==='line')
  const light=sheet.harbour.find(f=>f.kind==='point')
  assert.ok(dist(outer.p.at(-1),light.p[0])<.01)
  assert.ok(dist(inner.p.at(-1),light.p[0])>90)
  game.p=map.center=[333857,33181]
  strokes.length=0
  map.draw()
  assert.equal(strokes.filter(c=>c==='#cec5b0').length,2)
})

test('Route uses a deliberate choice and respects a later pin, removed choice or objective',async t=>{
  const {map,game,nodes,app}=field(t,true),calls=[]
  app.world={ask:async(op,{a,b})=>{calls.push(b);return {p:[a,b],metres:60,seconds:40}}}
  game.partner={name:'Jo',p:[0,25],health:80}
  game.fieldNotes=[{kind:'place',text:'Home',p:[60,0]}]
  const choices=nodes.mapPlace
  map.draw()
  assert.match(choices.innerHTML,/^<option value="">Choose a place/)
  await map.navigate()
  assert.equal(calls.length,0)
  const home=map.controls.places.find(v=>v.name==='Home')
  choices.value=home.key
  choices.onchange()
  map.draw()
  assert(!game.marker)
  await map.navigate()
  assert.deepEqual(map.center,[60,0])
  assert.match(nodes.routestatus.innerHTML,/Walk.*Home/)
  choices.value=map.controls.places.find(v=>v.name==='Jo').key
  await map.navigate()
  choices.value=home.key
  map.pin([0,5])
  await map.navigate()
  map.clearPin()
  choices.value=home.key
  game.fieldNotes=[]
  map.draw()
  await map.navigate()
  game.objective=()=>({p:[9,-4]})
  await map.navigate()
  assert.deepEqual(calls,[[60,0],[0,25],[0,5],[9,-4]])
})

test('a quest destination a few steps away uses the local directions without pinning an empty route',async t=>{
  const {game,map,nodes,app}=field(t,true)
  const p=[0,3],hint='Police station · 3 m south · Face the door'
  game.objective=()=>({kind:'weapon',title:'Find a gun',p,hint})
  app.world={ask:async()=>null}
  map.draw()
  await map.navigate()
  assert.match(nodes.routestatus.innerHTML,/Police station.*3 m south.*Face the door/)
  assert.ok(!game.marker)
  map.pin([4,0],'Camp')
  await map.navigate()
  assert.match(nodes.routestatus.innerHTML,/No route.*Camp/)
  assert.deepEqual(game.marker,[4,0])
})

test('dense walking maps protect route, compass and scale and retain selectable vehicles',t=>{
  const {map,game,ink,nodes}=field(t,true)
  const k=map.k,car=(nick,x,y)=>({nick,p:[(x-map.w/2)/k,(y-map.h/2)/k],parked:true})
  game.vehicles={a:car('Scale car',45,map.h-20),b:car('North car',26,26),
    c:car('On route',600,300),d:car('Far car',670,180)}
  const paint=()=>{ink.length=0;map.draw();return ink.map(q=>q.text)}
  const base=paint()
  assert(base.includes('On route')&&base.includes('Far car'))
  const clearScale=()=>ink.every(q=>q.text==='50 m'||q.x>18+50*k+30||q.y+5<map.h-42)
  const clearCompass=()=>ink.every(q=>q.text==='N ↑'||q.x>70||q.y-15>=33)
  assert(clearScale()&&clearCompass())
  map.pin([110,0],'Library')
  map.setRoute({p:[game.p,game.marker],metres:110,seconds:60})
  const walking=paint()
  assert(!walking.includes('Far car'))
  assert(walking.some(name=>/Library/.test(name)))
  assert.match(nodes.mapPlace.innerHTML,/Far car/)
  map.mode='drive'
  assert(paint().includes('Far car'))
  const roadLabel=ink.find(q=>q.text==='On route')
  assert(!roadLabel||Math.abs(roadLabel.y-5-map.h/2)>=15)
  assert(clearScale()&&clearCompass())
})

test('one installation spans map fragments with pinnable stations and a walkable bunker approach',t=>{
  const {map,game,nodes,ink}=field(t,true)
  const area={kind:'area',id:'camp',p:[[-640,-640],[640,-640],[640,640],[-640,640]],
    box:[-640,-640,640,640],tags:{landuse:'military'}}
  const west=mapRecords([area],[-220,-198,0,198]),east=mapRecords([area],[0,-198,220,198])
  assert.deepEqual(west[0].militaryRing,area.p)
  assert.notDeepEqual(west[0].p,area.p)
  const service={type:'garage',station:'mx/fuel/A',name:'MX field service · A',centre:[-114,17],reserve:200}
  game.space.sectors.set('-1:0',{fixtures:[service],containers:[]})
  map.extent=west.concat(east)
  map.zoom=.45
  map.draw()
  assert.equal(ink.filter(q=>q.text==='00').length,1)
  assert.match(nodes.mapPlace.innerHTML,/00 · COMMAND/)
  assert.match(nodes.mapPlace.innerHTML,/01 · AIRLIFT/)
  assert.match(nodes.mapPlace.innerHTML,/03 · BARRACKS/)
  assert.match(nodes.mapPlace.innerHTML,/04 · MOTOR POOL/)
  assert.match(nodes.mapPlace.innerHTML,/MX field service · A · 2\.00 tanks/)
  assert.deepEqual(map.controls.places.find(q=>q.name.includes('MX field service')).p,service.centre)
  const ward=map.controls.places.find(q=>q.name==='02 · FIELD HOSPITAL')
  assert.deepEqual(ward.p,[128,0])
  game.space.get=p=>p[0]===0&&p[1]===0?{garrison:{id:'camp'}}:undefined
  const local=new FieldMap({game})
  assert.ok(580/local.scale(958,580)>470)
  game.garages={[service.station]:{fuel:0}}
  map.zoom=1.3;map.draw()
  assert.match(nodes.mapPlace.innerHTML,/Bunker/)
  assert.match(nodes.mapPlace.innerHTML,/MX field service · A · Pump dry/)
  nodes.mapPlace.value=ward.key
  nodes.mapControls.onclick({target:{closest:()=>({dataset:{map:'place'}})}})
  assert.deepEqual(game.marker,ward.p)
})

function selectList(nodes,value){
  nodes.mapGroup.value=value
  nodes.mapGroup.onchange()
}
function choosePlace(nodes,map,name){
  const place=map.controls.places.find(p=>p.name===name)
  assert.ok(place,name)
  nodes.mapPlace.value=place.key
  nodes.mapPlace.onchange()
  return place
}

test('regional Command preview keeps the old trip and survives inspection before a deliberate pin',async t=>{
  const {map,app,nodes,game}=field(t,true)
  const site={name:'Glenfield <post>',p:[-21760,-11520],id:'post'}
  const requests=[]
  app.world={async ask(op,q){
    if(op==='field')return []
    requests.push([op,q.p])
    return [site]
  }}
  map.pin([32,0],'Bakery')
  map.setRoute({p:[game.p,game.marker],metres:32,seconds:23})
  const {marker,route,routePlan}=game
  assert.equal(nodes.mapCommand.hidden,true)
  selectList(nodes,'military')
  assert.equal(nodes.mapCommand.hidden,false)
  await map.controls.act('commands')
  assert.deepEqual(requests,[['commands',[0,0]]])
  assert.deepEqual(map.center,site.p)
  assert.notEqual(map.center,site.p)
  assert.equal(map.preview.name,'00 · COMMAND · Glenfield <post>')
  assert.equal(map.preview.key,nodes.mapPlace.value)
  assert.doesNotMatch(nodes.mapSelection.innerHTML,/<post>/)
  assert.equal(nodes.mapCommand['aria-busy'],'false')
  assert.equal(game.marker,marker)
  assert.equal(game.route,route)
  assert.equal(game.routePlan,routePlan)
  map.leave({})
  app.data=map.returning()
  map.dispose()
  const back=app.map=new FieldMap(app)
  back.bind()
  assert.equal(back.preview.key,nodes.mapPlace.value)
  assert.equal(game.marker,marker)
  back.controls.act('place')
  assert.deepEqual(game.marker,site.p)
  assert.equal(game.route,null)
  assert.equal(requests.length,1)
})

test('late searches respect pans, pin changes, category switches and closing the map',async t=>{
  const {map,app,nodes,game}=field(t,true)
  const jobs=[]
  app.world={ask:op=>op==='field'?Promise.resolve([]):new Promise(done=>jobs.push(done))}
  for(const action of ['east','pin','category','close']){
    selectList(nodes,'military')
    const pending=map.controls.act('commands')
    await map.controls.act('commands')
    assert.equal(jobs.length,1)
    assert.equal(nodes.mapCommand['aria-busy'],'true')
    if(action==='category')selectList(nodes,'camp')
    else if(action==='close')app.panelId='journal'
    else if(action==='pin')map.pin([65,21],'New target')
    else map.controls.act(action)
    const before=map.center.slice(),marker=game.marker
    jobs.shift()([{id:'mil',name:'Old result',p:[256,128]}])
    await pending
    assert.deepEqual(map.center,before)
    assert.equal(game.marker,marker)
    assert(!map.preview&&!map.searching)
    assert(!map.controls.commands)
  }
})

test('empty or failed Command scans allow retry without moving the marker',async t=>{
  const {map,app,nodes,game}=field(t,true)
  map.pin([5,90],'Return here')
  const marker=game.marker
  selectList(nodes,'military')
  const replies=[[],null,[{name:'Station',id:'c',p:[128,0]}]]
  app.world={async ask(){const a=replies.shift();if(!a)throw Error('offline');return a}}
  await map.controls.act('commands')
  assert.match(nodes.mapSelection.innerHTML,/No Command post within 80 km/)
  await map.controls.act('commands')
  assert.match(nodes.mapUpdates.textContent,/Try again/)
  await map.controls.act('commands')
  assert.deepEqual(map.preview.p,[128,0])
  assert.equal(game.marker,marker)
})

test('previewing a filtered place keeps the itinerary, and map returns restore the right stop and keyboard step',t=>{
  const {app,game,map,nodes,canvas}=field(t,true)
  t.mock.timers.enable({apis:['setTimeout']})
  const html=map.html()
  assert.match(html,/id="mapGroup" aria-label="Place list"/)
  assert.match(html,/id="mapPlace" aria-label="Choose a place" aria-describedby="mapSelection"/)
  assert.match(html,/data-map="preview" aria-label="View selected place"/)
  let focused=0
  canvas.focus=()=>focused++
  game.camYaw=-Math.PI/2
  game.homePin={where:'Yard <west>',p:[-340,0]}
  game.objective=()=>({title:'Meet <A>',p:[90,0]})
  map.pin([230,0],'Library')
  map.mode='wheelchair'
  map.setRoute({p:[[0,0],game.marker],metres:230,seconds:170})
  const {marker,route,routePlan}=game
  selectList(nodes,'military')
  t.mock.timers.tick(200)
  assert.match(nodes.mapSelection.innerHTML,/World atlas.*Nearby.*Military areas.*80 km/)
  assert.match(nodes.mapUpdates.textContent,/No confirmed posts nearby/)
  assert.ok(nodes.mapPinPlace.disabled&&nodes.mapPreview.disabled)
  selectList(nodes,'camp')
  assert.equal(nodes.mapPlace.value,'')
  assert.ok(nodes.mapPinPlace.disabled)
  const home=choosePlace(nodes,map,'Home · Yard <west>')
  assert.ok(!nodes.mapPreview.disabled)
  nodes.mapStep.value='100'
  map.zoom=2
  map.controls.act('preview')
  assert.equal(focused,1)
  assert.deepEqual(map.center,home.p)
  assert.notEqual(map.center,home.p)
  assert.equal(map.preview.key,home.key)
  assert.match(nodes.mapPosition.innerHTML,/Facing west/)
  assert.match(nodes.mapLegend.innerHTML,/Objective · Meet &lt;A&gt; · 90 m east.*Waypoint.*Route/)
  assert.match(nodes.mapSelection.innerHTML,/Viewing.*Yard &lt;west&gt;.*340 m west/)
  t.mock.timers.tick(300)
  assert.match(nodes.mapUpdates.textContent,/Viewing.*Inspect.*Waypoint unchanged/)
  assert.equal(game.marker,marker)
  assert.equal(game.route,route)
  assert.equal(game.routePlan,routePlan)
  const focus={key:'Inspect',scroll:[[0,145]]}
  map.leave(focus)
  app.panelId='inspect'
  app.data=map.returning()
  assert.equal(app.data.mapView.focus,focus)
  map.dispose()
  assert.equal(nodes.mapGroup.onchange,null)
  nodes.mapStep.value='25'
  nodes.mapPlace.value=''
  app.panelId='map'
  const back=app.map=new FieldMap(app)
  back.bind()
  assert.equal(nodes.mapStep.value,'100')
  assert.equal(nodes.mapGroup.value,'camp')
  assert.equal(nodes.mapPlace.value,home.key)
  assert.equal(back.preview.key,home.key)
  assert.equal(back.zoom,2)
  assert.equal(back.mode,'wheelchair')
  assert.deepEqual(back.center,home.p)
  assert.equal(game.route,route)
  back.controls.act('home')
  assert.equal(back.preview,null)
  assert.equal(back.controls.selectedPlace(),undefined)
  assert.deepEqual(back.center,game.p)
  back.leave(focus)
  game.marker=[7,29];game.route=null
  assert.deepEqual(back.returning(),{fieldMark:true})
  assert.deepEqual(back.returning({shop:{p:[7,29]}}),{shop:{p:[7,29]}})
})

test('keyboard and touch can leave a preview, keep an existing route, and clear only the waypoint',t=>{
  const {map,game,nodes,canvas,step}=field(t,true)
  t.mock.timers.enable({apis:['setTimeout']})
  const key=code=>canvas.onkeydown({code,preventDefault(){},stopPropagation(){}})
  const point=x=>({offsetX:x,offsetY:120,pointerId:4})
  game.objective=()=>({title:'Relay',p:[0,-30]})
  game.fieldNotes=[{kind:'Camp',text:'Post "<gate>"',p:[60,30]}]
  selectList(nodes,'journal')
  assert.doesNotMatch(nodes.mapPlace.innerHTML,/<gate>/)
  const place=choosePlace(nodes,map,'Camp · Post "<gate>"')
  map.controls.act('preview')
  key('ArrowUp')
  assert.equal(map.preview,null)
  assert.equal(map.controls.selectedPlace(),undefined)
  step()
  choosePlace(nodes,map,place.name)
  map.controls.act('preview')
  canvas.onpointerdown(point(100))
  canvas.onpointermove(point(120))
  canvas.onpointerup(point(120))
  step()
  assert.equal(map.preview,null)
  assert.equal(map.controls.selectedPlace(),undefined)
  assert.equal(game.marker,undefined)
  choosePlace(nodes,map,place.name)
  map.controls.act('preview')
  key('Enter')
  assert.equal(map.pinName,place.name)
  assert.deepEqual(game.marker,place.p)
  map.setRoute({p:[game.p,game.marker],metres:67,seconds:50})
  const {route,marker}=game
  map.controls.act('place')
  map.controls.act('preview')
  key('Enter')
  assert.equal(game.marker,marker)
  assert.equal(game.route,route)
  assert.match(nodes.mapUpdates.textContent,/Already pinned/)
  key('Delete')
  assert.equal(game.marker,null)
  assert.equal(game.route,null)
  assert.match(nodes.mapUpdates.textContent,/Waypoint cleared.*Objective · Relay · 30 m north/)
  assert.match(nodes.mapLegend.innerHTML,/Relay/)
  assert.doesNotMatch(nodes.mapLegend.innerHTML,/Waypoint/)
})

test('Return trips remember U1 after a preview, a manual pin and a failed drive',async t=>{
  const {app,game,map,nodes}=field(t,true),requests=[]
  const deck='upper street'
  const car={id:'mine',model:0,p:game.p,y:6,u:[1,0],v:0}
  game.vehicles.mine=car
  game.driving=car.id
  game.space.height=()=>0
  game.space.publicFloor=(p,y)=>y===6?{id:deck,kind:'viaduct',y,upperRoad:true}:undefined
  game.street='Juniper'
  map.mode='drive'
  app.world={ask:async(op,q)=>{
    assert.equal(op,'route')
    requests.push(q)
    if(requests.length===2)return null
    return {p:[q.a.slice(),q.b.slice()],metres:80,seconds:9,upperRoads:q.upperRoads}
  }}
  map.pin([80,0],'Café')
  await map.navigate()
  assert.deepEqual(requests[0].upperRoads,{from:deck})
  game.p=car.p=[80,0]
  car.y=game.y=0
  game.street='Basin'
  map.clearPin()
  selectList(nodes,'trips')
  const start=choosePlace(nodes,map,'Start · Juniper')
  assert.match(start.location,/U1 upper road/)
  game.driving=null
  map.mode='walk'
  await map.controls.act('place')
  assert.ok(!game.marker)
  assert.match(map.routeMessage,/car.*U1/)
  await map.navigate()
  assert.equal(requests.length,1)
  assert.ok(!game.marker)
  game.driving=car.id
  map.mode='drive'
  await map.controls.act('preview')
  await map.controls.act('pin')
  assert.deepEqual(game.resumeRoute.upperRoads,{to:deck})
  await map.navigate()
  assert.deepEqual(requests[1].upperRoads,{to:deck})
  assert.equal(game.route,null)
  assert.deepEqual(game.resumeRoute.upperRoads,{to:deck})
  assert.match(map.routeMessage,/U1/)
  await map.navigate()
  assert.deepEqual(game.routePlan.upperRoads,{to:deck})
  assert.deepEqual(requests[2].upperRoads,{to:deck})
  map.pin([0,0],'Street')
  assert.equal(game.resumeRoute,null)
  assert.equal(map.controls.selectedPlace()?.trip?.upperRoad,undefined)
  await map.navigate()
  assert.equal(requests[3].upperRoads,undefined)
  choosePlace(nodes,map,'Start · Juniper')
  await map.controls.act('resume')
  assert.deepEqual(requests[4].upperRoads,{to:deck})
  game.driving=null
  nodes.fieldmode.value='walk'
  nodes.fieldmode.onchange()
  await map.navigate()
  assert.match(map.routeMessage,/car.*U1/)
  assert.equal(requests.length,5)
  assert.deepEqual(game.routePlan.upperRoads,{to:deck})
  map.pin([0,0],'Street')
  await map.navigate()
  assert.equal(requests[5].mode,'walk')
  assert.equal(requests[5].upperRoads,undefined)
})

test('resuming a detour replans from the current position using the saved profile, including return to start',async t=>{
  const {app,game,map,nodes}=field(t,true),requests=[]
  app.world={ask:async(op,q)=>{
    assert.equal(op,'route')
    requests.push(q)
    return {p:[q.a.slice(),q.b.slice()],metres:dist(q.a,q.b),seconds:50}
  }}
  game.street='Station Road'
  map.pin([90,0],'Library')
  nodes.fieldmode.value='wheelchair'
  nodes.fieldmode.onchange()
  await map.navigate(true)
  const first=game.route
  game.p=[20,0]
  map.pin([30,40],'Storage')
  nodes.fieldmode.value='walk'
  nodes.fieldmode.onchange()
  await map.navigate()
  game.p=[30,40]
  game.street='Park'
  map.clearPin()
  selectList(nodes,'trips')
  const place=choosePlace(nodes,map,'Library')
  assert.equal(nodes.mapResume.hidden,false)
  assert.equal(nodes.mapResume.textContent,'Resume · Step-free')
  let focus=0
  document.activeElement=nodes.mapResume
  nodes.mapPlace.focus=()=>{focus++;document.activeElement=nodes.mapPlace}
  await map.controls.act('resume')
  assert.equal(focus,1)
  assert.equal(nodes.fieldmode.value,'wheelchair')
  assert.deepEqual(requests.at(-1),{a:[30,40],b:[90,0],mode:'wheelchair',regional:true})
  assert.deepEqual(game.marker,[90,0])
  assert.notEqual(game.route,first)
  assert.equal(game.routePlan.regional,true)
  assert.match(nodes.mapUpdates.textContent,/Step-free.*Library/)
  await map.resumeTrip(place.trip)
  assert.equal(requests.length,3)
  game.p=[71,-5]
  map.draw()
  choosePlace(nodes,map,'Start · Park')
  await map.controls.act('resume')
  assert.deepEqual(requests.at(-1),{a:[71,-5],b:[30,40],mode:'wheelchair',regional:true})
  assert.deepEqual(game.marker,[30,40])
  app.world.ask=async()=>null
  choosePlace(nodes,map,'Library')
  await map.controls.act('resume')
  assert.equal(game.route,null)
  map.clearPin()
  const retry=choosePlace(nodes,map,'Library')
  assert.equal(retry.trip.mode,'wheelchair')
  assert.equal(retry.trip.regional,true)
})

test('a resumed route keeps the arrival floor on failure and rejects an obsolete reply after leaving',async t=>{
  const {app,game,map,nodes}=field(t,true),requests=[]
  app.world={ask:(op,q)=>new Promise(resolve=>requests.push({q,resolve}))}
  game.marker=[20,0]
  game.resumeRoute={marker:game.marker,mode:'wheelchair',floors:{startLevel:0,endLevel:1},origin:[0,0],cursor:0,regional:false}
  map.pinName='Deck'
  map.clearPin()
  game.p=[40,-10]
  game.space.publicFloor=()=>({kind:'arcade'})
  selectList(nodes,'trips')
  choosePlace(nodes,map,'Deck')
  const resumed=map.controls.act('resume')
  assert.equal(nodes.fieldfloor.value,'1')
  assert.deepEqual(requests[0].q.floors,{startLevel:-1,endLevel:1})
  requests[0].resolve(null)
  await resumed
  assert.equal(game.route,null)
  assert.equal(game.resumeRoute.floors.endLevel,1)
  assert.match(nodes.mapUpdates.textContent,/No public route.*Waypoint kept/)
  const pending=map.navigate()
  map.leave(null)
  app.panelId='atlas'
  app.data=map.returning()
  assert.equal(app.data.mapView.message,'')
  map.dispose()
  app.panelId='map'
  const back=app.map=new FieldMap(app)
  back.bind()
  requests[1].resolve({p:[[30,30],[20,0]],metres:30,seconds:20})
  await pending
  assert.equal(game.route,null)
  assert.equal(back.floorTarget,1)
  assert.equal(back.mode,'wheelchair')
  assert.deepEqual(game.marker,[20,0])
  assert.doesNotMatch(nodes.routestatus.innerHTML,/Calculating/)
})

test('a reloading atlas cannot travel on a stale view or replace the latest A to B to A handoff',t=>{
  const origin='https://game.example.invalid',other='https://other.example.invalid'
  const {receive}=atlasHost(t,{location:{protocol:'https:',origin}})
  const sent=[]
  let current,closed=0
  const game={seed:'0',snapshot:()=>({seed:'0',p:[12,-165]})}
  const host=new Atlas({game,close:()=>closed++})
  const source={atlasView:()=>current,postMessage:(packet,target)=>sent.push({packet,target})}
  host.frame={contentWindow:source,contentDocument:{}}
  const view=(seed,revision)=>({source:'elsewhere-atlas',generator:GENERATOR_ID,seed,revision,
    planKey:JSON.stringify([GENERATOR_ID,seed,'world',1]),x:12,y:-165,z:16})
  const deliver=(data,from=origin)=>receive({source,origin:from,data:structuredClone(data)})
  current=view('0',1)
  deliver(current)
  assert.deepEqual(host.destination(),current)
  assert.equal(sent.length,1)
  assert.equal(sent[0].target,origin)
  assert.equal(sent[0].packet.action,'progress')
  current=undefined
  assert.equal(host.destination(),null)
  host.send('focus',{x:1,y:2})
  assert.equal(sent.length,1)
  const old=current=view('00',2)
  deliver(current)
  current=view('0',3)
  deliver(current)
  deliver(old)
  assert.equal(host.view.revision,3)
  assert.deepEqual(host.destination(),current)
  deliver(current)
  assert.deepEqual(sent.map(({packet})=>packet.revision),[1,3])
  current=view('0',4)
  deliver(current,other)
  deliver({source:'elsewhere-close'},other)
  assert.equal(closed,0)
  assert.equal(host.view.revision,3)
  assert.equal(sent.length,2)
  deliver(current)
  assert.equal(host.destination().revision,4)
  host.frame.contentDocument=null
  host.send('focus',{x:1,y:2})
  deliver({source:'elsewhere-close'})
  assert.equal(host.destination(),null)
  assert.equal(closed,0)
  assert.equal(sent.length,3)
})

test('the embedded viewer uses the hosted parent origin and keeps local file support',()=>{
  const code=readFileSync(new URL('../Elsewhere/app/embedded.js',import.meta.url),'utf8')
  const seed='pair-'+String.fromCharCode(0xd800)+'-A'
  for(const protocol of ['https:','file:']){
    const origin=protocol==='file:'?'null':'https://game.example.invalid'
    const sent=[]
    const parent={postMessage:(data,target)=>sent.push({data,target})}
    const frame={ownerDocument:{location:{protocol,origin}},dataset:{survivor:seed},closest:()=>null}
    const handlers={}
    const scene={frame,window:{parent},state:{seed,x:0,y:1,z:14},GENERATOR_ID,journey:null,
      usableRoute,travelMode:'walk',lookupWorld:{lakeStage:'current'},worldProgress:null,
      screen:p=>p,map:{},vp:{insertBefore(){}},document:{createElement:()=>({style:{}})},
      $:id=>id==='seed'?{value:seed,addEventListener(){}}:{},addEventListener:(name,fn)=>{handlers[name]=fn}}
    const bridge=runInNewContext(code+'\nconnectAtlas(frame)',scene)
    bridge.worldChanged()
    bridge.sync()
    const [{data,target}]=sent
    assert.equal(target,protocol==='file:'?'*':origin)
    assert.equal(data.seed,seed)
    const packet={...data,source:'elsewhere-game',action:'progress',progress:{seed,p:[1,2]}}
    const deliver=(data,source=parent,from=origin)=>handlers.message({data,source,origin:from})
    deliver(packet,{})
    deliver({...packet,revision:0})
    deliver({...packet,planKey:null})
    deliver({...packet,progress:{...packet.progress,seed:null}})
    if(protocol==='https:')deliver(packet,parent,'https://other.example.invalid')
    assert.throws(()=>bridge.progress(),/Waiting for the survivor/)
    deliver(packet)
    assert.deepEqual(bridge.progress(),packet.progress)
  }
})
