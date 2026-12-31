import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {streetPatch} from '../Elsewhere/src/traffic-network.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {add,centerBox,dist,dot,facing,hits,pad,sub,tile,unit} from '../src/geo.js'
import {aircraftKey} from '../src/aircraft.js'
import {armedVehicle,mountPoint} from '../src/mount-core.js'
import {heavyInfected} from '../src/infected-identity.js'
import {militaryPreset} from '../src/wardrobe/distributions.js'
import {panel} from '../src/panels.js'
import {icon} from '../src/icons.js'
import {bindings} from '../src/key-bindings.js'
import {readLocation} from '../src/location.js'
import {visitRun,positionVisit} from '../src/benchmark-camera.js'
import {encounters,chooseEncounter,unpinEncounter,needsPursuit,encounterSlot} from '../src/encounter-visits.js'
import {selectedMetro} from '../src/underworld-visits.js'
import {runId} from '../src/saves.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {standardRules,changeRule} from '../src/world-rules.js'
import {starterSelection} from '../src/wardrobe/identity.js'
import {advance,flat,aimAt} from './fixture.mjs'
import {nightWatch,watchSeconds} from '../src/night-watch.js'
import {planCamp} from '../src/camp-plan.js'
import {doorHandle} from '../src/interaction.js'
import {coveringLight} from '../src/camp-light.js'

const bookmark='#seed=Halcyon&x=0&y=0&z=19'
function setup(){
  return {show(id){this.panelId=id},fitting:{mount(){}},outfit:'female-mechanic',rememberLook:true,
    testKit:false,rules:{...standardRules,learning:2},mode:'survival',seed:'Old seed'}
}

test('direct encounters and the optional survivor picker use closed destinations and separate save identities',()=>{
  for(const key of ['raiders','getaway','nightfall','military','airlift','motorpool','sentinel','gunship']){
    const direct=visitRun(key),params=new URLSearchParams('capture=off&visit='+key)
    assert.equal(direct.visit,key)
    assert.equal(direct.seed,'Halcyon')
    assert.equal(direct.mode,'survival')
    assert.ok(Number.isInteger(direct.nonce))
    assert.equal(encounters.open(setup(),params),false)
    params.set('survivor','choose')
    assert.equal(encounters.open(setup(),params,bookmark),false)
    for(const blocked of [{game:{}},{online:{}},{loading:true},{panelId:'new'}])
      assert.equal(encounters.open({...setup(),...blocked},params),false)
    const app=setup()
    assert.ok(encounters.open(app,params))
    const choice=encounters.selected(app)
    assert.equal(selectedMetro(app),undefined)
    assert.equal(choice.visit,key)
    assert.equal(choice.nonce,undefined)
    assert.deepEqual(choice.point,direct.point)
    direct.point[0]++
    assert.deepEqual(choice.point,visitRun(key).point)
    for(const change of [{point:null},{point:choice.point.slice()},{seed:'Elsewhere'},{mode:'explore'},
      {online:{}},{game:{}},{panelId:'pause'}])assert.equal(encounters.selected({...app,...change}),undefined)
    const original=runId(direct),slot=encounterSlot(direct)
    assert.notEqual(runId({...direct,slot}),original)
    assert.notEqual(encounterSlot({...choice,nonce:direct.nonce}),slot)
    assert.equal(encounterSlot({...direct,saved:{slot}}),undefined)
    assert.equal(encounterSlot({...direct,benchmark:true}),undefined)
    assert.equal(encounterSlot(direct,{}),undefined)
  }
  for(const visit of ['metro-infested','flat','unknown','constructor','__proto__']){
    assert.equal(encounters.run(visit),undefined)
    assert.equal(encounterSlot({visit}),undefined)
    assert.equal(encounters.open(setup(),new URLSearchParams('visit='+visit+'&survivor=choose')),false)
  }
})

function setupPanel(t){
  const host={querySelectorAll:()=>[]}
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{getElementById:()=>host}})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else delete globalThis.document
  })
  return host
}

