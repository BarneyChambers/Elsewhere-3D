import test from 'node:test'
import assert from 'node:assert/strict'
import {Sound} from '../src/audio.js'
import {cues,minimumCueGain} from '../src/audio-cues.js'
import {weaponCues} from '../src/audio-fire.js'
import {Captions,captionRule,showCaptions} from '../src/captions.js'
import {loadDisplay} from '../src/display-options.js'
import {settingsContent} from '../src/panels.js'
import {lightning} from '../src/climate.js'
import {world} from './fixture.mjs'
import {callRaidLine} from '../src/raid-lines.js'
import {raidBeacon} from '../src/raid-alert.js'

const scene=()=>({time:0,p:[0,0],camYaw:0,y:0,enemies:[],vehicles:{},health:100,stamina:100})
const track=(settings={})=>new Sound({captionMode:1,mute:true,...settings})
const labels=voice=>voice.captions.read()?.lines.map(l=>l.text)

test('review all recorded events and every weapon against the caption vocabulary',()=>{
  const scheduled='engineStart engineStop skid breath heart pursuit swarm thunder'
  const motion='swim jump relayOn relayOff squeegee aimIn aimOut derailleur'
  const visible='death sleep ui back page shutter take stow pack packClose deny moveItem'
  const ambience='bird wood answer waterbird reeds yard leaves dial paperDraft looseMetal bottles drip'
  const elsewhere=[scheduled,motion,visible,ambience].join(' ').split(' ')
  assert.deepEqual(Object.keys(cues).filter(k=>!captionRule(k,true)).sort(),elsewhere.sort())
  for(const gun of Object.keys(weaponCues)){
    assert.equal(captionRule(gun)[1],2)
    assert.equal(captionRule(gun,true)[1],3)
  }
  assert.equal(captionRule('constructor'),null)
})

test('muted human warnings, shots and pursuit horns remain distinct from the player and infected',()=>{
  const g=scene(),s=track(),a={gun:'courier',role:'sentry',p:[-6,0],y:0}
  s.play('raidWarning',g,a.p,1,a.y)
  assert.deepEqual(s.captions.read().lines,[{text:'Raider warning',direction:'Left',urgent:true}])
  s.play('raidHostile',g,a.p,1,a.y)
  s.play(a.gun,g,a.p,1,a.y,a)
  s.play(a.gun,g)
  s.play('getawayHorn',g,[9,0],1,0)
  const lines=s.captions.read().lines
  assert.deepEqual(lines.map(l=>l.text),['Raiders attack','Getaway horn','Raider gunfire'])
  assert.deepEqual(lines.map(l=>l.direction),['Left','Right','Left'])
  s.opts.captionMode=2
  s.play('raiderHit',g,a.p,.9,a.y,{...a,role:'driver'})
  assert.deepEqual(labels(s),['Driver hurt'])
  assert.equal(s.ctx,undefined)
})

test('a muted getaway arrival captions the first playable frame and never a withdrawn car',()=>{
  for(const withdrawn of [false,true]){
    const g=scene(),s=track(),car={id:'street/5',p:[0,-30],y:0,getaway:true}
    g.tick=0;g.traffic={cars:new Map([[car.id,car]])}
    s.play('getawayHorn',g,car.p,1,0,car)
    s.update(g,false)
    assert.deepEqual(labels(s),[])
    if(withdrawn)g.traffic.cars.clear()
    s.update(g,true)
    assert.deepEqual(labels(s)??[],withdrawn?[]:['Getaway horn'])
  }
})

