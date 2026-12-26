import {missionRules} from '../src/mission-rules.js'
import {weight} from '../src/items.js'
import {pinMeeting,separation} from '../src/reunion.js'
import {canTravel} from '../src/transit.js'
import {crewTab} from '../src/contact.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {people,partnerRig,canTalk,findCompany,speak,settle} from '../src/company.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {wound,updatePartner} from '../src/partner.js'
import {toggleFlight} from '../src/flight.js'
import {planVault} from '../src/traversal.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {withinReach} from '../src/vicinity.js'
import {dist,add,line,segDist2,dot,rect} from '../src/geo.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {startingSectors} from '../src/travel-load.js'
import {buildingVisits} from '../src/venues/visits.js'
import {house} from './raid-house.mjs'
import {infected} from '../src/horde.js'
import {advance,world,flat} from './fixture.mjs'

function street(){
  const d=flat()
  d.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
    {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
  return d
}
function parkingSpace(blocked=false){
  const d=street()
  d.vehicles.push({id:'wagon',p:[1.95,-5],yaw:Math.PI,model:1,y:0})
  if(blocked)d.solids.push({a:[3.44,-9],b:[3.44,-1],y:0,h:3,r:.08})
  return d
}
function start(tile=street()){
  const g=world({mode:'explore'},tile)
  g.readyAtSpawn()
  return g
}
test('a radio contact uses a surface address away from both the road and any occupied entrance',()=>{
  const d=flat()
  const address=(id,x,z,y=0,kind='home')=>d.doors.push({id,name:id,kind,p:[x,z],out:[0,1],y})
  address('STAFF ONLY',0,-7,-15,'metro')
  address('cellar',3,-8,-4)
  address('carriageway',0,-12)
  address('pavement',-15,-10)
  d.features.push(line('primary',[[-8,-10],[8,-10]],{highway:'primary',width:6}))
  const g=start(d)
  assert.equal(g.partner.post.name,'pavement')
  const h=world({},house())
  h.mission={phase:4}
  h.raids.update(0)
  const [group]=h.raids.groups.values()
  assert.ok(group)
  findCompany(h)
  assert.ok(h.partner)
  assert.ok(dist(group.p,h.partner.p)>12)
  assert.ok(dist(group.p,h.partner.home.p)>12)
})

test('a fresh building visit leaves the walk to its door free of Talk prompts',()=>{
  for(const name of ['gymnasium','parish']){
    const key='building-'+name,{seed,point,parcel}=buildingVisits.get(key)
    const land=new Land(new World(seed))
    const g=new Game({seed,p:point,centre:point,town:'Town',yaw:0},{mode:'explore',nonce:5})
    g.firstVisit=key
    for(const [i,j] of startingSectors(point))g.integrate(land.generate(i,j,0,'explore'))
    g.readyAtSpawn()
    const door=g.space.nearby(point,'doors',100).find(d=>d.id===parcel)
    const partner=g.partner
    assert.ok(door&&partner,name)
    assert.notEqual(partner.post.id,parcel)
    assert.ok(segDist2(partner.p,point,door.p)>3.27**2,name)
    // The meeting point persists after the initial visit.
    g.firstVisit=null
    findCompany(g)
    assert.equal(g.partner,partner)
  }
})

test('a road-only rendezvous leaves the running lanes clear',()=>{
  const d=flat()
  d.features.push(line('street',[[0,-56],[0,56]],{highway:'primary',width:10}))
  const g=start(d)
  assert.ok(g.partner)
  for(const p of [g.partner.p,g.partner.home.p])assert.ok(g.space.road(p).d>=5.4)
})

test('repair a legacy appointment on a subway door, keeping the survivor and any unrelated waypoint',()=>{
  const d=street(),g=start(d)
  const original=g.partner.id,home=structuredClone(g.partner.home)
  d.doors[0].kind='metro';d.doors[0].y=-14
  const marker=g.marker=[-33,20]
  findCompany(g)
  const t=g.partner
  assert.equal(t.id,original)
  assert.deepEqual(t.home,home)
  assert.equal(g.marker,marker)
  assert.notEqual(t.post.id,'11')
  assert.deepEqual(t.p,t.post.p)
  assert.ok(dist(t.p,[0,-7.18])<32)
  const post=t.post
  t.joined=true
  t.p=[0,-7.18]
  findCompany(g)
  assert.equal(g.partner.post,post)
  assert.deepEqual(g.partner.p,[0,-7.18])
})

test('a restored contact leaves the lane once, taking their own exact meeting pin along',()=>{
  const d=street()
  const road=line('street',[[0,-55],[0,55]],{highway:'primary',width:8})
  const old=start(d)
  old.marker=old.partner.p.slice()
  const saved=structuredClone(old.snapshot())
  const tile=street()
  tile.features.push(road)
  const restored=world({saved,mode:'explore'},tile)
  restored.readyAtSpawn(true)
  assert.ok(restored.space.road(restored.partner.p).d>4.4)
  assert.deepEqual(restored.marker,restored.partner.p)
  assert.deepEqual(old.partner.p,saved.partner.p)
  const post=restored.partner.post
  findCompany(restored)
  assert.equal(restored.partner.post,post)
})

function recruit(tile){
  const g=start(tile)
  advance(g,1.7,{w:true});advance(g,.28)
  assert.equal(g.prompt?.action,'partner')
  assert(speak(g,'join'))
  return [g,g.partner]
}

function afterBroadcast(){
  const g=world({},street())
  g.readyAtSpawn()
  // Start at the end of the relay defence. Answer the call and recruit
  // at the selected address before simulating a Survival encounter.
  g.mission.phase=3
  g.p=add(g.mission.tower,[1,0],1.8)
  g.activateRelay()
  g.p=add(g.partner.p,[0,1],1.6)
  g.updateContext()
  assert.equal(g.prompt?.action,'partner')
  assert(speak(g,'join'))
  return g
}

async function reopen(g,tile=street(),joined=true){
  // Like a worker message, structuredClone preserves invalid undefined
  // fields that a preliminary JSON conversion would silently omit.
  const data=await saveWorld(new World(g.seed),{progress:structuredClone(g.snapshot())})
  const {progress}=await readWorldSave(data)
  assert.equal(progress.partner?.id,g.partner?.id)
  if(g.partner){
    assert.equal(progress.partner.joined,joined)
    assert.deepEqual(progress.partner.p,g.partner.p)
    assert.equal(progress.partner.health,g.partner.health)
    assert.deepEqual(progress.partner.foe,g.partner.foe)
    assert.deepEqual(progress.cache[g.partner.id],g.cache[g.partner.id])
  }
  const restored=world({mode:progress.mode,saved:progress},tile)
  restored.readyAtSpawn(true)
  advance(restored,.3)
  assert(restored.ready&&restored.time>g.time)
  assert.equal(restored.bag.water,g.bag.water)
  return restored
}

test('recruitment and idle companion AI preserve the native Elsewhere export format',async()=>{
  const [g]=recruit()
  advance(g,.3)
  const restored=await reopen(g)
  assert.equal(restored.partner.foe,null)
  assert(speak(restored,'wait'))
  assert(!restored.partner.follow)
})

test('native export and resume keep a companion tracking a nearby infected',async()=>{
  const g=afterBroadcast()
  const z=infected('pursuer',add(g.partner.p,[0,-1],1.12),814,true)
  g.enemies.push(z)
  advance(g,.3)
  assert(g.partner.foe&&dist(g.partner.foe,z.p)<.2)
  const restored=await reopen(g)
  const target=restored.enemies.find(f=>f.id===z.id)
  assert(target?.hp>0)
  assert(restored.partner.foe&&dist(restored.partner.foe,target.p)<.2)
})

test('a companion uses a sidecar, keeps the seat on reload and leaves a solo bicycle for its rider',async()=>{
  for(const key of ['sidecar','outfit','citybike']){
    const d=street(),source=orderVehicle(buildOrder('field crew',key))
    const tile=()=>({...structuredClone(d),cycles:[{...source,p:[1.86,-5],yaw:Math.PI,y:0}]})
    const [g,a]=recruit(tile())
    const v=g.vehicles[source.id]
    assert(v)
    g.drive(v)
    assert.equal(g.driving,v.id)
    advance(g,5)
    if(key==='citybike'){assert(!a.ride);continue}
    assert.equal(a.ride,v.id)
    assert(!a.board&&!a.approach)
    advance(g,.49,{w:true})
    const restored=await reopen(g,tile())
    assert.equal(restored.partner.ride,restored.driving)
    advance(restored,1.2,{jump:true})
    restored.drive(restored.vehicles[v.id])
    advance(restored,.09)
    const friend=restored.partner
    assert(!friend.ride&&!friend.board)
    assert(dist(restored.p,friend.p)>1)
    assert(!restored.space.solid(friend.p,friend.y))
  }
})

test('native export while driving restores the passenger in the same car and allows exit',async()=>{
  const [g,a]=recruit(parkingSpace())
  g.drive(g.vehicles.wagon)
  advance(g,6)
  assert.equal(a.ride,'wagon')
  assert(!a.board&&!a.approach)
  advance(g,.5,{w:true})
  assert(g.speed>0)
  const restored=await reopen(g,parkingSpace())
  assert.equal(restored.driving,'wagon')
  assert.equal(restored.partner.ride,restored.driving)
  assert.deepEqual(restored.partner.p,restored.vehicles.wagon.p)
  advance(restored,2,{jump:true})
  restored.drive(restored.vehicles.wagon)
  advance(restored,3)
  assert(!restored.driving&&!restored.partner.ride&&!restored.partner.board)
})

test('a passing vehicle cannot take a separated follower aboard until the driver pulls up',()=>{
  for(const stop of [false,true]){
    const [g,a]=recruit(parkingSpace())
    const v=g.vehicles.wagon
    g.p=[0,-5];a.p=[-2.5,30];a.velocity=[0,0];a.speed=0
    const at=a.p.slice()
    g.drive(v)
    let near=false,walked=false
    for(let i=0;i<60*(stop?10:4);i++){
      const brake=stop&&g.p[1]>21
      advance(g,1/60,{w:!brake,jump:brake})
      if(!walked&&g.speed>.54){
        if(g.speed>10&&dist(v.p,a.p)<7)near=true
        assert.deepEqual(a.p,at)
        assert(!a.ride&&!a.approach&&!a.board)
      }
      if(a.approach)walked=true
    }
    assert(near)
    assert.equal(walked,stop)
    assert.equal(!!a.ride,stop)
    if(stop)assert.deepEqual(a.p,v.p)
  }
})

test('an immediate launch still takes a present companion when danger skips the driver animation',()=>{
  const [g,a]=recruit(parkingSpace())
  g.horde.pressure=2
  g.drive(g.vehicles.wagon)
  assert(!g.board)
  advance(g,.3,{w:true},20)
  assert(g.speed>1&&a.ride==='wagon'&&!a.board&&!a.approach)
  assert.deepEqual(a.p,g.p)
})

test('native export also works when a wall blocks the route to the passenger door',async()=>{
  const [g,a]=recruit(parkingSpace(true))
  g.drive(g.vehicles.wagon)
  advance(g,2)
  assert.equal(a.ride,'wagon')
  const restored=await reopen(g,parkingSpace(true))
  assert.equal(restored.partner.approach,null)
  assert.equal(restored.partner.ride,'wagon')
  advance(restored,.5,{w:true})
  assert(restored.speed>0)
  assert.deepEqual(restored.partner.p,restored.vehicles.wagon.p)
})

test('a downed companion still needs a bandage after native export and resume',async()=>{
  const g=afterBroadcast()
  for(let i=0;i<8;i++){
    wound(g,g.partner)
    advance(g,1.4)
  }
  assert.equal(g.partner.health,0)
  const restored=await reopen(g)
  assert.equal(restored.partner.health,0)
  assert(!restored.partner.follow)
  const before=restored.bag.bandage
  assert(speak(restored,'aid'))
  assert.equal(restored.partner.health,48)
  assert.equal(restored.bag.bandage,before-1)
})

test('native export before the broadcast resumes without adding a companion',async()=>{
  const g=world({},street())
  g.readyAtSpawn()
  advance(g,.3)
  assert(!g.partner)
  const restored=await reopen(g)
  assert(!restored.partner)
  assert.equal(restored.mission.phase,0)
  advance(restored,.5,{w:true})
  assert(dist(restored.p,g.p)>0)
})

test('the broadcast picks a different rig and an actual address, including in an older save',()=>{
  const g=start(),a=g.partner
  assert.equal(a.post.name,'Eleven')
  assert.equal(a.home.name,'Twelve')
  assert.equal(a.outfit,partnerRig(g.seed,g.outfit))
  assert.notEqual(a.outfit,g.outfit)
  g.mode='survival';g.partner=null
  g.mission={phase:3,tower:[5,5],y:0}
  findCompany(g)
  assert(!g.partner)
  g.activateRelay()
  assert(g.partner&&g.objective().title.includes(g.partner.name))
  const save=g.snapshot();delete save.partner
  const restored=world({mode:'survival',saved:save})
  restored.readyAtSpawn(true)
  assert.equal(restored.partner.name,g.partner.name)
  g.mode='horde';g.partner=null
  findCompany(g)
  assert(!g.partner)
})
test('water is spent once and both survivors have to reach the rendezvous',()=>{
  const [g,a]=recruit()
  assert.equal(g.bag.water,1)
  speak(g,'join')
  assert.equal(g.bag.water,1)
  assert(canTalk(g,a))
  assert(speak(g,'wait'))
  g.p=a.home.p.slice()
  advance(g,.4)
  assert(!a.settled)
  assert(!speak(g,'follow'))
  a.p=add(g.p,[1,0],1.8)
  settle(g)
  assert(a.settled)
  assert.equal(g.cache[a.id].kit,1)
  speak(g,'share')
  const after=JSON.stringify(g.cache[a.id])
  speak(g,'share');settle(g)
  assert.equal(JSON.stringify(g.cache[a.id]),after)
  const save=JSON.parse(JSON.stringify(g.snapshot()))
  const restored=world({mode:'explore',saved:save})
  restored.readyAtSpawn(true)
  assert.equal(restored.partner.shared,restored.day)
  assert.deepEqual(restored.cache[a.id],g.cache[a.id])
  assert.equal(restored.partner.follow,false)
})
test('a waiting recruit steps clear of a sprint and returns to the same address after a mid-step save',async()=>{
  for(const hz of [24,60,120]){
    const g=start(),a=g.partner
    const post=structuredClone(a.post)
    g.p=add(post.p,[0,1],2.1)
    g.camYaw=0
    let closest=Infinity,during
    for(let i=0;i<hz*1.5;i++){
      advance(g,1/hz,{w:true,run:true},hz)
      closest=Math.min(closest,dist(g.p,a.p))
      if(!during&&dist(post.p,a.p)>.24)during=await reopen(g,street(),false)
    }
    assert(closest>.67)
    // On the landing frame speed still reports the length of that step.
    advance(g,1/hz,{},hz)
    assert.deepEqual(a.p,post.p)
    assert.deepEqual(a.post,post)
    assert.equal(a.speed,0)
    assert(during)
    advance(during,1.8,{w:true,run:true},hz)
    assert.deepEqual(during.partner.p,post.p)
    assert.deepEqual(during.partner.post,post)
  }
})
test('a recruit stays out of walls and yields on the only open side',()=>{
  for(const sign of [1,-1]){
    const d=street()
    d.solids.push({a:[sign*.71,-10],b:[sign*.71,-5],r:.08,y:0,h:2.3})
    const g=start(d),a=g.partner
    g.p=add(a.post.p,[0,1],2.1)
    g.shoulder=-sign
    advance(g,.38,{w:true,run:true})
    assert((a.p[0]-a.post.p[0])*sign<-.4)
    assert(!g.space.solid(a.p,a.y,.29,1.74))
    advance(g,1.26,{w:true,run:true})
    assert.deepEqual(a.p,a.post.p)
  }
})
test('a companion stays on the near shoulder during a reversal and uses the clear side of a wall',()=>{
  for(const hz of [24,60,120])for(const sign of [-1,1]){
    const [g,a]=recruit()
    g.p=[0,0];g.camYaw=g.yaw=0
    a.p=[sign*1.34,1.36];a.side=sign
    for(let i=0;i<2*hz;i++){
      advance(g,1/hz,{s:true,run:true},hz)
      assert(dist(a.p,g.p)>.81)
      assert(a.p[0]*sign>.86)
    }
    const streetTile=street()
    streetTile.solids.push({a:[sign*1.19,-14],b:[sign*1.19,-1.2],r:.08,y:0,h:2.3})
    const [h,b]=recruit(streetTile)
    h.p=[0,0];h.camYaw=h.yaw=0
    b.p=[sign*1.34,1.36];b.side=sign
    advance(h,1.7,{w:true,run:true},hz)
    assert(b.p[0]*sign<-.91)
    assert(dist(b.p,h.p)<2.9)
  }
})
test('the companion keeps pace, stays put on request and travels when close',()=>{
  const [g,a]=recruit()
  advance(g,4.6,{s:true,run:true})
  assert(dist(g.p,a.p)>1&&dist(g.p,a.p)<3.5)
  advance(g,2.61,{d:true})
  advance(g,1)
  assert(canTalk(g,a))
  speak(g,'wait')
  const at=a.p.slice()
  advance(g,1,{w:true})
  assert(dist(at,a.p)<.01)
  g.p=add(a.p,[1,0],1)
  speak(g,'follow')
  g.relocate({town:'Next',p:[128,0]})
  g.integrate(flat(1));g.readyAtSpawn(false,true)
  assert(a.follow&&dist(a.p,g.p)<3)
  assert.deepEqual(a.trail,[])
})
test('narrow gates and bridge approaches keep a moving pair in step on dry ground',()=>{
  for(const bridge of [false,true])for(const hz of [24,60,120])for(const run of [false,true]){
    const d=street()
    if(!bridge)for(let z=-5;z>=-25;z-=4)for(const sign of [-1,1])
      d.solids.push({a:[sign*.78,z],b:[sign*21,z],r:.08,h:2.15,y:0})
    const [g,a]=recruit(d)
    if(bridge)g.space.water=([x,z])=>z<-2&&z>-22&&Math.abs(x)>.78
    g.p=[0,0];g.velocity=[0,0];g.speed=0;g.camYaw=g.yaw=0
    a.p=[1.51,1.4];a.velocity=[0,0];a.yaw=0
    const why=[bridge?'bridge':'gates',hz,run?'run':'walk'].join(' ')
    for(let k=0;k<12*hz&&g.p[1]>-28;k++){
      const prev=a.velocity
      advance(g,1/hz,{w:true,run},hz)
      assert(!g.space.water(a.p,a.y)&&!g.space.solid(a.p,a.y,.29,1.65),why)
      assert(dist(a.p,g.p)>.9&&dist(a.p,g.p)<2.84,why)
      if(g.p[1]<-2){
        assert(a.speed>1&&dot(a.velocity,prev)>0,why+' reversed or stopped')
        assert(dist(a.velocity,prev)*hz<180,why+' snapped to a new direction')
      }
    }
    assert(g.p[1]<=-28&&canTalk(g,a),why)
  }
})

test('a closing gate at a retained turn consumes the trail once and a climb still honours its cap',()=>{
  const d=street()
  d.solids.push({a:[10.43,-24],b:[10.43,24],r:.08,h:2.2,y:0,door:'gate'},
    {a:[-6,-12],b:[6,-12],r:.08,h:.87,y:0,fence:true})
  const [g,a]=recruit(d)
  g.p=[11,0];g.velocity=[0,0];g.speed=0
  a.p=[10,0];a.velocity=[0,0];a.trail=[9.04,9.36,9.68,10].map(x=>({p:[x,0],y:0}))
  updatePartner(g,1/60)
  assert.deepEqual(a.trail.map(t=>t.p),[g.p])
  assert.deepEqual(a.p,[10,0])
  g.space.open.add('gate');g.navVersion++
  g.p=[14,0];advance(g,2)
  assert(a.p[0]>11&&canTalk(g,a))
  g.p=[0,-11.25];g.vault=planVault(g.space,g.p,0,[0,-1])
  assert(g.vault)
  a.stagger=.46
  a.trail=Array.from({length:320},(_,k)=>({p:[0,69-k*.25],y:0}))
  updatePartner(g,1/60)
  assert.equal(a.trail.length,320)
  assert.deepEqual(a.trail.at(-1).over,g.vault.u)
})

test('a hit at the crest of a vault resolves on a reachable surface after native reload',async()=>{
  const tile=()=>{
    const d=street()
    d.solids.push({a:[-6,-12],b:[6,-12],r:.08,h:.87,y:0,fence:true})
    return d
  }
  const [g,a]=recruit(tile())
  a.p=[0,-11.25];g.p=[0,-14]
  const plan=a.vault=planVault(g.space,a.p,0,[0,-1])
  assert(plan)
  advance(g,1/3)
  assert(g.space.solid(a.p,a.y,.29,1.65))
  a.health=14;wound(g,a)
  assert(!canTalk(g,a))
  const resumed=await reopen(g,tile())
  advance(resumed,1)
  const friend=resumed.partner
  assert(!friend.vault&&!friend.descent&&!friend.air&&!friend.follow)
  assert.deepEqual(friend.p,plan.land)
  assert(!resumed.space.solid(friend.p,friend.y,.29,1.65))
  assert(speak(resumed,'aid'))
  assert.equal(friend.health,48)
})

test('followers choose a second landing on fences and car roofs or wait for a narrow one',()=>{
  for(const kind of ['fence','slot','roof','pickup']){
    const d=street()
    const car=['roof','pickup'].includes(kind)
    if(car)d.vehicles.push({id:'car',p:[0,-13.62],model:kind==='pickup'?3:0,y:0,yaw:Math.PI/2})
    else d.solids.push({a:[-7,-12.65],b:[7,-12.65],r:.055,h:kind==='slot'?.91:1.98,y:0,fence:true})
    if(kind==='slot')for(const x of [-.73,.73])
      d.solids.push({a:[x,-9],b:[x,-18],r:.07,h:2.5,y:0})
    const [g,a]=recruit(d)
    g.p=[0,-12];g.velocity=[0,0];g.yaw=g.camYaw=0
    a.p=[0,-10.52];a.velocity=[0,0];a.trail=[]
    let vaulted=false
    for(let i=0;i<420;i++){
      advance(g,1/60,{jump:i===0,w:i>=180&&i<300})
      if(i===0)assert(g.vault,kind)
      if(a.vault)vaulted=true
      if(Math.abs(g.y-a.y)<.8)assert(dist(g.p,a.p)>.57,kind)
      if(!a.vault&&!a.support&&!a.descent)assert(!g.space.solid(a.p,a.y,.289,1.65),kind)
      if(i===179){
        assert.equal(vaulted,kind!=='slot',kind)
        if(car)assert(g.support==='car'&&a.support==='car')
      }
    }
    assert(vaulted&&!a.support&&!a.descent&&!a.vault&&canTalk(g,a),kind)
  }
})

test('a companion keeps their footing on a broad planter through a saved climb and a saved drop',async()=>{
  const tile=()=>{
    const d=street(),shape=rect([0,-13.7],[1,0],4.32,2.21)
    for(let i=0;i<4;i++)d.solids.push({shape,a:shape[i],b:shape[(i+1)%4],r:.055,y:0,h:1.23})
    return d
  }
  const [g,a]=recruit(tile())
  g.p=[0,-12];g.velocity=[0,0];g.yaw=g.camYaw=0
  a.p=[0,-10.52];a.velocity=[0,0];a.trail=[]
  for(let i=0;i<120;i++){
    advance(g,1/60,{jump:i===0})
    if(!g.vault&&a.vault?.prop)break
  }
  assert(a.vault?.prop&&g.y===1.23)
  const top=await reopen(g,tile()),friend=top.partner
  advance(top,1.4)
  assert(!friend.air&&!friend.vault&&friend.y===top.y&&top.y===1.23)
  assert(dist(top.p,friend.p)>.57&&canTalk(top,friend))
  for(let i=0;i<180&&!friend.air;i++){
    advance(top,1/60,{w:true})
    assert(!top.space.solid(friend.p,friend.y,.289,1.65))
  }
  assert(friend.air&&friend.vertical<0&&friend.y>1&&!canTalk(top,friend))
  const off=await reopen(top,tile())
  advance(off,1.2,{w:true})
  assert(!off.partner.air&&!off.partner.vertical&&!off.partner.y&&canTalk(off,off.partner))
  assert(off.partner.p[1]<-15.2&&!off.space.solid(off.partner.p,0,.29,1.65))
})

test('flight carries only reachable followers and clears obsolete support on a dry or wet landing',()=>{
  for(const situation of ['wall','gate','other storey','coast','water']){
    const d=street()
    if(['wall','gate'].includes(situation))
      d.solids.push({a:[-.81,-40],b:[-.81,40],r:.08,h:2,y:0,door:'gate'})
    const [g,a]=recruit(d)
    const away=['gate','other storey'].includes(situation)
    g.p=[0,0];g.camYaw=0
    a.p=situation==='gate'?[-2,0]:[1,0]
    a.y=situation==='other storey'?3.12:0
    if(situation==='water')g.space.water=([,z])=>z<-4
    if(situation==='coast')g.space.water=([x,z])=>x<-.34&&z<-4
    const before=a.p.slice(),pack=structuredClone(g.cache[a.id])
    if(!away)Object.assign(a,{attack:.92,stagger:.2,foe:[1,-1],support:'lorry',air:true,vertical:-1,
      descent:{start:a.p.slice(),y:1.11,land:[1,2],floor:0,retain:false,vertical:-1,duration:.45,progress:.06}})
    toggleFlight(g)
    assert.equal(g.flight.crew,!away,situation)
    advance(g,.42,{w:true});toggleFlight(g)
    assert(!g.flight)
    if(away){assert.deepEqual(a.p,before);continue}
    assert(!a.attack&&!a.stagger&&!a.foe&&!a.air&&!a.descent&&!a.support)
    assert.equal(a.immersion,situation==='water'?1:0)
    for(let i=0;i<45;i++){
      advance(g,1/60)
      assert(dist(a.p,g.p)>.75&&dist(a.p,g.p)<2.4,situation)
      assert.equal(!!g.space.water(a.p,a.y),situation==='water')
      assert(g.space.cast(g.p,g.y+1,a.p,a.y+1,.12)>.99)
    }
    assert.deepEqual(g.cache[a.id],pack)
  }
})
test('a passenger walks around the car, opens the other door and exits on the other side',()=>{
  for(let k=0;k<4;k++){
    const [g,a]=recruit()
    const car=g.vehicles.wagon={id:'wagon',u:[1,0],yaw:Math.PI/2,p:[0,0],y:0,model:k,v:0,hp:100,fuel:18}
    g.p=[0,1.88];a.p=[0,3.41];g.speed=0
    g.reindex();g.drive(car)
    assert(g.driving)
    advance(g,.15)
    assert(a.approach?.length)
    let opened=false
    for(let i=0;i<370;i++){
      advance(g,1/60)
      if(a.board?.door>.5){assert.equal(a.board.side,-1);opened=true}
    }
    assert(opened)
    assert.equal(a.ride,'wagon')
    assert(!a.board)
    assert.deepEqual(a.p,car.p)
    g.drive(car)
    advance(g,.81)
    assert.equal(a.board.side,-1);assert.equal(g.board.side,1)
    assert(a.board.door>.2&&g.board.door>.2)
    advance(g,1.73)
    assert(!a.board&&!a.ride)
    assert(dist(a.p,g.p)>1)
  }
})
test('a friend can intercept an infected, go down and accept a bandage',()=>{
  const [g,a]=recruit()
  const z=infected('test',add(a.p,[0,-1],1.12),814,true)
  z.hp=27
  a.yaw=0;g.enemies.push(z)
  advance(g,1.54)
  assert(z.hp<=0)
  assert.equal(g.stats.assists,1)
  assert.equal(g.stats.kills,0)
  g.p=add(a.p,[1,0],1.5)
  for(let n=0;n<8;n++){wound(g,a);g.time+=2}
  assert.equal(a.health,0)
  assert(!a.follow)
  const before=g.bag.bandage
  speak(g,'aid')
  assert(a.health>0)
  assert.equal(g.bag.bandage,before-1)
})

test('a locked route survives native reload and opening it reunites the same injured crew member',async()=>{
  function tile(){
    const d=street()
    d.solids.push({a:[4,-36],b:[4,36],y:0,h:2.4,r:.08,door:'mill-gate',fence:true})
    return d
  }
  const [g,a]=recruit(tile())
  a.p=[0,0];a.y=0;a.health=61;a.stuck=3
  g.p=[8,0];g.y=0
  const request={minutes:5}
  const check=game=>{
    assert.match(canTravel(game,request),/gate/)
    assert.match(crewTab(game),/Find a meeting point/)
    assert.equal(separation(game,true).kind,'gate')
    assert.ok(pinMeeting(game))
    assert.ok(game.marker[0]>4&&game.marker[0]<5,game.marker.join())
    assert.ok(!game.space.solid(game.marker,0,.33,1.74))
  }
  check(g)
  const items=structuredClone(g.cache[a.id])
  const restored=await reopen(g,tile())
  check(restored)
  restored.space.open.add('mill-gate')
  advance(restored,3)
  const friend=restored.partner
  assert.equal(canTravel(restored,request),'')
  assert.equal(separation(restored),null)
  assert.equal(friend.id,a.id)
  assert.equal(friend.health,61)
  assert.equal(friend.outfit,a.outfit)
  assert.deepEqual(restored.cache[a.id],items)
  assert.ok(canTalk(restored,friend),friend.p.join())
})

test('older optional motion fields and personal supplies survive the first exchange and next save',async()=>{
  const [g,a]=recruit()
  const saved=structuredClone(g.snapshot())
  for(const key of ['speed','stagger','attack','wait','immersion','damp'])delete saved.partner[key]
  saved.partner.bag={soda:1}
  delete saved.cache[a.id]
  saved.partner.settled=true
  function resume(s){
    const next=world({mode:'explore',saved:validateSurvivor(s)},street())
    next.readyAtSpawn(true);advance(next,.45)
    assert(Number.isFinite(next.partner.y))
    validateSurvivor(structuredClone(next.snapshot()))
    return next
  }
  const next=resume(structuredClone(saved))
  speak(next,'share')
  const supplies={soda:1,[people[a.outfit].supply]:1}
  assert.equal(next.partner.shared,next.day)
  assert.deepEqual(next.cache[a.id],supplies)
  const resumed=await reopen(next)
  speak(resumed,'share')
  assert.deepEqual(resumed.cache[a.id],supplies)
  // The current storage record wins even if every item has been removed.
  saved.cache[a.id]={}
  const empty=resume(saved)
  speak(empty,'packs')
  assert.deepEqual(empty.cache[a.id],{})
})

test('a legacy full pack overflows once within reach when a low obstacle covers its address',async()=>{
  const tile=()=>{
    const d=street()
    d.solids.push({a:[35,-27.18],b:[39,-27.18],r:.18,h:.7,y:0})
    return d
  }
  const [g,a]=recruit()
  const saved=structuredClone(g.snapshot())
  saved.partner.bag={water:24}
  delete saved.cache[a.id]
  const next=world({mode:'explore',saved:validateSurvivor(saved)},tile())
  next.readyAtSpawn(true)
  next.p=[37,-26.01];next.partner.p=[37,-25]
  const keys=new Set(Object.keys(next.cache))
  settle(next);settle(next);speak(next,'share')
  assert(next.partner.settled)
  assert.notEqual(next.partner.shared,next.day)
  assert.deepEqual(next.cache[a.id],{water:24})
  const overflow=next.drops.filter(f=>!keys.has(f.id))
  assert.equal(overflow.length,1)
  const [bag]=overflow
  assert(withinReach(next,bag)&&!next.space.solid(bag.p,bag.y,.32,1.65))
  assert.deepEqual(next.cache[bag.id],missionRules.lostPack.reward)
  const restored=await reopen(next,tile())
  assert(withinReach(restored,restored.drops.find(f=>f.id===bag.id)))
  assert.deepEqual(restored.cache[bag.id],missionRules.lostPack.reward)
})

for(const [outfit,trade] of Object.entries(people)){
  test(trade.trade+' keeps overflow, a daily supply and aid eligibility across midnight and a rescue',async()=>{
    const [g,a]=recruit()
    a.outfit=outfit
    a.name=trade.names[0]
    assert(speak(g,'wait'))
    g.p=a.home.p.slice()
    a.p=add(g.p,[1,0],1.7)
    // Twenty-four sealed bottles use exactly 12 kg. Every recovered
    // item needs the same reachable overflow bag, even on repeat visits.
    g.cache[a.id]={water:24}
    assert.equal(weight(g.cache[a.id]),missionRules.lostPack.capacity)
    const before=new Set(Object.keys(g.cache))
    settle(g);settle(g)
    assert.equal(a.settled,true)
    const added=Object.keys(g.cache).filter(id=>!before.has(id))
    assert.equal(added.length,1)
    const spill=added[0]
    assert.deepEqual(g.cache[spill],missionRules.lostPack.reward)
    const drop=g.drops.find(d=>d.id===spill)
    assert.ok(drop&&dist(drop.p,g.p)<.5)
    assert.ok(!g.space.solid(drop.p,g.y,.31,1.65))
    g.clock=1439
    speak(g,'share')
    assert.notEqual(a.shared,g.day)
    assert.deepEqual(g.cache[a.id],{water:24})
    g.cache[a.id].water=20
    speak(g,'share');speak(g,'share')
    const stock=trade.supply
    assert.equal(g.cache[a.id][stock],1)
    assert.equal(a.shared,g.day)
    // The next day is an entitlement, not an automatic inventory grant.
    assert.ok(g.advance(2,'rest'))
    assert.equal(g.day,2)
    assert.equal(g.cache[a.id][stock],1)
    a.health=14;a.shield=0
    wound(g,a)
    assert.equal(a.health,0)
    speak(g,'share')
    assert.equal(g.cache[a.id][stock],1)
    const next=await reopen(g)
    const crew=next.partner
    assert.equal(crew.health,0)
    assert.equal(crew.shared,1)
    assert.ok(canTalk(next,crew))
    next.bag.bandage=1
    assert.ok(speak(next,'aid'))
    assert.equal(crew.health,48)
    assert.ok(!next.bag.bandage)
    if(stock==='service'){
      // Two 1.12 kg repair kits cannot fit with ten kilograms of water.
      // A second refusal must still allow a retry later the same day.
      speak(next,'share')
      assert.equal(crew.shared,1)
      assert.equal(next.cache[crew.id][stock],1)
      next.cache[crew.id].water--
    }
    speak(next,'share');speak(next,'share');settle(next)
    assert.ok(weight(next.cache[crew.id])<=missionRules.lostPack.capacity)
    assert.equal(crew.shared,2)
    assert.equal(next.cache[crew.id][stock],2)
    assert.deepEqual(next.cache[spill],missionRules.lostPack.reward)
    const reloaded=await reopen(next)
    speak(reloaded,'share')
    assert.equal(reloaded.cache[crew.id][stock],2)
    assert.deepEqual(reloaded.cache[spill],missionRules.lostPack.reward)
    assert.equal(reloaded.partner.health,48)
  })
}
