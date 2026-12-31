import test from 'node:test'
import {heavyCargo} from './fixture.mjs'
import {gameFormat} from '../src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {depositSite} from '../src/world-depth/id/client/deposit.js'
import {soloDeposits,inspectTerminal,openDeposits,validDeposits,depositCoins,depositBalance,pendingDeposit} from '../src/world-depth/cash/client/deposit.js'
import assert from 'node:assert/strict'
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
const host=g=>({authority:'host',member:g,pair,access:true})
const fresh=(seed,coins=100)=>({seed,mode:'explore',nonce:41,savedGenerator:GENERATOR_ID,bag:{coins,water:1}})
const options={cacheScale:.06}
const copy=x=>JSON.parse(JSON.stringify(x))
function packet(site,amount=35,request='D17',phase='reserve'){
  return {request,amount,phase,role:site.role}
}

function expectDenied(g,site,command,reason,overrides={}){
  const snapshot=JSON.stringify(g)
  const reply=depositCoins(g,site,command,{...host(g),...overrides})
  assert.equal(reply.ok,false,reason)
  assert.equal(reply.reason,reason,JSON.stringify(reply))
  assert.ok(reply.receipt.field)
  assert.deepEqual(reply.events,[])
  assert.equal(JSON.stringify(g),snapshot)
  return [reply.reason,reply.receipt.field]
}

function setup(g,site){
  assert.ok(validDeposits(g))
  assert.equal(openDeposits(g,20).reason,'invalid_amount')
  assert.ok(!Object.hasOwn(g,'depositAccount'))
  const before=copy(g.bag)
  const opened=openDeposits(g)
  assert.equal(opened.balance.protected,0)
  assert.deepEqual(g.bag,before)
  assert.equal(openDeposits(g).reason,'account_exists')
  for(const phase of ['reserve','commit']){
    const answer=depositCoins(g,site,packet(site,20,'opening',phase),host(g))
    assert.ok(answer.ok,answer.reason)
    assert.equal(answer.events.length,1)
    assert.ok(validDeposits(g))
  }
  assert.deepEqual(depositBalance(g),{ok:true,pocket:80,available:80,protected:20,pending:null,revision:2})
}

function refusalCases(g,site,foreign){
  const input=packet(site),calls=[]
  const deny=(game,place,cmd,reason,extra)=>calls.push(expectDenied(game,place,cmd,reason,extra))
  for(const amount of [0,3,-5,5.2,85])deny(g,site,{...input,amount},amount===85?'insufficient_funds':'invalid_amount')
  deny(fresh(g.seed),site,input,'missing_account')
  deny(g,site,{...input,phase:'commit'},'missing_hold')
  deny(g,site,{...input,phase:'reverse'},'invalid_code')
  deny(g,site,{...input,role:'T011-0002'},'missing_required_role')
  deny(g,site,input,'guest',{authority:'guest'})
  deny(g,site,input,'guest',{authority:undefined})
  deny(g,site,input,'foreign_member',{member:copy(g)})
  deny(g,site,input,'access_denied',{access:false})
  deny(g,site,input,'version_conflict',{pair:{...pair,pin:'other'}})
  deny(g,site,input,'version_conflict',{pair:{...pair,generator:'old'}})
  deny(g,foreign,input,'version_conflict')
  deny(g,{...site,detached:true},input,'terminal_away')
  deny(g,{...site,away:true},input,'terminal_away')
  const away=copy(g)
  away.depositAccount.away=[site.entity]
  assert.ok(validDeposits(away))
  for(const role of [site.role,site.alias])deny(away,site,{...input,role},'terminal_away')
  for(const session of [{serverReplica:true},{coopWorld:{}},{roadSeat:'guest'},{seatId:'host',metroParty:null}]){
    const replica={...g,...session}
    deny(replica,site,input,'guest')
    const old=fresh(g.seed)
    assert.equal(openDeposits({...old,...session}).reason,'guest')
  }
  const moved=copy(site)
  moved.at[0]++
  deny(g,moved,input,'binding_conflict')
  const duplicate=copy(site)
  duplicate.plan.bindings.push({...duplicate.plan.bindings[0],role:'test-other'})
  deny(g,duplicate,input,'duplicate_binding')
  const missing=copy(site)
  missing.plan.bindings.pop()
  deny(g,missing,input,'missing_required_role')
  const incompatible=copy(site)
  incompatible.aliasInput.role=site.role
  deny(g,incompatible,input,'binding_conflict')
  const readonly=Object.freeze({...g})
  deny(readonly,site,input,'read_only')
  const funds={...g,loan:'coins',loanCount:80}
  deny(funds,site,input,'loaned_funds')
  return calls
}

