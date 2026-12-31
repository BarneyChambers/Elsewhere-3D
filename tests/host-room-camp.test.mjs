import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {dist,heading,sub,tile} from '../src/geo.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {prepareCheckpoint} from '../tools/checkpoint-codec.mjs'
import {checkpoint} from '../src/coop-save.js'
import {runId} from '../src/saves.js'
import {action,keyAction,menuAction,packAction,openSource} from '../src/server-actions.js'
import {interactionStep} from '../src/interaction.js'
import {transferPlan} from '../src/transfer-plan.js'
import {withinReach} from '../src/vicinity.js'
import {applyCommand} from '../src/world-depth/host/contract.js'
import {roomCampAction} from '../src/world-depth/host/owner/room-camp.js'
import {heavyCargo} from './fixture.mjs'

const source='drop/camp-kit'
const idle={w:false,s:false,a:false,d:false,jump:false,run:false}
const copy=structuredClone
const same=assert.deepEqual
const wire=value=>JSON.parse(JSON.stringify(value))
const kit=g=>g.drops.find(d=>d.id===source)

function terrain(seed){
  const world=new World(seed,{cacheScale:.06})
  const settings={seed,mode:'explore',nonce:1}
  const start={...chooseSpawn(world,settings.nonce),seed,generator:GENERATOR_ID}
  const land=new Land(world).generate(...start.p.map(tile),0,'explore','full',0)
  function room(checkpoint,roles=['host','guest']){
    const shared=new SharedState(settings,checkpoint?.shared)
    for(const role of roles){
      const saved=checkpoint&&restoreState(settings,checkpoint.personal[role],checkpoint.shared)
      if(saved){
        assert.ok(!Object.hasOwn(saved,'roomCamp'))
        assert.ok(!Object.hasOwn(saved,'campCommand'))
      }
      const g=new Game(start,{...settings,saved,outfit:'hiker'})
      shared.bind(role,g)
      g.integrate(copy(land))
      g.readyAtSpawn(!!saved)
    }
    shared.sync()
    return shared
  }
  return room
}

function approach(g){
  const drop=kit(g)
  const from=g.p.slice()
  let steps=0
  while(steps<120&&dist(drop.p,g.p)>1.35){
    g.camYaw=heading(sub(drop.p,g.p))
    g.walk({...idle,w:true},1/30)
    steps++
  }
  for(let i=0;i<12;i++)g.walk(idle,1/30)
  assert.ok(steps>0&&withinReach(g,drop))
  return {at:[drop.p[0],drop.y,drop.p[1]],from,to:g.p.slice(),steps}
}

function search(g){
  const drop=kit(g)
  g.camYaw=heading(sub(drop.p,g.p))
  g.pitch=Math.atan2(g.y+1.23-(drop.y+.28),dist(g.p,drop.p))
  g.updateContext()
  assert.equal(g.prompt?.action,'search')
  assert.equal(g.prompt.item,drop)
  assert.ok(action(g,keyAction('KeyE')))
  for(let i=0;i<150&&!openSource(g);i++)interactionStep(g,idle,1/30)
  assert.equal(openSource(g),drop)
}

function inventory(shared){
  const {cache,drops,roomCamp}=shared.body
  const players=[...shared.games].map(([role,g])=>[role,g.bag,g.actionBar,g.stats,g.messages])
  return copy({cache,drops,roomCamp,players})
}

function durable(shared){
  const snapshot=shared.checkpointGroup()
  const {rows,sharedText}=prepareCheckpoint(shared.settings,snapshot.personal,snapshot.shared)
  const personal=Object.fromEntries(Object.entries(rows).map(([role,row])=>[role,JSON.parse(row.text)]))
  const restored={personal,shared:JSON.parse(sharedText)}
  for(const row of Object.values(personal)){
    assert.ok(!Object.hasOwn(row,'roomCamp'))
    assert.ok(!Object.hasOwn(row,'campCommand'))
  }
  validateGroup(shared.settings,personal,restored.shared)
  return restored
}

function assertDecision(reply){
  const {state,input,authority,result}=reply.decision
  assert.equal(reply.ok,result.ok)
  same(result,applyCommand(state,input,authority))
  assert.equal(state.grants.length,1)
  same([authority.actor,authority.connection,authority.payer,state.grants[0].actor],
    Array(4).fill(input.actor))
  return result
}

