import {postLedger} from '../contract.js'
import {receivePostLedger} from './receive.js'

// Keep local staging private. An absent network packet must still go through
// the accepted decoder and receive its normal invalid_packet refusal.
const local=Symbol('local counter')
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)

// Native sales and mixed baskets do not issue a solo ledger receipt.
// Their till still uses the same signed credit limit as a solo posting.
// The coin delta belongs to the buyer, so the till takes its opposite.
export function counterBalance(float,coins) {
  const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647
  if (!valid(float)||!Number.isSafeInteger(coins)) return null
  const next=float-coins
  return valid(next)?next:null
}

function counterView(state,input,market) {
  const payer=state.accounts.find(account=>account.id===input.wallet)
  const merchant=state.accounts.find(account=>account.owner===input.sink)
  const ticket=market.game.trades[input.sink]
  const shelf=Object.fromEntries(merchant.stock.map(row=>[row.item,row.quantity]))
  const inventory=Object.fromEntries(payer.stock.map(row=>[row.item,row.quantity]))
  return {
    ticket:{...ticket,shelf,float:merchant.posted},
    wallet:payer.id,
    posted:payer.posted,
    available:payer.available,
    inventory,
    pending:state.pending.some(row=>row.request===input.request)
  }
}

/**
 * Reconcile the saved command with the host receipt. A retained market is a
 * view of an already opened counter. Only the ledger supplies new values.
 * Without a market the result has the original CASH contract shape.
 */
export function bindPostLedger(state,input,context,packet,market) {
  const result=packet===local?postLedger(state,input,context):receivePostLedger(state,input,context,packet)
  if (!result.ok||market===undefined) return result
  const fail=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field}})
  if (!record(market)||!record(market.counter)||market.counter.id!==input.sink)
    return fail('target_conflict','market.counter.id')
  const game=market.game
  if (!record(game)||!Number.isSafeInteger(game.day)||game.day<1||
    !record(game.trades)||!Object.hasOwn(game.trades,input.sink))
    return fail('missing_market','market.game.trades')
  const ticket=game.trades[input.sink]
  if (!record(ticket)||ticket.day!==game.day)
    return fail('market_day_conflict','market.game.day')
  // A replay can follow a restock or compensation. Using receipt deltas here
  // would overwrite the current stock with an earlier view of the counter.
  return {...result,trade:counterView(result.next,input,market)}
}

export function soloCounter(g) {
  return record(g)&&(g.mode==='explore'||g.mode==='survival')&&!g.benchmark&&!g.serverReplica&&!g.replica&&
    !g.coopWorld&&!g.coopLive&&!g.metroParty&&g.seatId==null&&g.roadSeat==null&&
    !g.guest&&!g.otherSimulation
}

// A room grants a single live seat access to the shared till. Possessing
// the UI quote or an old game object is insufficient after disconnection.
const seats=new WeakMap()
export function attachCounterSeat(game,room,role){
  if(!game||room?.games?.get(role)!==game||!role||game.seatId!==role||
    game.serverReplica||game.coopWorld||game.guest||game.mode==='horde'||
    game.seed!==room.settings.seed||game.nonce!==room.settings.nonce||
    game.mode!==room.settings.mode||!room.body?.roomTrades)return false
  seats.set(game,{room,role})
  return counterSeat(game)===role
}
export const registeredCounterSeat=g=>seats.has(g)
export function counterSeat(g){
  const entry=seats.get(g)
  if(!entry)return
  const {room,role}=entry
  if(room.games.get(role)===g&&g.metroParty===room.games&&g.roadSeat===role&&g.seatId===role&&
    g.trades===room.body.roomTrades&&!g.serverReplica&&!g.replica&&!g.coopWorld&&!g.coopLive&&
    !g.guest&&!g.otherSimulation&&!g.benchmark&&g.mode===room.settings.mode&&
    g.seed===room.settings.seed&&g.nonce===room.settings.nonce)return role
}
export const ledgerBuyer=g=>soloCounter(g)||!!counterSeat(g)

// A failed departure keeps the last confirmed personal save. Match its
// order record without touching a connected seat (undefined). A legacy
// seat without a record (null) differs from a host with an empty list.
// Never lend a saved array to the live journal that appends purchases.
export function departedCounterOrders(room,role,confirmed){
  if(room.games.has(role))return
  const saved=confirmed?.roomOrders
  return saved&&Object.hasOwn(saved,role)?structuredClone(saved[role]):null
}

