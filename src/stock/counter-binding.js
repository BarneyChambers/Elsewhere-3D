import {GENERATOR_ID} from '../../Elsewhere/src/revision.js'
import {counterQuote,retainedMarket} from './counter-owner.js'
import {hash} from '../geo.js'
import {costOf} from './prices.js'
import {roomFor} from '../packing.js'
import {change} from '../items.js'
import {packAt,spoil} from '../food/freshness.js'
import {soloCounter,counterBalance,stageCounterPurchase,snapshotCounterPurchase,counterSeat,ledgerBuyer,registeredCounterSeat} from '../world-depth/cash/client/bind.js'
import {postLedger} from '../world-depth/cash/contract.js'

// CASH owns the closed orders. The native bag owns spendable coins and the
// daily ticket owns current stock. Eating, selling and banking can all change
// those values between two purchases. Never restore them from old receipts.
const journals=new WeakMap()
// The dedicated host retains each paid quote independently of
// the personal CASH rows. Neither the pack nor the public shelf carries it.
const roomOrders=new WeakMap()
const settling=new WeakMap()
const approved=new WeakMap()
export const boundCounter=g=>!retainedMarket(g)||journals.has(g)
export const settlingCounter=g=>settling.has(g)
const world=g=>JSON.stringify([GENERATOR_ID,g.seed,'world',1])
const owner=(g,role=counterSeat(g))=>JSON.stringify([world(g),g.mode,g.nonce,...role?[role]:[]])
export const roomMarket=g=>counterSeat(g)||(g?.serverReplica&&g.counterVersion===1&&g.roadSeat)

const own=Object.hasOwn
const fields=['request','wallet','source','sink','item','quantity','amount','state','reason','role','slot',
  'expectedRevision','revision','reservedAt','lines']
function closed(record,keys){
  return record&&typeof record==='object'&&!Array.isArray(record)&&
    [null,Object.prototype].includes(Object.getPrototypeOf(record))&&Reflect.ownKeys(record).length===keys.length&&
    keys.every(key=>{
      const field=Object.getOwnPropertyDescriptor(record,key)
      return field?.enumerable&&own(field,'value')
    })
}
function list(rows){
  if(!Array.isArray(rows)||Reflect.ownKeys(rows).length!==rows.length+1)return false
  for(let i=0;i<rows.length;i++){
    const field=Object.getOwnPropertyDescriptor(rows,i)
    if(!field?.enumerable||!own(field,'value'))return false
  }
  return true
}
function coordinates(receipt,day){
  let parts
  try{parts=JSON.parse(receipt.request)}catch{return}
  const count=parts?.[4],key=parts?.[5]
  if(!Number.isInteger(count)||count<1||count>4)return
  const fields=[receipt.source,receipt.sink,day,receipt.item,count]
  if(typeof key==='string'&&key.startsWith('room.list.')&&key.length<=256)fields.push(key)
  if(receipt.request===JSON.stringify(fields))return fields
}
function opening(receipt,day){
  const parts=coordinates(receipt,day)
  if(parts?.length===5)return parts[4]
}

// One displayed mixed order, one ordered group of ordinary CASH receipts.
// A component is never a valid standalone buy or the remainder of a basket.
function basketToken(source,sink,day,lines){
  return ['room','list',day,hash(JSON.stringify([source,sink]),0).toString(36),
    ...lines.map(({id,n,opening})=>[id,n,costOf(id),opening].join('~'))].join('.')
}
export function basketKey(g,counter,ticket,lines){
  return basketToken(owner(g,roomMarket(g)),counter.id,ticket.day,
    lines.map(({id,n})=>({id,n,opening:ticket.shelf[id]})))
}
function completeBasket(rows,key,day){
  if(rows.length<2||rows.length>6||new Set(rows.map(r=>r.item)).size!==rows.length)return false
  const lines=rows.map(r=>({id:r.item,n:r.quantity,opening:coordinates(r,day)[4]}))
  return basketToken(rows[0].source,rows[0].sink,day,lines)===key
}
export function basketReceipt(book,key){
  const order=book.receipts.filter(r=>coordinates(r,book.day)?.[5]===key)
  if(!completeBasket(order,key,book.day))return
  const {request,source,sink}=order.at(-1)
  return {request,source,sink,amount:order.reduce((sum,r)=>sum+r.amount,0),order}
}

