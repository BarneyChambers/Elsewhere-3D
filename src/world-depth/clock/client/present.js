import {receiveAdvanceCalendar} from './receive.js'

const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const modes={explore:'Exploration',survival:'Survival',horde:'Horde'}
const two=n=>String(n).padStart(2,'0')

function unavailable(reason,receipt,recovery=false) {
  return {ok:false,version:1,available:false,status:'unavailable',events:[],reason,receipt,recovery}
}

// The interval belongs to the displayed commit, including on a repeated read.
// Do not derive it from an old acknowledgement or the requested target.
function elapsed({leadingMs,fullDays,trailingMs}) {
  const ms=BigInt(leadingMs)+BigInt(fullDays)*86400000n+BigInt(trailingMs)
  return ms<=BigInt(Number.MAX_SAFE_INTEGER)?Number(ms):String(ms)
}

function describe(receipt,status) {
  const {local,mode,session,paused}=receipt
  const date=weekdays[local.weekday-1]+' day '+local.day+', year '+local.year
  const time=two(local.hour)+':'+two(local.minute)
  const play=session==='offline'?'offline':paused?'private host, live menu':'private host'
  const progress=status==='settling'?' · settling deadlines':''
  return modes[mode]+' · '+play+' · '+date+' · '+time+progress
}

// Consume the host's committed wire record. The caller publishes the owner
// result separately. A display never dispatches a deadline or writes a save.
// Keep the latest clock on screen when an older command is acknowledged.
export function presentAdvanceCalendar(state,input,context,packet) {
  const decoded=receiveAdvanceCalendar(state,input,context,packet)
  if(!decoded.ok)return unavailable(decoded.reason,decoded.receipt,decoded.recovery===true)
  if(context.phase!=='commit') {
    return unavailable('not_committed',{field:'context.phase',previous:null})
  }
  const history=decoded.next.history
  const current=history[history.length-1]?.receipt
  if(!current) {
    return unavailable('not_committed',{field:'state.history',previous:null},true)
  }
  const receipt=JSON.parse(JSON.stringify(current))
  const status=receipt.resume?'settling':receipt.session==='private-host'&&receipt.paused?'live_menu':'committed'
  const view={ok:true,version:1,available:true,status,events:[],reason:null,
    units:{tick:'active ticks',gameMs:'game milliseconds',sequence:'deadline sequence'},
    deltaMs:elapsed(receipt.interval),text:describe(receipt,status),receipt}
  if(decoded.receipt.revision!==receipt.revision) {
    view.acknowledgement=decoded.receipt
  }
  return view
}
