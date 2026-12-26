import test from 'node:test'
import assert from 'node:assert/strict'
import {world,aimAt} from './fixture.mjs'
import {campPanel,campCommand,campChanged,nearbyCamp} from '../src/camp/panel.js'
import {campAtHand} from '../src/camp/work.js'
import {campButton,confirmCamp,refreshCamp} from '../src/camp-plan.js'
import {journalClickGuard,navigateMenu} from '../src/input-keys.js'
import {bindings} from '../src/key-bindings.js'
import {stamp} from '../src/inventory-art.js'
import {panel} from '../src/panels.js'
import {action} from '../src/server-actions.js'

function paper(t){
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  const host={dataset:{},hidden:true,contains:()=>false,querySelectorAll:()=>[],
    querySelector:id=>({focus:()=>{host.focus=id},scrollIntoView:()=>{host.scroll=id}})}
  globalThis.document={getElementById:()=>host}
  return host
}

function site(type,mode='survival'){
  const g=world({testKit:false,mode})
  g.readyAtSpawn()
  g.p=[0,0];g.y=0;g.camYaw=0;g.equip={};g.bag={};g.enemies=[]
  if(type){
    g.bag[type]=1
    assert(g.use(type))
    const [s]=g.structures
    aimAt(g,s.p,s.y+s.h*.53)
  }
  return g
}
const journal=g=>({game:g,group:g.mode==='survival'?'Shelter':'Camp',panelId:'journal',
  settings:{},data:{campView:'bench'},saves:0,save(){this.saves++}})
const order=(html,task)=>html.match(/data-do="campWork:([^"]+)"/g)?.map(s=>s.slice(18,-1)).find(k=>k.startsWith(task+'~'))

test('Survival groups the bench under Shelter. Other modes gain a tab only with real placed gear',t=>{
  const host=paper(t)
  for(const mode of ['survival','explore','horde']){
    const g=site(null,mode),app=journal(g)
    app.group='Skills'
    panel(app)
    assert.doesNotMatch(host.innerHTML,/value="Camp"/)
    assert(g.build('wall'))
    app.group=mode==='survival'?'Shelter':'Camp'
    app.data={}
    panel(app)
    if(mode==='survival'){
      assert.match(host.innerHTML,/data-do="campView:bench"/)
      assert.match(host.innerHTML,/Shelter watch · 0/)
      assert.doesNotMatch(host.innerHTML,/value="Camp"/)
      campCommand(app,panel,'campView','bench')
      assert.equal(host.focus,'.campSwitch [aria-pressed=true]')
    }else assert.match(host.innerHTML,/value="Camp" selected/)
    assert.match(host.innerHTML,/id="campPicker"/)
    assert.match(host.innerHTML,/id="campReadout"/)
    assert.match(host.innerHTML,/aria-live="polite"/)
    assert.match(host.innerHTML,/Move intact/)
    assert.doesNotMatch(host.innerHTML,/NaN|undefined|false min/)
    if(mode!=='survival'){
      g.structures=[]
      panel(app)
      assert.match(host.innerHTML,/value="Camp" selected/)
      assert.match(host.innerHTML,/Place camp kit/)
      app.group='Skills'
      panel(app)
      assert.doesNotMatch(host.innerHTML,/value="Camp"/)
    }
  }
})

test('the contextual workbench only follows an explicit build offer, including low props and remapped rotation',t=>{
  t.after(()=>bindings.load())
  assert(bindings.assign('turn',0,'F2').ok)
  assert(bindings.assign('place',0,'KeyG').ok)
  for(const type of ['wall','fire','coldFire','stash','snare','collector','markerLamp','bedroll','plot']){
    const g=site(type),s=g.structures[0]
    assert.deepEqual(campAtHand(g),{group:'Shelter',campView:'bench',campItem:s.id},type)
    const html=campPanel(journal(g),g)
    if(type==='coldFire'){
      assert(html.includes(stamp('coldFire')))
      assert(!html.includes(stamp('fire')))
    }
    if(!['fire','plot'].includes(type))assert.match(html,/Rotate with F2, confirm with G/)
    const offered=g.prompt
    for(const action of ['door','search','fixture']){
      g.prompt={item:s,action}
      assert.equal(campAtHand(g),undefined)
    }
    g.prompt=offered
    g.y=4
    assert.equal(campAtHand(g),undefined)
    g.y=0
    g.structures=[]
    assert.equal(campAtHand(g),undefined)
  }
})

