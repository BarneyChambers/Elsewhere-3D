import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance} from './fixture.mjs'
import {partition} from '../tools/population-grid.mjs'
import {CoopWorld} from '../src/coop-world.js'
import {SharedState} from '../src/shared-state.js'
import {infected} from '../src/horde.js'
import {facing} from '../src/geo.js'
import {receiveShot} from '../src/raider-ai.js'
import {recentHits,hurtSurvivor} from '../src/after-action.js'
import {incomingHit,currentHits,impactFrame,validImpactFrame} from '../src/incoming-hit.js'
import {impactGroups,showImpacts} from '../src/impact-view.js'
import {activeDrains,damageAdvice,bleedingHint} from '../src/damage-guide.js'
import {quickAid,quickAidItem,useAction,useHeld} from '../src/action-bar.js'
import {bindings,keyName} from '../src/key-bindings.js'
import {displayDefaults,loadDisplay} from '../src/display-options.js'
import {settingsContent} from '../src/panels.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {makeFrame,applyFrame,encodeFrame} from '../src/server-frame.js'

const attacker=p=>({id:'distant-source',p,role:'guard',hp:100,gun:'warden',seed:8,yaw:0,y:0})
const wire=f=>JSON.parse(JSON.stringify(f))
const car=()=>({id:'estate',type:'car',p:[0,0],y:0,yaw:0,u:facing(0),model:0,v:0,hp:100,fuel:96,modified:true})
function screen(g,settings={}){
  const html={},spoken=[]
  function show(hidden){
    return showImpacts(g,settings,(id,text)=>{
      html[id]=text
      if(id==='impactNotice'&&text)spoken.push(text)
    },hidden)
  }
  return {show,html,spoken,settings}
}

test('all eight bearings follow the camera, without following the attacker or storing its position',()=>{
  const names=['Ahead','Front right','Right','Rear right','Behind','Rear left','Left','Front left']
  for(const [side,name] of names.entries()){
    const g=world(),a=attacker(facing(side*Math.PI/4))
    g.bite(a)
    const h=currentHits(g)[0]
    assert.equal(h.side,side)
    assert.equal(h.loss,Math.round((100-g.health)*10))
    assert.equal(h.kind,'bite')
    assert.deepEqual(Object.keys(h).sort(),['at','clock','id','kind','loss','side'])
    assert.equal(impactGroups(g,{})[0].direction,name)
    const compass=impactGroups(g,{captionDirection:1})[0].direction
    a.p[0]+=124
    g.camYaw=side*Math.PI/4
    assert.equal(impactGroups(g,{})[0].direction,'Ahead')
    assert.equal(impactGroups(g,{captionDirection:1})[0].direction,compass)
    assert.equal(impactGroups(g,{captionDirection:2})[0].direction,'')
    assert.equal(impactGroups(g,{captionDirection:2})[0].sector,-1)
    assert.equal(currentHits(g)[0].side,side)
  }
})

test('a local hit uses the camera sector at contact even when the compass rounds the other way',()=>{
  const g=world(),ui=screen(g)
  const rad=x=>x*Math.PI/180
  for(let side=0;side<8;side++)for(const [yaw,source,expected] of [[25,20,0],[25,60,1],[20,-15,7]]){
    g.camYaw=rad(yaw+45*side)
    g.time+=5
    incomingHit(g,'shot',facing(rad(source+45*side)),9)
    const hit=currentHits(g)[0]
    assert.equal(impactGroups(g,{})[0].sector,expected)
    assert.equal(impactFrame(g,{},true)[0][3],hit.side)
    ui.show()
    const count=ui.spoken.length
    g.camYaw+=Math.PI/2
    assert.equal(impactGroups(g,{})[0].sector,(expected+6)%8)
    ui.show()
    assert.equal(ui.spoken.length,count)
  }
})

