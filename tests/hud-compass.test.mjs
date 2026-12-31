import test from 'node:test'
import assert from 'node:assert/strict'
import {compass,drawHud} from '../src/hud.js'
import {world} from './fixture.mjs'
import {bindings} from '../src/key-bindings.js'

function ribbon(){
  const draws=[],listeners={}
  const ctx={
    clearRect(){draws.push({ticks:0})},
    fillRect(x,y,w){
      const frame=draws.at(-1)
      frame.ticks++
      if(y===76)frame.arc=[x,w,this.fillStyle]
      if(y===74)frame.progress=w
    },
    translate(dx){draws.at(-1).mark=[dx,this.fillStyle]},
    fillText(){},beginPath(){},lineTo(){},moveTo(){},fill(){},save(){},restore(){},rotate(){}
  }
  const canvas={ownerDocument:{fonts:{status:'loaded'}},getContext:()=>ctx,
    addEventListener(key,f){listeners[key]=f}}
  const g={p:[0,0],camYaw:0,objective:()=>({})}
  return {g,draws,canvas,listeners,paint:()=>compass(g,canvas)}
}

test('a steady compass skips the entire paint until its heading, pin, colour or route changes',()=>{
  const {g,draws,paint}=ribbon()
  for(let i=0;i<200;i++)paint()
  assert.equal(draws.length,1)
  assert.ok(draws[0].ticks>20)
  g.marker=[0,-30];paint()
  assert.deepEqual(draws[1].mark,[480,'#b3eeee'])
  g.p=[0,-10];paint()
  assert.equal(draws.length,2)
  g.marker=null;g.objective=()=>({p:[0,-30]});paint()
  assert.deepEqual(draws[2].mark,[480,'#ffb575'])
  g.directions={next:[10,-10]};paint()
  assert.equal(draws[3].mark[0],942)
  g.directions.next=[10,-8];paint()
  assert.equal(draws.length,4)
  g.camYaw+=.0001;paint()
  assert.equal(draws.length,5)
  g.directions=null;g.objective=()=>({});paint()
  assert.equal(draws.length,6)
  assert.equal(draws[5].mark,undefined)
})

test('a Breakout opening gives a direction without suggesting a different target distance or hiding pins',()=>{
  const {canvas,g,paint,draws}=ribbon()
  let label
  canvas.setAttribute=(key,value)=>label=value
  g.objective=()=>({escapeLane:[38,0]})
  paint();paint()
  assert.equal(draws.length,1)
  assert.equal(draws[0].mark[0],942)
  assert.equal(label,'Facing north · Opening · east')
  g.marker=[0,-12];paint()
  assert.equal(label,'Facing north · Waypoint · 12 m north')
  g.directions={next:[-13,0]};paint()
  assert.equal(label,'Facing north · Route guide · 13 m west')
  g.marker=g.directions=null
  g.objective=()=>({})
  paint()
  assert.equal(label,'Facing north')
  assert(!draws.at(-1).mark)
})

test('the quiet compass name follows bearings, unchanged ink, route previews and radio calls',()=>{
  const {canvas,g,paint,draws}=ribbon(),updates=[]
  canvas.setAttribute=(key,text)=>{assert.equal(key,'aria-label');updates.push(text)}
  for(let i=0;i<25;i++)paint()
  assert.deepEqual(updates,['Facing north'])
  g.marker=[0,-40]
  paint()
  g.p=[0,-10];paint()
  assert.equal(draws.length,2)
  assert.deepEqual(updates.slice(1),['Facing north · Waypoint · 40 m north','Facing north · Waypoint · 30 m north'])
  g.camYaw=Math.PI/2
  g.directions={next:[-15,-10],preview:true,remaining:145}
  paint()
  assert.equal(updates.at(-1),'Facing east · Route west · 145 m remaining')
  g.directions={next:[0,2]};paint()
  assert.equal(updates.at(-1),'Facing east · Route guide · 12 m south')
  g.directions=null
  g.objective=()=>({dial:{delta:10,angle:26,held:true,progress:.5},hint:'Hold E · 3 s left'})
  for(let i=0;i<24;i++)paint()
  assert.equal(updates.length,6)
  assert.equal(updates.at(-1),'Facing east · Waypoint · 30 m north · Hold E · 3 s left')
  g.marker=null;g.objective=()=>({p:[0,-10]});paint()
  assert.equal(updates.at(-1),'Facing east · Objective · Here')
})