const marked=data=>({...wire(data),campTake:1})

function untouched(shared,role,data,tick=25){
  const prior=inventory(shared)
  const result=roomCampAction(shared,role,data,tick,tick*50)
  same(inventory(shared),prior)
  if(result?.decision){
    const replay=assertDecision(result)
    assert.equal(replay.next,result.decision.state)
    same(replay.events,[])
  }
  return result
}

function corrupt(settings,{shared,personal}){
  for(const damage of [
    s=>{s.roomCamp=null},
    s=>{delete s.roomCamp.event},
    s=>{s.roomCamp.receipt.id+='-other'},
    s=>{s.roomCamp.receipt.epoch++},
    s=>{s.roomCamp.receipt.payer='guest7'},
    s=>{s.roomCamp.receipt.owner=s.roomCamp.event.owner='other'},
    s=>{s.roomCamp.event.detail.count=2},
    s=>{s.roomCamp.event.tick++},
    s=>{s.roomCamp.event.subjects.reverse()},
    s=>{s.roomCamp.extra=true},
    s=>{s.cache[source].wall=1},
    s=>{s.issuedCamp=false}
  ]){
    const bad=copy(shared)
    damage(bad)
    assert.throws(()=>restoreState(settings,personal.host,bad),/Invalid dedicated world save/)
    assert.throws(()=>validateGroup(settings,personal,bad),/Invalid dedicated world save/)
  }
  assert.throws(()=>validateGroup(settings,{host:{...personal.host,roomCamp:shared.roomCamp}},shared))
}

// Start outside reach and open Search through the real interaction. A
// second actor and later reconnects see one winner in the host's own store.
function duel(create,winner,loser){
  const shared=create()
  const g=shared.games.get(winner),other=shared.games.get(loser)
  const take=marked(packAction('take','wall',kit(g),false,1))
  const bulk=marked(packAction('all','supplies'))
  assert.equal(untouched(shared,winner,take).decision.result.reason,'not_eligible')
  assert.equal(untouched(shared,winner,packAction('all',null)),null)
  const walk=approach(g)
  approach(other)
  for(const request of [take,bulk]){
    same(untouched(shared,winner,{...request,campReplay:true}),{ok:false})
  }
  const searchTake=marked(menuAction('take','wall',kit(g)))
  assert.equal(untouched(shared,winner,searchTake).decision.result.reason,'not_eligible')
  same(untouched(shared,winner,{...take,grant:{actor:loser}}),{ok:false})
  same(untouched(shared,winner,{...take,campTake:2}),{ok:false})
  same(untouched(shared,winner,{...take,count:-1}),{ok:false})
  same(untouched(shared,winner,packAction('bind','wall',kit(g),false,undefined,35)),{ok:false})
  assert.equal(untouched(shared,winner,{...take,count:2}).decision.result.reason,'insufficient_stock')
  same(untouched(shared,winner,packAction('wear','wall',kit(g))),{ok:false})
  const clothing=packAction('all','clothing')
  assert.equal(untouched(shared,winner,clothing),null)
  same(untouched(shared,winner,{...clothing,campReplay:true}),{ok:false})
  same(untouched(shared,winner,{...take,campReplay:false}),{ok:false})
  assert.equal(untouched(shared,winner,packAction('all','needed')),null)
  assert.equal(untouched(shared,winner,packAction('take','wood',kit(g))),null)
  search(g)
  const sent={...searchTake,camYaw:g.camYaw,pitch:g.pitch}
  const fresh=assertDecision(roomCampAction(shared,winner,sent,30,1500))
  assert.ok(fresh.ok,fresh.reason)
  const {receipt,events}=fresh
  assert.equal(events.length,1)
  const world=JSON.stringify([GENERATOR_ID,g.seed,'world',1])
  assert.equal(receipt.world,world)
  assert.equal(receipt.id,JSON.stringify(['camp',world,g.nonce,winner]))
  assert.equal(receipt.owner,runId(shared.settings))
  same([receipt.actor,receipt.payer,receipt.tick,receipt.gameMs,receipt.count],[winner,winner,30,1500,1])
  same([g.bag.wall,other.bag.wall,g.cache[source].wall],[1,undefined,undefined])
  const before=inventory(shared)
  for(const request of [take,bulk]){
    const replay=untouched(shared,winner,{...request,campReplay:true},31).decision.result
    same(replay.receipt,receipt)
    same(replay.events,[])
  }
  const stale=untouched(shared,loser,take,31).decision.result
  assert.equal(stale.reason,'stale_revision')
  same([stale.receipt.resync.holder,stale.receipt.resync.remaining],[winner,0])
  assert.equal(untouched(shared,loser,bulk,32).ok,false)
  assert.equal(untouched(shared,winner,{...take,count:2},33).decision.result.reason,'id_conflict')
  same(untouched(shared,winner,bulk,34).decision.result.receipt,receipt)
  same(inventory(shared),before)
  const saved=durable(shared)
  same(saved.shared.roomCamp,{receipt,event:events[0]})
  assert.equal(saved.personal[winner].bag.wall,1)
  assert.equal(saved.personal[loser].bag.wall,undefined)
  corrupt(shared.settings,saved)
  return {saved,winner,loser,sent,bulk,walk,receipt}
}

