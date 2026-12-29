import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,centerBox,dist,heading,sub,tile} from '../src/geo.js'
import {walkingGrid} from '../src/floor-space.js'
import {exportRun,gameFormat} from '../src/saves.js'
import {validateSurvivor,validateLocalCheckpoint,validateSurvivors} from '../src/survivor-save.js'
import {tradable,localCounter,countersNearby,marketDay,costOf,quote,buyOrder} from '../src/trade.js'
import {listLimit,targetLimit,targetCount,validList,editList,shoppingPlan} from '../src/shopping.js'
import {counterOrder,checkout} from '../src/stock/checkout.js'
import {postLedger} from '../src/world-depth/cash/contract.js'
import {syncPostLedger} from '../src/world-depth/cash/client/sync.js'
import example from '../src/world-depth/cash/examples.json' with {type:'json'}

import {orderPostLedger} from '../src/world-depth/cash/owner/order.js'
import {resumePostLedger} from '../src/world-depth/cash/owner/resume.js'

const owners=[{ticket:'A-CASH.A07',run:orderPostLedger,ordered:true},
  {ticket:'A-CASH.A09',run:resumePostLedger,ordered:false}]
const copy=value=>JSON.parse(JSON.stringify(value))
const options={cacheScale:.10}
const same=assert.deepEqual

// The historical input is intentionally tiny. The commerce calls below
// are the shipped functions, including the collection form of the save API.
const legacy={
  game:example.compatibility.game,counter:example.compatibility.counter,
  item:'parcel',unknownItem:'',invalidList:[{id:'parcel',kind:'item',n:0}],
  nearby:{point:[0,0],rows:[{counter:true,id:'far',p:[4,0]},
    {id:'ordinary',p:[0,0]},{counter:true,id:'near',p:[1,0]}]},
  room:{level:1},save:{'':1}
}
const message='Unsupported survivor format. Use the version of Elsewhere 3D that created this save.'
const historical={
  shopping:{invalidList:false,itemLimit:99,listLimit:12,recipeLimit:12,targetCount:0,validList:true},
  trade:{countersNearby:['near','far'],localCounter:null,marketDay:{day:1,float:0,shelf:{parcel:1}},
    queries:[{kind:'containers',point:[0,0],radius:580}],tradable:false},
  errors:{validateLocalCheckpoint:message,validateSurvivor:message,validateSurvivors:message}
}

export function observeCashBaseline(inputs=legacy){
  const snapshot=copy(inputs)
  const {game,counter,item,unknownItem,invalidList,nearby,room,save}=snapshot
  const errors={},queries=[]
  const space={nearby(point,kind,radius){queries.push({point,kind,radius});return nearby.rows}}
  for(const [name,check] of Object.entries({validateSurvivor,validateLocalCheckpoint,validateSurvivors})){
    const input=check===validateSurvivors?[copy(save)]:copy(save),before=copy(input)
    assert.throws(()=>check(input),error=>{
      errors[name]=error.message
      return error.message===message
    })
    same(input,before)
  }
  const trade={tradable:tradable(unknownItem),localCounter:localCounter({...game,room}),
    countersNearby:countersNearby({...game,p:nearby.point,space}).map(row=>row.id),
    marketDay:marketDay(game,counter),queries}
  const shopping={listLimit,itemLimit:targetLimit('item'),recipeLimit:targetLimit('recipe'),
    targetCount:targetCount(game,'item',item),validList:validList(game.shopping),invalidList:validList(invalidList)}
  same(snapshot,inputs)
  return {errors,trade,shopping}
}

