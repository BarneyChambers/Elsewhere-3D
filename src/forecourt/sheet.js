import {button,esc,icon} from '../icons.js'
import {stamp} from '../inventory-art.js'
import {items,weight} from '../items.js'
import {relativePlace} from '../map-bearing.js'
import {phrase} from '../message-format.js'
import {returnOrder,orderWarning} from './return.js'
import {confirmedStock,publicPump} from './stock.js'
import {exchangeQuote} from './exchange.js'
import {amountText,orders} from './orders.js'

const jobName=job=>job.key==='lash'?phrase('pit.bundle','Field repair bundle'):items[job.part].name
const help={
  lash:g=>g.coopWorld?phrase('pit.relay','Scrap and wire for crafting. Roadside field repairs need a solo or dedicated game.'):
    phrase('pit.lash','Open a disabled vehicle’s storage on foot. Field repair restores 12% condition. Check fuel separately.'),
  kit:()=>phrase('pit.kit','Use beside a stopped vehicle to restore up to 45% condition and patch one puncture.'),
  wheel:()=>phrase('pit.wheel','Fit beside a stopped car to replace its worst flat. Leave room for the wheel on the walk back.'),
  jack:()=>phrase('pit.jack','A reusable jack. Recover one spare from an unstripped wreck if you can carry another 5.6 kg.'),
  cell:()=>phrase('pit.cell','Open a stopped electric bike’s luggage and choose Fit battery. Using it in your pack charges your torch.')
}
const kg=bag=>weight(bag).toFixed(2)+' kg'
const count=n=>n===1?phrase('pit.oneCase','One case left'):phrase('pit.cases','{n} cases left',{n})
function preferred(needed,jobs){
  const want=key=>jobs.find(row=>row.key===key&&!row.error)
  return want(needed)||needed==='kit'&&want('lash')||want('kit')||jobs.find(r=>!r.error)||
    jobs.find(r=>r.key===needed)||jobs[0]
}

function trolley(g,pump){
  const f=g.space.nearby(g.p,'containers',12).find(f=>f.id===pump.station+'/toolbox')
  if(!f)return ''
  const saved=g.cache[f.id]
  const note=saved&&!Object.keys(saved).length?phrase('pit.trolleyEmpty','Service trolley empty'):
    phrase('pit.trolley','Service trolley · {where}',{where:relativePlace(g.p,f.p)})
  return '<p class="pitTrolley">'+icon('pin',17)+esc(note)+'</p>'
}

function cabinets(stock,known){
  let cases=''
  for(let i=0;i<3;i++){
    const shape=!known?'closed':i<stock.repairs?'ready':'used'
    cases+='<i class="'+shape+'">'+(shape==='ready'?icon('craft',21):'')+'</i>'
  }
  return '<div class="pitBoxes" aria-hidden="true">'+cases+'</div>'
}

export function portableButton(pump){
  return publicPump(pump)?button('pit:open',phrase('pit.open','Pack parts for the road'),'craft','pitLink'):''
}

function line(q,selected){
  const name=jobName(q),cost=amountText(q.cost)
  const label=q.error||phrase('pit.weight','Carry {kg}',{kg:kg(q.take)})
  return '<button type="button" class="pitChoice" data-do="pit:'+q.key+'" aria-controls="pitDetail" aria-pressed="'+
    (q===selected)+'">'+stamp(q.part,items[q.part].icon)+'<span><strong>'+esc(name)+'</strong><small>'+esc(cost)+'</small></span>'+
    '<b'+(q.error?' class="pitMissing"':'')+'>'+esc(label)+'</b></button>'
}

function bill(g,q,stamp,warning){
  const inputs=Object.entries(q.cost).map(([k,n])=>{
    const have=g.bag[k]||0
    return '<li'+(have<n?' class="pitMissing"':'')+'>'+esc(items[k].name)+'<b>'+esc(
      phrase('pit.tender','Need {n} · Have {have}',{n,have}))+'</b></li>'
  }).join('')
  const amount=phrase('pit.collect','Pack {what} · {kg}',{what:amountText(q.take),kg:kg(q.take)})
  const after=q.after
  const load=after.load===undefined?'':'<p class="pitLoad">'+esc(phrase('pit.after',
    'After · {weight} of {limit} kg · {used} of {slots} slots',{
      weight:after.load.toFixed(1),limit:after.capacity.toFixed(1),used:after.slots,slots:after.limit
    }))+'</p>'
  const heading=phrase('pit.pay','From your pack')
  const state=q.error?'<p class="pitMissing" role="status">'+esc(q.error)+'</p>':stamp!==q.token?
    '<p role="status">'+esc(phrase('pit.changed','Stock or pack changed. Check this offer again.'))+'</p>'+
      button('pit:'+q.key,phrase('pit.check','Check offer'),'rotate'):
    button('counterParts:'+q.token,phrase('pit.confirm','Spend 1 repair · Pack order'),'pack','primary')
  return '<h4>'+esc(amount)+'</h4><p>'+esc(help[q.key](g))+'</p><strong>'+esc(heading)+'</strong><ul>'+inputs+
    '</ul>'+load+(warning?'<p class="pitMissing">'+esc(warning)+'</p>':'')+state
}

