import test from 'node:test'
import assert from 'node:assert/strict'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import {esc} from '../src/icons.js'
import {formatMessage} from '../src/message-format.js'
import {companionGoal,settle,speak,people,partnerRig,arriveTogether} from '../src/company.js'
import {conversation,crewTab} from '../src/contact.js'
import {tickRound,roundNote} from '../src/last-round.js'
import {missionRules} from '../src/mission-rules.js'
import {Game} from '../src/game.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {flat} from './fixture.mjs'

const rules=missionRules.lastRound
function street(){
  const d=flat()
  for(const [id,name,x,z,kind] of [
    ['house','Amber Close',0,-9,'home'],['clinic','Hillside Practice',37,-29,'clinic'],
    ['works','Mill <side> & Co',-25,13,'warehouse'],['shop','Corner Shop',-24,-23,'shop'],
    ['cottage','Weavers Cottage',33,29,'home'],['depot','East Shed',3,46,'warehouse']
  ])d.doors.push({id,name,kind,out:[0,1],p:[x,z],y:0})
  return d
}
function start(seed='Night shift',saved,outfit){
  const g=new Game({seed,town:'Fern & Vale',p:[0,0],centre:[0,0],yaw:0},
    {mode:saved?.mode||'explore',saved,nonce:71,outfit})
  g.integrate(street())
  g.readyAtSpawn(!!saved)
  return g
}
function beside(g,site){
  g.p=site.p.slice()
  g.y=site.y
  const a=g.partner
  a.p=[g.p[0]+.9,g.p[1]]
  a.y=g.y
  a.stuck=0
}
function recruit(seed,outfit){
  const g=start(seed),a=g.partner
  if(outfit)a.outfit=outfit
  beside(g,a.post)
  assert(!speak(g,'round'))
  assert(speak(g,'join'))
  assert(!speak(g,'round'))
  beside(g,a.home)
  settle(g)
  assert(a.settled)
  assert.match(conversation(g),/contactAction:round/)
  assert(speak(g,'round'))
  assert(!speak(g,'round'))
  return g
}
async function reopen(g){
  const data=await saveWorld(new World(g.seed),{progress:structuredClone(g.snapshot())})
  const {progress}=await readWorldSave(data)
  validateSurvivor(progress)
  const restored=start(g.seed,progress)
  assert.deepEqual(restored.partner.round,g.partner.round)
  assert.deepEqual(restored.partner.memory,g.partner.memory)
  return restored
}
function readStop(g,index){
  const round=g.partner.round,n=round.read.length
  beside(g,round.sites[index])
  tickRound(g,.1)
  assert.equal(round.read.length,n+1)
  const note=roundNote(g.partner,index)
  assert.ok(note.includes(round.sites[index].name))
  const size=g.records.length
  for(let k=0;k<5;k++)tickRound(g,.1)
  assert.equal(g.records.length,size)
  assert.equal(round.read.length,n+1)
  assert.match(crewTab(g),/Last round/)
  assert.ok(!crewTab(g).includes('<side>'))
  return note
}

for(const [i,outfit] of Object.keys(people).entries()){
  const seed=['Pine Lee','Sandglass','White Peak'][i]
  test(outfit+' pieces together the local round in either order and retains both notes through export',async()=>{
    for(const order of [[0,1],[1,0]]){
      let g=recruit(seed,outfit)
      const round=g.partner.round
      assert.equal(round.sites.length,2)
      assert.ok(round.sites.every(s=>street().doors.some(d=>s.name===d.name)))
      assert.notDeepEqual(round.sites[0].p,round.sites[1].p)
      assert(!speak(g,'transmit'))
      const first=readStop(g,order[0])
      g=await reopen(g)
      assert.equal(roundNote(g.partner,order[0]),first)
      assert.equal(roundNote(g.partner,order[1]),null)
      assert.deepEqual(companionGoal(g).p,round.sites[order[1]].p)
      const second=readStop(g,order[1])
      assert.notEqual(first,second)
      assert.deepEqual(g.partner.round.read,order)
      assert.match(conversation(g),/contactAction:transmit/)
      assert.match(conversation(g),/contactAction:deliver/)
      g.records=[]
      const restored=await reopen(g)
      assert.equal(roundNote(restored.partner,order[1]),second)
      assert.equal(roundNote(restored.partner,order[0]),first)
    }
  })
}

