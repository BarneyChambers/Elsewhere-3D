import assert from 'node:assert/strict'
import test from 'node:test'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import {coveringLight} from '../src/camp-light.js'
import {canTalk,people,partnerRig,settle,speak} from '../src/company.js'
import {conversation,crewTab} from '../src/contact.js'
import {checkpoint} from '../src/coop-save.js'
import {firstLightEnding,lightRules,lockSeconds,radioNoise,windowSeconds} from '../src/first-light-story.js'
import {lightStop,tickFirstLight} from '../src/first-light.js'
import {Game} from '../src/game.js'
import {infected} from '../src/horde.js'
import {add,dist2} from '../src/geo.js'
import {tickRound} from '../src/last-round.js'
import {action,menuAction} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {standardRules} from '../src/world-rules.js'
import {advance,fillPockets,flat} from './fixture.mjs'

const seeds=['Hollow-18PWFT0','Halcyon','Briar-AFCQWT']
const roles=Object.keys(people)
const wire=v=>JSON.parse(JSON.stringify(v))
const config={seed:seeds[0],nonce:93,mode:'survival'}
function start(seed=seeds[0],saved,room,seat='host'){
  const outfit=roles.find(hero=>partnerRig(seed,hero)===roles[seeds.indexOf(seed)])
  const g=new Game({seed,town:'West <Field> & Pier',centre:[0,0],p:saved?.p||[0,0],yaw:0},
    {...config,outfit,saved,testKit:false,rules:{...standardRules,population:0}})
  room?.bind(seat,g)
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)g.integrate(flat(x,z))
  g.readyAtSpawn(!!saved)
  return g
}
function beside(g,site){
  g.p=site.p.slice();g.y=site.y
  if(g.partner){
    g.partner.p=add(g.p,[1,0],1)
    g.partner.y=g.y;g.partner.stuck=0
  }
}
function chapter(g,ending='radio'){
  g.mission.phase=3
  beside(g,{p:add(g.mission.tower,[1,0],2),y:0})
  g.activateRelay()
  const a=g.partner
  beside(g,a.post)
  assert(!speak(g,'lightLamp0'))
  assert(speak(g,'join'))
  beside(g,a.home);settle(g)
  assert.match(g.objective().title,/last round/i)
  assert(!speak(g,'lightRadio0'))
  assert(speak(g,'round'))
  for(const s of a.round.sites){beside(g,s);tickRound(g,.1)}
  assert(!speak(g,'lightLamp0'))
  if(ending==='radio'){
    assert(speak(g,'transmit'))
    tickRound(g,31)
  }else assert(speak(g,'deliver'))
  assert.equal(a.round.ending,ending)
  assert.equal(g.objective().title,'First light')
  assert.match(conversation(g),/contactAction:lightRadio0/)
  assert.match(crewTab(g),/First light · 0 \/ 3/)
  return g
}
async function reopen(g){
  const progress=validateSurvivor(structuredClone(g.snapshot()))
  const file=await saveWorld(new World(g.seed),{progress})
  const saved=validateSurvivor((await readWorldSave(file)).progress)
  const restored=start(g.seed,saved)
  assert.deepEqual(restored.partner.firstLight,g.partner.firstLight)
  assert.deepEqual(restored.partner.round,g.partner.round)
  assert.deepEqual(restored.cache[restored.partner.id],g.cache[g.partner.id])
  return restored
}
function radio(g,i){
  assert(speak(g,'lightRadio'+i))
  const j=g.partner.firstLight.job
  g.camYaw=j.bearing*Math.PI/4
  tickFirstLight(g,lockSeconds(g.partner)/2)
  tickFirstLight(g,lockSeconds(g.partner)/2)
  assert.equal(g.partner.firstLight.stops.length,i+1)
}
function lamp(g,i){
  assert(speak(g,'lightLamp'+i))
  const j=lightStop(g.partner,'light')
  assert.equal(j.route,'lamp')
  beside(g,j)
  g.crouch=true;g.tick=6
  tickFirstLight(g,.1)
  assert.equal(g.partner.firstLight.stops.length,i+1)
  assert(!lightStop(g.partner,'light'))
  assert.deepEqual(lightStop(g.partner,'light'+i).p,g.structures.at(-1).p)
  g.crouch=false
}

