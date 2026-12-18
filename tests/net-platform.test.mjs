import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {flat,world} from './fixture.mjs'
import {bounds,rect,tile} from '../src/geo.js'
import {infected} from '../src/horde.js'
import {decodeHorde} from '../src/horde-wire.js'
import {selectGun} from '../src/field-state.js'
import {makeFrame} from '../src/server-frame.js'
import {action,readControls} from '../src/server-actions.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {openWorldStore} from '../tools/world-store.mjs'
import {runJourney} from '../tools/net-journey.mjs'

// Use scripted arrivals instead of a long socket walk. The floor under
// the checkpoint, shared loot, shot receipts, save and restore are real.
const game={seed:'Unit',mode:'survival',nonce:29}
const roles=['host','guest','guest2','guest3']
const room='4'.repeat(32),track='bore/3'
const bag={id:'station/case',item:'chocolate',name:'Luggage',amount:1}
const nodes=[[[0,0],0,'street'],[[2,0],-12,'platform'],[[4,0],-12,'train'],[[6,0],-12,'bag'],
  [[130,0],-12,'checkpoint'],[[260,0],-12,'train'],[[270,0],-12,'platform'],[[390,0],0,'street']]
function ground(i){
  const d=flat(i,0),p=rect([170,0],[1,0],600,36)
  d.underground=[{id:track,p,box:bounds(p),kind:'metro',stacked:true,structure:{start:-12},clearance:4}]
  if(!i)d.containers.push({id:bag.id,p:[6.4,0],y:-11.4,kind:'crate',metro:true})
  return d
}

test('four simulated travellers contest one case and retain their deck through SQLite reopen',async t=>{
  const worldDir=await mkdtemp(join(tmpdir(),'elsewhere-journey-'))
  let db=openWorldStore(worldDir,1,true)
  t.after(async()=>{db.close();await rm(worldDir,{recursive:true,force:true,maxRetries:3})})
  const plan={stations:['A','B'],room,track,bag,nodes}
  const report={fired:0,confirmed:0,rejected:0,peakZombies:0,peakRssMiB:0}
  const group=[],kills=new Set()
  let state=new SharedState(game),revision=0,leg=0
  function connect(i){
    const role=roles[i],profile={name:'Player '+i,outfit:'hiker'}
    if(!revision&&!i)assert(db.create(room,game,profile)&&db.invites(room,roles.length))
    const welcome={role,...db.load(room,role,profile)}
    const saved=revision?restoreState(game,welcome.personal,welcome.shared):undefined
    const g=world({...game,saved},ground(0))
    for(let j=1;j<=tile(390);j++)g.integrate(ground(j))
    state.bind(role,g)
    g.readyAtSpawn(!!saved)
    assert(selectGun(g,'courier'))
    const decisions=[],tx={},rx={}
    const c={i,welcome,g,weapon:'courier',state:{},seq:0,serial:0,
      commands:new Map(),shots:new Map(),deaths:new Set(),
      input(input={},camYaw=0){assert(readControls({input,paused:false,camYaw,pitch:0}))},
      act(command){
        const ok=action(g,command)
        decisions.push([++c.seq,ok])
      },
      send(message){
        assert.equal(role,'host')
        assert.equal(message.type,'save')
        const {personal,shared}=state.checkpointGroup()
        revision=db.commitWorld(room,revision,personal,shared)
        c.saved={revision,seq:message.seq}
      },
      frame(){
        g.time+=.1
        const data=JSON.parse(JSON.stringify(makeFrame(g,tx)))
        Object.assign(c.state,data)
        if(data.hordeDelta)decodeHorde(c.state,data,rx)
        report.peakZombies=Math.max(report.peakZombies,c.state.enemies.length)
        for(const z of c.state.enemies)if(!z.hp)c.deaths.add(z.id)
        for(const shot of data.shots||[])if(c.shots.delete(shot.serial)){
          if(shot.rejected)report.rejected++
          else report.confirmed++
          for(const [id,hp] of shot.targets||[])if(!hp)kills.add(id)
        }
        c.onFrame?.({data,decisions:decisions.splice(0)})
      }}
    group[i]=c
  }
  for(let i=0;i<roles.length;i++)connect(i)
  plan.sight=group[0].g.space
  const guard=Object.assign(infected('guard',[2,-6],group[0].g.seedInt,true),{floorY:-12,yaw:Math.PI,hp:1})
  for(const c of group)c.g.enemies=[guard]
  group[0].g.cache[bag.id]={[bag.item]:1}
  async function wait(done,label){
    for(let n=0;n<18;n++){
      if(done())return
      if(label==='first station to checkpoint'||label==='checkpoint to second station'){
        // Stay for a second frame at the case to receive the decision.
        const index=[0,1,2,3,3,4,5,6,7][leg++]
        assert(nodes[index],label)
        for(const c of group){
          c.g.p=nodes[index][0].slice()
          c.g.y=nodes[index][1]
        }
      }
      for(const c of group)c.frame()
    }
    assert.fail(label)
  }
  async function reopen(){
    assert.equal(revision,1)
    db.close()
    db=openWorldStore(worldDir,1,true)
    state=new SharedState(game,db.load(room,'guest').shared)
    for(const i of [1,2,3,0])connect(i)
    for(const c of group)c.frame()
    return 1
  }
  await runJourney({plan,group,report,wait,kills,seconds:60,rtt:100,worldDir,reopen})
  assert.equal(report.journey.reopened,1)
  assert.equal(report.journey.arrivalRevision,2)
  assert.equal(report.journey.claims.filter(Boolean).length,1)
  assert.equal(report.kills,1)
  assert.equal(report.journey.clients[0].firstPlatform.shots,1)
  for(const role of roles){
    const {shared,personal}=db.load(room,role)
    assert(Object.hasOwn(shared.killed,'guard'))
    assert(!shared.cache[bag.id].chocolate)
    assert.deepEqual(personal.p,nodes.at(-1)[0])
  }
})