// Use the already established public household-market selection. The
// entities come from the current world's house and real shop shelf.
function enter(world,pair,saved){
  const {seed,home,generatorId}=world
  const planKey=JSON.stringify([generatorId,seed,'world',1])
  const rows=world.query(centerBox(home.p,192),19)
  const byId=new Map(rows.map(f=>[f.id,f]))
  const door=f=>byId.get(f.id+'/door')
  const open=f=>f&&!['no','private'].includes(f.tags.access)
  const sites=rows.filter(f=>f.kind==='area'&&f.tags.building&&open(f)&&open(door(f))&&door(f).tags.entrance==='main')
    .sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  const shops=sites.filter(f=>f.tags.building==='retail')
  const store=shops.find(f=>door(f).p[0].every((v,i)=>Math.abs(v-home.p[i])<55))||shops[0]
  const house=sites.find(f=>['house','apartments','detached','semidetached_house'].includes(f.tags.building))
  assert.ok(house&&store)
  const data=new Land(world).generate(...home.p.map(tile),0)
  const counter=data.containers.find(f=>f.counter&&f.id===store.id+'/shelf')
  const room=data.rooms.find(r=>r.id===store.id),entry=data.doors.find(d=>d.id===store.id)
  assert.ok(counter&&room?.counter&&entry)
  function binding(role,id,site){
    const [x,z]=door(site).p[0]
    return {role,id,siteId:door(site).id,level:0,slot:0,at:[x,world.groundAt(x,z),z],source:site.id}
  }
  const bindings=[binding('buyer',JSON.stringify(['resident',house.id]),house),binding('counter',counter.id,store)]
  const plan={key:planKey,seed,version:1,bindings}
  const [buyer,seller]=bindings.map(({role,id,siteId,source,at})=>{
    const input={schema:1,planKey,role,entity:id,level:0,slot:0,source}
    const hit=resolveRole({planKey},input,{plan,pair,lookup})
    assert.ok(hit.ok,hit.reason)
    same([hit.receipt.entity,hit.receipt.siteId,hit.receipt.at],[id,siteId,at])
    return hit.receipt
  })
  const start=add(room.door,entry.out,-.87)
  const grid=walkingGrid(room,start)
  assert.ok(grid.walk(room.fittings))
  const stand=grid.approach(room.fittings.find(f=>f.counter))
  assert.ok(stand)
  const g=new Game({seed,p:add(room.door,entry.out,1.15),centre:home.p,town:home.name,yaw:0},{testKit:false,nonce:0,saved})
  g.integrate(data)
  g.readyAtSpawn(Boolean(saved))
  if(!saved){
    g.bag={coins:40}
    g.equip={}
    g.reindex()
  }
  return {g,counter,buyer,seller,stand,start,room,entry,planKey}
}

function approach({g,room,counter,entry,start,stand}){
  const from=g.p.slice(),prior=g.stats.distance
  const outside=localCounter(g)
  assert.equal(outside,null)
  assert.equal(g.space.room(g.p,g.y)?.id===room.id,false)
  const controls={a:false,s:false,d:false,slow:true,run:false,jump:false}
  function tick(w){
    g.time+=1/30
    g.walk({...controls,w},1/30)
  }
  function follow(p){
    for(let n=0;n<180&&dist(g.p,p)>.1;n++){
      g.camYaw=heading(sub(p,g.p))
      tick(true)
    }
    for(let n=0;n<11;n++)tick(false)
    g.updateContext()
    assert.ok(dist(g.p,p)<.2,JSON.stringify({here:g.p,goal:p,room:g.room?.id,open:g.space.open.has(entry.id)}))
  }
  follow(add(room.door,entry.out,1.15))
  g.camYaw=heading(sub(entry.p,g.p))
  g.updateContext()
  same([g.prompt?.action,g.prompt?.item?.id],['door',entry.id])
  g.interact()
  for(let n=0;n<56;n++)tick(false)
  const opened=g.space.open.has(entry.id)
  assert.ok(opened)
  follow(start)
  follow(stand)
  assert.equal(g.room?.id,room.id)
  assert.equal(localCounter(g)?.id,counter.id)
  assert.ok(!g.space.solid(g.p,g.y,.33))
  assert.ok(g.stats.distance>prior)
  return {from,outside,door:entry.p,opened,to:g.p.slice(),inside:localCounter(g).id,distance:g.stats.distance-prior}
}