for(const [index,seed] of seeds.entries()){
  const role=roles[index]
  test(role+' remembers both previous outcomes, each cart and a personal ending after export',async()=>{
    const routes=[[lamp,lamp,lamp],[radio,radio,radio],[lamp,radio,lamp]][index]
    for(const ending of ['radio','relief']){
      let g=chapter(start(seed),ending)
      assert.equal(g.partner.outfit,role)
      assert.equal(windowSeconds(g.partner),38+(index===0?12:0)+(ending==='relief'?10:0))
      assert.equal(lockSeconds(g.partner),10-(index===2?3:0)-(ending==='radio'?2:0))
      assert.equal(radioNoise(g.partner),index===1?28:46)
      const pack=g.cache[g.partner.id]
      g=await reopen(g)
      for(const [i,route] of routes.entries()){
        const messages=conversation(g)
        assert(messages.includes('contactAction:lightLamp'+i))
        assert(messages.includes('contactAction:lightRadio'+i))
        assert(!speak(g,'lightShare'))
        route(g,i)
        assert(!speak(g,'lightLamp'+i)&&!speak(g,'lightRadio'+i))
        g=await reopen(g)
        assert.match(crewTab(g),new RegExp('First light · '+(i+1)+' / 3'))
        assert(!crewTab(g).includes('<Field>'))
      }
      const reward=firstLightEnding(g.partner)
      assert.equal(reward.supply,['markerLamp','lantern','parts'][index])
      assert.equal(g.mood,100)
      assert(g.skills[reward.skill]>=8)
      assert.equal(g.objective().title,reward.title)
      const score=structuredClone(g.skills)
      g.records=[]
      g=await reopen(g)
      assert.equal(g.partner.round.ending,ending)
      assert.equal(g.partner.firstLight.stops.length,3)
      assert(crewTab(g).includes(reward.words))
      assert(conversation(g).includes(reward.words))
      assert.match(crewTab(g),/Two places left at the table/)
      assert(!speak(g,'lightRadio3')&&!speak(g,'lightLamp3'))
      tickFirstLight(g,99)
      assert.deepEqual(g.skills,score)
      assert.deepEqual(g.cache[g.partner.id],pack)
      const cache=g.cache[g.partner.id]={water:24}
      assert.match(conversation(g),/Choose one delivery today/)
      assert.match(conversation(g),/disabled [^>]*data-do="contactAction:lightShare"/)
      assert.match(conversation(g),/Make room first/)
      speak(g,'lightShare')
      assert.equal(g.partner.shared,undefined)
      cache.water=20
      assert.doesNotMatch(conversation(g),/disabled [^>]*data-do="contactAction:lightShare"/)
      speak(g,'lightShare');speak(g,'reserve');speak(g,'share');speak(g,'lightShare')
      assert.match(conversation(g),/More supplies tomorrow/)
      assert.doesNotMatch(conversation(g),/contactAction:(lightShare|reserve)/)
      assert.deepEqual(cache,{water:20,[reward.supply]:1})
      const next=await reopen(g)
      speak(next,'lightShare')
      assert.deepEqual(next.cache[next.partner.id],cache)
      next.clock+=1440
      speak(next,'reserve')
      speak(next,'lightShare')
      assert.equal(next.cache[next.partner.id][reward.supply],1)
      assert.equal(next.cache[next.partner.id][ending==='radio'?'cell':'bandage'],1)
    }
  })
}

