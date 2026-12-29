import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {gameFormat} from './saves.js'
import {interactionView,objectTarget} from './targeting.js'
import {depositAction} from './deposit-panel.js'
import {depositBalance,soloDeposits} from './world-depth/cash/client/deposit.js'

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
    const label=pending?'Deposit terminal · Review reservation':'Deposit terminal'
    return {item,action:'deposit',label,...rank}
  }
}

// Only the loaded machine may serve a request. A sector replacement, mode
// change or departure invalidates the open panel, even at the same address.
export function operateDeposit(app,key){
  const {game:g,data:item}=app
  const access=app.panelId==='deposit'&&!app.online&&g?.ready&&app.failedRun!==g&&
    present(g,item)&&depositChoice(g,interactionView(g))?.item===item
  if(!access)return {ok:false,changed:false,reason:'access_denied',events:[],
    message:'Return to the front of the terminal in solo Exploration.'}
  const result=depositAction(g,item.site,key,{authority:'host',member:g,pair,access:true})
  if(result.changed)app.save()
  return result
}

export function leaveDeposit(g){
  const {pending}=depositBalance(g)
  if(pending)g.message(pending.amount+' coins still reserved · Return here to confirm or cancel',5)
}