function hold(g,site){
  const request=packet(site)
  const oldBag=g.bag,oldAccount=g.depositAccount
  const before=JSON.stringify([oldBag,oldAccount])
  const held=depositCoins(g,site,{...request,role:site.alias},host(g))
  assert.deepEqual(held.receipt,{request:'D17',state:'reserve',revision:3})
  assert.equal(held.balance.pocket,80)
  assert.equal(held.balance.available,45)
  assert.equal(held.balance.protected,20)
  assert.equal(g.bag.coins,45)
  assert.deepEqual(held.events,[{type:'ledger.reserve',request:'D17',revision:3}])
  assert.equal(JSON.stringify([oldBag,oldAccount]),before)
  const saved=JSON.stringify(g)
  const repeated=depositCoins(g,site,request,host(g))
  assert.deepEqual(repeated.receipt,held.receipt)
  assert.deepEqual(repeated.events,[])
  assert.equal(JSON.stringify(g),saved)
  expectDenied(g,site,{...request,request:'D18'},'pending_deposit')
  expectDenied(g,site,{...request,amount:40},'request_conflict')
  assert.equal(pendingDeposit(g,{...site,away:true}),null)
  assert.deepEqual(pendingDeposit(g,site,site.alias),{...request,role:site.alias,phase:'commit'})
  assert.deepEqual(pendingDeposit(g,site),{...request,phase:'commit'})
  for(const damage of [
    s=>s.depositAccount.pending[0].amount++,
    s=>s.depositAccount.pending[0].amount+=5,
    s=>s.depositAccount.pending[0].request='other',
    s=>s.depositAccount.reservation.posted+=5,
    s=>s.depositAccount.reservation.receipt.revision++
  ]){
    const damaged=copy(g)
    damage(damaged)
    assert.equal(validDeposits(damaged),false)
    assert.equal(pendingDeposit(damaged,site),null)
    expectDenied(damaged,site,request,'invalid_account')
  }
  return held
}

function complete(g,site){
  const request=packet(site),ack=pendingDeposit(g,site)
  assert.ok(ack)
  assert.equal(g.bag.coins,45)
  expectDenied(g,site,{...ack,amount:40},'request_conflict')
  expectDenied(g,site,ack,'guest',{authority:'guest'})
  const receipt=depositCoins(g,site,ack,host(g))
  assert.ok(receipt.ok)
  assert.deepEqual(receipt.events,[{type:'ledger.commit',request:'D17',revision:4}])
  assert.equal(receipt.receipt.sink,site.entity)
  assert.equal(receipt.receipt.role,site.role)
  assert.equal(receipt.receipt.amount,35)
  assert.deepEqual(receipt.receipt.lines,[{wallet:'pocket',amount:-35},{wallet:site.entity,amount:35}])
  assert.equal(g.depositAccount.receipts.filter(r=>r.request===request.request).length,1)
  assert.equal(g.bag.coins,45)
  assert.equal(pendingDeposit(g,site),null)
  assert.ok(validDeposits(g))
  assert.deepEqual(depositBalance(g),{ok:true,pocket:45,available:45,protected:55,pending:null,revision:4})
  return receipt
}

