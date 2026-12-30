import {button,esc,icon} from './icons.js'
import {reservationPlace} from './deposit-location.js'
import {soloDeposits,depositBalance,depositCoins,inspectTerminal,openDeposits,pendingDeposit} from './world-depth/cash/client/deposit.js'

// A menu choice is temporary. Holds and completed receipts always come from
// CASH, including after closing the panel or restoring a saved game.
const choices=new WeakMap()
const presets=[5,10,20,35]
const coins=n=>n.toLocaleString('en-GB')+(n===1?' coin':' coins')
const limit=b=>5*Math.floor(Math.min(b.available,2147483647-b.protected)/5)
// The number can reject an outdated button. Only the live cabinet supplies
// the actual placement and the two ledger roles.
const action=(site,key)=>'deposit:'+site.serial+'/'+key
const leave=()=>button('close','Leave','arrow')
const actions=inner=>`<div class="actions" style="margin-top:0">${inner}</div>`
const note=text=>`<p class="note">${esc(text)}</p>`
const warnings={
  guest:'Deposits are available in solo Exploration only.',
  foreign_member:'This account belongs to another survivor.',
  access_denied:'Stand in front of the terminal to use it.',
  missing_required_role:'This location has no working deposit terminal.',
  binding_conflict:'The terminal location has changed. Return to its original position.',
  version_conflict:'This terminal belongs to another version of the world.',
  terminal_away:'This terminal is out of service. Any reserved coins stay on hold.',
  missing_account:'Open an account before making your first deposit.',
  account_exists:'Your account is already open.',
  invalid_account:'This account could not be verified. Reopen a confirmed save.',
  loaned_funds:'Borrowed coins cannot be deposited.',
  insufficient_funds:'There are too few available coins. Choose a smaller amount.',
  balance_overflow:'This deposit would exceed the account limit.',
  invalid_amount:'Choose a positive amount in multiples of 5 coins.',
  invalid_input:'That choice is unavailable. Check the amount and try again.',
  pending_deposit:'Confirm or cancel the existing reservation first.',
  wrong_terminal:'Return to the original terminal to confirm or cancel your reservation.',
  request_conflict:'This reservation already has a different amount.',
  stale_choice:'The balance has changed. Review the latest amount before continuing.',
  storage_full:'Make room in your pack to return the reserved coins.',
  read_only:'This save cannot be updated. Your balance has not changed.'
}
const message=reason=>Object.hasOwn(warnings,reason)?warnings[reason]:'The terminal could not complete that request.'
const unavailable=reason=>note(message(reason))+actions(leave())

function amount(g,site,b){
  const chosen=choices.get(g)
  return Math.min(limit(b),chosen?.entity===site.entity&&chosen.revision===b.revision?chosen.amount:35)
}

function selectAmount(g,site,b){
  if(g.loan==='coins')return unavailable('loaned_funds')
  const max=limit(b)
  if(max<5)return b.available<5?note('Collect at least 5 coins to make a deposit.')+actions(leave()):unavailable('balance_overflow')
  const n=amount(g,site,b)
  const adjust=(key,label,text,disabled)=>`<button type="button" class="button" data-do="${action(site,key)}"
    aria-label="${label}"${disabled?' disabled':''}>${text}</button>`
  const quick=presets.filter(value=>value<=max).map(value=>`<button type="button" class="button${value===n?' active':''}"
    data-do="${action(site,'amount~'+value)}" aria-label="Choose ${value} coins" aria-pressed="${value===n}">${value}</button>`)
  if(!presets.includes(max))quick.push(adjust('max','Choose all available multiples of 5','Max',false))
  return `<div class="marketOrder" role="group" aria-label="Deposit amount">
    <div><strong>Deposit amount</strong><div>In steps of 5 coins</div></div>
    ${adjust('less','Decrease by 5 coins','−5',n===5)}
    <output aria-live="polite" aria-label="Selected amount"><strong>${coins(n)}</strong></output>
    ${adjust('more','Increase by 5 coins','+5',n===max)}
  </div>
  <div class="row" role="group" aria-label="Quick amounts" style="flex-wrap:wrap;gap:8px">${quick.join('')}</div>
  ${note('Reserve first, then confirm. You will have '+coins(b.available-n)+' available and '+coins(b.protected+n)+' protected.')}
  ${actions(leave()+button(action(site,'reserve~'+b.revision+'~'+n),'Reserve '+coins(n),'coins','primary'))}`
}

function hold(g,site,b){
  const n=b.pending.amount
  if(!pendingDeposit(g,site)){
    const place=reservationPlace(g,site,b)
    const number=Number(b.pending.role.slice(5))
    const where='Terminal '+number+(place?' · '+place.branch:'')
    return `<div class="marketOrder" role="status">${icon('clock',25)}
      <div><strong>${coins(n)} reserved at another branch</strong><div><bdi>${esc(where)}</bdi></div></div>
    </div>${note(message('wrong_terminal'))}
    ${actions(leave()+(place?button(action(site,'locate~'+b.revision),'Mark original terminal','pin','primary'):''))}`
  }
  return `<div class="marketOrder" role="status">${icon('clock',25)}
      <div><strong>${coins(n)} reserved</strong><div>Confirm to bring your protected balance to ${coins(b.protected+n)}.</div></div>
    </div>
    ${note('Leaving keeps these coins reserved. Return to this terminal to confirm or cancel. Cancelling returns '+coins(n)+' to your pocket.')}
    ${actions(leave()+button(action(site,'cancel~'+b.revision),'Cancel reservation','back')+
      button(action(site,'confirm~'+b.revision),'Confirm '+coins(n),'check','primary'))}`
}

