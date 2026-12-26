import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {reloadField,updateField} from '../src/field-state.js'
import {drawReticle} from '../src/hud.js'
import {condition,drawNeeds,ammoReadout} from '../src/vitals.js'

const avatar=()=>({stagger:0,time:1,health:83,stamina:81,staminaLimit:90,food:50,water:13,energy:89,warmth:110,
  equip:{gun:'courier'},loaded:{courier:8,warden:4},bag:{courier:1,warden:1,ammo:72}})

test('survival warnings start at half and pulse only at a fifth or below',()=>{
  assert.deepEqual([100,51,50,21,20,0].map(condition),['healthy','healthy','warning','warning','critical','critical'])
})

test('the fill, text and accessible meter value stay in sync while stamina changes',()=>{
  const g=avatar(),panel={
    classList:{toggle(key,n){panel[key]=n}},
    set innerHTML(markup){
      assert.equal((markup.match(/role="meter"/g)||[]).length,6)
      assert.match(markup,/aria-label="Energy"/)
      assert.doesNotMatch(markup,/aria-label="Rest"/)
      const bar=()=>({firstElementChild:{style:{}},setAttribute(key,v){this[key]=v}})
      const health={children:[{},{},bar(),bar()],classList:{toggle(){}}}
      health.lastElementChild=health.children[3]
      this.firstElementChild=health
      this.children=[health,...Array.from({length:4},()=>({
        style:{setProperty(key,v){this[key]=v}},setAttribute(key,v){this[key]=v},lastElementChild:{}
      }))]
    }
  }
  drawNeeds(panel,g,true)
  const [hp,food,water,energy,warmth]=panel.children
  assert.equal(panel.pulse,true)
  assert.equal(hp.children[1].textContent,83)
  assert.equal(hp.children[2]['aria-valuenow'],83)
  assert.equal(hp.lastElementChild['aria-valuenow'],90)
  assert.equal(hp.lastElementChild.firstElementChild.style.width,'90%')
  assert.equal(food.className,'need warning')
  assert.equal(water.className,'need critical')
  assert.equal(water['aria-valuenow'],13)
  assert.equal(water['aria-valuetext'],'13% · critical')
  assert.equal(food['aria-valuetext'],'50% · warning')
  assert.equal(water.style['--empty'],'87%')
  assert.equal(energy.lastElementChild.textContent,'89%')
  assert.equal(warmth.style['--empty'],'0%')
  g.stamina=36
  g.energy=0
  g.food=-1
  drawNeeds(panel,g,false)
  assert.equal(panel.pulse,false)
  assert.equal(energy.className,'need warning')
  assert.equal(panel.children[2],water)
  assert.equal(hp.lastElementChild.firstElementChild.style.width,'40%')
  assert.equal(hp.lastElementChild['aria-valuenow'],40)
  assert.equal(food.style['--empty'],'100%')
  assert.equal(food.lastElementChild.textContent,'0%')
})

test('large ammo display separates loaded from spare and shows the right next action',()=>{
  const g=avatar()
  const initial=ammoReadout(g)
  assert.match(initial.bar,/<strong>8<\/strong>/)
  assert.match(initial.bar,/<b>60<\/b> Reserve/)
  assert.equal(initial.message,'')
  g.loaded.courier=2
  assert.match(ammoReadout(g).bar,/ammoDial low/)
  g.loaded.courier=0
  assert.match(ammoReadout(g).message,/<kbd>R<\/kbd> Reload/)
  g.reload={id:'courier',progress:.4}
  assert.match(ammoReadout(g).message,/Reloading/)
  g.reload=null
  g.bag.ammo=4
  assert.match(ammoReadout(g).message,/<kbd>7<\/kbd> Switch/)
  g.loaded.warden=0
  g.bag.ammo=0
  assert.match(ammoReadout(g).message,/Out of ammo/)
})