// Save the size of each authorised order independently of its component
// receipt strings. Only schema 1 imports need to reconstruct that history.
function orderSizes(book){
  const sizes=[]
  let previous
  for(const row of book.receipts){
    const key=coordinates(row,book.day)?.[5]
    if(key&&key===previous)sizes[sizes.length-1]++
    else sizes.push(1)
    previous=key
  }
  return sizes
}

// Early hosts retained only mixed quotes. Never treat a missing direct
// receipt as a legacy purchase on a host that has already seen that seat.
function single(receipt,day){
  const {sink,revision,item,quantity}=receipt
  return [sink,day,revision,item,quantity,opening(receipt,day)]
}
export function validRoomOrders(orders,trades,validSeat){
  if(!orders||!trades||!closed(orders,Object.keys(orders)))return false
  return Object.entries(orders).every(([role,entry])=>{
    const legacy=Array.isArray(entry)
    if(!validSeat(role)||!legacy&&(!closed(entry,['version','purchases'])||entry.version!==2))return false
    const rows=legacy?entry:entry.purchases
    return list(rows)&&rows.every(row=>{
      if(!list(row))return false
      const [sink,day,end,key,n,count]=row
      if(typeof sink!=='string'||!own(trades,sink)||!Number.isSafeInteger(day)||day<1||
        !(day<=trades[sink]?.day)||!Number.isInteger(end)||end<2||end>48||end%2||typeof key!=='string')return false
      if(row.length===4)return end>=4&&key.startsWith('room.list.')&&key.length<=256
      return !legacy&&row.length===6&&key.length>0&&key!=='coins'&&
        Number.isInteger(n)&&Number.isInteger(count)&&n>=1&&n<=count&&count<=4
    })
  })
}

export function attachRoomOrders(g,orders,role){
  if(counterSeat(g)!==role)throw Error('Missing counter seat')
  const books=journals.get(g)?.books,previous=orders[role]
  if(!books&&(previous?.purchases??previous)?.length)throw Error('Missing survivor purchases')
  if(!previous||Array.isArray(previous)){
    // Bind only after the original personal ledger and any old list quotes
    // have been verified. A disconnected partner keeps their own version.
    const purchases=[]
    for(const book of books??[]){
      for(const [i,r] of book.receipts.entries()){
        const key=coordinates(r,book.day)[5],next=book.receipts[i+1]
        if(!key)purchases.push(single(r,book.day))
        else if(!next||coordinates(next,book.day)[5]!==key)purchases.push([book.sink,book.day,r.revision,key])
      }
    }
    orders[role]={version:2,purchases}
  }
  roomOrders.set(g,orders[role].purchases)
}

function appendOrder(before,book,size){
  const books=[]
  let prior=[]
  for(const old of before?.books??[]){
    const entry=size&&before.schema===1?{...old,orders:Object.freeze(orderSizes(old))}:old
    if(old.sink===book.sink&&old.day===book.day)prior=entry.orders
    else books.push(entry)
  }
  if(size)book.orders=Object.freeze([...prior,size])
  books.push(book)
  return {schema:size?2:1,kind:'counter-purchase',latest:book.receipts.at(-1).request,books}
}

