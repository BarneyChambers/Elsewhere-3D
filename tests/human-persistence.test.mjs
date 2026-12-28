import test from 'node:test'
import assert from 'node:assert/strict'
import {decodeAppearance,encodeAppearance,generateAppearance,stateDefaults} from '../Elsewhere/characters/appearance.js'
import {validPublicHuman,publicHuman,humanContract,humanWear,readHumanWear} from '../src/dna-format.mjs'
import {equipHuman,advanceAppearance} from '../src/human/persistence.js'
import {humanStyle,wornHuman} from '../src/human/wardrobe.js'
import {visibleWardrobe,appearanceCode,readAppearance} from '../src/wardrobe/gameplay.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {parseSurvivor,starterDNA,starterLook,starterSelection,saveStarterLook,survivorCode,
  MAX_SURVIVOR_CODE_LENGTH} from '../src/wardrobe/identity.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {launchDraft} from '../src/load-control.js'
import {hurtSurvivor} from '../src/after-action.js'
import {finishTrip} from '../src/transit.js'
import {MINUTES_PER_SECOND} from '../src/climate.js'
import {retryRun} from '../src/run-session.js'
import {checkpoint,restoreCheckpoint} from '../src/coop-save.js'
import {CoopSession,pose,PeerMotion} from '../src/coop-session.js'
import {packPeer,unpackPeer} from '../src/peer-wire.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {advance,world} from './fixture.mjs'

const rigs=['hiker','female-mechanic','fisherman']
const outfits=Object.fromEntries(rigs.map(id=>[id,id]))
const athlete=generateAppearance(199,'Athlete')
athlete.style.stubble=.12
const human=encodeAppearance(athlete)
const profile={outfit:'female-mechanic',human,dna:starterDNA('female-mechanic')}
const wire=value=>JSON.parse(JSON.stringify(value))
function editedCode(){
  const a=decodeAppearance(human)
  a.morphs.firmness=.85
  a.state.blood=.91
  return encodeAppearance(a)
}

test('studio shares, lobby fallback codes, cancelled setups and remembered looks preserve only identity',()=>{
  const code=survivorCode(profile)
  assert.deepEqual(parseSurvivor(code,'hiker',rigs),profile)
  assert.deepEqual(parseSurvivor(survivorCode({outfit:'hiker'}),'fisherman',rigs),
    {outfit:'hiker',dna:starterDNA('hiker')})
  assert.deepEqual(parseSurvivor(human,'hiker',rigs),{outfit:'hiker',human,dna:undefined})
  assert.deepEqual(parseSurvivor(profile.dna,'fisherman',rigs),{outfit:'fisherman',dna:profile.dna})
  assert.deepEqual(parseSurvivor(profile.dna+'.'+human,'female-mechanic',rigs),profile)
  for(const value of [null,[],{},'-','hiker.','hiker.bad',code+'.',profile.dna+'.'+human+'!',
    human+'.'+human,'x'.repeat(MAX_SURVIVOR_CODE_LENGTH+1)])assert.equal(parseSurvivor(value,'hiker',rigs),null)
  const game={...profile,humanState:{blood:1},seed:'Test',nonce:44,ready:true}
  const app={...profile,game,rememberLook:true}
  const selection=starterSelection(app)
  assert.deepEqual(selection,{...profile,rememberLook:true})
  assert.equal(launchDraft(app,'Seed').human,human)
  let saved
  saveStarterLook(app,game,{...selection,nonce:44},outfits,value=>{saved=value;return true})
  assert.deepEqual(saved,profile)
  assert.deepEqual(starterLook(saved,outfits),profile)
  assert.equal(starterLook({...profile,human:human+'?'},outfits),null)
  saveStarterLook(app,game,{rememberLook:false,nonce:44},outfits,()=>true)
  assert.equal(app.human,undefined)
  assert.equal(game.human,human)
})