test('keep the empty count and only suggest a reload when the gun can actually take it',()=>{
  const g={...avatar(),sound(){}}
  g.loaded.courier=0
  for(const blocked of [{stagger:.2},{air:true},{interaction:{}},{handBusy:1.2}]){
    const busy={...g,...blocked}
    assert.match(ammoReadout(busy).bar,/ammoDial empty/)
    assert.equal(ammoReadout(busy).message,'')
    assert.equal(reloadField(busy),false)
  }
  assert.match(ammoReadout(g).message,/<kbd>R<\/kbd> Reload/)
  assert.ok(reloadField(g))
  g.stagger=.2
  updateField(g,.01,{})
  assert.equal(g.reload,null)
  assert.equal(ammoReadout(g).message,'')
  g.stagger=0
  assert.match(ammoReadout(g).message,/<kbd>R<\/kbd> Reload/)
  assert.ok(reloadField(g))
  assert.match(ammoReadout(g).message,/Reloading/)
})

test('clear the whole readout when the prop is put away',()=>{
  for(const key of ['driving','flight','glasses','dead','swimming','seat','vault']){
    assert.equal(ammoReadout({...avatar(),[key]:true}),null)
  }
  assert.equal(ammoReadout({...avatar(),equip:{}}),null)
})

test('the sight shows hit, down and empty separately and restarts its reload arc after an interruption',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document})
  const sight={style:{setProperty(key,value){this[key]=value}}}
  globalThis.document={getElementById:id=>{assert.equal(id,'reticle');return sight}}
  const g={...avatar(),time:2,effects:{lastHit:-1},equip:{gun:'warden'}}
  const paint=()=>{drawReticle(g);return sight.className}
  assert.equal(paint(),'range warden')
  g.shotFX={time:2,id:'warden',hit:true}
  g.loaded.warden=0
  assert.equal(paint(),'range warden hit')
  g.shotFX.down=true
  assert.equal(paint(),'range warden hit down')
  g.focus=true
  g.reload={id:'warden',progress:.64}
  assert.equal(paint(),'range warden shoulder refilling')
  assert.equal(sight.style['--sweep'],'64')
  g.time+=.2
  g.reload=null
  assert.equal(paint(),'range warden shoulder spent')
  for(const [f,percent] of [[0,'0'],[.124,'12'],[.995,'100'],[1,'100']]){
    g.reload={id:'warden',progress:f}
    assert.equal(paint(),'range warden shoulder refilling')
    assert.equal(sight.style['--sweep'],percent)
  }
  g.loaded.warden=6
  g.reload=null
  assert.equal(paint(),'range warden shoulder')
  g.firstPerson=true
  for(const optic of ['iron','scope','reflex']){
    g.gunOptics={warden:optic}
    assert.equal(paint(),'range warden eye '+optic)
  }
  g.equip={}
  assert.equal(paint(),'guard')
  g.melee={event:{at:g.time,kind:'guard'}}
  assert.equal(paint(),'guarded')
  g.melee.counter={until:g.time+.4}
  assert.equal(paint(),'counter')
  g.time+=.5
  g.melee.event={at:g.time,kind:'strike',down:true}
  assert.equal(paint(),'struck down')
  g.melee.event.down=false
  assert.equal(paint(),'struck')
  g.time+=.2
  assert.equal(paint(),'guard')
})

test('first aim, hit, guard and reload cues use simple paint without new gradient or mask passes',()=>{
  const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')
  const sight=source('shell.html').match(/<span id="reticle"[^>]*>[\s\S]*?<\/span>/)?.[0]
  assert.match(sight,/aria-hidden="true"/)
  assert.match(sight,/<circle\b[^>]*pathLength="100"/)
  const rules=['ui.css','vitals.css','marquee.css'].map(source).join('\n').match(/(?:#reticle|\.loadCue)[^{}]+{[^{}]+}/g)
  assert.ok(rules.some(rule=>rule.includes('var(--sweep')))
  for(const rule of rules)assert.doesNotMatch(rule,/(?:gradient\(|\bmask(?:-image)?:|\bclip-path:|drop-shadow\()/)
})