// Each day has at most six lines of four units. A restock opens a new
// book. Earlier receipts remain read-only, including after a cold load.
export function validCounterJournal(g,role,issued){
  if(!own(g,'counterJournal'))return !('counterJournal' in g)
  const descriptor=Object.getOwnPropertyDescriptor(g,'counterJournal')
  const journal=descriptor?.value
  if(!descriptor?.enumerable||!closed(journal,['schema','kind','latest','books']))return false
  const grouped=!!role&&journal.schema===2
  if(!grouped&&journal.schema!==1||journal.kind!=='counter-purchase'||!list(journal.books)||!journal.books.length||
    !['explore','survival'].includes(g.mode)||!g.trades)return false
  const source=owner(g,role),seen=new Map()
  const rows=issued?.purchases??issued
  const outstanding=rows&&new Set(rows.map(row=>JSON.stringify(row)))
  if(rows&&outstanding.size!==rows.length)return false
  const keys=['sink','day','revision','pending','receipts']
  if(grouped)keys.push('orders')
  let units=0
  for(const book of journal.books){
    if(!closed(book,keys)||typeof book.sink!=='string'||
      !book.sink||!own(g.trades,book.sink)||!Number.isSafeInteger(book.day)||
      book.day<=(seen.get(book.sink)??0)||
      !list(book.pending)||book.pending.length||!list(book.receipts)||!book.receipts.length||
      book.receipts.length>24||book.revision!==2*book.receipts.length)return false
    seen.set(book.sink,book.day)
    const ticket=g.trades[book.sink],left=new Map(),baskets=new Map()
    if(!ticket?.shelf||ticket.day<book.day)return false
    for(const [i,r] of book.receipts.entries()){
      if(!closed(r,fields)||r.wallet!=='purse'||r.source!==source||r.sink!==book.sink||
        r.state!=='commit'||r.reason!=='purchase'||r.role!=='counter'||r.slot!==0||
        r.expectedRevision!==2*i+1||r.reservedAt!==2*i||r.revision!==2*i+2||
        typeof r.item!=='string'||r.item==='coins'||!Number.isInteger(r.quantity)||r.quantity<1||
        !Number.isSafeInteger(r.amount)||r.amount<=0||r.amount!==costOf(r.item)*r.quantity||
        !list(r.lines)||r.lines.length!==2||!r.lines.every(line=>closed(line,['wallet','amount'])))return false
      const [debit,credit]=r.lines
      if(debit.wallet!=='purse'||debit.amount!==-r.amount||credit.wallet!=='till'||credit.amount!==r.amount)return false
      const parts=coordinates(r,book.day),count=parts?.[4],key=parts?.[5]
      if(key){
        if(!role)return false
        const order=baskets.get(key)??[]
        if(order.length&&order.at(-1).revision!==r.reservedAt)return false
        order.push(r)
        baskets.set(key,order)
      }else if(issued?.purchases&&!outstanding.delete(JSON.stringify(single(r,book.day))))return false
      if(!count||count>(left.get(r.item)??4)||r.quantity>count)return false
      left.set(r.item,count-r.quantity)
      units+=r.quantity
    }
    for(const [key,rows] of baskets){
      if(!completeBasket(rows,key,book.day))return false
      if(outstanding&&!outstanding.delete(JSON.stringify([book.sink,book.day,rows.at(-1).revision,key])))return false
    }
    if(grouped){
      const sizes=orderSizes(book)
      if(!list(book.orders)||book.orders.length!==sizes.length||sizes.some((n,i)=>book.orders[i]!==n))return false
    }
    // A later purchase by another seat can reduce this stock further.
    if(ticket.day===book.day)for(const [item,count] of left)
      if(!own(ticket.shelf,item)||ticket.shelf[item]>count)return false
  }
  const last=journal.books.at(-1),receipt=last.receipts.at(-1)
  // A return visit moves this book to the end. Only the full host ledger
  // records every purchase. Older lists omit intervening direct buys.
  if(issued?.purchases){
    const key=coordinates(receipt,last.day)[5]
    const final=key?[last.sink,last.day,last.revision,key]:single(receipt,last.day)
    if(JSON.stringify(final)!==JSON.stringify(issued.purchases.at(-1)))return false
  }
  return !outstanding?.size&&journal.latest===receipt.request&&
    Number.isSafeInteger(g.stats?.traded)&&g.stats.traded>=units
}