test('visible injuries, exposure and changing needs persist through game saves and private checkpoints',()=>{
  const g=world({human})
  g.readyAtSpawn()
  advance(g,.15)
  hurtSurvivor(g,12,'Infected attack',[2,3])
  assert.ok(g.humanState.scarring>0&&g.humanState.blood>0&&g.humanState.bruising>0)
  g.speed=4;g.sprint=true;g.infection=57;g.food=10
  assert.ok(g.advance(72))
  advanceAppearance(g,1)
  const state=g.humanState
  assert.equal(state.infection,3)
  assert.ok(state.weightDelta<0&&state.sweat&&state.wear&&state.dirt&&state.beardGrowth)
  const saved=g.snapshot()
  assert.deepEqual(saved.humanState,state)
  assert.notEqual(saved.humanState,state)
  const fresh=world({saved:validateSurvivor(wire(saved),g.seed)})
  assert.deepEqual(fresh.humanState,state)
  assert.equal(fresh.human,human)
  const {personal,shared}=checkpoint(g,true)
  assert.ok(!('human' in shared)&&!('humanState' in shared))
  assert.deepEqual(restoreCheckpoint(g,personal,shared).humanState,state)
  g.swimming=true
  advanceAppearance(g,5)
  assert.equal(state.wetness,1)
  assert.ok(state.blood<saved.humanState.blood)
  const next=retryRun(g,456)
  assert.equal(next.human,human)
  assert.ok(!('humanState' in next))
  assert.deepEqual(world(next).humanState,stateDefaults)
  const old=world().snapshot()
  assert.ok(!('human' in old)&&!('humanState' in old))
  assert.equal(world({saved:old,human}).human,undefined)
  for(const bad of [{human:human+'?'},{human:undefined},{humanState:{infection:6}},
    {humanState:{dirt:-.1}},{humanState:{token:1}},{humanState:[]}])
    assert.throws(()=>validateSurvivor({...saved,...bad},saved.seed),/human appearance/)
})

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,actual+' vs '+expected)
test('only an explicit beard or stubble grows, including after changing a look or restoring an older save',()=>{
  const p=decodeAppearance(human)
  Object.assign(p.style,{beard:'none',stubble:0,bodyHair:1})
  p.morphs.gender=1
  const clean=encodeAppearance(p),g=world({human:clean,mode:'explore'})
  g.advance(1010)
  assert.equal(g.humanState.beardGrowth,0)
  const old=wire(g.snapshot())
  old.humanState.beardGrowth=.9
  const restored=world({saved:validateSurvivor(old,g.seed)})
  assert.equal(restored.human,clean)
  assert.equal(restored.humanState.beardGrowth,0)
  assert.equal(old.humanState.beardGrowth,.9)
  p.morphs.gender=0
  Object.assign(p.style,{bodyHair:0,beard:'moustache'})
  equipHuman(g,encodeAppearance(p))
  g.advance(1010)
  near(g.humanState.beardGrowth,1010/10080)
  equipHuman(g,clean)
  g.advance(1)
  assert.equal(g.humanState.beardGrowth,0)
})

test('an immediate save after sleep or paid travel preserves all and only the elapsed calendar effects',()=>{
  const leg={kind:'Rail',name:'Harbour',minutes:120,metres:17000}
  for(const travel of [false,true]){
    const g=world({human})
    g.readyAtSpawn()
    g.enemies.length=0
    g.food=18
    g.infection=15
    Object.assign(g.humanState,{bruising:.9,wetness:.4,dirt:.2})
    const minutes=travel?leg.minutes:240
    if(travel)assert.ok(finishTrip(g,leg))
    else assert.equal(g.sleep(minutes),minutes)
    const saved=validateSurvivor(wire(g.snapshot()),g.seed)
    const s=saved.humanState
    near(s.beardGrowth,minutes/10080)
    near(s.bruising,.9-minutes/2160)
    near(s.weightDelta,-minutes/28800)
    assert.equal(s.infection,1)
    assert.equal(s.wetness,.4)
    assert.equal(s.dirt,.2)
    const resumed=world({saved})
    assert.equal(resumed.human,human)
    assert.deepEqual(resumed.humanState,g.humanState)
    advance(g,.1)
    advance(resumed,.1)
    near(g.humanState.beardGrowth,(minutes+.1*MINUTES_PER_SECOND)/10080)
    assert.deepEqual(resumed.humanState,g.humanState)
  }
})

