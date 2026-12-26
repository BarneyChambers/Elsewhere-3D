import test from 'node:test'
import assert from 'node:assert/strict'
import {dist,turn} from '../src/geo.js'
import {bindings} from '../src/key-bindings.js'
import {commandEvent,HeldKeys,playContext} from '../src/input-keys.js'
import {input} from '../src/play-clock.js'
import {recoveryPlan,recoverSurvivor} from '../src/recovery.js'
import {panel} from '../src/panels.js'
import {bankChoices,bankGuide,bindBankHold,shoreCommand,sightBank,steerBank} from '../src/shore/controls.js'
import {bankPlan,bankStroke} from '../src/shore/routes.js'
import {shoreReading} from '../src/shore/reading.js'
import {footingPanel} from '../src/shore/panel.js'
import {flat,world} from './fixture.mjs'

const wall=(x,z,b,d,y=-2,h=4)=>({a:[x,z],b:[b,d],y,h,r:.077})
function river(solids=[]){
  const t=flat(0,0,solids)
  t.features.push({kind:'area',box:[-64,-64,0,64],p:[[-64,-64],[0,-64],[0,64],[-64,64]],tags:{natural:'water'}})
  const g=world({mode:'explore',testKit:false},t)
  g.p=[-4.25,0];g.y=g.footing(0);g.ready=true
  return {game:g,playing:true,input:input(),settings:{hints:true},keys:new HeldKeys(),
    show(id,data){this.playing=false;this.panelId=id;this.group=data.group;this.input=input();this.keys.clear()},
    resume(){this.playing=true;this.panelId=null;this.input=input();this.keys.clear()}}
}

function tick(app,dt=1/30){
  const {game:g,input:i,settings,keys}=app
  for(const key of ['a','s','w','d'])i[key]=keys.has('Key'+key.toUpperCase())
  i.effort.apply(g,i,settings,k=>keys.has(k))
  steerBank(app,dt)
  g.time+=dt;g.walk(i,dt)
}

test('a remapped sighting and forward command use the live movement profile and preserve navigation',t=>{
  t.after(()=>bindings.reset())
  assert.ok(bindings.assign('jump',0,'F6').ok)
  assert.ok(bindings.assign('forward',0,'F7').ok)
  const app=river(),g=app.game,start=g.p.slice()
  const marker=g.marker=[7,2],route=g.route={p:[start,marker]}
  const jump={code:'F6'},forward={code:'F7'}
  const action=bindings.resolve(playContext(g),jump)
  assert.equal(action.id,'jump')
  assert.equal(commandEvent(jump,action).code,'Space')
  assert.match(shoreReading(g,app.settings),/F6.*Face bank/)
  assert.match(recoveryPlan(g).reason,/F6.*Condition/)
  assert.equal(recoverSurvivor(g),false)
  assert.deepEqual(g.p,start)
  assert.ok(app.keys.press(jump.code,action.code))
  assert.ok(sightBank(app))
  const guide=bankGuide(g)
  assert.ok(guide)
  assert.match(shoreReading(g,app.settings),/Hold.*F7.*Stop guide/)
  assert.equal(app.keys.press(jump.code,action.code),false)
  app.keys.release(jump.code)
  tick(app)
  assert.deepEqual(g.p,start)
  assert.equal(g.stamina,g.staminaLimit)
  const move=bindings.resolve(playContext(g),forward)
  assert.equal(commandEvent(forward,move).code,'KeyW')
  app.keys.press(forward.code,move.code)
  for(let i=0;i<50;i++)tick(app)
  const p=g.p.slice()
  app.keys.release(forward.code)
  for(let i=0;i<15;i++)tick(app)
  assert.ok(dist(g.p,p)<.12&&dist(g.p,start)>2)
  app.keys.press(forward.code,move.code)
  for(let i=0;g.swimming&&i<160;i++)tick(app)
  app.keys.release(forward.code)
  tick(app)
  assert.equal(bankGuide(g),undefined)
  assert.ok(!g.swimming&&!g.air&&g.p[0]>0)
  assert.equal(g.route,route)
  assert.equal(g.marker,marker)
})