test('patrol captions identify a heard action once, without tracking the speaker or overlapping house orders',()=>{
  const g=scene(),s=track(),a={p:[7,0],y:3.22,hp:90}
  g.raids={}
  g.sound=(event,...args)=>s.play(event,g,...args)
  assert.ok(callRaidLine(g,a,'investigate'))
  assert.deepEqual(s.captions.read(),{
    lines:[{text:'Raider checks a noise',direction:'Right · Above',urgent:false}],
    notice:'Raider checks a noise, Right · Above'
  })
  a.p[0]=-3;g.time=.4
  s.update(g,true)
  assert.equal(s.captions.read().lines[0].direction,'Right · Above')
  assert.equal(raidBeacon(g),null)
  assert.equal(s.ctx,undefined)
  assert.equal(callRaidLine(g,a,'search'),false)
  g.time=3
  assert.ok(callRaidLine(g,a,'search'))
  assert.deepEqual(s.captions.read().lines,[{text:'Raider searching',direction:'Left · Above',urgent:false}])
  s.play('raidWarning',g,[0,-3],1,0)
  assert.deepEqual(labels(s),['Raider warning'])
  g.time=6
  assert.ok(callRaidLine(g,a,'return'))
  assert.deepEqual(labels(s),['Raider heads back'])
  g.raids.notice={phase:'safe',until:12,text:'Keep moving.',p:[0,-9]}
  assert.deepEqual(labels(s),[])
  g.time=10
  assert.equal(callRaidLine(g,a,'investigate'),false)
  assert.equal(g.raids.notice.text,'Keep moving.')
})

test('a listener hears only nearby transitions, sharing a budget across guards and resetting on a fresh raid',()=>{
  const heard=[],g={...scene(),raids:{},sound:(...args)=>heard.push(args)}
  const actor={p:[0,-5],hp:90,y:0}
  for(const invalid of [{hp:0},{stun:.3},{role:'driver'},{p:[24,0]},{y:-6}]){
    assert.equal(callRaidLine(g,{...actor,...invalid},'search'),false)
  }
  assert.equal(callRaidLine(g,actor,'constructor'),false)
  for(const flag of ['photo','flight','dead','trainTrip']){
    g[flag]=true
    assert.equal(callRaidLine(g,actor,'search'),false)
    g[flag]=false
  }
  assert.ok(callRaidLine(g,actor,'investigate'))
  for(let i=0;i<100;i++)assert.equal(callRaidLine(g,{...actor,p:[i%8,0]},'search'),false)
  g.time=4
  assert.equal(callRaidLine(g,actor,'investigate'),false)
  assert.ok(callRaidLine(g,actor,'search'))
  g.time=8.1
  assert.ok(callRaidLine(g,actor,'investigate'))
  g.raids={}
  assert.ok(callRaidLine(g,actor,'return'))
  assert.deepEqual(heard.map(([id])=>id),['raidInvestigate','raidSearch','raidInvestigate','raidReturn'])
  assert.ok(heard.every(([,p,amp,y])=>p===actor.p&&amp===1&&y===actor.y))
})

test('a muted lunge and a wall warning reach the visual channel from all eight bearings, matching audible warnings',()=>{
  const directions=['Ahead','Front right','Right','Rear right','Behind','Rear left','Left','Front left']
  const compass=['N','NE','E','SE','S','SW','W','NW']
  const audible=[],visible=[]
  for(const event of ['warning','windowKnock','boardKnock','doorBreak','groan','boom']){
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,p=[Math.sin(a)*3,-Math.cos(a)*3]
      const g=scene(),muted=track(),normal=track({mute:false,captionMode:0})
      normal.ctx={currentTime:1}
      normal.mixer={voices:[],play(plan,rel){
        if(plan.event===event&&plan.gain*rel.gain>=minimumCueGain)audible.push([event,i])
        return true
      }}
      assert.equal(normal.play(event,g,p),true)
      assert.equal(muted.play(event,g,p),false)
      const line=muted.captions.read().lines[0]
      assert.equal(line.text,captionRule(event)[0])
      assert.equal(line.direction,directions[i])
      visible.push([event,i])
      muted.opts.captionDirection=1
      g.time=.3;g.camYaw=-Math.PI/2
      muted.update(g,true)
      assert.equal(muted.captions.read().lines[0].direction,compass[i])
      assert.equal(muted.ctx,undefined)
    }
  }
  assert.equal(audible.length,48)
  assert.deepEqual(visible,audible)
})