test('New game marks and announces only the current mode after each choice',t=>{
  const host=setupPanel(t),app={...setup(),panelId:'new'}
  const modes=['survival','horde','explore']
  for(const mode of modes){
    app.mode=mode
    panel(app)
    assert.match(host.innerHTML,/role="group" aria-label="Game mode"/)
    const choices=[...host.innerHTML.matchAll(/<button [^>]*data-do="mode:(\w+)"[^>]*>[\s\S]*?<\/button>/g)]
    assert.deepEqual(choices.map(([,id])=>id),modes)
    for(const [html,id] of choices){
      assert.ok(html.includes(`aria-pressed="${id===mode}"`),id)
      assert.equal(html.includes(icon('check')),id===mode,id)
    }
  }
})

test('the Explore bookmark can switch to either start and back, retaining the edited look, rules and kit',t=>{
  const host=setupPanel(t)
  t.after(()=>bindings.load())
  const app=setup(),link=readLocation(bookmark)
  Object.assign(app,{panelId:'new',link,seed:link.seed,point:link.point,mode:'explore'})
  const look=starterSelection(app)
  panel(app)
  for(const command of ['encounter:nightfall','encounter:raiders','encounter:getaway','encounter:military','metroStart','startSkiff','mode:explore'])
    assert.ok(host.innerHTML.includes('data-do="'+command+'"'),command)
  assert.match(host.innerHTML,/Survival starts · Halcyon/)
  for(const block of [{panelId:'pause'},{loading:true},{mode:'horde'},{game:{}},{online:{}},{fitting:{draft:{}}}]){
    const other={...app,...block}
    assert.equal(chooseEncounter(other,'raiders'),false)
    assert.equal(other.link,link)
  }
  const rules=app.rules
  assert.ok(chooseEncounter(app,'raiders'))
  panel(app)
  assert.match(host.innerHTML,/Raider house · 19 Hartwick Way/)
  assert.match(host.innerHTML,/warn you to leave/)
  assert.match(host.innerHTML,/id="editBody"/)
  assert.match(host.innerHTML,/id="testKit" type="checkbox"\s*>/)
  assert.doesNotMatch(host.innerHTML,/data-do="mode:|id="seed"|data-do="startSkiff"/)
  assert.equal(app.mode,'survival')
  assert.equal(app.rules,rules)
  assert.deepEqual(starterSelection(app),look)
  assert.equal(unpinEncounter(app),'raiders')
  assert.equal(app.mode,'explore')
  assert.equal(app.point,link.point)
  assert.equal(app.link,link)
  app.rules=changeRule(rules,'population','0')
  assert.ok(chooseEncounter(app,'getaway'))
  panel(app)
  assert.equal(app.rules.population,0)
  assert.ok(needsPursuit('getaway',app.rules))
  assert.ok(!needsPursuit('raiders',app.rules))
  assert.match(host.innerHTML,/Getaway · Marham Road/)
  assert.match(host.innerHTML,/class="journey" open/)
  assert.match(host.innerHTML,/data-do="adjustPopulation"/)
  assert.doesNotMatch(host.innerHTML,/data-do="begin"/)
  assert.ok(bindings.assign('use',0,'Numpad8').ok)
  app.rules=changeRule(app.rules,'population','.25')
  panel(app)
  assert.match(host.innerHTML,/data-do="begin"/)
  assert.match(host.innerHTML,/<kbd>Num 8<\/kbd> beside the driver/)
  assert.equal(unpinEncounter(app),'getaway')
  assert.equal(app.rules.learning,2)
  assert.equal(app.rules.population,.25)
  assert.equal(app.point,link.point)
  for(const block of [{mode:'horde'},{game:{}},{online:{}}]){
    panel({...app,...block})
    assert.doesNotMatch(host.innerHTML,/data-do="encounter:/)
  }
})

function start(w,run,nonce,population){
  const g=new Game({seed:run.seed,...chooseSpawn(w,nonce,run.point)},
    {...run,nonce,rules:{...standardRules,population},outfit:'female-mechanic',testKit:false})
  g.firstVisit=run.visit
  g.slot=encounterSlot(run)
  return g
}
function arrive(g,run){
  g.readyAtSpawn(false,true,true)
  assert.equal(g.traffic.cars.size,0)
  assert.equal(g.raids.actors.size,0)
  positionVisit(g,run.visit)
  assert.deepEqual(g.p,run.point)
  assert.equal(g.firstVisit,null)
  assert.equal(g.aim,undefined)
  assert.equal(g.horde.count,g.enemies.length)
  assert.equal(g.testKit,false)
  assert.equal(g.outfit,'female-mechanic')
  const snapshot=g.snapshot()
  validateSurvivor(snapshot)
  assert.equal(snapshot.slot,g.slot)
  assert.equal(runId(snapshot),runId(g))
  assert.equal(snapshot.firstVisit,undefined)
  assert.throws(()=>positionVisit(g,run.visit),/new offline/)
}

test('the two optional vehicle rounds keep Horde separate from Siege and Survival settings',t=>{
  const host=setupPanel(t),app={...setup(),panelId:'new',mode:'horde',siege:true}
  app.rules.population=0
  t.after(()=>bindings.load())
  assert(bindings.assign('mountFire',0,'Numpad7').ok)
  panel(app)
  assert.match(host.innerHTML,/Glenfield · 250 infected/)
  assert.match(host.innerHTML,/id="siege"/)
  assert(!chooseEncounter(app,'military'))
  for(const key of ['sentinel-horde','gunship-horde']){
    const run=visitRun(key),direct=setup()
    assert.equal(run.mode,'horde')
    assert(encounters.open(direct,new URLSearchParams('visit='+key+'&survivor=choose')))
    assert.equal(encounters.selected(direct).mode,'horde')
    assert(!needsPursuit(key,app.rules))
    assert(chooseEncounter(app,key))
    assert.equal(app.siege,false)
    assert.deepEqual(encounters.selected(app).point,run.point)
    panel(app)
    assert(host.innerHTML.includes('data-do="encounter:'+key+'" aria-pressed="true"'))
    assert.match(host.innerHTML,/Clear every infected to win/)
    assert.match(host.innerHTML,/<kbd>Num 7<\/kbd> to fire/)
    assert.match(host.innerHTML,/data-do="begin"/)
    assert.doesNotMatch(host.innerHTML,/id="siege"|adjustPopulation|Explore without infected/)
  }
  assert.equal(unpinEncounter(app),'gunship-horde')
  assert.equal(app.seed,'Old seed')
  assert.equal(app.siege,true)
  assert.equal(app.rules.population,0)
})

test('vehicle rounds in Glenfield use the full connected wave and resume its actual soldiers',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  for(const key of ['sentinel-horde','gunship-horde']){
    const run=visitRun(key),g=start(w,run,31,0)
    const d=land.generate(...run.point.map(tile),0,run.mode,'full',31)
    g.integrate(structuredClone(d))
    g.readyAtSpawn(false,true,true)
    positionVisit(g,key)
    const v=armedVehicle(g),pivot=mountPoint(v)
    assert.equal(!!g.pilot,key==='gunship-horde')
    assert.equal(g.round.size,250)
    assert.equal(g.horde.count,250)
    assert.equal(g.enemies.filter(z=>heavyInfected(z.attire)).length,62)
    assert.equal(g.firstVisit,null)
    assert(!g.militaryStart)
    for(const [i,z] of g.enemies.entries()){
      assert.equal(z.id,'wave/1/'+i)
      assert(z.force&&militaryPreset(z.attire&1023))
      assert(dist(z.p,g.p)>20&&dot(unit(sub(z.p,g.p)),v.u)>.85)
      assert.equal(g.space.cast(pivot.p,pivot.y,z.p,g.space.height(z.p)+1.19,.1,v.id),1)
    }
    advance(g,.68,{mountSight:true,mountAuto:true,mountFire:true,mountHeavy:true,looking:true},36)
    assert(v.mount.kills>0)
    assert.equal(g.horde.count,250-v.mount.kills)
    const saved=JSON.parse(JSON.stringify(g.snapshot()))
    validateSurvivor(saved)
    const copy=new Game({seed:run.seed,...chooseSpawn(w,31,saved.p)},{saved})
    copy.integrate(structuredClone(d))
    copy.readyAtSpawn(true)
    assert.equal(copy.horde.count,g.horde.count)
    assert.equal(armedVehicle(copy).mount.ordnance,v.mount.ordnance)
    const guards=game=>game.enemies.map(z=>[z.id,z.hp,z.attire])
    assert.deepEqual(guards(copy),guards(g))
    assert.throws(()=>positionVisit(copy,key),/new offline/)
  }
})

test('military starts preserve ordinary visits, presence choices and remapped gun controls',t=>{
  const host=setupPanel(t),app={...setup(),panelId:'new'}
  t.after(()=>bindings.load())
  assert(bindings.assign('mountSight',0,'Numpad8').ok)
  app.rules.population=0
  for(const key of ['military','airlift','motorpool','sentinel','gunship']){
    assert(chooseEncounter(app,key))
    panel(app)
    const assault=key==='sentinel'||key==='gunship'
    for(const name of ['sentinel','gunship']){
      assert(host.innerHTML.includes('data-do="encounter:'+name+'" aria-pressed="'+(key===name)+'"'))
    }
    assert.equal(host.innerHTML.includes('data-do="adjustPopulation"'),assault)
    assert.equal(host.innerHTML.includes('data-do="begin"'),!assault)
    if(assault){
      app.rules.population=.25
      panel(app)
      assert(host.innerHTML.includes('data-do="begin"'))
      assert(host.innerHTML.includes((key==='gunship'?9:8)+' infected'))
      assert.match(host.innerHTML,/<kbd>Num 8<\/kbd> to track/)
      app.rules.population=0
    }
  }
  assert.equal(unpinEncounter(app),'military')
  assert.equal(app.seed,'Old seed')
})

test('the motor-pool and airlift hordes charge into view, survive a checkpoint and allow a safe exit',()=>{
  const w=new World('Halcyon'),land=new Land(w),pack=g=>g.enemies.filter(z=>z.id.startsWith('assault/'))
  for(const [key,size] of [['sentinel',32],['gunship',36]]){
    const run=visitRun(key),d=land.generate(...run.point.map(tile),0,'survival',31)
    for(const population of [1,.25,0]){
      const g=start(w,run,31,population)
      g.integrate(structuredClone(d))
      g.readyAtSpawn(false,true,true)
      if(!population){
        assert.throws(()=>positionVisit(g,key),/new offline/)
        assert(!armedVehicle(g)&&!g.enemies.length)
        continue
      }
      positionVisit(g,key)
      const v=armedVehicle(g),pivot=mountPoint(v),attack=pack(g)
      assert.equal(g.board,null)
      assert.equal(v.type==='kestrel',key==='gunship')
      assert(v.modified&&(!g.pilot||g.pilot.airborne&&g.pilot.agl>10))
      assert.equal(attack.length,size*population)
      assert.equal(attack.filter(z=>heavyInfected(z.attire)).length,Math.floor(attack.length/4))
      for(const z of attack){
        const floor=g.space.height(z.p)
        assert(z.force&&militaryPreset(z.attire&1023))
        assert(dist(z.p,g.p)>26&&dot(unit(sub(z.p,g.p)),facing(g.camYaw))>.96)
        assert(!g.space.solid(z.p,floor,.36,1.9))
        assert.equal(g.space.cast(pivot.p,pivot.y,z.p,floor+1.19,.1,v.id),1)
        assert(attack.every(other=>other===z||dist(other.p,z.p)>1.3))
      }
      if(population<1)continue
      advance(g,1,{},30)
      assert(attack.every(z=>dist(z.p,g.p)<dist(z.home,g.p)))
      advance(g,.6,{mountSight:true,mountFire:true},30)
      assert(v.mount.kills>0&&attack.some(z=>z.hp<=0))
      const saved=JSON.parse(JSON.stringify(g.snapshot()))
      validateSurvivor(saved)
      const copy=new Game({seed:run.seed,...chooseSpawn(w,31,saved.p)},{saved})
      copy.integrate(structuredClone(d))
      copy.readyAtSpawn(true)
      assert.equal(armedVehicle(copy).id,v.id)
      assert.equal(armedVehicle(copy).mount.ammo,v.mount.ammo)
      assert.deepEqual(pack(copy).map(z=>[z.id,z.hp]),attack.map(z=>[z.id,z.hp]))
      assert.throws(()=>positionVisit(copy,key),/new offline/)
      if(copy.pilot){
        aircraftKey(copy,'KeyT')
        advance(copy,4,{},30)
        assert(!copy.pilot.airborne)
      }
      copy.interact()
      assert(!copy.pilot&&!copy.driving&&!copy.space.solid(copy.p,copy.y,.32))
    }
  }
})

test('Nightfall offers a new survivor, keeps the current preset and needs infected enabled',t=>{
  const host=setupPanel(t),app={...setup(),panelId:'new'}
  app.rules.population=0
  assert(chooseEncounter(app,'nightfall'))
  panel(app)
  assert.match(host.innerHTML,/Nightfall · 16 Crowood Place/)
  assert.match(host.innerHTML,/data-do="adjustPopulation"/)
  assert.doesNotMatch(host.innerHTML,/data-do="begin"/)
  app.rules.population=.5
  panel(app)
  assert.match(host.innerHTML,/75 seconds before the sunset bell/)
  assert.match(host.innerHTML,/Door boards/)
  assert.match(host.innerHTML,/data-do="begin"/)
  assert.equal(unpinEncounter(app),'nightfall')
  assert.equal(app.seed,'Old seed')
  assert.equal(app.rules.population,.5)
})

test('get inside 16 Crowood Place, light the room, board the entrance and survive the sunset bell',()=>{
  const run=visitRun('nightfall'),w=new World(run.seed),land=new Land(w)
  const g=start(w,run,71,1)
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)g.integrate(land.generate(x,y,0,'survival'))
  arrive(g,run)
  assert.equal(watchSeconds(g,nightWatch(g)),75)
  assert.equal(g.enemies.length,200)
  const door=g.space.get(g.p).doors.find(f=>f.name==='16 Crowood Place')
  assert.equal(g.objective().p,door.p)
  assert.equal(g.bag.board,1)
  assert.equal(g.bag.lantern,1)
  assert(dot(unit(sub(door.p,g.p)),facing(g.camYaw))>.999)
  const step=(s,keys)=>advance(g,s,keys,30)
  step(1.9,{w:true});step(.2)
  aimAt(g,door.p,door.y+1)
  assert.equal(g.prompt.item,door)
  g.interact()
  step(.99)
  assert(g.space.open.has(door.id))
  step(.76,{w:true});step(.25)
  assert.match(g.objective().title,/Close/)
  const turn=g.camYaw,handle=doorHandle(door,1)
  aimAt(g,handle.p,handle.y)
  assert.equal(g.prompt.item,door)
  g.interact()
  step(1.55)
  assert(!g.interaction)
  assert(!g.space.open.has(door.id))
  assert.equal(g.objective().title,'Seal the entrance')
  aimAt(g,door.p,door.y+1)
  assert(g.use('board'))
  assert(g.space.blocked.has(door.id))
  assert.equal(g.objective().title,'Light the room')
  g.camYaw=turn
  assert.equal(planCamp(g,'lantern').reason,'')
  assert(g.use('lantern'))
  assert(coveringLight(g))
  // The lamp prevents arrivals. It leaves anyone who followed us
  // from the street before placement in the world.
  const inLight=()=>g.enemies.filter(z=>coveringLight(g,z.p,g.space.height(z.p))).map(z=>z.id).sort()
  const alreadyThere=inLight()
  assert.equal(g.objective().title,'Survive until dawn')
  const checkpoint=validateSurvivor(structuredClone(g.snapshot()))
  assert.equal(checkpoint.nightfall,true)
  assert(!checkpoint.bag.board&&!checkpoint.bag.lantern)
  assert.throws(()=>validateSurvivor({...checkpoint,nightfall:'true'}),/nightfall/)
  g.clock=nightWatch(g).end-.25
  step(.7)
  assert.equal(g.enemies.length,200)
  assert(g.enemies.some(z=>z.alert>0&&dist(z.memory??z.p,run.point)<2))
  assert.deepEqual(inLight(),alreadyThere)
  step(20)
  assert(!g.dead&&g.health===100)
  assert(g.space.blocked.has(door.id))
  const next=nightWatch(g).end
  g.clock=next-.2
  step(1)
  assert(!nightWatch(g).night)
  assert.doesNotMatch(g.objective().title,/Survive until dawn/)
  assert.equal(g.mission.phase,0)
})