// A retained purchase needs an authoritative snapshot, the original command
// and its resolved context. Keep generation, native pricing and save imports
// on the caller side of this boundary. Never construct a release or a role
// from a local ticket. The caller publishes the staged result atomically.
export function stageCounterPurchase(g,counter,ticket,item,quantity,amount,binding=undefined) {
  const fail=reason=>({ok:false,reason})
  if (!ledgerBuyer(g)||g.dead||g.trainTrip) return fail('access_denied')
  if (!record(binding)||!record(binding.state)||!record(binding.input)||!record(binding.context))
    return fail('missing_binding')
  const {state,input,context}=binding
  if (!record(counter)||!record(ticket)||!record(ticket.shelf)||!record(g.bag)||
    !Number.isSafeInteger(g.day)||g.day<1||ticket.day!==g.day) return fail('market_day_conflict')
  if (g.seed!==context.seed||!record(context.pair)||
    (g.generator!==undefined&&g.generator!==context.pair.generator)||
    (g.savedGenerator!==undefined&&g.savedGenerator!==context.pair.generator)) return fail('version_conflict')
  if (!Number.isSafeInteger(g.nonce)||g.nonce<0||g.loan==='coins') return fail('invalid_payer')
  if (input.state!=='reserve'||input.sink!==counter.id||input.item!==item||
    input.quantity!==quantity||input.amount!==amount||context.phase==='inspect'||
    typeof item!=='string'||item==='coins'||!Object.hasOwn(ticket.shelf,item)) return fail('request_conflict')
  const held=bindPostLedger(state,input,context,local)
  if (!held.ok) return held
  // A previously consumed reserve is a read. Do not manufacture a new commit
  // revision or a second bag delta from a historical acknowledgement.
  if (!held.events.length) return fail('request_closed')
  const payer=state.accounts.find(account=>account.id===input.wallet)
  const merchant=state.accounts.find(account=>account.owner===input.sink)
  const coins=g.bag.coins??0
  const owned=Object.hasOwn(g.bag,item)?g.bag[item]:0
  const count=payer.stock.find(row=>row.item===item)?.quantity??0
  if (payer.posted!==coins||count!==owned||merchant.posted!==ticket.float)
    return fail('balance_conflict')
  if (merchant.stock.some(row=>!Object.hasOwn(ticket.shelf,row.item)||ticket.shelf[row.item]!==row.quantity)||
    Object.entries(ticket.shelf).some(([key,n])=>n!==(merchant.stock.find(row=>row.item===key)?.quantity??0)))
    return fail('stock_conflict')
  const market={counter,game:{day:g.day,trades:{[input.sink]:ticket}}}
  const paid=bindPostLedger(held.next,{...input,state:'commit'},
    {...context,expectedRevision:held.next.revision},local,market)
  if (!paid.ok) return paid
  const {trade}=paid
  // Native tickets retain exhausted keys and their display order.
  const shelf=Object.fromEntries(Object.keys(ticket.shelf).map(key=>[
    key,Object.hasOwn(trade.ticket.shelf,key)?trade.ticket.shelf[key]:0
  ]))
  // A staged checkout is a quote. Only the live counter can publish it,
  // after checking for other purchases, sales and inventory changes.
  const staged=Object.freeze({...trade.ticket,shelf:Object.freeze(shelf)})
  const delta=Object.freeze({coins:trade.posted-coins,[item]:trade.inventory[item]-owned})
  return {ok:true,input,held:held.next,receipt:paid.receipt,ticket:staged,delta,
    next:paid.next,events:[...held.events,...paid.events]}
}

// A raw checkpoint can outlive several purchases before it is encoded.
// Include the original pack even before the first receipt exists. Preserve
// mixed food dates, dyed lots, tape discoveries and parcel leads as well as
// the till, every shelf and the accounting totals. World stores stay outside.
const counterFields = ['bag','trades','stats','perishable','fabrics','equip','order',
  'deck','finds','records','parcelOrders','mission']

export function snapshotCounterPurchase(g,journal) {
  const snapshot = {}
  if (journal) snapshot.counterJournal = journal
  if (soloCounter(g)) {
    for (const key of counterFields) if (g[key] !== undefined) snapshot[key] = g[key]
  } else if (!journal) return null
  return structuredClone(snapshot)
}