test('two guard outcomes from one side leave a fresh second threat visible with text alone',()=>{
  const g=world(),ui=screen(g,{motion:false,mute:true,flashMode:1,captionMode:0,impactMode:1})
  incomingHit(g,'shot',[1,0],24)
  incomingHit(g,'bite',[0,-1],8)
  incomingHit(g,'biteStun',[0,-1],6)
  ui.show()
  assert.match(ui.html.impacts,/Infected hit ×2.*Ahead.*−14 HP.*Raider shot.*Right.*−24 HP.*Staggered/)
  assert.doesNotMatch(ui.html.impacts,/svg/)
  assert.match(ui.html.impactNotice,/Lost 14 health.*Right.*Lost 24 health/)
  g.time+=.8
  incomingHit(g,'guard',[0,-1])
  ui.show()
  assert.match(ui.html.impacts,/Infected hit ×2.*Raider shot.*Right/)
  assert.match(ui.html.impactNotice,/1 more contact/)
  ui.settings.captionDirection=2
  ui.show()
  assert.doesNotMatch(ui.html.impacts+ui.html.impactNotice,/Ahead|Right|rotate/)
})

test('gunfire, flames, blasts and self impacts use applied damage and never invent a bearing',()=>{
  const g=world({testKit:false})
  assert(receiveShot(g,attacker([3,0]),16))
  assert.equal(currentHits(g)[0].kind,'shot')
  assert.equal(currentHits(g)[0].side,2)
  assert.equal(currentHits(g)[0].loss,Math.round((100-g.health)*10))
  const fire=world()
  fire.effects.flying.push({p:[0,0],y:0,source:'fw154',age:0,stage:'zone'})
  fire.effects.update(fire,.05)
  assert.equal(currentHits(fire)[0].kind,'fire')
  assert.equal(currentHits(fire)[0].side,-1)
  const burn=screen(fire)
  burn.show()
  assert.doesNotMatch(burn.html.impacts,/svg/)
  assert.match(burn.html.impacts,/Leave the flames/)
  const blast=world()
  blast.effects.detonate(blast,{p:[2,0],y:0,source:'grenade'})
  assert.equal(currentHits(blast)[0].kind,'blast')
  hurtSurvivor(blast,1,'Aircraft impact',null,'lark')
  assert.equal(currentHits(blast).at(-1).side,-1)
  assert.equal(currentHits(blast).at(-1).kind,'air')
})

test('a dodge, invulnerability, prediction or an untouched owner creates no contact',()=>{
  for(const options of [{mode:'explore'},{benchmark:true}]){
    const g=world(options)
    g.bite(attacker([0,-1]))
    assert.equal(currentHits(g),undefined)
  }
  const g=world()
  g.evading={progress:.35}
  g.bite(attacker([0,-1]))
  assert(!receiveShot(g,attacker([3,0]),16))
  assert.equal(currentHits(g),undefined)
  g.serverReplica=true
  incomingHit(g,'shot',[1,0],12)
  assert.equal(currentHits(g),undefined)
  assert.equal(makeFrame(world()).impacts,undefined)
})

test('blocked and mistimed blows preserve exact guard angle, time, stamina and recoil thresholds',()=>{
  for(const [age,stamina,p,kind,cost] of [
    [.043,50,[0,-1],'biteLate',0],[.044,4,[0,-1],'parry',4],[.254,3,[0,-1],'biteSpent',0],
    [.254,70,[0,-1],'parry',4],[.255,13,[0,-1],'biteSpent',0],[.255,14,[0,-1],'guard',14],
    [1,20,[0,1],'biteFlank',0],[1,20,[1,0],'biteFlank',0],[1,20,[1,-1],'guard',14]
  ]){
    const g=world(),a=attacker(p)
    Object.assign(g,{time:age,stamina,focus:true})
    g.melee.guardSince=0
    g.bite(a)
    const h=currentHits(g)[0],ui=screen(g)
    ui.show()
    assert.equal(h.kind,kind)
    assert.equal(g.stamina,stamina-cost)
    assert.equal(!!a.reaction,!!cost)
    assert.equal(g.health===100,!!cost)
    assert.equal(h.loss===0,!!cost)
    assert.equal(!!g.melee.counter,kind==='parry')
    if(cost)assert.match(ui.html.impacts,new RegExp('−'+cost+' stamina'))
  }
  for(const [flag,kind] of [['attack','biteStrike'],['stagger','biteStun']]){
    const g=world()
    g.focus=true;g.melee.guardSince=-1;g[flag]=.3
    g.bite(attacker([0,-1]))
    assert.equal(currentHits(g)[0].kind,kind)
  }
})