test('a fatal time skip applies only the lived interval before death and retry starts fresh',()=>{
  const g=world({human}),start=g.clock
  g.infection=100
  g.health=.1
  let atDeath
  g.onDead=()=>{atDeath={...g.humanState}}
  assert.equal(g.advance(120,'travel'),false)
  assert.ok(g.dead&&g.clock>start&&g.clock<start+1)
  near(atDeath.beardGrowth,(g.clock-start)/10080)
  assert.equal(atDeath.infection,5)
  advance(g,.25)
  assert.deepEqual(g.humanState,atDeath)
  const retry=world(retryRun(g,123))
  assert.equal(retry.human,human)
  assert.deepEqual(retry.humanState,stateDefaults)
})

test('clock corrections and replicas do not age an identity, accelerated Exploration still does',()=>{
  const g=world({human,mode:'explore'})
  g.clock+=1440
  g.climateControl={rate:0}
  advance(g,.1)
  assert.equal(g.humanState.beardGrowth,0)
  g.climateControl.rate=12
  advance(g,.1)
  near(g.humanState.beardGrowth,.1*12*MINUTES_PER_SECOND/10080)
  const before={...g.humanState}
  g.serverReplica=true
  g.advance(5)
  advanceAppearance(g,.1)
  assert.deepEqual(g.humanState,before)
})

test('public identity omits local morphs and shared symptoms while the condition tag has fixed bounds',()=>{
  const personal=editedCode()
  assert.ok(!validPublicHuman(personal))
  assert.equal(publicHuman(personal),human)
  assert.ok(validPublicHuman(human))
  assert.equal(decodeAppearance(personal).morphs.firmness,.85)
  for(const value of [null,{},[],undefined,'',human+'.'])assert.equal(validPublicHuman(value),false)
  const levels={...stateDefaults,weightDelta:-1,sun:1,blood:.5,infection:5}
  const tag=humanWear(levels)
  assert.equal(tag.length,11)
  assert.deepEqual(readHumanWear(tag),{...levels,blood:32/63})
  for(const bad of ['',null,{},tag+'Z',tag.slice(0,-1)+'_',tag.slice(0,-2)+'_A','!'.repeat(11)])
    assert.equal(readHumanWear(bad),undefined)
})

test('peer metadata sends one code, suppresses repeats, and transmits condition without a full profile',()=>{
  const g=world({mode:'explore',human}),motion=new PeerMotion(),cache={}
  const make=()=>({...pose(g,false,true),role:'guest',epoch:2,name:'Guest',outfit:g.outfit,human,
    humanWear:humanWear(g.humanState)})
  const row=wire(packPeer(make(),cache,false))
  assert.equal(row[22].human,human)
  const initial=unpackPeer(row,1,10)
  motion.add(initial,10)
  const delta=wire(packPeer(make(),cache,false))
  assert.ok(!JSON.stringify(delta).includes(human))
  assert.equal(delta[24],undefined)
  assert.equal(unpackPeer(delta,2,20,{...initial,epoch:1}),null)
  assert.equal(unpackPeer(delta,2,20,initial).human,human)
  g.humanState.dirt=1
  const dirty=wire(packPeer(make(),cache,false))
  assert.equal(dirty[22],null)
  assert.equal(dirty[24],humanWear(g.humanState))
  const fresh=unpackPeer(dirty,3,30,initial)
  motion.add(fresh,30)
  assert.equal(motion.frames.at(-1).data.humanState.dirt,1)
  assert.equal(motion.frames[0].data.humanState.dirt,0)
  row[22].human=editedCode()
  assert.equal(unpackPeer(row,4,40,initial),null)
  dirty[24]='bad'
  assert.equal(unpackPeer(dirty,4,40,initial),null)
  motion.add({...fresh,humanState:{},seq:99},100)
  assert.equal(motion.frames.at(-1).data.seq,3)
})