test('the journal exposes real crate dates and fabrics only on the right side of a barrier',t=>{
  const host=paper(t),g=site('stash')
  const [crate]=g.structures
  g.cache[crate.id]={apple:4,found_jeans:1}
  g.storedExpiry[crate.id]={apple:[[g.clock+25,1],[g.clock+90,3]]}
  g.storedFabrics[crate.id]={found_jeans:{color:0x2677ad,pattern:'stripe'}}
  g.camYaw=Math.PI/2
  assert(g.build('collector'))
  const barrel=g.structures[1]
  barrel.litres=3.47
  g.bag={empty:3}
  const app=journal(g)
  app.data.campItem=crate.id
  const before=structuredClone(g.snapshot())
  panel(app)
  assert.match(host.innerHTML,/1 expires in 25 min/)
  assert.match(host.innerHTML,/5 stored/)
  assert.deepEqual(g.snapshot(),before)
  campCommand(app,panel,'campPick',barrel.id)
  assert.equal(host.focus,'#campPicker')
  assert.match(host.innerHTML,/3.4 \/ 7 L/)
  const draw=order(host.innerHTML,'draw3')
  assert(draw)
  campCommand(app,panel,'campWork',draw)
  assert.equal(host.focus,'#campReadout')
  assert.equal(app.saves,1)
  assert.equal(g.bag.water,3)
  assert.match(host.innerHTML,/0.4 \/ 7 L/)
  campCommand(app,panel,'campWork',draw)
  assert.equal(app.saves,1)
  g.space.cast=()=>.1
  campCommand(app,panel,'campPick',crate.id)
  assert.match(host.innerHTML,/Out of reach/)
  assert.doesNotMatch(host.innerHTML,/1 expires in|campLift:|campWork:/)
  g.p=[30,0]
  assert.deepEqual(nearbyCamp(g),[])
})

test('touch can turn, cancel without spending and confirm intact moves exactly once',()=>{
  const g=site('stash','explore')
  const [s]=g.structures
  const app={...journal(g),playing:true,startPlacement(type,source){
    g.placement={type,turn:0,source}
    refreshCamp(g)
    return true
  },place(){if(confirmCamp(g))this.save()}}
  const begin=()=>{
    const token=campPanel(app,g).match(/data-do="campLift:([^"]+)"/)[1]
    campCommand(app,assert.fail,'campLift',token)
  }
  const initial=g.stamina
  begin()
  campButton(app,'turn')
  assert.equal(g.placement.turn,1)
  campButton(app,'cancel')
  assert.equal(g.placement,undefined)
  assert.equal(g.stamina,initial)
  assert.match(g.messages.at(-1).text,/Kept in place/)
  begin()
  campButton(app,'turn')
  campButton(app,'place')
  campButton(app,'place')
  assert.equal(app.saves,1)
  assert.equal(g.structures[0].id,s.id)
  assert.notDeepEqual(g.structures[0].u,s.u)
})

test('a guest waits for the confirmed job and only meaningful nearby changes refresh the workbench',t=>{
  const host=paper(t),g=site('wall')
  const [s]=g.structures
  s.hp=72;g.bag={wood:2}
  const app=journal(g),sent=[]
  app.online={dedicated:true,command:m=>sent.push(m)}
  g.serverReplica=true
  panel(app)
  const key=order(host.innerHTML,'mend')
  assert(key)
  assert.equal(campChanged(app,500),false)
  campCommand(app,panel,'campWork',key)
  assert.equal(s.hp,72)
  assert.equal(g.bag.wood,2)
  assert.deepEqual(sent,[{cmd:'campWork',k:key}])
  g.serverReplica=false
  assert(action(g,sent[0]))
  g.serverReplica=true
  assert(campChanged(app,1000))
  panel(app)
  assert.match(host.innerHTML,/140 health/)
  assert(!campChanged(app,1600))
  app.group='Condition'
  s.hp=91
  assert(!campChanged(app,2000))
  campCommand(app,panel,'campWork',key)
  assert.equal(sent.length,1)
})

test('a second click or held Enter cannot select a new work order under the original one',()=>{
  const guard=journalClickGuard()
  const click=t=>({clientX:446,clientY:225,timeStamp:t,detail:1})
  assert(!guard('campWork:mend~one',click(125)))
  assert(guard('campWork:strip~two',click(159)))
  assert(!guard('campPick:camp/1',click(680)))
  assert(guard('campLift:camp/1',click(725)))
  assert(!guard('shelter:rain/0/fire',click(1200)))
  assert(guard('shelter:repair/0',click(1210)))
  let prevented=false
  const e={code:'Enter',repeat:true,target:{dataset:{do:'campWork:strip~two'}},preventDefault(){prevented=true}}
  assert(navigateMenu(null,{id:'confirm'},e))
  assert(prevented)
})