export function restoreCounterJournal(g,saved,role,issued){
  if(!own(saved,'counterJournal'))return
  if(!validCounterJournal(saved,role,issued))throw Error('Invalid survivor data for counter purchases')
  const journal=structuredClone(saved.counterJournal)
  for(const book of journal.books){
    if(journal.schema===2)Object.freeze(book.orders)
    Object.freeze(book.pending)
    Object.freeze(book.receipts)
    for(const receipt of book.receipts){
      for(const line of receipt.lines)Object.freeze(line)
      Object.freeze(receipt.lines)
      Object.freeze(receipt)
    }
  }
  journals.set(g,journal)
}
// A solo snapshot freezes the purse and pack. Preserve the matching
// world stock too, without cloning every container on each checkpoint.
// On the next write split the live indexes once and detach just the rows
// the transfer will edit. Keep the actual drop objects used for reach.
const retainedStock=new WeakMap()
export function writableStock(g,key){
  const touched=retainedStock.get(g)
  if(!touched||touched.has(key)||!soloCounter(g))return
  if(!touched.size){
    g.cache={...g.cache}
    g.storedExpiry={...g.storedExpiry}
    g.storedFabrics={...g.storedFabrics}
    g.drops=g.drops.slice()
  }
  touched.add(key)
  if(key!==undefined)for(const ledger of [g.cache,g.storedExpiry,g.storedFabrics]){
    if(own(ledger,key))ledger[key]=structuredClone(ledger[key])
  }
}

// The dedicated book belongs only to its authenticated personal row. It
// never accompanies the merchant shelf into another seat or a solo save.
export function seatCounterBook(g){
  if(counterSeat(g))return journals.get(g)
}
export function saveCounterJournal(g,state){
  finishPurchase(g)
  const capture=snapshotCounterPurchase(g,registeredCounterSeat(g)?undefined:journals.get(g))
  // Selecting a spare temporarily puts its colour first. A save before
  // payment must still show the original worn garment and spare order.
  const entry=settling.get(g)
  if(capture?.bag&&entry?.restore&&!entry.done)capture.fabrics=structuredClone(entry.fabrics)
  if(capture?.bag)retainedStock.set(g,new Set())
  if(capture?.counterJournal)state.counterJournal=capture.counterJournal
  return capture
}
export const lastCounterReceipt=g=>ledgerBuyer(g)?journals.get(g)?.books.at(-1).receipts.at(-1):undefined
// A dedicated basket is quoted from the live seat. All lines reserve and
// settle against one private CASH state. Publish nothing if any line fails.
function stageBasket(g,counter,ticket,bought,delta){
  const role=counterSeat(g),before=journals.get(g),sink=counter.id,day=ticket.day
  const issued=roomOrders.get(g)
  if(!role||!issued||bought.length>6||roomFor(packAt(g),delta)||
     before?.books.some(b=>b.sink===sink&&b.day>day))return
  const order=bought.map(id=>({id,n:delta[id]}))
  const key=basketKey(g,counter,ticket,order)
  let state
  for(const {id,n} of order){
    const binding=resolvePurchase(g,counter,ticket,id,n,costOf(id)*n)
    if(!binding.state)return
    if(!state){
      state=binding.state
      const purse=state.accounts[0]
      purse.stock=order.filter(row=>g.bag[row.id]).map(row=>({item:row.id,quantity:g.bag[row.id]}))
      purse.capacity=order.reduce((sum,row)=>sum+(g.bag[row.id]??0)+row.n,0)
    }
    const input={...binding.input,request:JSON.stringify([binding.input.source,sink,day,id,ticket.shelf[id],key])}
    for(const phase of ['reserve','commit']){
      const result=postLedger(state,{...input,state:phase},{...binding.context,expectedRevision:state.revision})
      if(!result.ok||!result.events.length)return
      state=result.next
    }
  }
  const {pending,receipts,revision,accounts:[purse,till]}=state
  const posted={coins:purse.posted-g.bag.coins}
  for(const {item,quantity} of purse.stock)posted[item]=quantity-(g.bag[item]??0)
  if(!samePack(posted,delta))return
  const stock=Object.fromEntries(till.stock.map(r=>[r.item,r.quantity]))
  const journal=appendOrder(before,{sink,day,revision,
    pending:Object.freeze(pending),receipts:Object.freeze(receipts)},order.length)
  // The key is the live host quote, before postLedger adds component
  // labels. Record it only when the entire exchange has succeeded.
  return {post(){
    issued.push([sink,day,revision,key])
    journals.set(g,journal)
  },delta:posted,stock,float:till.posted,current:()=>counterSeat(g)===role&&
    journals.get(g)===before&&order.every(({id,n})=>liveQuote(g,counter,ticket,id,n).ok)}
}

