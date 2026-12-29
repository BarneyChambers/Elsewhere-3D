import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {restoreWorld, saveWorld} from '../Elsewhere/src/saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {Game} from '../src/game.js'
import {add,centerBox,tile} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {walkingGrid} from '../src/floor-space.js'
import {localCounter,marketDay,costOf,quote,buyOrder} from '../src/trade.js'
import {editList,shoppingPlan,validList} from '../src/shopping.js'
import {checkout,counterOrder} from '../src/stock/checkout.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {backupBytes,exportRun} from '../src/saves.js'
import {postLedger} from '../src/world-depth/cash/contract.js'

// Optional source comparison for the two native shop fixtures. This only
// compares proposals to the authoritative checkout. It never funds that
// checkout, publishes a second purchase or changes the existing save schema.
const reference={game:'87aff8d7e61c8bac83b4c0f9af895257529964b8',atlas:'21e3c43415b19e57282c2e9dda0a67ed13f99969',
  pin:'21e3c43415b19e57282c2e9dda0a67ed13f99969',generator:GENERATOR_ID}
const copy=value=>JSON.parse(JSON.stringify(value))
const options={cacheScale:.1}

function geography(world, pair, resolveRole, lookup, centerBox, assert) {
  const {seed, generatorId, home} = world;
  const planKey = JSON.stringify([generatorId, seed, 'world', 1]);
  assert.equal(pair.generator, generatorId);
  const features = world.query(centerBox(home.p, 192), 19);
  const byId = new Map(features.map(f => [f.id, f]));
  const publicForPurchase = f => f && !['no', 'private'].includes(f.tags.access);
  const open = features.filter(f => {
    const door = byId.get(f.id + '/door');
    return f.kind === 'area' && !!f.tags.building && publicForPurchase(f) &&
      publicForPurchase(door) && door.tags.entrance === 'main';
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const local = open.filter(f => f.tags.building === 'retail');
  const shop = local.find(f => byId.get(f.id + '/door').p[0].every((v, i) => Math.abs(v - home.p[i]) < 55)) || local[0];
  const house = open.find(f => ['house','apartments','detached','semidetached_house'].includes(f.tags.building));
  assert.ok(house && shop && house.id !== shop.id);
  const binding = (role,site,id) => {
    const door = byId.get(site.id + '/door');
    const [x,z] = door.p[0];
    return {role,id,siteId:door.id,level:0,slot:0,at:[x,world.groundAt(x,z),z],source:site.id};
  };
  const rows = [
    binding('buyer',house,JSON.stringify(['resident',house.id])),
    binding('counter',shop,shop.id + '/shelf')
  ];
  const plan = {key:planKey,seed,version:1,bindings:rows};
  function resolve(row) {
    const input = {schema:1,planKey,role:row.role,entity:row.id,level:row.level,slot:row.slot,source:row.source};
    const state = {planKey};
    const hit = resolveRole(state,input,{plan,pair,lookup});
    assert.ok(hit.ok);
    assert.equal(hit.next,state);
    assert.deepEqual(hit.events,[]);
    assert.equal(hit.receipt.entity,row.id);
    assert.equal(hit.receipt.siteId,row.siteId);
    assert.deepEqual(hit.receipt.at,row.at);
    return hit.receipt;
  }
  const buyer = resolve(rows[0]);
  const seller = resolve(rows[1]);
  const crossed = resolveRole({planKey},{schema:1,planKey,role:seller.role,
    entity:buyer.entity,slot:0,level:0},{plan,pair,lookup});
  assert.equal(crossed.reason,'binding_conflict');
  assert.equal(crossed.receipt.field,'input.entity');
  return {buyer,seller,planKey,denied:crossed.reason};
}

function sector(world,identity,previous) {
  const {seed,home}=world
  const start={seed,p:home.p,centre:home.p,town:home.name,yaw:0}
  const data=new Land(world).generate(...home.p.map(tile),0)
  const {seller}=identity
  const counter=data.containers.find(f=>f.counter&&f.id===seller.entity)
  const room=data.rooms.find(r=>r.id===seller.source)
  const door=data.doors.find(d=>d.id===room?.id)
  assert(counter&&room?.counter&&door)
  const grid=walkingGrid(room,add(room.door,door.out,-.87))
  assert(grid.walk(room.fittings))
  const stand=grid.approach(room.fittings.find(f=>f.counter))
  assert(stand)
  function enter(saved){
    const g=new Game(start,{testKit:false,saved})
    g.integrate(data)
    g.readyAtSpawn(Boolean(saved))
    if(!saved){
      g.bag={coins:40}
      g.equip={}
      g.reindex()
      g.p=stand.slice()
      g.y=room.y
      g.room=g.space.room(g.p,g.y)
    }
    assert.equal(g.room?.id,room.id)
    assert(!g.space.solid(g.p,g.y,.32))
    assert.equal(localCounter(g)?.id,counter.id)
    return g
  }
  return {g:enter(previous),stand,enter,counter}
}

const account=(g,f)=>copy({bag:g.bag,trades:g.trades,list:g.shopping,
  count:g.stats.traded??0,counter:marketDay(g,f)})
function translated(g,counter,identity,order) {
  const {buyer,seller,planKey}=identity
  const ticket=marketDay(g,counter)
  const {id:item,n:quantity}=order.lines[0]
  const stock=Object.keys(ticket.shelf).sort().filter(k=>ticket.shelf[k])
    .map(k=>({item:k,quantity:ticket.shelf[k]}))
  const prior={planKey,revision:0,accounts:[
    {id:'purse',owner:buyer.entity,posted:g.bag.coins,available:g.bag.coins,capacity:quantity,stock:[]},
    {id:'till',owner:seller.entity,posted:ticket.float,available:ticket.float,
      capacity:stock.reduce((n,r)=>n+r.quantity,0),stock}
  ],pending:[],receipts:[]}
  const input={request:order.key,wallet:'purse',source:buyer.entity,sink:seller.entity,item,
    quantity,amount:order.total,state:'reserve'}
  const context={pair:reference,seed:g.seed,identity:seller,payer:buyer.entity,target:seller.entity,
    expectedRevision:0,reason:'purchase',price:order.total,access:localCounter(g)?.id===counter.id,
    phase:'commit',authority:'host'}
  return {prior,input,context}
}
function hold({prior,input,context}) {
  const inspect=postLedger(prior,input,{...context,phase:'inspect'})
  assert(inspect.ok)
  assert.equal(inspect.next,prior)
  assert.deepEqual(inspect.events,[])
  const result=postLedger(prior,input,context)
  assert(result.ok)
  assert.equal(result.events.length,1)
  assert.equal(result.next.pending.length,1)
  assert.deepEqual(result.next.receipts,[])
  assert.deepEqual(result.receipt,inspect.receipt)
  assert.deepEqual([result.next.accounts[0].posted,result.next.accounts[0].available],[40,28])
  assert.equal(result.next.accounts[1].posted,prior.accounts[1].posted)
  assert.deepEqual(result.next.accounts[1].stock,prior.accounts[1].stock)
  const retry=postLedger(result.next,input,context)
  assert.equal(retry.next,result.next)
  assert.deepEqual(retry.events,[])
  assert.deepEqual(retry.receipt,result.receipt)
  return result
}

async function cut(seed) {
  const world=new World(seed,options)
  const identity=geography(world,reference,resolveRole,lookup,centerBox,assert)
  const {g,counter,stand}=sector(world,identity)
  const ticket=marketDay(g,counter)
  const item=Object.keys(ticket.shelf).filter(id=>ticket.shelf[id]*costOf(id)===12).sort()[0]
  assert(item)
  const n=ticket.shelf[item]
  const price=quote(g,ticket,item)
  assert.equal(price.error,'')
  assert.equal(price.amount,costOf(item))
  const edit='item~'+item+'~0~'+n
  assert.equal(editList(g,edit),true)
  assert.equal(editList(g,edit),false)
  assert.equal(editList(g,'item~coins~0~28'),true)
  assert(validList(g.shopping,g.mode))
  const plan=shoppingPlan(g)
  assert.equal(plan.need.get(item).left,n)
  const before=account(g,counter)
  const order=counterOrder(g,counter)
  assert.deepEqual(order.lines,[{id:item,n,price:price.amount}])
  assert.deepEqual([order.total,order.available,order.reserve],[12,12,28])
  const stale=checkout(g,order.key+'.')
  assert.equal(stale,false)
  const wrongPrice=buyOrder(g,counter,[{id:item,n,price:price.amount+1}])
  const wrongQuantity=buyOrder(g,counter,[{id:item,n:-1,price:price.amount}])
  assert.deepEqual([wrongPrice,wrongQuantity],[false,false])
  assert.deepEqual(account(g,counter),before)
  const proposal=translated(g,counter,identity,order)
  const held=hold(proposal)
  const {context,input}=proposal
  const lock={...input,state:'commit'}, authority={...context,expectedRevision:held.next.revision}
  const pending={state:held.next,lock,authority}
  const calculated=postLedger(pending.state,lock,authority)
  assert.equal(calculated.ok,true)
  assert.deepEqual(account(g,counter),before)
  const raw=validateSurvivor(structuredClone(g.snapshot()),seed)
  const saved=await exportRun(raw)
  // A detached interrupted command. Do not smuggle CASH state into a legacy
  // player save. The two native documents are reopened independently.
  const journal=await saveWorld(world,{progress:pending,compact:true})
  assert.deepEqual(account(g,counter),before)
  return {seed,identity,stand,price,item,n,edit,stale,wrongPrice,wrongQuantity,before,
    order,held:held.receipt,saved,journal,calculated,bytes:backupBytes(raw)}
}

async function resume(cut) {
  const {seed,order,before,item,n}=cut
  const recovered=await restoreWorld(cut.saved,options)
  const {world}=recovered
  assert.equal(world.seed,seed)
  const identity=geography(world,reference,resolveRole,lookup,centerBox,assert)
  assert.deepEqual(identity,cut.identity)
  const previous=validateSurvivor(recovered.progress,seed)
  const {g,counter,stand,enter}=sector(world,identity,previous)
  assert.deepEqual(stand,cut.stand)
  assert.deepEqual(account(g,counter),before)
  assert.deepEqual(counterOrder(g,counter),order)
  const reopened=await restoreWorld(cut.journal,options)
  assert.equal(reopened.world.seed,seed)
  const {state,lock,authority}=reopened.progress
  const rebuilt=translated(g,counter,identity,order)
  const again=hold(rebuilt)
  assert.deepEqual(again.next,state)
  const beforeState=copy(state)
  const conflict=postLedger(state,{...lock,amount:lock.amount+1},authority)
  const negative=postLedger(state,{...lock,quantity:-1},authority)
  for(const [actual,reason,field] of [[conflict,'request_conflict','input.amount'],
                                     [negative,'invalid_quantity','input.quantity']]){
    assert.equal(actual.next,state)
    assert.deepEqual(actual,{ok:false,next:beforeState,events:[],reason,receipt:{field}})
  }
  const result=postLedger(state,lock,authority)
  assert.deepEqual(result,cut.calculated)
  assert.deepEqual(state,beforeState)
  assert.equal(result.events.length,1)
  assert.deepEqual(result.next.pending,[])
  assert.deepEqual(result.receipt.lines,[{wallet:'purse',amount:-12},{wallet:'till',amount:12}])
  assert.deepEqual(account(g,counter),before)
  // This is the actual pre-existing game checkout and the only live
  // inventory transition in this comparison. postLedger is observational.
  const paid=checkout(g,order.key)
  assert.equal(paid,true)
  const after=account(g,counter)
  const [buyer,seller]=result.next.accounts
  assert.equal(buyer.posted,28)
  assert.equal(buyer.posted,buyer.available)
  assert.equal(after.bag.coins,buyer.posted)
  assert.equal(after.counter.float,seller.posted)
  assert.equal(after.counter.float,before.counter.float+12)
  assert.equal(after.counter.shelf[item],0)
  assert.deepEqual(buyer.stock,[{item,quantity:n}])
  assert.equal(after.bag[item],n)
  assert.equal(after.count,before.count+n)
  assert.equal(shoppingPlan(g).need.get(item).left,0)
  for(const [id,qty] of Object.entries(after.counter.shelf))
    assert.equal(seller.stock.find(row=>row.item===id)?.quantity??0,qty)
  const paidSave=await exportRun(validateSurvivor(structuredClone(g.snapshot()),seed))
  const final=await restoreWorld(paidSave,options)
  const fresh=enter(validateSurvivor(final.progress,seed))
  assert.deepEqual(account(fresh,counter),after)
  const twice=checkout(fresh,order.key)
  assert.equal(twice,false)
  assert.deepEqual(account(fresh,counter),after)
  const accepted=copy(result.next)
  const duplicate=postLedger(accepted,lock,authority)
  assert.equal(duplicate.next,accepted)
  assert.deepEqual(duplicate.receipt,result.receipt)
  assert.deepEqual(duplicate.events,[])
  assert.deepEqual(accepted,result.next)
  return {seed,identity,stand,before,after,item,n,quote:cut.price,order,edit:cut.edit,stale:cut.stale,
    wrongPrice:cut.wrongPrice,wrongQuantity:cut.wrongQuantity,paid,twice,
    pending:state.pending.length,hold:cut.held,request:lock,receipt:result.receipt,event:result.events[0],
    invalid:[negative.reason,negative.receipt.field],conflict:[conflict.reason,conflict.receipt.field],
    retryEvents:duplicate.events,restored:account(fresh,counter),beforeBytes:cut.bytes,
    paidBytes:backupBytes(final.progress)}
}

test('generated tills keep the same price, inventory and receipt through interrupted checkout',async()=>{
  const held=[]
  for(const seed of ['0','00'])held.push(await cut(seed))
  assert.notEqual(held[0].identity.seller.entity,held[1].identity.seller.entity)
  assert.notEqual(held[0].identity.buyer.entity,held[1].identity.buyer.entity)
  for(const row of held.toReversed())await resume(copy(row))
})