test('crossfire groups repeat contacts, keeps separate sides and protects a fresh loss through a block',()=>{
  const g=world(),ui=screen(g)
  incomingHit(g,'shot',[0,1],12)
  incomingHit(g,'shot',[0,1],8.5)
  incomingHit(g,'bite',[1,0],8)
  incomingHit(g,'guard',[0,-1])
  ui.show()
  assert.deepEqual(impactGroups(g,{}).map(h=>h.kind),['bite','guard','shot'])
  assert.equal(impactGroups(g,{})[2].loss,205)
  assert.equal(impactGroups(g,{})[2].count,2)
  assert.equal(ui.html.impacts.match(/<path/g).length,3)
  assert.equal(ui.html.impacts.match(/class="impactLine/g).length,2)
  assert.match(ui.html.impactNotice,/Lost 8 health.*Used 14 stamina.*2 more contacts/)
  for(let n=0;n<64;n++)incomingHit(g,'shot',facing(n*Math.PI/4),4)
  assert.equal(currentHits(g).length,8)
  assert.equal(impactFrame(g,{},true).length,8)
  ui.show()
  assert.equal(ui.html.impacts.match(/<path/g).length,4)
  assert(!ui.html.impacts.includes('distant-source'))
  assert(!ui.html.impacts.includes('warden'))
})

test('camera turns stay quiet, hidden bearings remove both sectors and flank advice, and Off clears both outputs',()=>{
  const g=world(),ui=screen(g,{motion:false,mute:true,flashMode:1,blood:false,captionMode:0})
  incomingHit(g,'biteFlank',[0,1],8)
  ui.show()
  assert.match(ui.html.impacts,/Outside guard/)
  assert.match(ui.html.impactNotice,/Behind/)
  g.camYaw=Math.PI/2
  ui.show()
  assert.match(ui.html.impacts,/Right/)
  assert.equal(ui.spoken.length,1)
  ui.settings.captionDirection=2
  ui.show()
  assert.doesNotMatch(ui.html.impacts+ui.html.impactNotice,/Behind|Right|Outside guard|Turn to block|rotate|svg/)
  ui.settings.captionDirection=1;ui.settings.impactMode=1
  ui.show()
  assert.match(ui.html.impacts,/South/)
  assert.doesNotMatch(ui.html.impacts,/svg/)
  ui.settings.hints=false
  ui.show()
  assert.doesNotMatch(ui.html.impacts,/kbd|impactAdvice/)
  ui.settings.impactMode=2
  assert.equal(ui.show(),false)
  assert.equal(ui.html.impacts+ui.html.impactNotice,'')
  ui.settings.impactMode=0
  ui.show();ui.show(true)
  assert.equal(ui.html.impacts+ui.html.impactNotice,'')
})

test('spoken bearings expand compass labels and private treatment updates clear a spent key promptly',()=>{
  const g=world(),ui=screen(g,{captionDirection:1})
  incomingHit(g,'shot',[1,-1],12.4)
  g.bleed=1;g.health=87.6
  ui.show()
  assert.match(ui.html.impactNotice,/North east.*Lost 12.4 health.*Stop bleeding/)
  assert(quickAid(g))
  ui.show()
  assert.doesNotMatch(ui.html.impactNotice,/Stop bleeding/)
})

test('aid reports the actual remapped key and useful dressing, including partial control and no supplies',t=>{
  const saved=bindings.save()
  t.after(()=>bindings.load(saved))
  assert(bindings.assign('heal',0,'Shift+Numpad9').ok)
  const g=world(),ui=screen(g)
  g.bag={wrap:1,kit:1}
  g.health=83;g.bleed=3;g.equip.gun='warden'
  incomingHit(g,'bite',[0,-1],17)
  assert.equal(quickAidItem(g),'wrap')
  ui.show()
  assert.match(ui.html.impacts,/Slow bleeding/)
  assert(ui.html.impacts.includes(keyName('heal')))
  assert.match(bleedingHint(g,{}),/Cloth wrap/)
  assert(quickAid(g))
  assert.equal(g.bleed,2)
  delete g.equip.gun
  assert.equal(damageAdvice(g,'bite').key,keyName('dress'))
  assert.equal(quickAidItem(g),'kit')
  assert.match(ui.show().html,/Stop bleeding/)
  g.bag={cloth:1}
  assert.equal(damageAdvice(g,'shot').key,keyName('craft'))
  assert.match(bleedingHint(g,{}),/Check wrap recipe/)
  g.bag={}
  assert.match(bleedingHint(g,{}),/Find a dressing/)
  assert.equal(bleedingHint(g,{hints:false}),'Bleeding')
  for(const prop of ['helm','pilot','placement','board','rideBoard','passenger','glasses']){
    g[prop]={}
    assert.equal(damageAdvice(g,'bite'),undefined)
    assert.equal(bleedingHint(g,{}),'Bleeding')
    delete g[prop]
  }
})

test('delayed drains use live survival limits, offer safe supplies and expire on treatment',()=>{
  const g=world(),ui=screen(g)
  g.water=0
  g.bag={water:2,dirty:1}
  g.actionBar[1]='dirty'
  assert.equal(activeDrains(g),'Dehydration')
  g.advance(.1)
  assert(g.health<100)
  assert.match(ui.show().html,/Dehydration.*Losing HP.*Spring water/)
  assert.equal(damageAdvice(g,null,activeDrains(g)).key,keyName('slot1'))
  g.time+=4
  assert(!ui.show())
  g.health-=6;g.time+=9
  assert(ui.show())
  assert(useAction(g,0))
  assert.equal(activeDrains(g),'Dehydration')
  assert(useHeld(g))
  assert(!ui.show())
  assert.equal(ui.html.impactNotice,'')
  g.illness=45;g.infection=99.89
  assert.equal(activeDrains(g),'')
  g.food=0;g.illness=45.1;g.infection=99.9;g.bleed=1
  assert.equal(activeDrains(g),'Bleeding Fever Starvation Illness')
  g.mode='explore'
  assert.equal(activeDrains(g),'')
})

test('a brief drain warning interrupted by a direct hit returns only while it is still useful',()=>{
  for(const treated of [false,true]){
    const g=world(),ui=screen(g,{motion:false,mute:true,blood:false,impactMode:1})
    g.water=0;g.bag={water:2}
    assert.match(ui.show().notice,/Dehydration.*Spring water/)
    g.time+=.2
    incomingHit(g,'shot',[0,1],10)
    assert.match(ui.show().notice,/Raider shot.*Behind/)
    if(treated)g.water=40
    g.time+=3.5
    if(treated)assert.equal(ui.show(),false)
    else assert.match(ui.show().notice,/Dehydration.*Spring water/)
    g.time+=3.7
    assert.equal(ui.show(),false)
  }
  const g=world(),ui=screen(g,{hints:false})
  g.bleed=1;g.health=87
  incomingHit(g,'fire',null,1)
  assert.match(ui.show().notice,/Fire/)
  g.time+=3.5
  assert.match(ui.show().notice,/Bleeding.*losing health/)
  assert.doesNotMatch(ui.html.impacts,/kbd|impactAdvice/)
})

test('disabled, damaged and rolling vehicles give vehicle condition feedback, including rear view',()=>{
  const g=world(),v=car()
  g.vehicles[v.id]=v;g.driving=v.id
  assert(receiveShot(g,attacker([3,0]),16))
  assert.equal(g.health,100)
  const h=currentHits(g)[0],ui=screen(g)
  assert.equal(h.kind,'carShot')
  assert.equal(h.loss,Math.round((100-v.hp)*10))
  assert.match(ui.show().html,/% vehicle/)
  assert.equal(impactGroups(g,{})[0].direction,'Right')
  g.rearView=true
  assert.equal(impactGroups(g,{})[0].direction,'Left')
  g.damageCar(800)
  assert.equal(v.hp,0)
  assert.equal(damageAdvice(g,'impact').key,keyName('exit'))
  v.tumble={rest:false}
  assert.equal(damageAdvice(g,'impact').key,'')
  v.tumble.rest=true
  assert.equal(damageAdvice(g,'impact').key,keyName('recover'))
})

test('only the affected owner gets the short, bounded wire data, repeated keyframes do not restart a cue',()=>{
  const owner=world(),other=world(),client=world(),tx={},rx={}
  for(const g of [owner,other,client])g.readyAtSpawn()
  client.serverReplica=true
  assert(applyFrame(client,wire(makeFrame(owner,tx)),rx))
  assert(receiveShot(owner,attacker([3,0]),16))
  const f=JSON.parse(encodeFrame(owner,tx).raw)
  assert.deepEqual(f.impacts,[[1,0,1,2,160]])
  assert.equal(makeFrame(other).impacts,undefined)
  assert(applyFrame(client,f,rx))
  const ui=screen(client)
  ui.show()
  assert.equal(ui.spoken.length,1)
  for(let seq=3;seq<=17;seq++){
    owner.time+=.08
    const next=wire(makeFrame(owner,tx))
    if(seq!==17)assert.equal(next.impacts,undefined)
    else assert.deepEqual(next.impacts,f.impacts)
    assert(applyFrame(client,next,rx))
  }
  ui.show()
  assert.equal(ui.spoken.length,1)
  assert.equal(currentHits(client)[0].at,0)
  owner.time=4.1
  assert(applyFrame(client,wire(makeFrame(owner,tx)),rx))
  assert(!ui.show())
  assert.equal(currentHits(client),undefined)
})

test('reject corrupt effect records before changing a client or consuming its sequence number',()=>{
  const host=world(),client=world(),rx={}
  host.time=8;host.bite(attacker([0,1]))
  const f=wire(makeFrame(host)),row=f.impacts[0]
  assert(validImpactFrame(f.impacts,f.time))
  const bad=[{},null,[],[[]],[row,row],[[...row,5]],Array(9).fill(row),[Array(5)]]
  for(const [i,value] of [[0,-1],[0,.8],[1,8100],[1,3000],[2,-1],[2,99],[2,5],[3,8],[3,-2],[4,0],[4,-1],[4,1001],[4,'12']]){
    const copy=row.slice();copy[i]=value;bad.push([copy])
  }
  for(const impacts of bad){
    assert(!validImpactFrame(impacts,f.time))
    assert.throws(()=>applyFrame(client,{...f,impacts},rx),/Invalid actor/)
    assert.equal(rx.last,undefined)
    assert.equal(client.health,100)
    assert.equal(currentHits(client),undefined)
  }
  const older={...f}
  delete older.impacts
  assert(applyFrame(client,older,rx))
  assert.equal(currentHits(client),undefined)
  assert.equal(client.health,host.health)
})

test('time skips, travel, a fresh Horde round, death and save restoration cannot revive a contact',()=>{
  const g=world(),ui=screen(g)
  g.bite(attacker([0,-1]))
  assert(ui.show())
  assert(recentHits(g).length)
  const copy=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.equal(currentHits(copy),undefined)
  const clock=g.clock
  g.clock+=60
  assert.equal(currentHits(g),undefined)
  g.clock=clock
  assert.equal(currentHits(g),undefined)
  incomingHit(g,'bite',[1,1],8)
  const original=g.space
  g.space={}
  assert.equal(currentHits(g),undefined)
  g.space=original
  const h=world({mode:'horde'})
  incomingHit(h,'bite',[0,1],8)
  h.round.number++
  assert.equal(currentHits(h),undefined)
  incomingHit(g,'bite',[1,1],8)
  g.dead=true
  assert(!ui.show())
  g.dead=false;advance(g,4.2)
  assert.equal(currentHits(g),undefined)
})

test('settings preserve sensory preferences across old installs and normalise unsupported modes',()=>{
  assert.equal(displayDefaults.impactMode,0)
  for(const bad of [null,undefined,'1',.5,3])assert.equal(loadDisplay({impactMode:bad}).impactMode,0)
  for(const mode of [0,1,2]){
    const s=loadDisplay({impactMode:mode,flashMode:1,captionDirection:2})
    assert.equal(s.impactMode,mode)
    const html=settingsContent(s)
    assert.match(html,/Incoming hits/)
    assert.match(html,/data-option="impactMode"/)
    assert.match(html,/Arcs and text/)
  }
})

test('co-op sends the actual wind-up result to the original target only at 24 through 165 Hz',()=>{
  const losses=new Set()
  for(const rate of [24,30,60,90,120,165]){
    const host=world(),other=world()
    host.seatId='host';other.seatId='guest';other.p=[2,0]
    const state=new SharedState({mode:'survival',seed:'Unit',nonce:0})
    state.bind('host',host);state.bind('guest',other)
    const z=infected('bite',[.88,0],42,true)
    Object.assign(z,{wait:0,sight:0})
    host.enemies=[z]
    for(let frame=0;frame<rate;frame++){
      partition([host,other])
      for(const g of [host,other]){g.time+=1/rate;g.horde.update(1/rate)}
      if(frame===2)other.p=[1.71,0]
      if(currentHits(host)||currentHits(other))break
    }
    assert.equal(z.targetSeat,'host')
    assert(host.health<100)
    assert.equal(other.health,100)
    assert.equal(makeFrame(other).impacts,undefined)
    const [[,,kind,side,loss]]=makeFrame(host).impacts
    assert.equal(kind,0)
    assert.equal(side,2)
    assert.equal(loss,Math.round((100-host.health)*10))
    losses.add(loss)
  }
  assert.equal(losses.size,1)
})

test('browser relay uses the validated bite sample even while the visible mesh is interpolating from another side',()=>{
  const a=world(),b=world()
  a.ready=b.ready=true
  const peer=g=>({p:g.p,y:g.y,name:'Friend',paused:false})
  const guest=new CoopWorld(b,{host:false,send:msg=>host.receive(wire(msg))})
  const host=new CoopWorld(a,{host:true,send:msg=>guest.receive(wire(msg))})
  function step(){guest.update(.13,peer(a));host.update(.13,peer(b))}
  const z=infected('narrow',[0,-1],a.seedInt)
  a.enemies.push(z)
  step()
  z.p=[1.2,0]
  host.bite(z.id)
  step()
  assert.deepEqual(b.enemies[0].p,[0,-1])
  assert.deepEqual(guest.targets.get(z.id).p,[1.2,0])
  assert(b.health<100)
  assert.equal(impactGroups(b,{})[0].direction,'Right')
  assert.equal(currentHits(a),undefined)
  z.p=[-3,0];a.time=b.time=1
  host.bite(z.id)
  step()
  assert.equal(currentHits(b).length,1,'out-of-reach attack is ignored')
})

test('a relay guest guards the sampled impact and keeps the original actor for a counter',()=>{
  for(const ahead of [false,true]){
    const g=world(),visual=ahead?[1,0]:[0,-1],z=attacker(visual)
    g.focus=true;g.time=.2;g.melee.guardSince=0
    g.bite(z,ahead?[0,-1]:[1,0])
    const [hit]=impactGroups(g,{})
    assert.equal(hit.kind,ahead?'parry':'biteFlank')
    assert.equal(hit.direction,ahead?'Ahead':'Right')
    assert.equal(g.health===100,ahead)
    assert.equal(g.melee.counter?.foe,ahead?z:undefined)
    if(ahead){
      assert.deepEqual(g.melee.event.p,[0,-.363])
      assert.deepEqual(z.push,[0,-1])
    }
    assert.equal(z.p,visual)
  }
})

test('expiry and changing the guard or vehicle context do not suggest an unavailable action',()=>{
  const g=world(),ui=screen(g)
  incomingHit(g,'guard',[0,-1])
  g.focus=true
  assert.notEqual(damageAdvice(g,'guard').key,keyName('guard'))
  g.time=.4
  incomingHit(g,'shot',[1,0],8)
  ui.show()
  g.time=2.1
  ui.show()
  assert.equal(ui.spoken.length,1)
  g.stamina=4
  assert.equal(damageAdvice(g,'shot').key,'')
  ui.show()
  assert.match(ui.html.impactNotice,/Break line of sight/)
  assert.doesNotMatch(ui.html.impactNotice,/Dodge to cover/)
  assert.equal(ui.spoken.length,2)
  g.vehicles.v={...car(),v:6,hp:0};g.driving='v'
  assert.equal(damageAdvice(g,'impact').key,'')
  g.vehicles.v.v=0
  assert.equal(damageAdvice(g,'impact').key,keyName('exit'))
})

test('pilot and motorcycle advice respects the seat, speed and actual power source',()=>{
  const g=world()
  g.pilot={airborne:true,v:19}
  assert.equal(damageAdvice(g,'air').key,'')
  g.pilot.airborne=false
  assert.equal(damageAdvice(g,'air').key,'')
  g.pilot.v=0
  assert.equal(damageAdvice(g,'air').key,keyName('disembark'))
  g.pilot=null;g.driving='bike';g.bag={}
  for(const [key,scheme,expected] of [['electric',20,'Find a battery'],['citybike',34,'Ride clear'],['scooter',20,'Find fuel']]){
    g.vehicles.bike={...car(),model:9,variant:9,scheme,source:'bike/qa~EB1-'+key+'-2609ebdc589d8bbb-'+scheme,fuel:0}
    assert.equal(damageAdvice(g,'carBite').text,expected)
  }
  g.bag.roadTin=1
  assert.equal(damageAdvice(g,'carBite').key,keyName('exit'))
})