// Sales and solo mixed orders still use the original mutable ticket.
// A dedicated basket publishes its entire journal with the pack and stock.
export function publishCounterExchange(g,counter,ticket,delta,units,move,notify){
  if(settling.has(g))return false
  const {id}=counter,{trades,bag,fabrics}=g,active=trades[id]
  const {day,float,wanted,shelf}=ticket
  const balance=counterBalance(float,delta.coins)
  if(balance===null){
    g.message(delta.coins<0?'Till full':'Till unavailable')
    return false
  }
  const stock={...shelf},before={...bag}
  // Food can expire during the native room check, even when a sale is
  // refused. Spoilage by itself is neither payment nor a partial exchange.
  const ready=packAt(g)
  const moved=()=>!samePack(g.bag,before)&&(ready===g||!samePack(g.bag,ready.bag))
  const bought=Object.keys(delta).filter(k=>k!=='coins'&&delta[k]>0)
  let basket
  if(bought.length>1&&registeredCounterSeat(g)){
    basket=stageBasket(g,counter,ticket,bought,delta)
    if(!basket||basket.float!==balance)return false
    delta=basket.delta
  }
  const expected=expectedPack(g,delta),undo=packRollback(g)
  const entry={done:false,fabrics,finish(){
    if(entry.done||!moved())return
    if(!samePack(g.bag,expected)){
      undo()
      throw Error('Incomplete counter exchange')
    }
    if(g.bag!==bag||g.trades!==trades||trades[id]!==active||g.day!==day||
      ticket.day!==day||ticket.float!==float||ticket.wanted!==wanted||
      ticket.shelf!==shelf||!samePack(shelf,stock)||basket&&!basket.current()){
      undo()
      return
    }
    entry.restore?.()
    for(const k of bought)shelf[k]=basket?(basket.stock[k]??0):shelf[k]-delta[k]
    ticket.float=basket?basket.float:balance
    basket?.post()
    trades[id]=ticket
    g.stats.traded=(g.stats.traded||0)+units
    entry.done=true
    notify(bought)
  }}
  settling.set(g,entry)
  try{
    const ok=move(restore=>{
      entry.restore=restore
      return g.exchange(delta)
    })
    if(!ok&&!entry.done&&moved())undo()
  }finally{
    try{entry.finish()}
    finally{settling.delete(g)}
  }
  return entry.done
}

// A snapshot can run between the native exchange and its acknowledgement.
// Complete the staged publication once, before the survivor is serialized.
// Never replay the pack operation. A refusal leaves the previous book alone.
function finishPurchase(g){
  const entry=settling.get(g)
  if(!entry)return
  if(entry.finish)return entry.finish()
  const {purchase,journal,before,notify}=entry
  const {item,quantity,sink,amount}=purchase.receipt
  const coins=g.bag.coins??0,count=g.bag[item]??0
  if(samePack(g.bag,entry.approval.inventory))return
  if(coins!==before.coins-amount||count!==entry.expected[item]){
    entry.undo()
    throw Error('Incomplete counter exchange')
  }
  // A checkpoint can enter here inside the bag callback. Discard the
  // unpublished exchange if the live merchant or payer has changed.
  if(!currentOffer(g,entry.approval)||!samePack(g.bag,entry.expected)){
    entry.undo()
    return
  }
  // The retained preview stays read-only. The game needs its own mutable
  // ticket so later native sales and baskets can still update this shop.
  g.trades[sink]={...purchase.ticket,shelf:{...purchase.ticket.shelf}}
  g.stats.traded=before.traded+quantity
  if(entry.issued)entry.issued.push(single(purchase.receipt,purchase.ticket.day))
  journals.set(g,journal)
  settling.delete(g)
  entry.done=true
  notify()
}
// A native exchange can stop between applying the debit and putting
// the item in the bag. Preserve pack metadata and discovery side effects
// as well, so a partial purchase cannot teach a shortcut or earn a souvenir.
function packRollback(g){
  const keys=['bag','order','actionBar','perishable','fabrics','loaded','deck','equip','keepsakes',
    'loan','loanCount','stats','messages','records']
  const prior=structuredClone(Object.fromEntries(keys.filter(k=>own(g,k)).map(k=>[k,g[k]])))
  return ()=>{
    for(const k of keys){
      if(!own(prior,k))delete g[k]
      else if(Array.isArray(g[k])&&Array.isArray(prior[k]))g[k].splice(0,g[k].length,...prior[k])
      else if(g[k]&&prior[k]&&typeof g[k]==='object'&&typeof prior[k]==='object'){
        for(const name of Object.keys(g[k]))if(!own(prior[k],name))delete g[k][name]
        Object.assign(g[k],prior[k])
      }else g[k]=prior[k]
    }
  }
}