test('a radio arc shares the ribbon with a manual pin and only repaints on a visible change',()=>{
  const {g,canvas,paint,draws}=ribbon()
  const dial={delta:0,angle:26,progress:0,held:true}
  g.objective=()=>({dial});g.marker=[10,0]
  paint();paint()
  assert.equal(draws.length,1)
  assert.deepEqual(draws[0].mark,[942,'#b3eeee'])
  assert.deepEqual(draws[0].arc,[294,372,'#73dcc1'])
  dial.progress=.5;paint()
  dial.progress=.5001;paint()
  assert.equal(draws.length,2)
  assert.equal(draws.at(-1).progress,186)
  canvas.width=224
  dial.held=false;dial.delta=150;paint()
  assert.deepEqual(draws.at(-1).arc,[206,14,'#ffb575'])
  assert.equal(draws.at(-1).progress,7)
  dial.delta=-150;paint()
  assert.deepEqual(draws.at(-1).arc,[4,14,'#ffb575'])
  dial.delta=0;dial.held=true;paint()
  assert.deepEqual(draws.at(-1).arc,[4,216,'#73dcc1'])
  g.objective=()=>({});paint()
  assert.equal(draws.at(-1).arc,undefined)
  assert.deepEqual(draws.at(-1).mark,[206,'#b3eeee'])
})

test('each canvas repaints after context restoration and after fonts settle',()=>{
  const {canvas,draws,paint,listeners}=ribbon()
  canvas.ownerDocument.fonts.status='loading'
  paint();paint()
  canvas.ownerDocument.fonts.status='loaded'
  paint();paint()
  assert.equal(draws.length,3)
  listeners.contextrestored()
  paint();paint()
  assert.equal(draws.length,4)
  const other=ribbon()
  other.paint()
  assert.equal(other.draws.length,1)
})