test('a missed lamp window calls once, survives a reroute and still accepts a real lamp with a full pack',async()=>{
  let g=chapter(start(),'relief')
  const signal=[]
  g.horde.hear=(p,range)=>signal.push([p,range])
  assert(speak(g,'lightLamp0'))
  const job=lightStop(g.partner,'light')
  assert.deepEqual(g.objective().p,job.p)
  assert(!speak(g,'lightLamp0'))
  tickFirstLight(g,job.remaining-2)
  assert.match(g.objective().hint,/Call in 2 s/)
  g.marker=job.p.slice();g.route=[g.p,g.marker]
  assert(speak(g,'lightMove0'))
  const next=lightStop(g.partner,'light')
  assert(dist2(next.p,job.p)>14**2)
  assert.equal(next.remaining,2)
  assert(!g.marker&&!g.route)
  const pin=g.marker=[-8,-8]
  assert(speak(g,'wait'))
  tickFirstLight(g,10)
  assert.equal(next.remaining,2)
  assert(speak(g,'follow'))
  tickFirstLight(g,2);tickFirstLight(g,10)
  assert.deepEqual(signal,[[g.p,radioNoise(g.partner)]])
  assert.equal(next.remaining,0)
  g=await reopen(g)
  g.horde.hear=()=>assert.fail('repeated call')
  beside(g,next)
  assert.match(g.objective().hint,/Crouch/)
  g.bag.water=6
  fillPockets(g)
  const bag=structuredClone(g.bag)
  g.crouch=true
  g.tick=12
  g.y=4;tickFirstLight(g,1);g.y=0
  g.partner.y=-4;tickFirstLight(g,1);g.partner.y=0
  const cast=g.space.cast
  g.space.cast=()=>.6;tickFirstLight(g,1);g.space.cast=cast
  assert(!g.structures.length)
  const saves=[]
  g.onSave=()=>saves.push(structuredClone(g.snapshot()))
  tickFirstLight(g,1);tickFirstLight(g,1)
  assert.equal(saves.length,1)
  assert.equal(validateSurvivor(saves[0]).partner.firstLight.stops[0].late,true)
  assert.match(crewTab(g),/Driver called for help/)
  assert.match(crewTab(g),/firstLightManifest.*?Nell.*?Home.*?Lev.*?Waiting/)
  assert.deepEqual(g.marker,pin)
  assert.deepEqual(g.bag,bag)
  assert.equal(g.structures.length,1)
  const placed=g.structures[0]
  assert.equal(placed.type,'markerLamp')
  assert.equal(coveringLight(g),placed)
  assert(g.renderObjects().some(o=>o.id===placed.id))
  g.bag.water=1
  assert(g.removeBuild(placed))
  assert(!speak(g,'lightLamp0'))
  assert.equal(g.bag.markerLamp,1)
  g=await reopen(g)
  assert.deepEqual(lightStop(g.partner,'light0').p,placed.p)
  assert(!g.structures.length)
})

test('real listeners hear a late lamp and an open call, with shorter reach for the harbour hand',()=>{
  for(const [seed,route,offset,shouldHear] of [
    [seeds[0],'Radio',34,true],[seeds[1],'Radio',34,false],[seeds[1],'Radio',20,true],
    [seeds[0],'Lamp',34,true],[seeds[0],'Lamp',34,false]
  ]){
    const g=chapter(start(seed))
    // Use an open lane east of spawn. An obstruction would attenuate
    // both signals and hide the harbour hand's shorter reach.
    beside(g,{p:[35,0],y:0})
    assert(speak(g,'light'+route+'0'))
    const j=g.partner.firstLight.job
    g.clock=720;g.volume=0;g.horde.noise=null
    if(route==='Lamp'&&!shouldHear)beside(g,j)
    const z=Object.assign(infected('listener',add(g.p,[0,-1],offset),7),{dormant:true,sight:0,yaw:0,wander:8})
    g.enemies=[z]
    g.camYaw=j.bearing*Math.PI/4
    if(route==='Lamp'&&shouldHear)tickFirstLight(g,j.remaining)
    else{
      g.crouch=route==='Lamp';g.tick=6
      tickFirstLight(g,.1)
      if(g.crouch)assert.equal(g.partner.firstLight.stops.length,1)
    }
    for(let i=0;i<12;i++){g.time+=1/60;g.horde.update(1/60)}
    assert(g.space.cast(z.p,1.2,g.p,.91,.035)>.999)
    assert.equal(z.alert>0,shouldHear,seed+' '+route+' '+offset+' m')
    if(shouldHear)assert.deepEqual(z.memory,g.p)
  }
})

