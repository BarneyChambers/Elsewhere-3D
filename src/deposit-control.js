import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {reservationPlace,stillInstalled} from './deposit-location.js'
import {markSurvey} from './map-return.js'
import {gameFormat} from './saves.js'
import {interactionView,objectTarget} from './targeting.js'
import {depositAction,approachNotice} from './deposit-panel.js'
import {writeNote} from './field-log.js'
import {publicLevel} from './itinerary.js'
import {depositBalance,inspectTerminal,soloDeposits} from './world-depth/cash/client/deposit.js'

const pair=Object.freeze({game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID})

function present(g,item){
  if(!item||!g?.space?.depositMachines?.has(item)||!soloDeposits(g)||g.arrivalPending||g.driving||g.pilot||g.passenger||
    g.flight||g.helm||g.support||g.seat||g.air||g.vault||g.descent||g.swimming||g.room)return false
  if(item.site.plan.seed!==g.seed||Math.abs(g.y-item.y)>.48)return false
  const dx=g.p[0]-item.p[0],dz=g.p[1]-item.p[1]
  return dx*item.facing[0]+dz*item.facing[1]>.2&&dx*dx+dz*dz<=1.8**2&&
    g.space.cast(g.p,g.y+(g.crouch?.91:1.23),item.p,item.y+1.24,.025,item.id)>.988
}

export function depositChoice(g,view){
  if(!g.space.depositMachines?.size)return
  for(const item of g.space.depositMachines){
    if(!present(g,item))continue
    const rank=objectTarget(g,view,item,'deposit',1.8)
    if(!rank)continue
    const pending=g.depositAccount?.reservation
    const label=pending?'Deposit terminal · '+(pending.sink===item.id?'Review reservation':'Find reservation'):'Deposit terminal'
    return {item,action:'deposit',label,...rank}
  }
}

// Save the public approach, never a machine centre inside its casing.
// Field notes are personal directions. They confer no account access,
// discovery, completion, equipment or reward by themselves.
const unconfirmed=new WeakMap()
function remember(app,item,context){
  const g=app.game
  const {site,stand,id}=item
  const error=(reason,message)=>({ok:false,reason,message,changed:false,events:[]})
  const check=inspectTerminal(g,site,context)
  if(!check.ok||check.identity.entity!==id||!stillInstalled(g,item)||publicLevel(g)!==site.level)
    return error('access_denied','Check this terminal from its public approach.')
  const title=('Terminal · '+site.branch).trim()
  const text=title.length<=60?title:'Deposit terminal'
  const known=g.fieldNotes?.find(n=>n.kind==='Trail'&&n.text===text&&n.p[0]===stand[0]&&n.p[1]===stand[1])
  if(!known&&!writeNote(g,'Trail',text,undefined,stand))
    return error('journal_full','Make space in Field notes to save this approach.')
  const note=known??g.fieldNotes.at(-1)
  const result={ok:true,reason:null,changed:!known,events:[],
    message:'Approach in Field notes. Choose Map to mark this spot.'}
  if(known&&!unconfirmed.has(note)&&!app.saveWarning)return result
  // A second press shares the in-flight checkpoint. A failed write leaves
  // the same editable note in memory for an explicit retry.
  let checkpoint=unconfirmed.get(note)
  if(!checkpoint){
    let saving
    try{saving=app.save()}catch{/* A synchronous storage failure can also be retried. */}
    const write=app.lastWrite
    checkpoint=Promise.resolve(saving).then(value=>value===true,()=>false).then(saved=>{
      if(saved)unconfirmed.delete(note)
      else unconfirmed.set(note,null)
      if(app.game===g&&app.data===item&&app.panelId==='deposit'&&app.lastWrite===write)
        approachNotice(app,result.message,saved)
      return saved
    })
    unconfirmed.set(note,checkpoint)
  }
  return {...result,checkpoint}
}

// Only the loaded machine may serve a request. A sector replacement, mode
// change or departure invalidates the open panel, even at the same address.
export function operateDeposit(app,selection){
  const {game:g,data:item}=app
  const access=app.panelId==='deposit'&&!app.online&&g?.ready&&app.failedRun!==g&&
    present(g,item)&&stillInstalled(g,item)&&depositChoice(g,interactionView(g))?.item===item
  if(!access)return {ok:false,changed:false,reason:'access_denied',events:[],
    message:'Return to the front of the terminal in solo Exploration.'}
  const context={authority:'host',member:g,pair,access:true}
  const prefix=item.site.serial+'/'
  const stale=()=>({ok:false,reason:'stale_choice',changed:false,events:[],
    message:'This choice is no longer available. Check the current terminal.'})
  if(typeof selection!=='string'||!selection.startsWith(prefix))return stale()
  const key=selection.slice(prefix.length)
  if(key==='remember')return remember(app,item,context)
  if(key.startsWith('locate~')){
    const b=depositBalance(g)
    if(!b.ok||key!=='locate~'+b.revision||!inspectTerminal(g,item.site,context).ok)return stale()
    const place=reservationPlace(g,item.site,b)
    if(!place)return stale()
    const changed=markSurvey(g,place.stand,'Terminal · '+place.branch)
    if(changed)app.save()
    return {ok:true,reason:null,changed,events:[],message:'Waypoint set at '+place.branch+'. Open the map for directions.'}
  }
  const result=depositAction(g,item.site,key,context)
  if(result.changed)app.save()
  return result
}

export function leaveDeposit(g){
  const {pending}=depositBalance(g)
  if(pending)g.message(pending.amount+' coins reserved · Return to terminal '+Number(pending.role.slice(5))+' to confirm or cancel',5)
}