test('two simultaneous threats displace lower-priority actions, and breaks replace rattles on the same wall',()=>{
  const s=track({captionMode:2}),g=scene()
  for(const id of ['reload','drink','eat'])s.play(id,g)
  for(let i=0;i<100;i++)s.play('windowKnock',g,[3,-3])
  s.play('warning',g,[-1,0])
  s.play('doorBreak',g,[3,-3])
  s.play('windowKnock',g,[3,-3])
  s.play('warning',g,[1,0])
  s.play('pour',g)
  const view=s.captions.read()
  assert.equal(view.lines.length,3)
  assert.deepEqual(view.lines.map(l=>l.text).sort(),['Door breaks','Infected lunge','Infected lunge'])
  assert(view.lines.every(l=>l.urgent))
  assert.match(view.notice,/Door breaks, Front right/)
  assert.match(view.notice,/Infected lunge, Left/)
  assert.match(view.notice,/Infected lunge, Right/)
  g.time=3;s.update(g,true)
  assert.equal(s.captions.read().notice,'')
})

test('another attack on the same side remains distinct while continuous contacts stay quiet',()=>{
  const s=track({captionDirection:1}),g=scene()
  s.play('warning',g,[-1,1])
  assert.equal(s.captions.read().notice,'Infected lunge, South west')
  g.time=.42
  s.play('warning',g,[-1,1])
  const again=s.captions.read()
  assert.equal(again.lines[0].text,'Infected lunge ×2')
  assert.equal(again.notice,undefined)
  g.time=.86;s.update(g,true)
  assert.equal(s.captions.read().notice,'Infected lunge ×2, South west')
  g.time=4;s.play('windowKnock',g,[2,0])
  assert.deepEqual(labels(s),['Window rattles'])
})

test('turning updates the visual bearing, without following a silent actor or repeating reader alerts',()=>{
  const s=track(),g=scene(),source=[2,0],writes=[]
  const draw=()=>showCaptions(s.captions,(id,value)=>writes.push([id,value]))
  s.play('groan',g,source,1,3.2)
  draw()
  source[0]=-2
  assert.match(writes[0][1],/Right · Above/)
  for(let i=1;i<=12;i++){
    g.camYaw=i*Math.PI/12
    g.time=i/10
    s.update(g,true)
    draw()
  }
  assert.match(writes.at(-1)[1],/Left · Above/)
  assert.equal(writes.filter(w=>w[0]==='soundNotice').length,1)
  s.opts.captionDirection=2
  g.time=1.8;s.update(g,true)
  assert.equal(s.captions.read().lines[0].direction,'')
  s.play('groan',g,[2,0])
  assert.equal(s.captions.read().notice,undefined)
})

test('sound gates reject distant or zero-gain signals and settings do not depend on device support',()=>{
  const g=scene(),s=track({mute:false})
  s.play('drink',g)
  s.play('warning',g,[1,0],0)
  s.play('groan',g,[100000,0])
  s.play('not-a-sound',g)
  assert.deepEqual(labels(s),[])
  s.play('warning',g,[1,0])
  assert.deepEqual(labels(s),['Infected lunge'])
  s.opts.captionMode=2
  s.play('drink',g)
  assert.deepEqual(labels(s),['Drinking'])
  s.update(scene(),true)
  assert.deepEqual(labels(s),[])
  s.play('hurt',g)
  s.opts.captionMode=0
  s.update(g,true)
  assert.deepEqual(labels(s),[])
  assert.equal(s.captions.game,null)
  for(const value of [3,-1,'1',true,null]){
    const settings=loadDisplay({captionMode:value,captionDirection:value})
    assert.equal(settings.captionMode,0)
    assert.equal(settings.captionDirection,0)
  }
  const html=settingsContent(loadDisplay({captionMode:1,captionDirection:2}))
  assert.match(html,/data-option="captionMode"[^]*?value="1" selected>Warnings</)
  assert.match(html,/data-option="captionDirection"[^]*?value="2" selected>Hidden</)
})

test('settings expose a live sound status and contextual retry without changing caption preferences',()=>{
  const opts=loadDisplay({captionMode:2,captionDirection:1})
  const html=settingsContent(opts,'Audio unavailable <device>')
  assert.match(html,/id="soundStatus" role="status" aria-atomic="true">Audio unavailable &lt;device&gt;/)
  assert.match(html,/data-do="retrySound">/)
  assert.match(settingsContent(opts),/data-do="retrySound" hidden/)
  assert.equal(opts.captionMode,2)
  assert.equal(opts.captionDirection,1)
})