test('at common frame rates each call emits two pulses and lamp windows expire on the last tick',()=>{
  for(const hz of [30,60,120]){
    const g=chapter(start(seeds[2]))
    assert(speak(g,'lightRadio0'))
    const a=g.partner,j=a.firstLight.job
    g.camYaw=j.bearing*Math.PI/4
    const calls=[]
    let frame=0
    g.horde.hear=()=>calls.push(frame)
    const length=lockSeconds(a)*hz
    for(frame=1;frame<=length;frame++){
      tickFirstLight(g,1/hz)
      if(frame===length/2){
        const dial=g.objective().dial
        assert(dial.held&&Math.abs(dial.progress-.5)<1e-8)
      }
    }
    assert.deepEqual(calls,[1,length/2])
    assert.equal(g.objective().dial,undefined)
    assert(speak(g,'lightLamp1'))
    const elapsed=windowSeconds(a)*hz
    for(frame=1;frame<=elapsed;frame++)tickFirstLight(g,1/hz)
    assert.deepEqual(calls,[1,length/2,elapsed])
    assert.equal(a.firstLight.job.remaining,0)
  }
})

test('bearing lock pauses across injury, travel and obstruction without replaying calls',async()=>{
  let g=chapter(start(seeds[1]))
  assert(speak(g,'lightRadio0'))
  const a=g.partner,j=a.firstLight.job
  const bearing=j.bearing*Math.PI/4,limit=lightRules.angle*Math.PI/180
  const heard=[]
  g.horde.hear=(p,n)=>heard.push(n)
  g.camYaw=bearing-limit-.02
  assert.match(g.objective().hint,/Turn right/)
  assert(g.objective().dial.delta>lightRules.angle)
  tickFirstLight(g,3)
  assert.equal(j.lock,0)
  g.camYaw=bearing+limit+.02
  assert.match(g.objective().hint,/Turn left/)
  g.camYaw=bearing+Math.PI*2
  assert.match(g.objective().hint,/^Keep facing [NESW]{1,2} ·/)
  assert(Math.abs(g.objective().dial.delta)<1e-8)
  for(let i=0;i<90;i++)tickFirstLight(g,1/30)
  assert.deepEqual(heard,[28])
  const held=j.lock
  const cast=g.space.cast
  g.space.cast=()=>.21;tickFirstLight(g,4);g.space.cast=cast
  for(const key of ['seat','passenger','swimming','driving','flight','pilot','helm','air','support','board','vault']){
    g[key]=true;tickFirstLight(g,4);g[key]=null
  }
  g.crouch=false;g.swimming=false;g.air=false
  a.health=0;a.follow=false;delete g.bag.bandage
  tickFirstLight(g,100)
  assert.equal(j.lock,held)
  assert.match(g.objective().hint,/supply/)
  assert.match(conversation(g),/contactAction:shelterAid/)
  assert(speak(g,'shelterAid'))
  assert.equal(a.shared,g.day)
  assert.equal(a.memory.rescues,1)
  assert.equal(a.health,48)
  assert(!speak(g,'shelterAid'))
  assert(speak(g,'follow'))
  assert(speak(g,'lightLamp0'))
  assert(speak(g,'lightRadio0'))
  assert.equal(a.firstLight.job.lock,held)
  assert.equal(a.firstLight.job.bearing,j.bearing)
  g.relocate({p:[12800,0],centre:[12800,0],town:'Pine Gate'})
  g.integrate(flat(100,0));g.readyAtSpawn(false,true)
  tickFirstLight(g,20)
  assert.equal(a.firstLight.job.lock,held)
  assert.match(g.objective().hint,/move it/i)
  assert(speak(g,'lightMove0'))
  assert.equal(a.firstLight.job.lock,held)
  g.relocate({p:[0,0],centre:[0,0],town:'Field'})
  g.integrate(flat());g.readyAtSpawn(false,true)
  assert(speak(g,'lightMove0'))
  g=await reopen(g)
  g.horde.hear=(p,n)=>heard.push(n)
  g.camYaw=bearing
  for(let i=0;i<9*60;i++)tickFirstLight(g,1/60)
  assert.deepEqual(heard,[28,28])
  assert.equal(g.partner.firstLight.stops.length,1)
  assert(!g.partner.firstLight.job)
  assert.equal(g.partner.memory.rescues,1)
  assert.equal(g.partner.memory.town,'Field')
})