test('relay and dedicated peers preserve custom clothes, equipped dyes and the dressed fallback',()=>{
  const person=decodeAppearance(human)
  Object.assign(person.style,{top:'vest',topColor:0xcc2233,bottom:'skirt',bottomColor:0x1166ee,outer:'none',feet:'shoes'})
  const code=encodeAppearance(person)
  const style=g=>humanStyle(person.style,wornHuman(g,visibleWardrobe(g)))
  for(const dedicated of [false,true]){
    const g=world({human:code,testKit:false}),motion=new PeerMotion()
    let seq=0
    const send=()=>{
      const data=wire({...pose(g,false,dedicated),seq:++seq,human:code,outfit:g.outfit})
      motion.add(data,seq*20)
      const peer=motion.frames.at(-1).data
      assert.equal(peer.seq,seq)
      assert.deepEqual(visibleWardrobe(peer),visibleWardrobe(g))
      assert.deepEqual(style(peer),style(g))
      return data
    }
    assert.ok(!send().appearance)
    g.equip={armour:'vest',feet:'boots'}
    g.fabrics={boots:{color:0x551122,pattern:'plain'}}
    const fitted=send()
    assert.equal(style(g).feetColor,0x551122)
    assert.ok(fitted.appearance.length<=8192&&!fitted.appearance.includes(code))
    assert.throws(()=>readAppearance(fitted.appearance))
    const ref=motion.frames.at(-1).data.wardrobe
    send()
    assert.equal(motion.frames.at(-1).data.wardrobe,ref)
    g.equip={}
    send()
    g.wardrobe=dress(36,123)
    assert.equal(send().appearance,appearanceCode(g.wardrobe))
  }
})

test('invalid layer masks and descriptors on legacy peers cannot replace the last valid sample',()=>{
  const g=world({human}),motion=new PeerMotion()
  g.equip={armour:'vest'}
  const data={...pose(g,false),human,seq:1}
  motion.add(data,10)
  assert.equal(motion.frames.length,1)
  const body=appearanceCode(visibleWardrobe(g))
  for(const prefix of ['@','@0','@00','@-1','@1x','@100','@10000000000000','@'+'1'.repeat(8192)])
    motion.add({...data,seq:2,appearance:prefix+body},20)
  motion.add({...data,seq:2,appearance:'@1'+body.padEnd(8192,' ')},20)
  motion.add({...data,seq:2,human:undefined},20)
  assert.equal(motion.frames.at(-1).data.seq,1)
})

test('dedicated correction applies only validated appearance state and skips unmodified updates',()=>{
  const g=world({mode:'explore',human}),copy=world({mode:'explore',human})
  g.readyAtSpawn();copy.readyAtSpawn()
  const host={},receiver={}
  copy.serverReplica=true
  g.humanState.dirt=1
  const frame=wire(makeFrame(g,host))
  assert.equal(frame.humanWear,humanWear(g.humanState))
  assert.ok(!JSON.stringify(frame).includes(human))
  assert.ok(applyFrame(copy,frame,receiver))
  assert.equal(copy.humanState.dirt,1)
  const next=wire(makeFrame(g,host))
  assert.ok(!Object.hasOwn(next,'humanWear'))
  assert.equal(applyFrame(copy,{...next,humanWear:'?'},receiver),false)
  assert.equal(receiver.last,frame.seq)
  assert.ok(applyFrame(copy,next,receiver))
  assert.equal(copy.humanState.dirt,1)
})

test('relay sends public code only at handshake, sends changing state and leaves a legacy session playable',()=>{
  const sent=[],g=world({mode:'explore'})
  const ws={readyState:1,bufferedAmount:0,send:data=>sent.push(JSON.parse(data)),close(){}}
  const hello={...profile,human:editedCode(),name:'Ash'}
  const s=new CoopSession({hello,origin:'https://test.example',change(){},socket:()=>ws})
  try{
    s.connect();ws.onopen()
    assert.equal(sent[0].human,human)
    assert.equal(sent[0].humanContract,humanContract)
    assert.ok(!JSON.stringify(sent).includes(hello.human))
    ws.onmessage({data:JSON.stringify({type:'welcome',room:'a'.repeat(32),role:'host',
      peer:{name:'Guest',human},humanContract})})
    s.prepare(g);s.attach(g)
    assert.equal(g.human,human)
    s.step(100,.1,false)
    g.p[0]+=1
    s.step(200,.1,false)
    g.humanState.wetness=1
    s.step(300,.1,false)
    const poses=sent.filter(m=>m.type==='pose')
    assert.equal(poses.length,3)
    assert.ok(!poses.some(row=>'human' in row))
    assert.ok(poses[0].humanWear)
    assert.equal(poses[1].humanWear,undefined)
    assert.equal(readHumanWear(poses[2].humanWear).wetness,1)
    s.humans=false
    s.setPeer({human,name:'Guest'})
    assert.equal(s.other.human,undefined)
    equipHuman(g,undefined)
    assert.equal(g.humanState,undefined)
  }finally{s.finish()}
})