function samePack(bag,expected){
  const keys=Object.keys(expected)
  return Object.keys(bag).length===keys.length&&keys.every(k=>own(bag,k)&&bag[k]===expected[k])
}

// A native exchange settles expired provisions before applying its delta.
// Project that same change on detached counts, never on the survivor.
function expectedPack(g,delta){
  const bag={...g.bag},times={...g.perishable}
  for(const id in times)spoil(bag,times,id,g.clock)
  for(const [id,n] of Object.entries(delta))change(bag,id,n)
  return bag
}

function currentOffer(g,approval){
  const {counter,ticket,trades,active,shelf,receipt,bag}=approval
  const {sink,item,quantity,amount}=receipt
  if(g.trades!==trades||trades[sink]!==active||active?.shelf!==shelf||active?.day>g.day||
    g.bag!==bag||journals.get(g)!==approval.journal)return false
  // Ask the same live placement and price owner again. A provisional
  // marketDay may generate a fresh object until its first sale is posted.
  const now=liveQuote(g,counter,ticket,item,quantity)
  return now.ok&&now.context.price===amount&&now.ticket.wanted===ticket.wanted
}

export function publishCounterPurchase(g,purchase,exchange,notify){
  const approval=approved.get(purchase)
  if(settling.has(g)||approval?.member!==g)return false
  approved.delete(purchase)
  if(!currentOffer(g,approval)||!samePack(g.bag,approval.inventory)||
    roomFor(packAt(g),purchase.delta))return false
  const {sink}=purchase.receipt,{revision,pending,receipts}=purchase.next
  const day=purchase.ticket.day
  const journal=appendOrder(journals.get(g),{sink,day,revision,
    pending:Object.freeze([...pending]),receipts:Object.freeze([...receipts])},counterSeat(g)?1:0)
  const before={coins:g.bag.coins??0,traded:g.stats.traded??0}
  const issued=counterSeat(g)?roomOrders.get(g):null
  if(counterSeat(g)&&!issued)return false
  const entry={purchase,approval,journal,before,notify,issued,done:false,
    expected:expectedPack(g,purchase.delta),undo:packRollback(g)}
  settling.set(g,entry)
  try{exchange()}
  finally{
    try{finishPurchase(g)}
    finally{settling.delete(g)}
  }
  return entry.done
}

function intent(source,sink,day,item,quantity,price,count){
  // Compact button freshness only. The owner verifies the full identities.
  return [day,hash(JSON.stringify([source,sink]),0).toString(36),item+'~'+quantity+'~'+price,count].join('.')
}
export function purchaseKey(g,counter,ticket,item,quantity=1){
  const role=roomMarket(g)
  const key=intent(owner(g,role||undefined),counter.id,ticket.day,item,quantity,costOf(item),ticket.shelf[item])
  return role?'room.'+key:key
}
function activeBook(g,sink,day){
  return journals.get(g)?.books.find(book=>book.sink===sink&&book.day===day)
}

// A lost acknowledgement must read the original transaction, even when
// the purchased item was used or a different order has since settled.
export function retryCounterPurchase(g,counter,ticket,key){
  if(!ledgerBuyer(g)||!counter||ticket.day!==g.day||typeof key!=='string')return
  if(counterSeat(g)){
    if(!key.startsWith('room.'))return
    key=key.slice(5)
  }
  const day=Number(key.split('.',1)[0])
  if(!Number.isSafeInteger(day)||day<1||day>g.day)return
  const book=activeBook(g,counter.id,day)
  if(!book)return
  const r=book.receipts.find(row=>opening(row,book.day)&&intent(row.source,row.sink,book.day,row.item,row.quantity,
    row.amount/row.quantity,opening(row,book.day))===key)
  if(!r||r.source!==owner(g))return
  const binding=resolvePurchase(g,counter,ticket,r.item,r.quantity,r.amount,book)
  if(!binding.state)return
  const {state,input,context}=binding
  const answer=postLedger(state,{...input,request:r.request,state:'commit'},
    {...context,expectedRevision:r.expectedRevision})
  if(answer.ok&&answer.next===state&&!answer.events.length)return answer
}