function read({g,counter},item){
  const save=copy(g.snapshot()),original=copy(save)
  assert.equal(validateSurvivor(save,g.seed),save)
  same(validateLocalCheckpoint(save,g.seed),save)
  assert.equal(validateSurvivors([save,copy(save)],g.seed),undefined)
  same(save,original)
  const local=localCounter(g)?.id,nearby=countersNearby(g).map(f=>f.id)
  assert.equal(local,counter.id)
  assert.ok(nearby.includes(local))
  assert.equal(tradable(item),true)
  assert.equal(validList(g.shopping,g.mode),true)
  assert.equal(targetCount(g,'item','coins'),28)
  const {day,float,shelf}=marketDay(g,counter)
  return copy({local,nearby,coins:g.bag.coins,units:g.bag[item]||0,traded:g.stats.traded||0,
    day,float,stock:shelf[item],goal:targetCount(g,'item',item),need:shoppingPlan(g).need.get(item).left,
    bag:g.bag,shopping:g.shopping,shelf})
}

const stages=['before','afterRefusal','held','after','rejoined']
const purse=state=>[state.accounts[0].posted,state.accounts[0].available]
function refused(run,state,input,host){
  const keep=copy(state)
  const result=run(state,input,host)
  assert.equal(result.ok,false)
  assert.equal(result.next,state)
  same(result.events,[])
  same(state,keep)
  return [result.reason,result.receipt.field]
}

// No world mutation is inferred from journal entries. Only checkout() may
// spend player coins. Every historical observation calls the game again.
function observe(stage,readings,live,shop,item){
  assert.equal(stage,stages[Object.keys(readings).length])
  const reading=observeCashBaseline()
  same(reading,historical)
  readings[stage]=copy(reading)
  live[stage]=read(shop,item)
  return live[stage]
}

// Generate another valid quote with the same total from this exact shelf.
// Keep the competition separate from the real player's shopping list.
function competition(run,shop,state,input,context){
  const {g,counter}=shop,ticket=marketDay(g,counter)
  const item=Object.keys(ticket.shelf).filter(id=>id!==input.item&&ticket.shelf[id]*costOf(id)===input.amount)
    .sort().find(id=>!quote(g,ticket,id).error)
  assert.ok(item)
  const prior=g.shopping
  let alternate
  try{
    g.shopping=[]
    assert.ok(editList(g,'item~'+item+'~0~'+ticket.shelf[item]))
    assert.ok(editList(g,'item~coins~0~28'))
    alternate=counterOrder(g,counter)
  }finally{g.shopping=prior}
  same([alternate.total,alternate.available,alternate.reserve],[12,12,28])
  const other={...input,item,quantity:ticket.shelf[item],request:alternate.key}
  const tie=copy(state)
  tie.accounts[0].capacity=Math.max(input.quantity,other.quantity)
  const rows=[input,other].map(input=>({input,priority:1}))
  const saved=copy({tie,rows})
  for(const row of rows)assert.ok(run(tie,row.input,context).ok)
  const sorted=[input.request,other.request].sort()
  const a=run(tie,rows,context)
  const b=run(tie,rows.toReversed(),context)
  same(a,b)
  same([a.receipt.request,a.next.pending[0].reason],[sorted[0],'purchase'])
  const promoted=rows.map(row=>({...row,priority:row.input.request===sorted[1]?2:1}))
  const c=run(tie,promoted,context)
  same(c,run(tie,promoted.toReversed(),context))
  same([c.receipt.request,c.next.pending[0].reason],[sorted[1],'purchase'])
  same({tie,rows},saved)
  return {requests:sorted,selected:a.receipt.request,promoted:c.receipt.request,reason:a.next.pending[0].reason}
}