test('a muted survivor can read ongoing pursuit, low health, low stamina, vehicle trouble and thunder',()=>{
  const g=scene(),s=track()
  g.health=25;g.stamina=13
  g.enemies=[{hp:20,p:[-4,0],floorY:0,alert:1,speed:1}]
  s.update(g,true)
  assert.deepEqual(labels(s).sort(),['Heartbeat','Heavy breathing','Running infected'])
  g.time=4;g.health=70;g.stamina=85;g.enemies=[]
  g.driving='car';g.vehicles.car={hp:67,fuel:50,v:14,skid:.92}
  s.update(g,true)
  assert.deepEqual(labels(s),['Skidding'])
  g.time=7;g.vehicles.car.fuel=0;g.vehicles.car.skid=0
  s.update(g,true)
  assert.deepEqual(labels(s),['Engine stops'])
  const storm=scene()
  storm.seedInt=7;storm.localWeather={storm:1}
  for(let i=1;i<210;i++){
    storm.time=i/10
    const bolt=lightning(storm,1)
    if(bolt&&bolt.age>bolt.delay)break
  }
  s.update(storm,true)
  const {lines}=s.captions.read()
  assert.equal(lines[0].text,'Thunder')
  assert.ok(lines[0].direction)
})

test('captions neither advance the game nor consume audio randomness',()=>{
  const g=world(),s=new Sound({captionMode:2,mute:true},()=>assert.fail('sampled audio randomness'))
  const track=new Captions(s.opts)
  const start=[g.time,g.clock,g.health,g.stamina,...g.p]
  for(let i=0;i<60;i++){
    s.play('warning',g,[2,-1])
    s.update(g,true)
    track.advance(g,true)
  }
  assert.deepEqual([g.time,g.clock,g.health,g.stamina,...g.p],start)
  assert.deepEqual(labels(s),['Infected lunge'])
})

test('matching camera directions share one slot, rotate apart and leave space for a distinct sound',()=>{
  const s=track({captionMode:2,captionDirection:0}),g=scene()
  const bearing=d=>[Math.sin(d*Math.PI/180)*7,-Math.cos(d*Math.PI/180)*7]
  g.camYaw=Math.PI/8
  // Opposite sides of a compass boundary, both ahead of the camera.
  s.play('spotted',g,bearing(18))
  s.play('spotted',g,bearing(28))
  s.play('crow',g,bearing(195))
  s.play('warning',g,bearing(-90))
  const {lines,notice}=s.captions.read()
  assert.equal(lines.length,3)
  assert.deepEqual(lines[1],{text:'Infected spot a survivor ×2',urgent:false,direction:'Ahead'})
  assert.equal(lines[2].text,'Crow')
  assert.equal(notice.match(/Infected spot a survivor/g).length,1)
  g.time=.3;g.camYaw=0;s.update(g,true)
  const split=s.captions.read()
  assert.deepEqual(split.lines.slice(1).map(l=>l.direction).sort(),['Ahead','Front right'])
  assert.equal(split.notice,undefined)
  g.time=.6;g.camYaw=Math.PI/8;s.update(g,true)
  assert.deepEqual(s.captions.read().lines,lines)
})

test('separate sources on a shared bearing count once each without counting loop samples',()=>{
  const s=track({captionMode:2}),g=scene()
  s.play('spotted',g,[0,-3])
  s.play('spotted',g,[0,-7])
  s.play('spotted',g,[7,0])
  assert.deepEqual(labels(s).sort(),['Infected spot a survivor','Infected spot a survivor ×2'])
  g.health=20
  for(let i=1;i<=8;i++){g.time=i*.22;s.update(g,true)}
  assert.ok(labels(s).includes('Heartbeat'))
  g.time=3;s.update(g,true)
  assert.deepEqual(labels(s),['Heartbeat'])
})