// trade supplies the current reachable fixture, today's untouched ticket and
// a checked price. Stage both operations synchronously. No hold or partially
// filled order enters a legacy save if final pack publication fails.
export function stageLocalPurchase(g,counter,ticket,item,quantity,amount) {
  const binding=resolvePurchase(g,counter,ticket,item,quantity,amount)
  if(!binding.state)return binding
  if(settling.has(g))return {ok:false,reason:'exchange_in_progress'}
  const active=g.trades[counter.id]
  if(active?.day>ticket.day||journals.get(g)?.books.some(b=>b.sink===counter.id&&b.day>ticket.day))
    return {ok:false,reason:'market_day_conflict'}
  const result=stageCounterPurchase(g,counter,binding.ticket,item,quantity,amount,binding)
  // Native sales and mixed orders mutate an open ticket in place without
  // advancing CASH. Remember the authoritative pre-sale values separately.
  if(!result.ok)return result
  // Seal only the newly proposed values that can reach the bag, daily
  // ticket or journal. No existing native ticket or pack is frozen.
  const {next}=result
  for(const value of [next.pending,next.receipts,next,result])
    Object.freeze(value)
  approved.set(result,{member:g,journal:journals.get(g),counter,receipt:result.receipt,
    trades:g.trades,active,shelf:active?.shelf,bag:g.bag,inventory:{...g.bag},
    ticket:{...binding.ticket,shelf:{...binding.ticket.shelf}}})
  return result
}
function liveQuote(g,counter,ticket,item,quantity){
  const fail=reason=>({ok:false,reason})
  if(!ledgerBuyer(g)||g.dead||g.trainTrip)return fail('access_denied')
  if(g.generator!==undefined&&g.generator!==GENERATOR_ID||
    g.savedGenerator!==undefined&&g.savedGenerator!==GENERATOR_ID)return fail('version_conflict')
  if(!Number.isSafeInteger(g.nonce)||g.nonce<0||g.loan==='coins')return fail('invalid_payer')
  return counterQuote(g,counter,ticket,item,quantity)
}
function resolvePurchase(g,counter,ticket,item,quantity,amount,history) {
  const quoted=liveQuote(g,counter,ticket,item,quantity)
  if(!quoted.ok)return quoted
  ticket=quoted.ticket
  const {payer:source,target:sink,identity:{planKey}}=quoted.context
  // The native bag already excludes any coins held by the bank. This
  // transaction owns only its spendable pocket and the affected stack.
  const coins=g.bag.coins??0,owned=g.bag[item]??0
  const stock=Object.entries(ticket.shelf).filter(([,n])=>n!==0).map(([item,quantity])=>({item,quantity}))
  const current=history??activeBook(g,sink,ticket.day)
  const state={planKey,revision:current?.revision??0,pending:current?.pending??[],receipts:current?.receipts??[],accounts:[
    {id:'purse',owner:source,posted:coins,available:coins,capacity:owned+quantity,
      stock:owned?[{item,quantity:owned}]:[]},
    {id:'till',owner:sink,posted:ticket.float,available:ticket.float,
      capacity:stock.reduce((sum,row)=>sum+row.quantity,0),stock}
  ]}
  // A counter never restocks the same day. Each successful purchase uses
  // the next position in this item's opening stock, even after a reload.
  const request=JSON.stringify([source,sink,ticket.day,item,ticket.shelf[item]])
  const input={request,wallet:'purse',source,sink,item,quantity,amount,state:'reserve'}
  const context={...quoted.context,expectedRevision:state.revision}
  return {state,input,context,ticket}
}