async function stage(seed,pair,run,ordered){
  const world=new World(seed,options),shop=enter(world,pair)
  const {g,counter,buyer,seller,planKey}=shop
  const walk=approach(shop)
  const ticket=marketDay(g,counter)
  const item=Object.keys(ticket.shelf).filter(id=>ticket.shelf[id]*costOf(id)===12).sort()[0]
  assert.ok(item)
  const quantity=ticket.shelf[item],price=quote(g,ticket,item)
  assert.equal(price.error,'')
  assert.ok(editList(g,'item~'+item+'~0~'+quantity))
  assert.ok(editList(g,'item~coins~0~28'))
  const order=counterOrder(g,counter)
  same([order.total,order.available,order.reserve],[12,12,28])
  const readings={},live={}
  const before=observe('before',readings,live,shop,item)
  same([before.goal,before.need,before.coins,before.units],[quantity,quantity,40,0])
  const stock=Object.keys(ticket.shelf).sort().map(id=>({item:id,quantity:ticket.shelf[id]}))
  const accounts=[
    {id:'purse',owner:buyer.entity,posted:before.coins,available:before.coins,capacity:quantity,stock:[]},
    {id:'till',owner:seller.entity,posted:ticket.float,available:ticket.float,
      capacity:stock.reduce((n,row)=>n+row.quantity,0),stock}]
  const state={planKey,revision:0,pending:[],receipts:[],title:{keeper:buyer.entity},accounts}
  const input={request:order.key,wallet:'purse',source:buyer.entity,sink:seller.entity,
    item,quantity,amount:order.total,state:'reserve'}
  const context={seed,pair,identity:seller,payer:buyer.entity,target:seller.entity,authority:'host',
    expectedRevision:0,reason:'purchase',price:order.total,access:localCounter(g)===counter}
  const stale=checkout(g,order.key+'.')
  const repriced=buyOrder(g,counter,[{id:item,n:quantity,price:price.amount+1}])
  const negative=buyOrder(g,counter,[{id:item,n:-1,price:price.amount}])
  same([stale,repriced,negative],[false,false,false])
  const denial=refused(run,state,{...input,quantity:-1},context)
  same(denial,['invalid_quantity','input.quantity'])
  same(observe('afterRefusal',readings,live,shop,item),before)
  const tie=ordered?competition(run,shop,state,input,context):null
  const prior=copy(state)
  const held=run(state,ordered?[{input,priority:1}]:input,context)
  assert.ok(held.ok,held.reason)
  same(held,postLedger(state,input,context))
  same(state,prior)
  same([purse(held.next),held.next.pending.length,held.next.receipts.length],[[40,28],1,0])
  same(observe('held',readings,live,shop,item),before)
  const lock={...input,state:'commit'},host={...context,expectedRevision:held.next.revision}
  const pending={state:held.next,lock,host}
  const checkpoint=await saveWorld(world,{progress:pending,compact:true})
  const survivor=await exportRun(validateLocalCheckpoint(copy(g.snapshot()),seed))
  const paid=run(held.next,lock,host)
  assert.ok(paid.ok,paid.reason)
  // Capture the first publication before its acknowledgement is lost.
  const server=await saveWorld(world,{progress:paid.next,compact:true})
  const reverse=run(paid.next,{...lock,state:'reverse'},{...host,expectedRevision:paid.next.revision})
  assert.ok(reverse.ok,reverse.reason)
  same(read(shop,item),before)
  return {seed,buyer,seller,walk,item,quantity,order,input,denial,tie,readings,live,
    stale,repriced,negative,pending,accounts,checkpoint,survivor,paid,reverse,server}
}

async function reopen(bytes,pair,seed){
  const {world,progress}=await restoreWorld(bytes,options)
  assert.equal(world.seed,seed)
  return enter(world,pair,validateLocalCheckpoint(progress,seed))
}

