import {collectParts,exchangeQuote} from './exchange.js'
import {orders} from './orders.js'
import {publicPump} from './stock.js'
import {garageVisit} from '../garage.js'

// Opening or changing a quote is local. Only the final, site-bound order
// ever goes to the host. A stale key cannot silently accept the next offer.
export function exchangeCommand(app,cmd,k,render,menuAction){
  if(app.panelId!=='garage')return
  const {game:g,data,online}=app,{pump}=data
  if(!publicPump(pump))return
  if(cmd==='pit'&&k==='find'){
    app.show('map')
    return app.map.findRepairs()
  }
  const visit=garageVisit(g,pump)
  if(!visit||online?.replica?.partsWait)return
  let focus=true
  if(cmd==='pit'){
    if(k==='open'||k==='back'||k==='again'){
      data.partsOpen=k!=='back'
      delete data.partsReceipt
      delete data.partsChoice
      focus=false
    }else if(Object.hasOwn(orders,k)){
      const q=exchangeQuote(g,pump,k)
      if(!q)return
      data.partsOpen=true
      data.partsChoice={key:k,token:q.token}
    }else return
  }else if(cmd==='counterParts'){
    const choice=data.partsChoice
    if(!choice?.token||choice.token!==k||data.partsReceipt||visit.v&&!data.partsOpen)return
    const key=choice.key,q=exchangeQuote(g,pump,key)
    if(q?.token!==k){render(app);return}
    const receipt=data.partsReceipt={key}
    if(online?.dedicated){
      if(online.replica&&online.command(menuAction(cmd,k,data))){
        const after={}
        for(const id of Object.keys(q.delta))after[id]=q.after.bag[id]||0
        online.replica.partsWait=Object.assign(receipt,{seq:online.seq,after,id:pump.station,repairs:q.stock.repairs})
      }else receipt.ok=false
    }else{
      receipt.ok=collectParts(g,pump.id,k)
      if(receipt.ok)app.save()
    }
  }else return
  render(app)
  const target=focus?'#pitDetail':data.partsOpen?'.pitChoice[aria-pressed="true"]':'.pitLink'
  const node=globalThis.document?.querySelector?.(target)||globalThis.document?.querySelector?.('#pitDetail')
  node?.focus()
  node?.scrollIntoView?.({block:'nearest'})
}