test('Explore keeps the chapter optional and restores the open-world objective after the last call',()=>{
  const seed='Night shift'
  const g=new Game({seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},{mode:'explore',nonce:71,testKit:false})
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
    const d=flat(x,z)
    if(!x&&!z)d.doors.push({id:'house',name:'Amber Close',kind:'home',out:[0,1],u:[1,0],p:[0,-9],y:0})
    g.integrate(d)
  }
  g.readyAtSpawn(false)
  const a=g.partner
  beside(g,a.post)
  assert(speak(g,'join'))
  beside(g,a.home);settle(g)
  assert(speak(g,'round'))
  for(const s of a.round.sites){beside(g,s);tickRound(g,.1)}
  assert(speak(g,'transmit'))
  tickRound(g,31)
  assert.equal(g.objective().title,'Explore the world')
  assert.match(conversation(g),/contactAction:lightRadio0/)
  g.horde.hear=()=>assert.fail('Explore attracted infected')
  lamp(g,0)
  assert.match(g.objective().title,/First light/)
  radio(g,1);radio(g,2)
  assert.equal(g.objective().title,'Explore the world')
  assert.match(crewTab(g),/A light and a voice/)
  assert.equal(validateSurvivor(structuredClone(g.snapshot())).partner.firstLight.stops.length,3)
})

test('a pocket with no walkable crossing can use the radio without a consumable or a broken marker',()=>{
  const g=chapter(start())
  const around=q=>dist2(q,g.p)>6**2
  const solid=g.space.solid.bind(g.space)
  g.space.solid=(p,...args)=>around(p)||solid(p,...args)
  assert(!speak(g,'lightLamp0'))
  assert.match(g.messages.at(-1).text,/guide this cart by radio/)
  assert.equal(g.partner.firstLight,undefined)
  delete g.bag.radio;delete g.bag.cell
  for(let i=0;i<3;i++)radio(g,i)
  assert.equal(firstLightEnding(g.partner).supply,'lantern')
})

test('a wilderness pack clears the mast, including a hollow old rendezvous with a matching pin',()=>{
  const g=start()
  g.mission.phase=3
  beside(g,{p:add(g.mission.tower,[1,0],2),y:0})
  g.activateRelay()
  const a=g.partner
  assert(dist2(g.mission.tower,a.home.p)>=2.1**2)
  beside(g,a.post)
  assert(speak(g,'join'))
  assert(speak(g,'wait'))
  a.home.p=g.mission.tower.slice()
  const before=structuredClone(g.snapshot())
  for(const same of [true,false]){
    const saved=structuredClone(before)
    saved.marker=same?a.home.p.slice():[6,3]
    const next=start(g.seed,saved)
    assert.deepEqual(saved.partner.home.p,g.mission.tower)
    const mate=next.partner
    assert.equal(mate.id,a.id)
    assert.deepEqual(next.cache[mate.id],g.cache[a.id])
    assert.deepEqual(next.marker,same?mate.home.p:[6,3])
    assert(dist2(mate.home.p,g.mission.tower)>=2.1**2)
    assert(dist2(mate.home.p,g.mission.tower)<9**2)
    beside(next,mate.home)
    assert(canTalk(next,mate))
    settle(next)
    assert(mate.settled)
  }
  const settled=structuredClone(before)
  settled.partner.settled=true
  assert.deepEqual(start(g.seed,settled).partner.home.p,a.home.p)
})