// The client still has its hold. Only the restored host has the sale.
// Rebuild the native counter view without another posting or checkout.
function rejoin(client,reserve,lock,host,retry,original){
  const before=copy(client),{pair,identity}=host
  const {planKey,schema,role,entity,slot}=identity
  const projected={planKey,schema,role,entity,slot}
  const packet=copy({pair,identity:projected,result:retry})
  const held=syncPostLedger(client,reserve,{...host,expectedRevision:0})
  assert.ok(held.ok,held.reason)
  same([held.view.status,purse(held.next),held.events],['pending',[40,28],[]])
  assert.equal(held.next,client)
  function reject(wire,reason,field){
    const response=syncPostLedger(client,lock,host,wire)
    same(response,{ok:false,next:client,reason,events:[],receipt:{field}})
    assert.equal(response.next,client)
  }
  reject(undefined,'awaiting_ack','packet')
  reject({...packet,identity},'version_conflict','packet.identity')
  reject({...packet,identity:{...projected,entity:reserve.source}},'version_conflict','packet.identity.entity')
  for(const [field,damage] of [
    ['receipt',x=>x.receipt.lines[0].amount++],['next',x=>x.next.accounts[0].posted++],
    ['events',x=>x.events.push({type:'ledger.commit',request:lock.request,revision:1})]
  ]){
    const altered=copy(packet)
    damage(altered.result)
    reject(altered,'result_conflict','packet.result.'+field)
  }
  const result=syncPostLedger(client,lock,host,packet)
  assert.ok(result.ok,result.reason)
  assert.notEqual(result.next,packet.result.next)
  same(result.next,retry.next)
  same(result.receipt,original.receipt)
  same(result.view.identity,projected)
  same([result.view.status,purse(result.next),result.events],['settled',[28,28],[]])
  same(syncPostLedger(copy(result.next),lock,host),result)
  same(syncPostLedger(result.next,lock,host,{...packet,result:original}),result)
  same(client,before)
  return result.view
}

async function recover(record,pair,run){
  const {seed,buyer,seller,walk,item,quantity,order,input,denial,tie,readings,live,stale,repriced,negative}=record
  const shop=await reopen(record.survivor,pair,seed)
  const {g,counter}=shop
  same([shop.buyer,shop.seller,g.p],[buyer,seller,walk.to])
  same(read(shop,item),live.before)
  const current=counterOrder(g,counter)
  same(current,order)
  const {world,progress}=await restoreWorld(record.checkpoint,options)
  same(progress,record.pending)
  const {state,lock}=progress
  const host={...progress.host,seed:world.seed,pair,identity:shop.seller,payer:shop.buyer.entity,
    target:shop.seller.entity,price:current.total,access:localCounter(g)===counter}
  same(host,progress.host)
  const changed=refused(run,state,{...lock,amount:13},host)
  same(changed,['request_conflict','input.amount'])
  const blocked=refused(run,state,lock,{...host,access:false})
  const paid=run(state,lock,host)
  same(paid,record.paid)
  same(progress,record.pending)
  same(paid.receipt.lines,[{wallet:'purse',amount:-12},{wallet:'till',amount:12}])
  same(paid.next.receipts,[paid.receipt])
  same(paid.next.pending,[])
  same(paid.events.map(e=>e.type),['ledger.commit'])
  same(read(shop,item),live.before)
  const purchased=checkout(g,order.key)
  assert.ok(purchased)
  const after=observe('after',readings,live,shop,item)
  const [wallet,till]=paid.next.accounts
  same([after.coins,wallet.posted,wallet.available],[28,28,28])
  same([after.float,till.posted,till.available],Array(3).fill(live.before.float+12))
  same([after.stock,after.need,after.units,after.traded],[0,0,quantity,quantity])
  same(wallet.stock,[{item,quantity}])
  const final=await reopen(await exportRun(validateSurvivor(copy(g.snapshot()),seed)),pair,seed)
  const joined=(await restoreWorld(record.server,options)).progress
  same(joined,paid.next)
  const retry=run(joined,lock,host)
  same(retry,{...paid,events:[]})
  assert.equal(retry.next,joined)
  const view=rejoin(state,input,lock,host,retry,record.paid)
  same([view.payer.posted,view.payer.ownedUnits,view.counterparty.posted,view.counterparty.availableUnits],
    [after.coins,after.units,after.float,after.stock])
  same(joined,record.paid.next)
  same(refused(run,joined,{...lock,amount:13},host),changed)
  const repeated=checkout(final.g,order.key)
  assert.equal(repeated,false)
  same(observe('rejoined',readings,live,final,item),after)
  const reverse=run(joined,{...lock,state:'reverse'},{...host,expectedRevision:joined.revision})
  same(reverse,record.reverse)
  const byItem=rows=>rows.map(a=>({...a,stock:a.stock.toSorted((x,y)=>x.item<y.item?-1:x.item>y.item?1:0)}))
  same(byItem(reverse.next.accounts),byItem(record.accounts))
  same(reverse.next.title,state.title)
  same(read(final,item),after)
  same(Object.keys(readings),stages)
  let wrongShape
  assert.throws(()=>validateSurvivors(copy(legacy.save)),error=>{
    wrongShape={name:error.name,message:error.message}
    return error instanceof TypeError
  })
  return {seed,buyer,seller,walk,item,quantity,input,denial,tie,readings,live,wrongShape,view,
    checkout:{stale,repriced,negative,purchased,repeated},
    ledger:{lock,changed,blocked,held:purse(state),paid:purse(joined),receipt:retry.receipt,
      receipts:joined.receipts.length,retryEvents:retry.events,reverse:reverse.receipt,
      reversed:purse(reverse.next),revisions:[state.revision,paid.next.revision,reverse.next.revision]}}
}