function rejoin(create,{saved,winner,loser,sent,bulk,receipt}){
  const shared=create(saved,[loser,winner])
  const g=shared.games.get(winner)
  const repeated=untouched(shared,winner,sent,1).decision.result
  assert.ok(repeated.ok)
  same(repeated.receipt,receipt)
  same(untouched(shared,winner,bulk,2).decision.result.receipt,receipt)
  assert.equal(untouched(shared,loser,bulk,3).decision.result.reason,'stale_revision')
  assert.equal(untouched(shared,winner,packAction('all','supplies')),null)
  same(durable(shared).shared.roomCamp,saved.shared.roomCamp)
  assert.ok(!Object.hasOwn(g.snapshot(),'roomCamp'))
  assert.ok(!Object.hasOwn(g.snapshot(),'campCommand'))
  shared.unbind(winner)
  same(untouched(shared,winner,sent),{ok:false})
  return {seed:g.seed,winner,receipt:repeated.receipt,replayEvents:repeated.events.length}
}

function alternatives(create){
  for(const route of ['take','pocket','bind','all','needed','searchAll']){
    const shared=create(undefined,['host'])
    const g=shared.games.get('host')
    const site=kit(g)
    approach(g)
    const bar=g.actionBar.slice()
    let data
    if(route==='searchAll'){
      search(g)
      data=menuAction('all',undefined,site)
    }else if(route==='needed'){
      assert.ok(action(g,menuAction('shopping','item~wall~0~1')))
      data=packAction('all','needed')
    }else if(route==='all')data=packAction('all','supplies')
    else if(route==='bind')data=packAction('bind','wall',site,false,undefined,2)
    else data=packAction(route,'wall',site)
    // Legacy messages have no marker. They must still pass through the
    // owner when and only when they would take the original wall.
    const result=assertDecision(roomCampAction(shared,'host',wire(data),3,90))
    assert.ok(result.ok,route)
    assert.equal(g.bag.wall,1)
    assert.equal(g.cache[source]?.wall,undefined)
    if(route==='bind')bar[2]='wall'
    same(g.actionBar,bar)
    if(route==='all'||route==='searchAll')assert.equal(g.bag.bedroll,1)
    else assert.equal(g.cache[source].bedroll,1)
    same(untouched(shared,'host',marked(data)).decision.result.receipt,result.receipt)
  }
}


// Exercise the same JSON codec used by the checkpoint worker. Complete
// removal of the shell must not destroy the receipt or let an older seat
// reintroduce the starting stock from its private, pre-upgrade checkpoint.
function emptyAndReturn(create){
  const shared=create()
  const host=shared.games.get('host'),guest=shared.games.get('guest')
  const old=wire(checkpoint(guest,false)).personal
  assert.equal(old.cache[source].wall,1)
  approach(host)
  approach(guest)
  const sweep=wire(packAction('all',null))
  const result=assertDecision(roomCampAction(shared,'host',sweep,10,500))
  assert.ok(result.ok)
  // With no wall left, an unmarked Take all keeps working for other goods.
  assert.equal(untouched(shared,'guest',sweep),null)
  if(kit(guest))assert.ok(action(guest,sweep))
  assert.equal(kit(host),undefined)
  assert.equal(host.cache[source],undefined)
  const saved=durable(shared)
  const visitor=restoreState(shared.settings,old,saved.shared)
  assert.equal(visitor.cache[source],undefined)
  assert.ok(!visitor.drops.some(row=>row.id===source))
  assert.ok(!Object.hasOwn(visitor,'roomCamp'))
  const reopened=create({...saved,personal:{...saved.personal,guest:old}})
  assert.equal(kit(reopened.games.get('guest')),undefined)
  assert.equal(reopened.body.cache[source],undefined)
  same(untouched(reopened,'host',marked(sweep)).decision.result.receipt,result.receipt)
  same(durable(reopened).shared.roomCamp,saved.shared.roomCamp)
}