function status(g,state,card,access){
  if(state.ok==null)return '<h4>'+esc(phrase('pit.wait','Checking the order with the host…'))+'</h4>'
  const receipt=state.ok?phrase('pit.received','Packed {what}',{what:amountText(orders[state.key].take)}):
    phrase('pit.cancel','Order not confirmed. Check stock and your pack.')
  return '<h4>'+esc(receipt)+'</h4>'+(state.ok?'<p>'+esc(help[state.key](g))+'</p>':'')+card+
    (access?button('pit:again',phrase('pit.another','Review another order'),'rotate'):'')
}

// The two pump faces list the same supply. Keeping the quote on the
// open sheet makes a live stock change visible before a second click.
export function exchangeSheet(app,visit,can,close){
  const {game:g,data}=app,{v,pump,stock}=visit
  const known=confirmedStock(g,pump.station)
  const title=known?count(stock.repairs):phrase('pit.verifyHere','Awaiting pump stock')
  const access=known&&stock.repairs>0
  const note=g.coopWorld?phrase('pit.local','Both pumps share your supply. Each case costs one of your bay repairs.'):
    phrase('pit.terms','Both pumps share one supply. Each case costs a full bay repair.')
  const heading='<div class="pitHead">'+cabinets(stock,known)+'<div><h3>'+esc(title)+'</h3><p>'+esc(note)+'</p></div></div>'
  const more=button('pit:find',phrase('pit.find','Find a stocked parts exchange'),'map')
  const back=v?button('pit:back',phrase('pit.back','Vehicle service'),'car'):''
  const footer='<div class="actions">'+back+close+'</div>'
  const pending=app.online?.replica?.partsWait
  let receipt=data.partsReceipt||pending
  // Reconnecting replaces the replica. Do not leave a sheet locked on
  // an order for which that session can no longer provide a receipt.
  if(receipt?.seq&&receipt.ok==null&&receipt!==pending)receipt={ok:false}
  const trip=returnOrder(g,pump),card=trip?.card||''
  const ready=v&&!trip?.draw?'':'<div class="pitCan">'+can+'<p>'+esc(v?
    phrase('pit.portableCan','A can uses 0.44 tanks of petrol. Repair stock is separate.'):
    phrase('pit.bay','Park between the pumps for vehicle service. A can uses 0.44 tanks of petrol.'))+'</p></div>'
  let body
  if(receipt)body=status(g,receipt,card,access)
  else if(!known)body=esc(phrase('pit.noHost','No confirmed supply here yet. Check for a host update or try another station.'))
  else if(!access)body='<h4>'+esc(phrase('pit.gone','All the repair cases have gone.'))+'</h4>'+
    '<p>'+esc(phrase('pit.goneHint','Petrol has its own reserve. The map can still find repairs at a dry pump.'))+'</p>'
  else{
    const jobs=Object.keys(orders).map(k=>exchangeQuote(g,pump,k)).filter(Boolean)
    const selected=jobs.find(j=>j.key===data.partsChoice?.key)||preferred(trip?.priority,jobs)
    if(!selected)return '<p>'+esc(phrase('pit.stop','Stop in the lane or stand by the pump.'))+'</p>'+footer
    data.partsChoice??={key:selected.key,token:selected.token}
    body='<div class="pitChoices">'+jobs.map(job=>line(job,selected)).join('')+'</div>'+
      '<section class="pitBill" id="pitDetail" tabindex="-1">'+
      bill(g,selected,data.partsChoice.token,orderWarning(g,visit,trip,selected))+'</section>'
  }
  const sheet=receipt||!access?'<section id="pitDetail" class="pitBill" tabindex="-1" role="status">'+body+
    (!access?more:'')+'</section>':'<div class="pitDesk">'+body+'</div>'
  return '<div class="pitSheet brand'+pump.brand+'">'+ready+heading+(receipt?'':card)+sheet+trolley(g,pump)+footer+'</div>'
}