export async function nativeCompatibility(pair,seeds=['0','00']){
  assert.equal(pair.generator,GENERATOR_ID)
  assert.equal(pair.pin,pair.atlas)
  const output=[]
  for(const {ticket,run,ordered} of owners){
    const pending=[]
    for(const seed of seeds)pending.push(await stage(seed,pair,run,ordered))
    const [a,b]=pending
    assert.notEqual(a.buyer.entity,b.buyer.entity)
    assert.notEqual(a.seller.entity,b.seller.entity)
    assert.notDeepEqual(a.seller.at,b.seller.at)
    assert.notEqual(a.order.key,b.order.key)
    const rows=[]
    for(const record of pending.toReversed())rows.push(await recover(record,pair,run))
    output.push({ticket,inputs:copy(legacy),created:seeds,rows})
  }
  return output
}

export const runtime={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}


test('two independently created shop orders retain the same walk, purchase and reopened receipt',async t=>{
  const reference=new Map()
  for(const seeds of [['0','00'],['00','0']]){
    const records=await nativeCompatibility(runtime,seeds)
    for(const {ticket,inputs,created,rows} of records){
      same(created,seeds)
      same(rows.map(r=>r.seed),seeds.toReversed())
      for(const row of rows){
        const {seed,readings,wrongShape,buyer,seller,walk,item,quantity,tie,ledger,checkout}=row
        const key=JSON.stringify([ticket,seed])
        if(reference.has(key))same(row,reference.get(key))
        else reference.set(key,copy(row))
        t.diagnostic('CASH_REJOIN '+JSON.stringify({ticket,seed,created,buyer,seller,walk,view:row.view}))
        t.diagnostic('CASH_COMPAT '+JSON.stringify({ticket,seed,created,inputs,readings,wrongShape,
          buyer:buyer.entity,seller:seller.entity,distance:walk.distance,item,quantity,tie,ledger,checkout}))
      }
    }
  }
  assert.equal(reference.size,owners.length*2)
})