test('unsupported branches, timers, coordinate records and entitlements are rejected on load',()=>{
  const g=chapter(start())
  radio(g,0)
  assert(speak(g,'lightRadio1'))
  const valid=structuredClone(g.snapshot())
  for(const change of [
    f=>f.stops.length=0,f=>f.stops[0].day=0,f=>f.stops[0].p=[2**40,0],f=>f.stops[0].y='high',
    f=>f.stops[0].late=1,f=>f.stops[0].route='constructor',f=>f.stops[0].name='',
    f=>f.stops=Array(4).fill(f.stops[0]),f=>f.stops=Array(3).fill(f.stops[0]),
    f=>f.job.lock=-1,f=>f.job.lock=lockSeconds(g.partner),f=>f.job.bearing=8,f=>f.job.remaining=60,
    f=>f.job.remaining=-.01,f=>f.job.more=true,f=>f.reward='cell',f=>f.job.route=null,
    f=>f.job.p=['east',0],f=>f.job.name='x'.repeat(257),f=>f.job=null
  ]){
    const copy=structuredClone(valid)
    change(copy.partner.firstLight)
    assert.throws(()=>validateSurvivor(copy),/companion/,String(change))
  }
  const earlier=structuredClone(valid)
  delete earlier.partner.round
  assert.throws(()=>validateSurvivor(earlier),/companion/)
  delete earlier.partner.firstLight
  validateSurvivor(earlier)
})

test('only the room owner of a job can advance it, while both players can use its lamp',()=>{
  const dawn=chapter(start())
  const old=checkpoint(dawn,true)
  const room=new SharedState(config)
  const g=start(config.seed,restoreState(config,old.personal,old.shared),room)
  const other=start(config.seed,null,room,'guest')
  room.sync()
  const cmd=menuAction('contactAction','lightLamp0')
  assert(!action(other,cmd))
  assert(canTalk(g,g.partner))
  assert(action(g,cmd))
  assert(!action(g,cmd))
  const client=start()
  client.serverReplica=true
  const tx={},rx={}
  assert(applyFrame(client,wire(makeFrame(g,tx)),rx))
  assert.deepEqual(client.partner.firstLight,g.partner.firstLight)
  delete client.cache[client.partner.id]
  assert.match(conversation(client),/contactAction:lightRadio0/)
  const j=lightStop(g.partner,'light')
  beside(client,j)
  client.crouch=true
  tickFirstLight(client,99)
  assert(!client.structures.length)
  assert.equal(lightStop(client.partner,'light').remaining,j.remaining)
  beside(g,j)
  assert(action(g,{cmd:'key',k:'KeyC'}))
  advance(g,.25)
  room.sync()
  assert.equal(other.structures.length,1)
  assert.equal(other.structures[0],g.structures[0])
  assert(!other.partner?.firstLight)
  assert(!action(g,cmd))
  assert(!action(g,menuAction('contactAction','lightShare')))
  assert(applyFrame(client,wire(makeFrame(g,tx)),rx))
  assert.deepEqual(client.partner.firstLight,g.partner.firstLight)
  const {personal,shared}=wire(room.checkpointGroup())
  validateGroup(config,personal,shared)
  assert.equal(shared.structures.filter(s=>s.type==='markerLamp').length,1)
  assert(!shared.partner&&!personal.guest.partner?.firstLight)
  assert.deepEqual(restoreState(config,personal.host,shared).partner.firstLight,g.partner.firstLight)
  assert.deepEqual(checkpoint(g,true).personal.partner.firstLight,g.partner.firstLight)
})