function acknowledge(g,site,result){
  assert.ok(validDeposits(g))
  const bytes=JSON.stringify(g)
  const resend={...packet(site),phase:'commit',role:site.alias}
  const retry=depositCoins(g,site,resend,host(g))
  assert.deepEqual(retry.receipt,result.receipt)
  assert.deepEqual(retry.events,[])
  assert.deepEqual(depositBalance(g),result.balance)
  const repeated=depositCoins(g,site,packet(site),host(g))
  assert.ok(repeated.ok)
  assert.deepEqual(repeated.receipt,{request:'D17',state:'reserve',revision:3})
  assert.deepEqual(repeated.events,[])
  for(const amount of [0,3,40,85])expectDenied(g,site,{...resend,amount},'request_conflict')
  expectDenied(g,site,{...resend,phase:'cancel'},'request_closed')
  assert.equal(JSON.stringify(g),bytes)
  const clean=copy(g)
  for(const mutate of [
    s=>s.seed+=' ',
    s=>s.savedGenerator='old',
    s=>s.mode='survival',
    s=>s.nonce++,
    s=>s.bag.coins=-1,
    s=>s.depositAccount.protected++,
    s=>s.depositAccount.revision--,
    s=>s.depositAccount.receipts[0].amount+=5,
    s=>s.depositAccount.receipts[0].lines[1].amount++,
    s=>s.depositAccount.receipts[1].request='opening',
    s=>delete s.depositAccount.receipts[1],
    s=>s.depositAccount.receipts[1].role=site.alias,
    s=>s.depositAccount.receipts[1].sink='not-a-terminal',
    s=>s.depositAccount.away.push(site.entity,site.entity)
  ]){
    const changed=copy(g)
    mutate(changed)
    assert.equal(validDeposits(changed),false,String(mutate))
    expectDenied(changed,site,resend,changed.mode!=='explore'||changed.seed!==g.seed||changed.savedGenerator!==GENERATOR_ID?'version_conflict':'invalid_account')
  }
  assert.deepEqual(g,clean)
  return retry
}

function alternatives(held,site){
  const restored=copy(held),ack=pendingDeposit(restored,site,site.alias)
  const cancel={...ack,phase:'cancel'}
  const blocked=copy(held)
  Object.assign(blocked.bag,heavyCargo)
  expectDenied(blocked,site,cancel,'storage_full')
  const released=depositCoins(restored,site,cancel,host(restored))
  assert.ok(released.ok,released.reason)
  assert.equal(restored.bag.coins,80)
  assert.equal(released.balance.protected,20)
  assert.equal(released.balance.pending,null)
  assert.deepEqual(depositCoins(restored,site,cancel,host(restored)).events,[])
  expectDenied(restored,site,ack,'request_closed')
  const newOrder=packet(site,80,'all')
  assert.ok(depositCoins(restored,site,newOrder,host(restored)).ok)
  assert.equal(Object.hasOwn(restored.bag,'coins'),false)
  const all=depositCoins(restored,site,pendingDeposit(restored,site),host(restored))
  assert.equal(all.balance.protected,100)
  assert.equal(all.balance.available,0)
  assert.ok(validDeposits(restored))
  const spent=copy(held)
  spent.bag.coins-=10
  const after=depositCoins(spent,site,ack,host(spent))
  assert.ok(after.ok)
  assert.equal(after.balance.available,35)
  assert.equal(after.balance.pocket,35)
  assert.equal(after.balance.protected,55)
  return [released.balance,all.balance,after.balance]
}