// Use the generated profession selector, without changing the companion
// while a game is running. The hero and the companion have separate rigs.
for(const [i,outfit] of Object.keys(people).entries()){
  const seed=['Hollow-18PWFT0','Halcyon','Briar-AFCQWT'][i]
  for(const ending of ['radio','relief'])test(outfit+' remembers the journey and the '+ending+' ending',async()=>{
    const hero=Object.keys(people).find(id=>partnerRig(seed,id)===outfit)
    assert.ok(hero)
    let g=start(seed,undefined,hero)
    assert.equal(g.partner.outfit,outfit)
    const name=g.partner.name
    const voice=rules.voices[outfit],home='Cottage <17> & {home}',town='Hill <Pier> & {town}'
    const line=phase=>esc(formatMessage(voice[phase],{home,town}))
    const says=phase=>{
      const text=conversation(g)
      assert.ok(text.includes('“'+line(phase)+'”'),outfit+' should say '+phase+' in '+text.slice(0,200))
      assert.doesNotMatch(text,/<17>|<Pier>/)
    }
    g.partner.home.name=home
    beside(g,g.partner.post)
    says('meet')
    assert(speak(g,'join'))
    says('guiding')
    assert(speak(g,'wait'))
    says('waiting')
    assert(speak(g,'follow'))
    g.partner.health=24
    says('hurt')
    g.partner.health=0
    says('down')
    if(!(g.bag.bandage>=2))assert(g.give('bandage',2))
    assert(speak(g,'aid'))
    says('recovered')
    g=await reopen(g)
    says('recovered')
    assert(speak(g,'aid'))
    says('guiding')
    g.town=town
    g.partner.travel=true
    arriveTogether(g)
    says('travel')
    g=await reopen(g)
    says('travel')
    beside(g,g.partner.home)
    settle(g)
    says('settled')
    assert(speak(g,'round'))
    says('search')
    readStop(g,1)
    says('search')
    readStop(g,0)
    says('choice')
    if(ending==='radio'){
      assert(speak(g,'transmit'))
      tickRound(g,1)
      const stop=g.partner.round.sites[0]
      g.partner.travel=true
      g.town=town
      arriveTogether(g)
      beside(g,stop)
      tickRound(g,rules.seconds)
    }else{
      for(const id of Object.keys(rules.cargo))if(!g.bag[id])assert(g.give(id,1))
      assert(speak(g,'deliver'))
    }
    says(ending)
    g=await reopen(g)
    assert.equal(g.partner.outfit,outfit)
    assert.equal(g.partner.name,name)
    assert.equal(g.partner.home.name,home)
    assert.equal(g.partner.memory.rescues,1)
    assert.equal(g.partner.memory.town,town)
    says(ending)
    g.town='Last Harbour'
    g.partner.travel=true
    arriveTogether(g)
    const final=await reopen(g),entry=crewTab(final)
    assert.ok(entry.includes(line(ending)))
    assert.match(entry,/Last Harbour/)
    assert.ok(!speak(final,'round'))
    assert.ok(!speak(final,'transmit'))
    assert.ok(!speak(final,'deliver'))
  })
}

test('a loud call pauses on separation, interrupted aid and travel, then finishes once on return',async()=>{
  let g=recruit()
  readStop(g,0);readStop(g,1)
  const site=g.partner.round.sites[1]
  assert(speak(g,'transmit'))
  assert(!speak(g,'transmit'))
  for(let i=0;i<70;i++)tickRound(g,.1)
  const elapsed=g.partner.round.call.elapsed
  assert(elapsed>6&&elapsed<8)
  g.partner.health=0
  tickRound(g,1)
  assert.equal(g.partner.round.call.elapsed,elapsed)
  g.give('bandage',1)
  assert(speak(g,'aid'))
  assert.equal(g.partner.memory.rescues,1)
  g.p=[48,48]
  tickRound(g,1)
  assert.equal(g.partner.round.call.elapsed,elapsed)
  g.partner.travel=true
  g.town='Moor Lane'
  arriveTogether(g)
  tickRound(g,1)
  assert.equal(g.partner.round.call.elapsed,elapsed)
  assert.equal(g.partner.memory.town,'Moor Lane')
  g=await reopen(g)
  assert.equal(g.partner.round.call.elapsed,elapsed)
  assert.match(crewTab(g),/Moor Lane/)
  beside(g,site)
  for(let i=0;i<(rules.seconds+5)*10;i++)tickRound(g,.1)
  assert.equal(g.partner.round.ending,'radio')
  assert(!g.partner.round.call)
  assert(!speak(g,'transmit')&&!speak(g,'deliver'))
  assert.equal(companionGoal(g),null)
  const next=await reopen(g)
  beside(next,site)
  assert.match(crewTab(next),/88\.4/)
  assert.equal(next.partner.memory.rescues,1)
  const pack=next.cache[next.partner.id],n=pack.cell||0
  const snapshots=[]
  next.onSave=()=>snapshots.push(structuredClone(next.snapshot()))
  speak(next,'reserve');speak(next,'share');speak(next,'reserve')
  assert.equal(pack.cell,n+1)
  assert.equal(snapshots.length,1)
  const resumed=start(g.seed,validateSurvivor(snapshots[0]))
  speak(resumed,'reserve')
  assert.equal(resumed.cache[resumed.partner.id].cell,n+1)
  assert.equal(next.partner.shared,next.day)
})