test('normal jumps and held controls keep priority and manual look or a sidestep immediately releases the camera',()=>{
  const app=river(),g=app.game
  const start=g.camYaw
  for(const key of ['air','seat','vault','vaultHint','descent','support','board','passenger','driving','helm','pilot',
    'flight','trainTrip','attack','reload','interaction','evading','placement','focus','glasses','dead']){
    const value=g[key];g[key]=true
    assert.equal(sightBank(app),false,key)
    g[key]=value
  }
  for(const key of ['jump','hit','tap','shove','primary']){
    app.input[key]=true
    assert.equal(sightBank(app),false,key)
    app.input[key]=false
  }
  app.keys.press('KeyW','KeyW')
  assert.equal(sightBank(app),false)
  assert.equal(g.camYaw,start)
  app.keys.clear()
  assert.ok(sightBank(app))
  app.keys.press('KeyW','KeyW');tick(app)
  const look=g.camYaw+=.006
  tick(app)
  assert.equal(bankGuide(g),undefined)
  assert.equal(g.camYaw,look)
  app.keys.clear()
  assert.ok(sightBank(app))
  app.keys.press('KeyD','KeyD')
  tick(app)
  assert.equal(bankGuide(g),undefined)
  app.keys.clear()
  assert.ok(sightBank(app))
  app.input=input()
  tick(app)
  assert.equal(bankGuide(g),undefined)
  g.p=[4,0];g.y=g.footing(0)
  assert.equal(sightBank(app),false)
  g.walk({...input(),jump:true},1/30)
  assert.ok(g.air&&g.vertical>0&&g.stamina===g.staminaLimit-14)
})

test('a latched stroke releases on land and a newly closed passage cancels it before impact',()=>{
  for(const blocked of [false,true]){
    const app=river(),g=app.game
    app.settings.toggleForward=true
    sightBank(app)
    app.input.effort.press(g,'KeyW',app.settings)
    tick(app)
    if(blocked)g.space.index(g.space.get(g.p),[wall(-3.35,-64,-3.35,64)])
    for(let n=0;n<160&&bankGuide(g);n++)tick(app)
    assert.equal(bankGuide(g),undefined)
    assert.equal(app.input.effort.on.has('forward'),false)
    assert.equal(app.input.w,false)
    assert.equal(g.swimming,blocked)
    if(blocked)assert.ok(g.p[0]<-3.75)
    else assert.ok(g.p[0]>.001&&g.p[0]<.22)
  }
})

test('a short bend around a pier clears both walls under keyboard steering and ordinary individual strokes',()=>{
  for(const hz of [20,60,120])for(const guided of [false,true]){
    const app=river([wall(-2,-35,-2,2),wall(-3,3.28,1,3.28),wall(-1,3.28,-1,64)]),g=app.game
    const plan=bankPlan(g)
    assert.equal(plan.points.length,3)
    if(guided)assert.ok(sightBank(app))
    app.keys.press('KeyW','KeyW')
    for(let i=0;g.swimming&&i<hz*8;i++){
      if(!guided)g.camYaw=bankStroke(g,plan).yaw
      else assert.ok(bankGuide(g))
      tick(app,1/hz)
      assert.ok(!g.space.solid(g.p,g.y,.33,1.74))
    }
    assert.ok(!g.swimming&&g.p[1]>2&&g.p[1]<3.28)
  }
  for(const y of [-2,.55]){
    const app=river([wall(-2.8,-64,-2.8,64,y)])
    const p=app.game.p.slice(),yaw=app.game.camYaw
    assert.equal(bankPlan(app.game),undefined)
    assert.ok(sightBank(app))
    assert.equal(bankGuide(app.game),undefined)
    assert.deepEqual(app.game.p,p)
    assert.equal(app.game.camYaw,yaw)
    assert.match(app.game.messages.at(-1).text,/No clear bank/)
  }
})

test('the journal selects a particular bank, refuses stale choices and never repeats a click as movement',t=>{
  const app=river(),g=app.game,host={querySelectorAll:()=>[]}
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document={getElementById:()=>host}
  shoreCommand(app,'open',panel)
  assert.equal(app.group,'Condition')
  panel(app)
  const html=host.innerHTML
  assert.match(html,/Bank guide.*Water depth.*Drift.*Your stroke/)
  assert.match(html,/In Exploration, exposure cannot hurt you/)
  assert.match(html,/class="shoreProfile"/)
  const choices=[...html.matchAll(/data-do="shore:(pick[^"]+)"/g)].map(q=>q[1])
  assert.ok(choices.length>1)
  const yaw=g.camYaw
  g.p=[-4.25,6]
  shoreCommand(app,choices[1],panel)
  assert.ok(!app.playing&&!bankGuide(g))
  assert.equal(g.camYaw,yaw)
  assert.match(host.innerHTML,/Conditions changed/)
  const selection=bankChoices(g)[1]
  shoreCommand(app,selection.key,panel)
  assert.ok(app.playing)
  assert.ok(Math.abs(turn(g.camYaw,selection.stroke.yaw))<1e-6)
  const guide=bankGuide(g)
  shoreCommand(app,selection.key,panel)
  shoreCommand(app,'face',panel)
  assert.equal(bankGuide(g),guide)
  assert.equal(app.input.w,false)
  shoreCommand(app,'off',panel)
  assert.equal(bankGuide(g),undefined)
})