function hud(t,mode='explore'){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document})
  const node=()=>({classList:{toggle(){}},dataset:{},style:{setProperty(){}},setAttribute(){},lastElementChild:{}})
  const meter={...node(),firstElementChild:node()}
  const health={...node(),children:[null,node(),meter],lastElementChild:meter}
  const layers={compass:ribbon().canvas,needs:{...node(),firstElementChild:health,children:[health,node(),node(),node(),node()]}}
  const directions=[]
  layers.directions={set innerHTML(html){directions.push(html)}}
  layers.markers={set innerHTML(html){
    this.html=html
    this.children=Array.from(html.matchAll(/class="(?:target |spark)/g),node)
  }}
  const g=world({mode,testKit:false}),calls=[]
  globalThis.document={getElementById:id=>layers[id]??=node()}
  return {g,layers,directions,calls}
}

test('carried weight updates on foot without a map or hints and keeps overload warnings visible',t=>{
  const {g,layers}=hud(t,'survival')
  const read=()=>{
    drawHud(g,{project:()=>null},{minimap:false,hints:false},{})
    return layers.condition.innerHTML
  }
  g.bag={water:1}
  assert.match(read(),/aria-valuetext="0\.5 of 170 kg"/)
  assert(g.give('pack')&&g.use('pack'))
  assert.match(read(),/aria-valuetext="1\.64 of 250 kg"/)
  g.bag.found_eodSuit=12
  assert.match(read(),/aria-valuenow="250" aria-valuetext="265\.64 of 250 kg · Over limit"[\s\S]*Overloaded/)
})

test('the quest log shows both steps and points to actual gun supplies until the last pickup',t=>{
  const {g,layers}=hud(t,'survival')
  g.readyAtSpawn()
  const paint=()=>{
    drawHud(g,{project:()=>({x:.5,y:.45})},{minimap:false,hints:true},{})
    return layers.objective.innerHTML
  }
  assert.match(paint(),/Quest log.*0.*2.*Find a melee weapon.*Find a gun/s)
  assert.ok(g.give('fw108'))
  const m=g.mission
  m.cacheName='Relay <yard>'
  m.cachePos=[0,-30]
  const html=paint()
  assert.match(html,/1.*2.*Find a melee weapon.*aria-current="step".*Find a gun/s)
  assert.match(html,/Relay &lt;yard&gt;/)
  assert.match(html,/30 m north/)
  assert.match(layers.markers.html,/30 m/)
  g.prompt={action:'search',item:{id:m.cache,p:m.cachePos},label:'Search'}
  paint()
  assert.doesNotMatch(layers.markers.html,/30 m/)
  assert.ok(g.give('fw003'))
  assert.doesNotMatch(paint(),/Quest log/)
  assert.match(paint(),/fuse/)
})

test('the car cockpit keeps a compact Breakout action and timer without turning on ordinary objectives',t=>{
  const {g,layers}=hud(t)
  g.mode='horde'
  g.ready=g.cockpit=true
  g.driving='sedan'
  g.vehicles.sedan={id:'sedan',p:[0,0],y:0,yaw:0,u:[0,-1],type:'car',model:1,hp:100,fuel:85,v:0}
  g.round={number:2,size:40,start:g.time,series:{choice:'breakout',breakout:{runs:[],timeouts:0}}}
  Object.assign(g.horde,{count:40,nearest:8,closest:{p:[0,8],hp:1}})
  const paint=()=>drawHud(g,{project:()=>null},{minimap:false,hints:false},{})
  paint()
  assert.match(layers.hotbar.innerHTML,/dash inCab/)
  assert.match(layers.objective.innerHTML,/breakoutCue.*Horn now/)
  g.signal()
  paint()
  assert.match(layers.objective.innerHTML,/breakoutCue.*30 m to go.*12 s left/)
  g.cockpit=false
  paint()
  assert.doesNotMatch(layers.objective.innerHTML,/breakoutCue/)
  g.cockpit=true;g.round.series={choice:'standard'}
  paint()
  assert.doesNotMatch(layers.objective.innerHTML,/breakoutCue/)
})

test('markers cast only on screen, keep their nodes during motion and restore after scoping',t=>{
  const {g,layers,directions,calls}=hud(t)
  const car={id:'sedan',p:[0,-6],y:0},bag={id:'bag',p:[1,0],y:0}
  g.vehicles={sedan:car}
  g.space.cast=(p,y,q)=>{calls.push(q);return 1}
  g.space.nearby=()=>[bag]
  const point={x:.04,y:.77,d:6}
  let projected=0
  const view={eyeView:{},project(p,y){
    projected++
    if(p===car.p)assert.equal(y,2.17)
    return p===bag.p?{x:.5,y:.5,d:1}:point
  }}
  const paint=()=>drawHud(g,view,{minimap:false,hints:false},{})
  paint()
  assert.deepEqual(calls,[car.p,bag.p])
  const [badge,spark]=layers.markers.children
  assert.equal(badge.style.left,'4%')
  assert.equal(badge.style.top,'77%')
  point.x=.96;point.y=.16
  paint()
  assert.equal(layers.markers.children[0],badge)
  assert.equal(layers.markers.children[1],spark)
  assert.equal(badge.style.left,'96%')
  assert.equal(badge.style.top,'16%')
  for(const [x,y] of [[.039,.5],[.961,.5],[.5,.159],[.5,.771]]){
    point.x=x;point.y=y;calls.length=0;paint()
    assert.deepEqual(calls,[bag.p])
    assert.equal(layers.markers.children[0].style.left,'50%')
  }
  point.x=point.y=.5
  projected=calls.length=0
  view.eyeView.scoped=true
  paint()
  assert.equal(projected,0)
  assert.equal(calls.length,0)
  assert.equal(layers.markers.children.length,0)
  view.eyeView.scoped=false
  paint()
  assert.equal(projected,2)
  assert.equal(layers.markers.children.length,2)
  g.glasses=2;g.directions={next:[0,-8],text:'Ahead',arrow:'↑',remaining:8}
  paint();paint()
  assert.deepEqual(directions,[''])
})

test('each offered control wraps with its own action on a fallen motorcycle',t=>{
  const {g,layers}=hud(t)
  const item={model:9,id:'bike/test~EB1-bobber-63a7df99a5c746ba-16',p:[0,-1],tip:{},hp:0}
  g.prompt={action:'car',label:'Disabled · Bobber',item}
  drawHud(g,{project:()=>null},{minimap:false,hints:true},{})
  const commands=Array.from(layers.prompts.innerHTML.matchAll(/<span class="command">(.*?)<\/span>/g),m=>m[1])
  assert.equal(commands.length,3)
  assert.match(commands[0],/<kbd>.+<\/kbd> Disabled · Bobber/)
  assert.match(commands[1],/<kbd>.+<\/kbd> Lift & wheel/)
  assert.match(commands[2],/<kbd>.+<\/kbd> Luggage/)
})
test('flight labels show horizontal and vertical controls using the active keyboard layout',t=>{
  const {g,layers}=hud(t)
  t.after(()=>bindings.load())
  g.flight={y:40,level:true,scale:1}
  for(const [layout,keys] of [['us','W A S D'],['fr','Z Q S D']]){
    bindings.layout=layout
    drawHud(g,{project:()=>null},{minimap:false,hints:true},{})
    const text=layers.hotbar.innerHTML.replace(/<[^>]+>/g,'').replace(/&nbsp;/g,'').replace(/ +/g,' ')
    assert.ok(text.startsWith(keys+' Move Space Up C Down'),text)
  }
})

test('the first walk uses current keys, clears after movement and pairs the objective with its signal',t=>{
  const {g,layers}=hud(t)
  t.after(()=>bindings.load())
  bindings.layout='fr'
  const cachePos=[0,-9]
  g.mode='survival'
  g.mission={cache:'box',cachePos}
  g.firstWalk={p:g.p.slice(),until:g.time+12}
  g.objective=()=>({title:'Collect parts',hint:'Abandoned mower',p:cachePos})
  const paint=()=>drawHud(g,{project:()=>({x:.5,y:.5})},{minimap:false,hints:true},{})
  paint()
  assert.match(layers.objective.innerHTML,/Follow <svg/)
  assert.match(layers.objective.innerHTML,/Move <kbd>Z<\/kbd> <kbd>Q/)
  g.p=[0,-1];paint()
  g.p=[0,0];paint()
  assert.doesNotMatch(layers.objective.innerHTML,/firstWalk/)
  g.prompt={item:{id:'box',p:cachePos},label:'Search · Abandoned mower',action:'search'}
  paint()
  assert.match(layers.prompts.innerHTML,/<kbd>E<\/kbd> Search/)
  assert.equal(layers.markers.children.length,0)
  g.prompt=null
  for(const address of ['33 شارع النور','33 Main Street']){
    g.objective=()=>({title:'Find Tess',hint:address,p:[0,-39]})
    paint()
    assert.ok(layers.objective.innerHTML.includes('<bdi>'+address+'</bdi> · <bdi dir="ltr">39 m</bdi>'))
  }
})

test('relay projection stays on its bearing above frame and nearby vehicles clear the primary distance',t=>{
  const {g,layers}=hud(t)
  for(const [key,value] of [['innerWidth',1366],['innerHeight',768]]){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key]})
    globalThis[key]=value
  }
  const tower=[0,-77],taxi={id:'taxi',p:[0,-9],y:0}
  g.mission={tower}
  g.vehicles={taxi};g.space.cast=()=>1
  g.objective=()=>({title:'Restore the relay',hint:'Install',p:tower})
  const goal={x:.5,y:.29},car={x:.5,y:.29}
  const paint=(hudScale=100)=>drawHud(g,{project:p=>p===tower?goal:car},{hudScale,minimap:false,hints:false},{})
  for(const scale of [100,125,150])for(car.x of [.47,.5,.53]){
    paint(scale)
    const [marker,vehicle]=layers.markers.children
    assert.ok((parseFloat(vehicle.style.top)-parseFloat(marker.style.top))*768>=scale*23)
    assert.match(layers.markers.html,/77 m.*9 m/)
  }
  car.x=.65;paint()
  assert.equal(layers.markers.children[0].style.top,layers.markers.children[1].style.top)
  tower[1]=-9;goal.y=-.1
  for(goal.x of [.28,.5,.72]){
    paint()
    assert.equal(layers.markers.children[0].style.left,goal.x*100+'%')
  }
  tower[1]=-2
  g.prompt={action:'relay',label:'Install parts',item:{id:'relay',p:tower}}
  paint()
  assert.match(layers.prompts.innerHTML,/Install parts/)
  assert.doesNotMatch(layers.markers.html,/2 m/)
})

