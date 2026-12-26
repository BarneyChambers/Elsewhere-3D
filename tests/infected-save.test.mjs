import test from 'node:test'
import assert from 'node:assert/strict'
import {infected,infectedState,infectedSnapshot} from '../src/horde.js'
import {planVault,travelFrame} from '../src/traversal.js'
import {dropFrame} from '../src/mantle.js'
import {enterWindow} from '../src/window-entry.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {world,flat} from './fixture.mjs'

function fixture(){
  const g=world({mode:'survival',nonce:4})
  g.readyAtSpawn()
  const z=infected('neighbour',[0,0],g.seedInt)
  g.enemies=[z]
  return {g,z}
}

test('physics, rendering, spatial and network objects cannot leave the live actor',()=>{
  const {g,z}=fixture()
  z.flight={id:'stair',i:2,sign:-1,side:1}
  const original=infectedSnapshot(z)
  const transient={ragdoll:{joints:[]},i:7,j:-1,targetSeat:'guest',predictedReaction:{down:true},
    blendPose:{},netAt:121,renderCache:new Map(),nextRuntimeOnly:{gpu:()=>{}}}
  Object.assign(z,transient)
  z.flight.cache=transient.renderCache
  const checkpoint=validateSurvivor(g.snapshot())
  assert.deepEqual(checkpoint.enemies,[original])
  assert.equal(z.renderCache,transient.renderCache)
  assert.equal(z.flight.cache,transient.renderCache)
  z.flight.i++;z.p[0]++
  assert.deepEqual(checkpoint.enemies,[original])
  const old={...original,i:12,j:3,futureStyle:{version:1}}
  assert.doesNotThrow(()=>validateSurvivor({...checkpoint,enemies:[old]}))
  const loaded=infectedState(old)
  assert.equal(loaded.i,undefined)
  assert.equal(loaded.j,undefined)
  assert.ok(!Object.hasOwn(loaded,'futureStyle'))
  assert.deepEqual(infectedSnapshot(loaded),original)
  for(const key of ['ragdoll','targetSeat','predictedReaction','blendPose','netAt']){
    const bad={...original,[key]:transient[key]}
    assert.throws(()=>validateSurvivor({...checkpoint,enemies:[bad]}),/infected/)
  }
})

test('real vault, fence, roof and drop plans resume at the same point and finish on the same surface',()=>{
  const {g,z}=fixture()
  for(const kind of ['vault','fence','mantle']){
    const tile=flat(),h=kind==='fence'?1.92:.94
    if(kind==='mantle')tile.vehicles.push({id:'truck',p:[0,-1.62],u:[1,0],model:0,y:0,yaw:Math.PI/2})
    else tile.solids.push({a:[-4,-.65],b:[4,-.65],r:.055,y:0,h,fence:kind==='fence'})
    const plan=planVault(world({mode:'explore'},tile).space,[0,0],0,[0,-1])
    assert.equal(plan?.kind,kind)
    z.vault=plan;z.p=[0,0]
    travelFrame(z,plan.duration*.42)
    const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
    const copy=infectedState(saved.enemies[0])
    for(const fraction of [.16,.51])assert.deepEqual(travelFrame(copy,plan.duration*fraction),travelFrame(z,plan.duration*fraction))
    assert.deepEqual(copy.p,plan.land)
    assert.equal(copy.support,z.support)
  }
  for(const retain of [true,false]){
    z.descent={start:z.p.slice(),land:[0,-1],y:1.1,floor:0,vertical:0,duration:.45,progress:.2,retain}
    z.air=true
    const copy=infectedState(validateSurvivor(g.snapshot()).enemies[0])
    assert.deepEqual(dropFrame(copy,.15),dropFrame(z,.15))
    assert.deepEqual(dropFrame(copy,.3),dropFrame(z,.3))
    assert.equal(copy.support,retain?'truck':null)
    assert.equal(copy.air,false)
  }
})