test('touch holds use a persistent capture, release on cancellation and never persist in a save',()=>{
  const app=river(),g=app.game,listeners={},captures=[]
  const hud={addEventListener:(type,fn)=>listeners[type]=fn,setPointerCapture:id=>captures.push(id)}
  const hold={button:0,isPrimary:true,pointerId:7,target:{closest:selector=>selector==='[data-bank-hold]'},preventDefault(){}}
  bindBankHold(app,hud)
  listeners.pointerdown(hold)
  assert.deepEqual(captures,[])
  shoreCommand(app,'face',assert.fail)
  assert.ok(bankGuide(g))
  assert.match(shoreReading(g,app.settings),/data-bank-hold/)
  listeners.pointerdown(hold)
  assert.deepEqual(captures,[7])
  for(let i=0;i<24;i++)tick(app)
  const p=g.p.slice()
  assert.ok(p[0]>-3.2)
  listeners.pointerup({pointerId:8})
  assert.equal(bankGuide(g).pointer,7)
  listeners.pointercancel({pointerId:7})
  for(let i=0;i<20;i++)tick(app)
  assert.ok(dist(p,g.p)<.12)
  assert.doesNotMatch(JSON.stringify(g.snapshot()),/bankGuide|shoreChanged|bankStroke/)
  assert.match(footingPanel(app,g),/Face /)
  listeners.pointerdown(hold)
  listeners.lostpointercapture({pointerId:7})
  tick(app)
  assert.equal(app.input.w,false)
})

test('a flat bed beyond the local survey offers one wet leg toward an observed entry only for this swim',()=>{
  const shelf=()=>{
    const app=river()
    for(let i=0;i>=-2;i--){
      const t=flat(i)
      t.features.push({kind:'area',box:[-320,-64,0,64],p:[[-320,-64],[0,-64],[0,64],[-320,64]],tags:{natural:'water'}})
      app.game.integrate(t)
    }
    return app
  }
  const app=shelf(),g=app.game
  g.p=[1.2,0];g.y=g.footing(0);g.camYaw=-Math.PI/2
  app.keys.press('KeyW','KeyW')
  for(let i=0;i<2400&&g.p[0]>-128;i++)tick(app,1/20)
  app.keys.clear()
  for(let i=0;i<10;i++)tick(app)
  assert.ok(g.p[0]<-128&&g.swimming)
  assert.equal(bankPlan(g),undefined)
  const lead=bankChoices(g)[0]
  assert.ok(lead.route.entry>128&&lead.route.wetEnd)
  assert.ok(Math.abs(lead.route.metres-48)<.01)
  assert.ok(Math.abs(turn(lead.stroke.yaw,Math.PI/2))<.002)
  assert.match(footingPanel(app,g),/Only the next 48 m.*still be in water.*clears on reload/)
  const fresh=shelf()
  fresh.game.p=g.p.slice();fresh.game.y=fresh.game.footing(0)
  steerBank(fresh,1/30)
  assert.deepEqual(bankChoices(fresh.game),[])
  app.show('journal',{group:'Condition'})
  shoreCommand(app,lead.key,assert.fail)
  app.keys.press('KeyW','KeyW')
  for(let i=0;i<1000&&bankGuide(g);i++)tick(app)
  app.keys.clear()
  assert.ok(g.swimming&&g.p[0]>-82&&g.p[0]<-79)
  assert.ok(bankPlan(g)&&!bankPlan(g).wetEnd)
  g.p=[-130,0]
  steerBank(app,1/30)
  assert.deepEqual(bankChoices(g),[])
})

test('drifting off an idle course revokes the suggestion without silently steering back',()=>{
  const app=river(),g=app.game
  sightBank(app)
  const yaw=g.camYaw
  g.p=[g.p[0],g.p[1]+2];g.time+=.3
  steerBank(app,1/30)
  assert.equal(bankGuide(g),undefined)
  assert.equal(g.camYaw,yaw)
  assert.equal(app.input.w,false)
})