test('a shorter ribbon redraws fewer bearings and keeps the offscreen cue at its visible edge',()=>{
  const {g,draws,paint,canvas}=ribbon()
  let resize
  canvas.ownerDocument.defaultView={ResizeObserver:class{
    constructor(fn){resize=width=>fn([{contentRect:{width}}])}
    observe(node){assert.equal(node,canvas)}
  }}
  g.marker=[10,0];paint()
  resize(112);paint();paint()
  assert.equal(canvas.width,224)
  assert.equal(draws.length,2)
  assert.ok(draws[1].ticks<draws[0].ticks)
  assert.equal(draws[1].mark[0],206)
  resize(0);paint()
  assert.equal(draws.length,2)
  resize(490);paint()
  assert.equal(draws.at(-1).mark[0],942)
})

test('moving path previews omit the fixed look-ahead distance and a pin stays on bearing',t=>{
  const {g,layers}=hud(t)
  g.marker=[0,-95]
  g.directions={next:[0,-15],text:'Right · 40 m',remaining:104,arrow:'↱',preview:true}
  const projection={x:.51,y:.4}
  const paint=()=>drawHud(g,{project:()=>projection},{minimap:false,hints:false},{})
  paint()
  assert.match(layers.markers.html,/target waypoint/)
  assert.doesNotMatch(layers.markers.html,/15 m/)
  assert.equal(layers.markers.children[0].style.left,'51%')
  g.marker=[0,-8]
  g.directions={next:g.marker,text:'Waypoint · 8 m',remaining:8,arrow:'◆',bearing:true}
  for(projection.y of [-.15,.25,.97]){
    paint()
    assert.equal(layers.markers.children[0].style.left,'51%')
    assert.match(layers.markers.html,/8 m/)
  }
})