test('a Survival relay call attracts attention at the announced intervals only',()=>{
  const g=recruit(),warnings=[]
  readStop(g,0);readStop(g,1)
  g.mode='survival'
  g.horde.hear=(p,n)=>warnings.push([p,n])
  assert(speak(g,'transmit'))
  const at=g.p.slice()
  tickRound(g,1)
  g.p=[59,59]
  tickRound(g,15)
  assert.deepEqual(warnings,[[at,rules.noise]])
  g.p=at
  for(let t=0;t<rules.seconds*60;t++)tickRound(g,1/60)
  assert.equal(g.partner.round.ending,'radio')
  assert.equal(warnings.length,Math.ceil(rules.seconds/rules.pulse))
  assert.ok(warnings.every(([p,n])=>p[0]===at[0]&&p[1]===at[1]&&n===rules.noise))
})

test('the quiet handover is atomic, can replace a paused call and shares a daily allowance with ordinary supplies',async()=>{
  const g=recruit()
  readStop(g,1);readStop(g,0)
  assert(speak(g,'transmit'))
  tickRound(g,.2)
  assert(speak(g,'silence'))
  assert(!g.partner.round.call)
  delete g.bag.beans
  const before=structuredClone(g.bag)
  assert(!speak(g,'deliver'))
  assert.deepEqual(g.bag,before)
  assert(!g.partner.round.ending)
  assert(g.give('beans',1))
  if(!g.bag.water)assert(g.give('water',1))
  const water=g.bag.water
  assert(speak(g,'deliver'))
  assert.equal(g.partner.round.ending,'relief')
  assert.equal(g.bag.water||0,water-1)
  assert(!g.bag.beans)
  assert(!speak(g,'deliver')&&!speak(g,'transmit'))
  const next=await reopen(g)
  assert.equal(companionGoal(next),null)
  const pack=next.cache[next.partner.id],n=pack.bandage||0
  speak(next,'share')
  speak(next,'reserve')
  assert.equal(pack.bandage||0,n)
  next.clock+=1440
  speak(next,'reserve')
  assert.equal(pack.bandage,n+1)
  const saved=await reopen(next)
  assert.match(crewTab(saved),/relief/i)
  assert.equal(saved.partner.round.ending,'relief')
})

test('an obstacle, deep water, a floor difference or a downed companion blocks discovery',()=>{
  const g=recruit(),a=g.partner,r=a.round
  beside(g,r.sites[0])
  const cast=g.space.cast.bind(g.space)
  g.space.cast=()=>.42
  tickRound(g,.2)
  g.space.cast=cast
  g.swimming=true;tickRound(g,.2);g.swimming=false
  g.y+=4;tickRound(g,.2);g.y-=4
  a.health=0;tickRound(g,.2);a.health=54
  assert.deepEqual(r.read,[])
  readStop(g,0)
  const first=structuredClone(r.sites[0]),second=structuredClone(r.sites[1])
  assert(speak(g,'redirect'))
  assert.deepEqual(r.sites[0],first)
  assert.notDeepEqual(r.sites[1].p,second.p)
  readStop(g,1)
  assert(!speak(g,'redirect'))
})

test('old saves stay playable and invalid encounter states cannot enter simulation',()=>{
  const g=recruit()
  const before=structuredClone(g.snapshot())
  validateSurvivor(before)
  const old=structuredClone(before)
  delete old.partner.round
  delete old.partner.memory
  validateSurvivor(old)
  const restored=start(g.seed,old)
  assert(speak(restored,'round'))
  for(const change of [
    a=>a.round.read=[1,1],a=>a.round.read=[-1],a=>a.round.sites.pop(),
    a=>a.round.sites[0].p=[2**40,3],a=>a.round.sites[0].kind='constructor',
    a=>a.round.sites[1].name='',a=>a.round.ending='relief',a=>a.round.read=[0,1,1],
    a=>a.round.call={elapsed:-1,p:[0,0],y:0},a=>a.settled=false,
    a=>a.memory={rescues:-1},a=>a.memory={town:45},a=>a.round.ending='constructor',
    a=>a.memory={event:'rescued'},a=>a.memory={event:'travel',rescues:1},
    a=>a.round.sites[0].p=a.round.sites[1].p.slice(),a=>a.round.sites[1].other=true
  ]){
    const copy=structuredClone(before)
    change(copy.partner)
    assert.throws(()=>validateSurvivor(copy),/companion/)
  }
})

test('a recalled radio session is valid only between discovery and completion',()=>{
  const g=recruit()
  readStop(g,1);readStop(g,0)
  assert(speak(g,'transmit'))
  tickRound(g,3)
  const save=structuredClone(g.snapshot())
  validateSurvivor(save)
  for(const change of [
    r=>r.read.pop(),r=>r.call.elapsed=rules.seconds,r=>r.call.elapsed=-.1,
    r=>r.call.p.pop(),r=>r.call.old=true,r=>r.day=1,
    r=>{r.ending='radio';r.day=1}
  ]){
    const copy=structuredClone(save)
    change(copy.partner.round)
    assert.throws(()=>validateSurvivor(copy),/companion/)
  }
})