let hartwickBlock
function hartwick(){
  const run=visitRun('raiders'),w=new World(run.seed),g=start(w,run,71,0)
  hartwickBlock??=new Land(w).generate(0,0,0,'survival')
  g.integrate(structuredClone(hartwickBlock))
  arrive(g,run)
  const site=[...g.raids.sites.values()].find(s=>s.door.name==='19 Hartwick Way')
  return {g,site,group:g.raids.groups.get(site.id)}
}

test('the real Hartwick Way sidewalk gives a clear walk to the warning and a choice to retreat',()=>{
  const {g,site:house,group}=hartwick()
  assert.equal(group.members.length,4)
  assert.equal(group.phase,'idle')
  assert.equal(g.enemies.length,0)
  assert.equal(g.traffic.cars.size,0)
  assert.equal(g.space.road(g.p).name,'Hartwick Way')
  const gap=dist(house.p,g.p)
  assert.ok(gap>12&&gap<16)
  assert.ok(dot(unit(sub(house.p,g.p)),facing(g.camYaw))>.999)
  const camera=add(g.p,facing(g.camYaw),-3.65)
  assert.ok(g.space.cast(camera,g.y+1.95,house.p,house.y+1.41,.12,house.door)>.995)
  advance(g,2.6,{w:true},30)
  assert.equal(group.phase,'warn')
  assert.equal(g.health,100)
  advance(g,2.6,{s:true},30)
  assert.equal(group.phase,'idle')
  assert.equal(g.health,100)
})