test('a fading place name releases its space before the next countdown and can appear again',t=>{
  const {g,layers}=hud(t)
  const paint=()=>drawHud(g,{eyeView:{},project:()=>null},{minimap:false,hints:false},{})
  g.time=g.introAt=3
  paint()
  assert.equal(layers.intro.style.opacity,'1')
  assert.equal(layers.intro.hidden,false)
  g.time+=3.6
  paint()
  assert.equal(layers.intro.style.opacity,'0')
  assert.equal(layers.intro.hidden,false)
  g.time+=.7
  paint()
  assert.equal(layers.intro.hidden,true)
  g.introAt=g.time
  paint()
  assert.equal(layers.intro.hidden,false)
})

test('a reunion names the companion and floor, including a vertical-only walk and an explicit traced pin',t=>{
  const {g,layers}=hud(t)
  const goal={kind:'reunion',title:'Meet Bea',p:g.p.slice(),y:4,hint:'Cabinet médical · Above'}
  const labels=[],views=[]
  g.objective=()=>goal
  layers.compass.setAttribute=(key,label)=>{if(key==='aria-label')labels.push(label)}
  const view={eyeView:{},project:(p,y)=>{views.push([p,y]);return {x:.5,y:.52,d:5}}}
  const paint=()=>drawHud(g,view,{minimap:false,hints:false},{})
  paint()
  assert.match(layers.markers.html,/target goal.*Meet ·/)
  assert.deepEqual(views.at(-1),[goal.p,4+1.68])
  assert.match(labels.at(-1),/Meet Bea · Above$/)
  g.marker=goal.p.slice()
  goal.y=-9
  paint()
  assert.match(labels.at(-1),/Meet Bea · Below$/)
  assert.deepEqual(views.at(-1),[goal.p,-9+1.68])
  g.marker=[0,-20]
  paint()
  assert.match(labels.at(-1),/Waypoint · 20 m north/)
  assert.doesNotMatch(layers.markers.html,/Meet ·/)
  g.directions={next:[0,-5],remaining:25,text:'Ahead',arrow:'↑'}
  paint()
  assert.match(labels.at(-1),/Route guide · 5 m north/)
  g.directions=g.marker=null
  goal.p=[10,0]
  g.y=-9
  g.space.metro=()=>({id:'underground',y:-9})
  paint()
  assert.match(labels.at(-1),/Meet Bea · 10 m east$/)
  assert.doesNotMatch(layers.markers.html,/Meet ·/)
})

test('Horde markers name both dispatch stops, use the right elevation and yield to a personal waypoint',t=>{
  const {g,layers}=hud(t)
  g.mode='horde'
  const delivery={leg:'pickup',pickup:[0,-20],pickupY:4,home:[12,0],homeY:1,held:0}
  g.round={number:2,size:40,series:{choice:'courier',delivery}}
  g.horde.count=40
  const views=[]
  const view={eyeView:{},project:(p,y)=>{views.push([p,y]);return {x:.5,y:.53,d:20}}}
  const paint=()=>drawHud(g,view,{minimap:false,hints:false},{})
  paint()
  assert.match(layers.markers.html,/target goal/)
  assert.match(layers.markers.html,/Collect · 20 m/)
  assert.deepEqual(views.at(-1),[delivery.pickup,4+2.28])
  delivery.leg='return'
  paint()
  assert.match(layers.markers.html,/Return · 12 m/)
  assert.deepEqual(views.at(-1),[delivery.home,1+2.28])
  g.marker=[0,-42]
  paint()
  assert.match(layers.markers.html,/target waypoint/)
  assert.doesNotMatch(layers.markers.html,/Return ·/)
  g.marker=null
  delivery.leg='delivered'
  g.horde.count=1
  g.horde.closest={p:[30,0],floorY:3,hp:42}
  g.time=15
  g.round.series.at=8
  paint()
  assert.match(layers.markers.html,/target goal/)
  assert.match(layers.markers.html,/30 m/)
  assert.deepEqual(views.at(-1),[g.horde.closest.p,3+2.28])
})