function latest(g){
  const receipt=g.depositAccount.receipts.at(-1)
  if(!receipt)return ''
  const done=receipt.state==='commit'
  return `<div class="row" role="status">${icon(done?'check':'back',22)}
    <div><small class="orange">Receipt #${receipt.revision/2} · Terminal ${Number(receipt.role.slice(5))}</small>
    <p>${done?'Deposited '+coins(receipt.amount):'Cancelled · '+coins(receipt.amount)+' returned to your pocket'}</p></div></div>`
}

export function depositPanel(g,site,notice=''){
  if(!soloDeposits(g))return unavailable('guest')
  if(!site?.ok||typeof site.branch!=='string'||!Number.isInteger(site.serial)||site.serial<1||site.serial>227)
    return unavailable('missing_required_role')
  const [number,street,town]=Array.isArray(site.address)?site.address:[]
  const address=[number,street,town].every(part=>typeof part==='string')?number+' '+street+', '+town:''
  const heading=`<div class="row">${icon('pin',24)}<div><h3><bdi>${esc(site.branch)}</bdi></h3>
    ${note('Terminal '+site.serial+(address?' · '+address:''))}</div></div>`
  const b=depositBalance(g)
  const offline=site.away||site.detached||site.attached===false||site.connected===false||
    b.ok&&g.depositAccount.away.includes(site.entity)
  let content
  if(offline)content=unavailable('terminal_away')
  else if(b.reason==='missing_account'){
    content=note('Open a free account to protect your coins. Your balance starts at zero and all your coins stay in your pocket.')+
      actions(leave()+button(action(site,'open'),'Open account','coins','primary'))
  }else if(!b.ok)content=unavailable(b.reason)
  else content=b.pending?hold(g,site,b):latest(g)+selectAmount(g,site,b)
  const balances=b.ok?`<div class="split counterTop" aria-label="Balances">
    <div>${icon('pack')}Available <b>${coins(b.available)}</b></div>
    <div>${icon('coins')}Protected <b>${coins(b.protected)}</b></div>
    ${b.pending?`<div>${icon('clock')}On hold <b>${coins(b.pending.amount)}</b></div>`:''}
  </div>`:''
  const remember=!offline&&(b.ok||b.reason==='missing_account')?
    actions(button(action(site,'remember'),'Save approach in Field notes','book')):''
  const alert=notice?`<p class="note" data-deposit-notice role="alert">${esc(notice)}</p>`:''
  return `<section style="display:grid;gap:16px;overflow-wrap:anywhere">${heading}${balances}${alert}${content}${remember}</section>`
}

// Preserve keyboard focus and any newer command while the write settles.
export function approachNotice(app,previous,saved){
  if(app.depositNotice!==previous)return
  app.depositNotice=saved?'Saved in Field notes. Choose Map to mark this spot.':
    'Could not confirm this save. Try saving the approach again or export a backup before leaving.'
  const notice=globalThis.document?.querySelector?.('[data-deposit-notice]')
  if(notice?.textContent===previous)notice.textContent=app.depositNotice
}

// The local host supplies the current physical site and fresh permission on
// every click. A button cannot supply a role, account, request or identity.
export function depositAction(g,site,key,context){
  const fail=(reason,receipt={field:'input'})=>({ok:false,reason,receipt,events:[],changed:false,message:message(reason)})
  if(typeof key!=='string'||key.length>32||/[^a-z0-9~]/.test(key))return fail('invalid_input')
  const check=inspectTerminal(g,site,context)
  if(!check.ok)return fail(check.reason,check.receipt)
  const finish=result=>{
    if(!result.ok)return fail(result.reason,result.receipt)
    const changed=key==='open'||result.events.length>0
    if(changed)choices.delete(g)
    return {...result,changed,message:''}
  }
  if(key==='open')return finish(openDeposits(g))
  const b=depositBalance(g)
  if(!b.ok)return fail(b.reason,b.receipt)
  const reserve=/^reserve~(0|[1-9]\d{0,9})~(0|[1-9]\d{0,9})$/.exec(key)
  const resolve=/^(confirm|cancel)~(0|[1-9]\d{0,9})$/.exec(key)
  const last=g.depositAccount.receipts.at(-1)
  if(reserve){
    const revision=Number(reserve[1])
    const request=JSON.stringify(['deposit',revision+1])
    if(revision!==b.revision&&request!==b.pending?.request&&request!==last?.request)return fail('stale_choice')
    return finish(depositCoins(g,site,{role:site.role,request,amount:Number(reserve[2]),phase:'reserve'},context))
  }
  if(resolve){
    const revision=Number(resolve[2]),phase=resolve[1]==='confirm'?'commit':'cancel'
    if(revision===b.revision&&b.pending){
      const pending=pendingDeposit(g,site)
      if(!pending)return fail('wrong_terminal')
      return finish(depositCoins(g,site,{...pending,phase},context))
    }
    // A repeated acknowledgement can only refer to the last matching
    // receipt. Never let an old button finish the next reservation.
    if(last?.expectedRevision!==revision||last.state!==phase||last.sink!==site.entity)return fail('stale_choice')
    return finish(depositCoins(g,site,{role:site.role,request:last.request,amount:last.amount,phase},context))
  }
  if(b.pending)return fail('pending_deposit')
  const current=amount(g,site,b)
  const n=key==='more'?current+5:key==='less'?current-5:key==='max'?limit(b):
    presets.find(value=>key==='amount~'+value)
  if(!Number.isInteger(n)||n<5)return fail('invalid_input')
  if(n>limit(b))return fail(b.available<n?'insufficient_funds':'balance_overflow')
  choices.set(g,{entity:site.entity,revision:b.revision,amount:n})
  return {ok:true,reason:null,events:[],receipt:null,balance:b,changed:false,message:''}
}