test('a quiet sidestep at Hartwick loses the scout, who searches the call and secures the house',()=>{
  const {g,site,group}=hartwick(),origin=g.p.slice()
  g.crouch=true
  g.signal()
  let search=false,returned=false
  for(let i=0;i<300;i++){
    advance(g,.1,{d:i<90},30)
    assert(!g.raids.glance&&!g.raids.notice)
    assert(group.members.some(a=>g.space.room(a.p,a.y)===site.room))
    if(group.members.some(a=>a.state==='search'&&dist(a.p,origin)<1.5)){
      assert(g.space.open.has(site.door.id))
      assert.deepEqual(group.trail.p,origin)
      search=true
    }
    if(search&&group.phase==='idle'&&!g.space.open.has(site.door.id)){
      returned=true
      break
    }
  }
  assert(dist(g.p,origin)>10)
  assert(search&&returned)
  assert(group.members.every(a=>!a.shots&&g.space.room(a.p,a.y)===site.room))
})

test('the real Marham Road starts one pursued car before the camera for independent nonces',()=>{
  const run=visitRun('getaway'),w=new World(run.seed)
  const features=w.query(centerBox([-64,-64],176),19)
  for(const nonce of [0,7,4294967295]){
    const g=start(w,run,nonce,nonce?1:.25)
    for(const [i,j] of [[0,0],[0,-1],[-1,-1]]){
      const d=flat(i,j),area=centerBox(d.origin,64),clip=pad(area,48)
      d.streets=streetPatch(features.filter(f=>hits(clip,f.box)),area)
      g.integrate(d)
    }
    g.vehicles.parked={id:'parked',type:'car',model:1,p:[38,-15],u:[1,0],yaw:Math.PI/2,y:0,v:0,hp:100,fuel:30}
    arrive(g,run)
    assert.equal(g.traffic.cars.size,1)
    assert.equal(g.traffic.people.size,0)
    const car=g.traffic.cars.values().next().value
    assert.ok(car.getaway&&car.driverHP>0)
    assert.equal(g.traffic.escape.goal,32)
    assert.ok(dot(unit(sub(car.p,g.p)),facing(g.camYaw))>.92)
    assert.ok(g.enemies.filter(z=>z.group==='chase/'+car.id).length>=12)
    advance(g,5,{},30)
    assert.equal(g.prompt?.action,'carjack')
  }
})