function constrained(create){
  const shared=create(undefined,['host'])
  const game=shared.games.get('host')
  const drop=kit(game)
  approach(game)
  for(let n=0;n<100;n++)if(!game.give('wood'))break
  const take=marked(packAction('take','wall',drop))
  assert.equal(untouched(shared,'host',take).decision.result.reason,'capacity')
  same(untouched(shared,'host',marked(packAction('all','clothing'))),{ok:false})
  const stock=game.cache[source].wall
  drop.p.push(0)
  same(untouched(shared,'host',take),{ok:false})
  drop.p.pop()
  assert.equal(game.cache[source].wall,stock)
  assert.equal(shared.body.roomCamp,undefined)
}


// Compare host routing with the same game command on a fresh native world.
// No distance or stock overrides. A nearby dropped wall can cover a list
// before the original kit, and a full pack can still fit lighter supplies.
function compareBulk(create){
  for(const mode of ['fresh','weight','search','needed']){
    function observe(useOwner,marked=false){
      const shared=create(undefined,['host'])
      const g=shared.games.get('host')
      approach(g)
      const site=kit(g),chest=g.cache[source]
      let command=packAction('all','supplies')
      if(mode==='weight'||mode==='search'){
        // Leave one kilogram and four pockets. Timber alone fills the pockets first.
        for(const [id,n] of Object.entries(g.bag))assert.ok(g.give(id,-n))
        assert.ok(g.exchange(heavyCargo))
        assert.equal(g.capacity-g.load,1)
        assert.equal(transferPlan(g,site,chest,'wall').max,0)
        assert.equal(transferPlan(g,site,chest,'bedroll').max,1)
        if(mode==='search'){
          search(g)
          command=menuAction('all',undefined,site)
        }
      }else if(mode==='needed'){
        for(let i=0;i<8;i++)g.walk({...idle,s:true},1/30)
        for(let i=0;i<12;i++)g.walk(idle,1/30)
        assert.ok(withinReach(g,site)&&g.give('wall')&&g.drop('wall'))
        assert.ok(action(g,menuAction('shopping','item~wall~0~1')))
        command=packAction('all','needed')
      }
      const data=wire({...command,camYaw:1.43,pitch:.4,...marked&&{campTake:1}})
      const result=useOwner&&roomCampAction(shared,'host',data,26,50)
      if(useOwner)assert.ok(result)
      const ok=result?result.ok:!!action(g,data)
      assert.equal(ok,true)
      if(useOwner){
        assert.equal(!!shared.body.roomCamp,mode==='fresh')
        assert.equal(!!result.supplies,mode!=='fresh')
        if(result.supplies)assert.equal(result.decision,undefined)
      }
      if(mode==='needed')assert.equal(chest.wall,1)
      if(mode!=='needed')assert.equal(g.bag.bedroll,1)
      return {ok,bag:{...g.bag},remaining:{...chest},messages:g.messages.map(m=>m.text),
        yaw:g.camYaw,pitch:g.pitch,drops:g.drops.map(d=>d.id)}
    }
    const baseline=observe(false)
    same(observe(true),baseline)
    same(observe(true,true),baseline)
  }
}

export function observe(){
  const stages=[]
  for(const [seed,winner,loser] of [['0','host','guest'],['00','guest','host']]){
    const create=terrain(seed)
    const stage=duel(create,winner,loser)
    stages.push({seed,...stage})
    compareBulk(create)
    if(seed==='0'){
      alternatives(create)
      constrained(create)
      emptyAndReturn(create)
    }
  }
  assert.notDeepEqual(stages[0].walk.at,stages[1].walk.at)
  return stages.toReversed().map(stage=>({...rejoin(terrain(stage.seed),stage),walk:stage.walk}))
}

test('dedicated Explore camp transfers one wall and replays only the committed receipt on cold restore',t=>{
  t.diagnostic('ROOM_CAMP '+JSON.stringify(observe()))
})