test('old stair lanes and forked flights load, and a resumed window entry still checks for a new board',()=>{
  const {g,z}=fixture()
  for(const side of [undefined,-1,1]){
    z.flight={id:'stairs',sign:1,i:0,...side&&{side}}
    const copy=infectedState(validateSurvivor(g.snapshot()).enemies[0])
    assert.deepEqual(copy.flight,z.flight)
  }
  delete z.flight
  z.ingress={id:'pane',room:'room',sill:1,y:0,startY:0,start:[0,0],outside:[0,0],inside:[0,-1],
    out:[0,1],progress:.35,duration:3}
  const file=validateSurvivor(g.snapshot())
  g.brokenPanes.pane=true
  for(const blocked of [false,true]){
    if(blocked)g.space.patches.set('pane',{})
    const copy=infectedState(file.enemies[0])
    assert.equal(enterWindow(g,copy,3),!blocked)
    assert.equal(copy.ingress,undefined)
    assert.deepEqual(copy.p,blocked?[0,0]:[0,-1])
  }
})

test('malformed movement, impossible combinations and incomplete reactions fail before restore',()=>{
  const {g}=fixture(),file=g.snapshot(),base=file.enemies[0]
  const step={progress:.45,duration:.74,start:[8,4],y:1,land:[10,4],floor:1}
  const states=[
    {flight:{id:'stair',i:2,sign:-1,side:1}},
    {vault:{...step,kind:'vault',u:[1,0],heading:1.57,length:2,front:.7,back:1,ledge:[8.7,4],high:.8,top:1.8,step:.2}},
    {descent:{...step,vertical:0,retain:false}},
    {ingress:{id:'pane',room:'room',sill:2,startY:1,inside:[9,4],outside:[8,4],out:[-1,0],
      start:[8,4],y:1,progress:.45,duration:3}},
    {press:{phase:.3,drive:.4,reach:.07},resident:{id:'room',out:[0,1]}},
    {reaction:{at:1,pause:.1,length:.22,side:1,push:.1},push:[0,-1]}
  ]
  const check=patch=>validateSurvivor({...file,enemies:[{...base,...patch}]})
  const notice={bearing:1.5,side:1,duration:.4,age:-.16}
  const listener=check({notice}).enemies[0]
  assert.deepEqual(infectedState(listener).notice,notice)
  assert.notEqual(infectedState(listener).notice,notice)
  for(const patch of [{age:-8},{age:4},{age:null},{duration:0},{duration:9},{side:0},{bearing:null},{target:[]}])
    assert.throws(()=>check({notice:{...notice,...patch}}),/infected/)
  for(const state of states)assert.doesNotThrow(()=>check(state))
  for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)assert.throws(()=>check({...states[i],...states[j]}),/infected/)
  for(const invalid of [
    {peek:[1,0]},{peek:[4,1],observedAt:4,memory:[2,2],search:[-4,1]},
    {doorClue:{p:[0,0],id:'gate'}},{strideClue:[7,7],memory:[0,1]},
    {flight:{...states[0].flight,i:-1}},{flight:{...states[0].flight,side:0}},
    {flight:{...states[0].flight,renderer:{}}},{vault:{...states[1].vault,land:[1]}},
    {vault:{...states[1].vault,length:0}},{vault:{...states[1].vault,back:undefined}},
    {descent:{...states[2].descent,duration:0}},{ingress:{...states[3].ingress,progress:2}},
    {press:{phase:1}},{resident:{id:'room'}},{reaction:states[5].reaction},
    {memory:[null,1]},{seenVelocity:[1]},{missing:16},{gear:'unknown'}
  ])assert.throws(()=>check(invalid),/infected/)
})

test('Horde travellers keep wounds and identity without carrying active movement or a target into the next town',()=>{
  const g=world({mode:'horde',nonce:7})
  g.readyAtSpawn()
  const z=g.enemies[0]
  z.missing=2
  g.relocate({town:'Field',p:[0,0],centre:[0,0]})
  const file=g.snapshot(),traveller=file.round.travellers[0]
  assert.equal(traveller.id,z.id)
  assert.equal(traveller.missing,2)
  assert.doesNotThrow(()=>validateSurvivor(file))
  assert.deepEqual(infectedSnapshot({...traveller,targetSeat:'guest',p:[0,0],i:2}),traveller)
  for(const extra of [{targetSeat:'guest'},{vault:{}},{missing:16},{hp:0}]){
    file.round.travellers[0]={...traveller,...extra}
    assert.throws(()=>validateSurvivor(file),/travelling infected/)
  }
})