// Start from the first hold, with no earlier terminal row to expose a moved
// reason. Both sides of the location check must survive each closing path.
function firstLocation(site){
  const g=fresh(site.plan.seed,80)
  assert.ok(openDeposits(g).ok)
  const reserve=packet(site)
  assert.ok(depositCoins(g,site,reserve,host(g)).ok)
  const moved=JSON.stringify(['deposit','not-a-real-site',[0,0,0]])
  for(const phase of ['reserve','commit','cancel']){
    const current=copy(g)
    const order={...reserve,phase}
    const closing=phase!=='reserve'
    if(closing){
      const old=current.depositAccount.reservation
      const reply=depositCoins(current,site,order,host(current))
      assert.ok(reply.ok)
      // Editing an old in-memory snapshot or returned event must not edit
      // the evidence retained for an already published command.
      old.at[0]++
      old.receipt.request='old'
      reply.events[0].type='other'
    }
    const reopened=copy(current)
    assert.ok(validDeposits(reopened))
    const balance=depositBalance(reopened)
    assert.equal(balance.available,phase==='cancel'?80:45)
    assert.equal(balance.protected,phase==='commit'?35:0)
    const again=depositCoins(reopened,site,{...order,role:site.alias},host(reopened))
    assert.ok(again.ok)
    assert.deepEqual(again.events,[])
    const mutations=[
      (row)=>row.reason=moved,
      (row)=>row.reason=JSON.stringify(['deposit',site.siteId,[0,0,0]]),
      (_,proof)=>proof.siteId='other',
      (_,proof)=>proof.at[2]++,
      (_,proof)=>proof.receipt.request='other',
      (row,_,account)=>{
        row.amount+=5
        if(phase==='commit'){
          row.lines[0].amount-=5
          row.lines[1].amount+=5
          account.protected+=5
        }
      }
    ]
    if(closing)mutations.push(
      (_,__,account)=>account.settlements.pop(),
      (_,__,account)=>account.settlements[0].event.revision++,
      (_,__,account)=>account.settlements[0].event.type=phase==='commit'?'ledger.cancel':'ledger.commit',
      (row,_,account)=>{
        row.state=phase==='commit'?'cancel':'commit'
        row.lines=row.state==='cancel'?[]:[{wallet:'pocket',amount:-35},{wallet:site.entity,amount:35}]
        account.protected=row.state==='cancel'?0:35
      })
    for(const mutate of mutations){
      const damaged=copy(reopened)
      const account=damaged.depositAccount
      const row=(closing?account.receipts:account.pending)[0]
      const proof=closing?account.settlements[0].reservation:account.reservation
      mutate(row,proof,account)
      const before=JSON.stringify(damaged)
      assert.equal(validDeposits(damaged),false)
      assert.equal(depositBalance(damaged).reason,'invalid_account')
      assert.equal(pendingDeposit(damaged,site),null)
      assert.equal(inspectTerminal(damaged,site,host(damaged)).reason,'invalid_account')
      expectDenied(damaged,site,order,'invalid_account')
      assert.equal(JSON.stringify(damaged),before)
    }
  }
}

function soloAccess(site){
  const game=fresh(site.plan.seed)
  assert.ok(soloDeposits(game))
  assert.ok(openDeposits(game).ok)
  assert.ok(depositCoins(game,site,packet(site),host(game)).ok)
  for(const session of [
    {mode:'survival'},{mode:'horde'},{benchmark:true},{serverReplica:true},{replica:{}},
    {coopWorld:{}},{coopLive:{}},{metroParty:new Map()},{roadSeat:'guest'},
    {seatId:'host',metroParty:null},{seatId:0},{guest:true},{otherSimulation:{}},
    {dead:true},{trainTrip:{}}
  ]){
    const blocked={...copy(game),...session}
    assert.equal(soloDeposits(blocked),false)
    assert.equal(pendingDeposit(blocked,site),null)
    assert.equal(inspectTerminal(blocked,site,host(blocked)).ok,false)
    expectDenied(blocked,site,packet(site),blocked.mode==='explore'?'guest':'version_conflict')
    const empty={...fresh(game.seed),...session}
    assert.equal(openDeposits(empty).ok,false)
    assert.equal(Object.hasOwn(empty,'depositAccount'),false)
  }
}

