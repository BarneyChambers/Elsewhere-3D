import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {admitSeed} from '../../../../Elsewhere/src/world-depth/admit.js'
import {resolveRole as lookup} from '../../../../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../../../../Elsewhere/src/world-depth/id/contract.js'
import {roomFor,kgLimit,packMass} from '../../../packing.js'
import {level} from '../../../items.js'
import {gameFormat} from '../../../saves.js'
import {postLedger} from '../contract.js'

const own=Object.hasOwn
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const plain=v=>record(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
const id=v=>typeof v==='string'&&v.length>0
const credit=n=>Number.isInteger(n)&&n>=0&&n<=2147483647
const denomination=n=>credit(n)&&n>0&&n%5===0
const point=p=>Array.isArray(p)&&p.length===3&&[0,1,2].every(i=>Number.isFinite(p[i]))
const ordinal=n=>Number.isInteger(n)&&n>=1&&n<=227
const canonical=n=>'T011-'+String(n).padStart(4,'0')
const alias=n=>n<=127?'T010-'+String(n).padStart(4,'0'):null
const member=(key,role)=>JSON.stringify([key,'entity',role,0])
const owner=(key,nonce)=>JSON.stringify([key,'explore',nonce])
const denial=(reason,field)=>({ok:false,reason,receipt:{field},events:[]})

function closed(row,keys){
  if(!plain(row)||Reflect.ownKeys(row).length!==keys.length)return false
  return keys.every(k=>{
    const d=Object.getOwnPropertyDescriptor(row,k)
    return d?.enumerable&&own(d,'value')
  })
}

function list(rows){
  if(!Array.isArray(rows)||Reflect.ownKeys(rows).length!==rows.length+1)return false
  for(let i=0;i<rows.length;i++){
    const d=Object.getOwnPropertyDescriptor(rows,i)
    if(!d?.enumerable||!own(d,'value'))return false
  }
  return true
}

function world(g){
  if(!record(g)||g.mode!=='explore'||g.generator!==undefined&&g.generator!==GENERATOR_ID||
    g.savedGenerator!==undefined&&g.savedGenerator!==GENERATOR_ID)return null
  try{return JSON.stringify([GENERATOR_ID,admitSeed(g.seed),'world',1])}
  catch{return null}
}

function spendable(g){
  if(!plain(g.bag))return null
  if(!own(g.bag,'coins'))return g.bag.coins===undefined?0:null
  const d=Object.getOwnPropertyDescriptor(g.bag,'coins')
  return d.enumerable&&credit(d.value)&&d.value>0?d.value:null
}

// A restored checkpoint has data only. Use the same carry and skill rules
// as the live survivor before accepting a return into newly occupied space.
function refundFits(g,coins){
  if(typeof g.skill==='function')return !roomFor(g,{coins})
  const {bag,equip={},testKit,loan,loanCount,skills}=g
  const pack={bag,equip,testKit,loan,loanCount,skill:key=>level(skills?.[key])}
  pack.load=packMass(bag,testKit,loan,loanCount)
  pack.capacity=kgLimit(pack)
  return !roomFor(pack,{coins})
}

// The map, prompt and command owner all use the same session boundary.
// A detached seat can keep its ID after its party reference is cleared.
export function soloDeposits(g){
  return record(g)&&g.mode==='explore'&&!g.benchmark&&!g.serverReplica&&!g.replica&&
    !g.coopWorld&&!g.coopLive&&!g.metroParty&&g.seatId==null&&g.roadSeat==null&&
    !g.guest&&!g.otherSimulation&&!g.dead&&!g.trainTrip
}

function writable(g,key){
  const d=Object.getOwnPropertyDescriptor(g,key)
  return d?d.writable===true&&d.enumerable:!(key in g)&&Object.isExtensible(g)
}

// Compare the journal to the original ID placement and the CASH receipt.
// A reason that merely parses is insufficient, even for the first request
// at a terminal. No world generation is needed on the save validation path.
function matchingReserve(saved,row,revision){
  return closed(saved,['receipt','available','posted','sink','siteId','at'])&&
    closed(saved.receipt,['state','revision','request'])&&saved.receipt.state==='reserve'&&
    saved.receipt.revision===revision+1&&saved.receipt.request===row.request&&
    saved.sink===row.sink&&credit(saved.posted)&&credit(saved.available)&&
    saved.posted-saved.available===row.amount&&id(saved.siteId)&&list(saved.at)&&point(saved.at)&&
    JSON.stringify(['deposit',saved.siteId,saved.at])===row.reason
}

// The closing event confirms which hold was consumed and whether money
// settled or returned. Keep it separate from the unmodified CASH lines.
function matchingSettlement(saved,row,revision){
  return closed(saved,['reservation','event'])&&matchingReserve(saved.reservation,row,revision)&&
    closed(saved.event,['type','request','revision'])&&saved.event.request===row.request&&
    saved.event.type==='ledger.'+row.state&&saved.event.revision===row.revision
}

const accountFields=['schema','planKey','nonce','revision','protected','pending','reservation','receipts','settlements','away']
const holdFields=['request','wallet','source','sink','quantity','amount','state','reason','role','slot','expectedRevision']
const receiptFields=[...holdFields,'revision','reservedAt','lines']

// Keep both directions of the physical binding. A single terminal may be
// used many times, but two numbers cannot own the same shop or casing.
// All deposit machines are at street level, even on sloping ground.
function claimLocation(occupied,entity,{siteId,at}){
  const address='site/'+siteId,position='wall/'+JSON.stringify([at[0],at[2]])
  for(const key of [address,position]){
    if(occupied.has(key)&&occupied.get(key)!==entity)return false
  }
  occupied.set(address,entity)
  occupied.set(position,entity)
  return true
}

// One host hold per survivor. The bag is live inventory: unrelated pickups
// and trading can change its spendable coins while the terminal is closed.
// Rebuild posted pocket from that inventory and the outstanding hold only.
// The credit side is a single protected balance across all branch journals.
function ledger(g,account){
  const key=world(g),available=spendable(g)
  if(!key||available===null||!closed(account,accountFields)||account.schema!==1||account.planKey!==key||
    !Number.isSafeInteger(account.nonce)||account.nonce<0||g.nonce!==undefined&&account.nonce!==g.nonce||
    !credit(account.protected)||!list(account.pending)||account.pending.length>1||
    !list(account.receipts)||!list(account.settlements)||account.settlements.length!==account.receipts.length||
    account.revision!==2*account.receipts.length+account.pending.length||
    account.revision>4294967295||!list(account.away)||account.away.length>127)return null
  const away=new Set()
  for(const entity of account.away){
    if(!id(entity)||away.has(entity))return null
    let serial
    try{serial=Number(JSON.parse(entity)[2].slice(5))}catch{return null}
    if(!ordinal(serial)||!alias(serial)||entity!==member(key,canonical(serial)))return null
    away.add(entity)
  }
  const source=owner(key,account.nonce)
  const amounts=new Map(),locations=new Map(),occupied=new Map(),requests=new Set()
  let savings=0,revision=0
  for(const rows of [account.receipts,account.pending]){
    const pending=rows===account.pending
    for(const row of rows){
      if(!closed(row,pending?holdFields:receiptFields)||!id(row.request)||requests.has(row.request)||
        row.source!==source||row.wallet!=='pocket'||!denomination(row.amount)||row.quantity!==0||
        !id(row.role)||row.slot!==0||row.expectedRevision!==revision+(pending?0:1))return null
      const n=Number(row.role.slice(5))
      if(!ordinal(n)||row.role!==canonical(n)||row.sink!==member(key,row.role)||
        locations.has(row.sink)&&locations.get(row.sink)!==row.reason)return null
      locations.set(row.sink,row.reason)
      requests.add(row.request)
      if(pending){
        if(row.state!=='reserve'||!credit(savings+row.amount)||!matchingReserve(account.reservation,row,revision)||
          !claimLocation(occupied,row.sink,account.reservation))return null
        continue
      }
      if(row.state!=='commit'&&row.state!=='cancel')return null
      if(row.reservedAt!==revision||row.revision!==revision+2||!list(row.lines))return null
      const settlement=account.settlements[revision/2]
      if(!matchingSettlement(settlement,row,revision)||!claimLocation(occupied,row.sink,settlement.reservation))return null
      revision+=2
      if(row.state==='cancel'){
        if(row.lines.length)return null
        continue
      }
      if(row.lines.length!==2||!row.lines.every(line=>closed(line,['wallet','amount'])))return null
      const [debit,creditLine]=row.lines
      if(debit.wallet!=='pocket'||debit.amount!==-row.amount||
        creditLine.wallet!==row.sink||creditLine.amount!==row.amount)return null
      savings+=row.amount
      if(!credit(savings))return null
      amounts.set(row.sink,(amounts.get(row.sink)??0)+row.amount)
    }
  }
  const hold=account.pending[0],pocket=available+(hold?.amount??0)
  if(savings!==account.protected||!credit(pocket))return null
  if(!hold&&account.reservation!==null)return null
  const pending=hold?{request:hold.request,amount:hold.amount,role:hold.role,
    entity:hold.sink,siteId:account.reservation.siteId}:null
  const balance={ok:true,available,pocket,protected:savings,pending,revision:account.revision}
  return {account,key,source,amounts,locations,occupied,away,balance}
}

function savedLedger(g){
  const field=Object.getOwnPropertyDescriptor(g,'depositAccount')
  return field?.enumerable&&own(field,'value')?ledger(g,field.value):null
}

export function validDeposits(g){
  if(!record(g))return false
  if(!own(g,'depositAccount'))return !('depositAccount' in g)
  return !!savedLedger(g)
}

export function depositBalance(g){
  if(!record(g)||!own(g,'depositAccount'))return denial('missing_account','depositAccount')
  return savedLedger(g)?.balance??denial('invalid_account','depositAccount')
}

function emptyAccount(g,planKey){
  return {schema:1,planKey,nonce:g.nonce??0,revision:0,protected:0,pending:[],reservation:null,receipts:[],settlements:[],away:[]}
}

// Opening cannot issue money. A pre-existing account is never replaced.
export function openDeposits(g,initial=0){
  if(!soloDeposits(g))return denial('guest','game')
  const planKey=world(g)
  if(!planKey)return denial('version_conflict','game')
  if(initial!==0)return denial('invalid_amount','initial')
  if(own(g,'depositAccount'))return denial('account_exists','depositAccount')
  const account=emptyAccount(g,planKey)
  const current=ledger(g,account)
  if(!current||!writable(g,'depositAccount'))return denial('invalid_account','depositAccount')
  g.depositAccount=account
  return {ok:true,reason:null,events:[],receipt:{revision:0},balance:current.balance}
}

// The two catalogue roles receive independent progress keys, but only the
// resolved physical entity may receive a credit. Check the complete plan
// before asking CASH to reserve anything, including on an older request.
function terminal(current,site,role,pair){
  if(!site?.ok||!ordinal(site.serial)||site.role!==canonical(site.serial)||
    site.alias!==alias(site.serial)||!id(role)||role!==site.role&&role!==site.alias){
    return denial('missing_required_role','site.role')
  }
  if(site.plan?.key!==current.key||site.entity!==member(current.key,site.role))
    return denial('version_conflict','site.entity')
  if(site.away||site.detached||site.attached===false||site.connected===false||current.away.has(site.entity))
    return denial('terminal_away','site.entity')
  if(!id(site.siteId)||!point(site.at)||site.slot!==0||site.level!==0||
    site.entry?.id!==site.siteId||site.entry?.p?.[0]!==site.at[0]||site.entry?.p?.[1]!==site.at[2]||
    site.mount?.center?.[0]!==site.at[0]||site.mount?.center?.[1]!==site.at[2]||site.mount?.y!==site.at[1])
    return denial('binding_conflict','site.at')
  const reason=JSON.stringify(['deposit',site.siteId,site.at])
  // This index belongs only to this check. The saved history is untouched.
  if((current.locations.has(site.entity)&&current.locations.get(site.entity)!==reason)||
    !claimLocation(current.occupied,site.entity,site))
    return denial('binding_conflict','site.siteId')
  const ctx={plan:site.plan,pair,lookup}
  let placement
  for(const name of site.alias?[site.role,site.alias]:[site.role]){
    const input=name===site.role?site.input:site.aliasInput
    if(input?.role!==name||input.entity!==site.entity)return denial('binding_conflict','site.input')
    const result=resolveRole({planKey:current.key},input,ctx)
    if(!result.ok)return denial(result.reason,result.receipt.field)
    const r=result.receipt
    if(name===site.role)placement={siteId:r.siteId,at:r.at}
    if(r.canonicalRole!==site.role||r.slot!==0||r.level!==0||r.siteId!==site.siteId||
      r.at.some((n,i)=>n!==site.at[i]))return denial('binding_conflict','site.plan')
  }
  const identity={planKey:current.key,schema:1,role:site.role,entity:site.entity,slot:0}
  return {ok:true,identity,reason,placement}
}

function admission(g,context){
  if(context?.authority!=='host'||!record(g))return denial('guest','context.authority')
  if(!soloDeposits(g))return g.mode==='explore'?denial('guest','context.authority'):denial('version_conflict','context.pair')
  if(context.member!==g)return denial('foreign_member','context.member')
  if(context.access!==true)return denial('access_denied','context.access')
  if(!world(g)||context.pair?.generator!==GENERATOR_ID)return denial('version_conflict','context.pair')
  return null
}

// An unbanked survivor can inspect a terminal before choosing to open an
// empty account. This route never creates the account or takes a hold.
export function inspectTerminal(g,site,context,role=site?.role){
  const error=admission(g,context)
  if(error)return error
  const current=own(g,'depositAccount')?savedLedger(g):ledger(g,emptyAccount(g,world(g)))
  if(!current)return denial('invalid_account','depositAccount')
  const result=terminal(current,site,role,context.pair)
  return result.ok?{ok:true,reason:null,events:[],identity:result.identity}:result
}

// Menu exit does not acknowledge or release a reservation. Recover only on
// the original physical terminal. The host must recheck access on the tick.
export function pendingDeposit(g,site,role=site?.role){
  if(!soloDeposits(g)||!own(g,'depositAccount'))return null
  const current=savedLedger(g)
  const hold=current?.account.pending[0]
  if(!hold||hold.sink!==site?.entity)return null
  const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
  if(!terminal(current,site,role,pair).ok)return null
  return {phase:'commit',role,request:hold.request,amount:hold.amount}
}

const wallet=(id,owner,posted,available=posted)=>({id,owner,posted,available,capacity:0,stock:[]})

// A reserve moves spendable coins into host custody. Commit needs its own
// host call. Only the CASH owner changes the journal, posts the paired lines
// and decides whether a request is an acknowledgement or a fresh action.
export function depositCoins(g,site,input,context){
  const error=admission(g,context)
  if(error)return error
  if(!own(g,'depositAccount'))return denial('missing_account','depositAccount')
  const current=savedLedger(g)
  if(!current)return denial('invalid_account','depositAccount')
  if(!closed(input,['role','request','amount','phase']))return denial('invalid_input','input')
  const {role,request,amount,phase}=input
  if(!id(request))return denial('invalid_id','input.request')
  if(!['reserve','commit','cancel'].includes(phase))return denial('invalid_code','input.phase')
  const resolved=terminal(current,site,role,context.pair)
  if(!resolved.ok)return resolved
  const {account,source,amounts,balance}=current
  const {pending,receipts,planKey,revision}=account
  const previous=receipts.find(row=>row.request===request)
  const hold=pending[0],stored=previous??(hold?.request===request?hold:null)
  const sink=resolved.identity.entity
  if(stored&&stored.amount!==amount)return denial('request_conflict','input.amount')
  if(!denomination(amount))return denial('invalid_amount','input.amount')
  if(!stored&&hold)return denial('pending_deposit','input.request')
  if(!stored&&phase==='reserve'&&g.loan==='coins')return denial('loaned_funds','bag.coins')
  if(!stored&&phase==='reserve'&&!credit(balance.protected+amount))return denial('balance_overflow','input.amount')
  const expectedRevision=previous?(phase==='reserve'?previous.reservedAt:previous.expectedRevision):
    hold&&phase==='reserve'?hold.expectedRevision:revision
  const accounts=[wallet('pocket',source,balance.pocket,balance.available)]
  for(const entity of current.locations.keys())accounts.push(wallet(entity,entity,amounts.get(entity)??0))
  if(!current.locations.has(sink))accounts.push(wallet(sink,sink,0))
  const state={planKey,revision,accounts,pending,receipts}
  const payload={request,wallet:'pocket',source,sink,quantity:0,amount,state:phase}
  const host={pair:context.pair,seed:g.seed,authority:'host',access:true,identity:resolved.identity,
    payer:source,target:sink,price:amount,reason:resolved.reason,expectedRevision}
  const result=postLedger(state,payload,host)
  if(!result.ok)return denial(result.reason,result.receipt.field)
  const {next,receipt,events}=result
  if(next===state)return {ok:true,reason:null,receipt,events,balance}

  const available=next.accounts[0].available
  const savings=next.accounts.slice(1).reduce((sum,w)=>sum+w.posted,0)
  const reservation=phase==='reserve'
    ? {receipt,posted:next.accounts[0].posted,available,sink,...resolved.placement}
    : null
  let settlements=account.settlements
  if(!reservation){
    // A restored hold and the returned event can both be mutable. Detach
    // the persisted evidence from the preceding save and from the UI.
    const held=account.reservation
    const original={...held,receipt:{...held.receipt},at:[...held.at]}
    settlements=[...settlements,{reservation:original,event:{...events[0]}}]
  }
  const updated={...account,revision:next.revision,protected:savings,
    pending:next.pending,reservation,receipts:next.receipts,settlements}
  if(!writable(g,'depositAccount')||available!==balance.available&&!writable(g,'bag'))
    return denial('read_only','game')
  if(available>balance.available&&!refundFits(g,available-balance.available))
    return denial('storage_full','bag.coins')
  // Publish a new bag with the new ledger. Older snapshots can still refer
  // to the previous bag. The inventory format omits empty item stacks.
  if(available!==balance.available){
    const bag={...g.bag}
    if(available)bag.coins=available
    else delete bag.coins
    g.bag=bag
  }
  g.depositAccount=updated
  return {ok:true,reason:null,receipt,events,balance:depositBalance(g)}
}