async function exercise(){
  // Each physical placement is measured once for the hold and once again
  // on the reopened world. The saved packet carries no provider or marker.
  const sites=[],saves=new Map(),observations=[]
  for(const seed of ['0','00']){
    const world=new World(seed,options)
    const site=depositSite(world)
    assert.ok(site.ok,site.reason)
    assert.equal(site.role,'T011-0001')
    assert.equal(site.alias,'T010-0001')
    assert.equal(site.input.entity,site.aliasInput.entity)
    firstLocation(site)
    soloAccess(site)
    sites.push(site)
    const g=fresh(seed)
    setup(g,site)
    const held=hold(g,site)
    saves.set(seed,await saveWorld(world,{progress:g}))
    observations.push({seed,siteId:site.siteId,at:site.at,held})
  }
  assert.notEqual(sites[0].entity,sites[1].entity)
  for(const site of sites){
    const g=fresh(site.plan.seed)
    const before=JSON.stringify(g)
    const inspect=inspectTerminal(g,site,host(g))
    assert.ok(inspect.ok)
    assert.deepEqual(inspectTerminal(g,site,host(g),site.alias).identity,inspect.identity)
    assert.equal(inspectTerminal(g,site,{...host(g),authority:'guest'}).reason,'guest')
    assert.equal(inspectTerminal(g,{...site,away:true},host(g)).reason,'terminal_away')
    assert.equal(inspectTerminal(g,site,{...host(g),access:false}).reason,'access_denied')
    assert.equal(inspectTerminal(g,site,{...host(g),pair:{...pair,pin:'other'}}).reason,'version_conflict')
    const foreign=sites.find(s=>s.plan.seed!==g.seed)
    assert.equal(inspectTerminal(g,foreign,host(g)).reason,'version_conflict')
    const survival={...g,mode:'survival'}
    assert.equal(inspectTerminal(survival,site,host(survival)).ok,false)
    assert.equal(JSON.stringify(g),before)
    setup(g,site)
    const row=observations.find(r=>r.seed===g.seed)
    row.refused=refusalCases(g,site,foreign)
  }
  for(const seed of ['00','0']){
    const {world,progress:g}=await restoreWorld(saves.get(seed),options)
    const site=depositSite(world)
    assert.deepEqual(site,sites.find(s=>s.plan.seed===seed))
    assert.ok(validDeposits(g))
    const row=observations.find(r=>r.seed===seed)
    row.alternatives=alternatives(g,site)
    const commit=complete(g,site)
    const after=await saveWorld(world,{progress:g})
    const restored=await restoreWorld(after,options)
    const retry=acknowledge(restored.progress,site,commit)
    assert.equal(restored.world.seed,site.plan.seed)
    assert.deepEqual(restored.progress,g)
    Object.assign(row,{commit,retry})
  }
  return observations
}

test('one protected balance across both roles survives exit, acknowledgement and rejoin',async()=>{
  const rows=await exercise()
  assert.equal(rows.length,2)
  for(const row of rows){
    assert.equal(row.commit.balance.protected,55)
    assert.deepEqual(row.retry.receipt,row.commit.receipt)
  }
})

test('Different terminal numbers cannot post to the same frontage or the same machine position',()=>{
  const world=new World('00',options)
  const a=depositSite(world),b=depositSite(world,2)
  assert.ok(a.ok&&b.ok)
  const g=fresh(world.seed)
  setup(g,a)
  for(const field of ['siteId','at']){
    const twin=structuredClone(b)
    const value=structuredClone(a[field])
    twin.plan.bindings[0][field]=twin[field]=value
    if(field==='siteId')twin.entry.id=value
    else{
      twin.mount.center=twin.entry.p=[value[0],value[2]]
      twin.mount.y=value[1]
    }
    expectDenied(g,twin,packet(twin),'binding_conflict')
  }
  assert.ok(depositCoins(g,b,packet(b),host(g)).ok)
  for(const pending of [true,false]){
    if(!pending)assert.ok(depositCoins(g,b,pendingDeposit(g,b),host(g)).ok)
    assert.ok(validDeposits(copy(g)))
    for(const field of ['siteId','at']){
      const altered=copy(g),account=altered.depositAccount
      const saved=pending?account.reservation:account.settlements.at(-1).reservation
      const row=pending?account.pending[0]:account.receipts.at(-1)
      saved[field]=structuredClone(a[field])
      row.reason=JSON.stringify(['deposit',saved.siteId,saved.at])
      assert.equal(validDeposits(altered),false,field)
      assert.equal(depositBalance(altered).reason,'invalid_account')
    }
  }
})
