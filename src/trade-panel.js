import {counterOrder} from './stock/checkout.js'
import {purchaseKey,roomMarket} from './stock/counter-binding.js'
import {soloCounter} from './world-depth/cash/client/bind.js'
import {dyeName} from './wardrobe/fabric-picker.js'
import {stamp,packStamp} from './inventory-art.js'
import {items} from './items.js'
import {button,esc} from './icons.js'
import {dist,readableDistance} from './geo.js'
import {countersNearby,localCounter,marketDay,quote,saleList,saleLots,bidFor} from './trade.js'

function listOrder(order){
  if(!order)return ''
  const coins=order.total+(order.total===1?' coin':' coins')
  return `<section class="marketOrder">
    <div><strong>From your shopping list</strong> · ${coins}${order.reserve?' · '+order.reserve+' set aside':''}
    <div>${order.lines.map(({id,n})=>`<span>${stamp(id)} ${esc(items[id].name)} × ${n}</span>`).join('')}</div></div>
    <button class="invButton gold" data-do="buyList:${order.key}" ${order.error?'disabled':''}>${esc(order.error||'Buy for '+coins)}</button>
  </section>`
}

export function counterPanel(g){
  const f=localCounter(g)
  if(!f){
    const counters=countersNearby(g)
    return '<p>Look for an enamel scales sign inside a shop. Take your goods to the cabinet by the entrance and open your backpack to trade.</p>'+
      (counters.length?'<div class="list">'+counters.map((c,i)=>`<div class="setting"><span>${esc(c.name)}</span>${button('counterMap:'+i,readableDistance(dist(g.p,c.p)),'map')}</div>`).join('')+'</div>':'<p>No exchange nearby. Try another street or town.</p>')+
      '<div class="actions">'+button('pack','Back to pack','pack')+'</div>'
  }
  const ticket=marketDay(g,f)
  const line=(k,lot)=>{
    const sell=!!lot
    const item=items[k],{amount,error}=quote(g,ticket,k,sell,lot?.key)
    const featured=k===ticket.wanted&&sell
    const count=sell?lot.count:ticket.shelf[k]
    const hue=lot?.dye?'<small>'+esc(dyeName(lot.dye))+'</small>':''
    const price=amount+(amount===1?' coin':' coins')
    const token=!sell&&(soloCounter(g)||roomMarket(g))?purchaseKey(g,f,ticket,k):lot?.key
    return `<button class="marketLine${featured?' premium':''}" data-do="${sell?'sell':'buy'}:${k}${token?':'+token:''}" ${error?'disabled':''}>
      ${sell?packStamp(g,k,item.icon,undefined,lot.dye):stamp(k,item.icon)}
      <span>${esc(item.name)}${hue}<small>${esc(error||(featured?'Wanted today':(sell?'Sell':'Buy')+' one · '+count+(sell?' spare':' left')))}</small></span>
      <b>${price}</b>
    </button>`
  }
  const available=saleList(g).sort((a,b)=>Number(b===ticket.wanted)-Number(a===ticket.wanted))
  const target=items[ticket.wanted]
  return `<div class="split counterTop"><div>${stamp('coins')}<b>${g.bag.coins||0} coins</b> · Till ${ticket.float}</div><div>${esc(f.name)}</div></div>
    <p>Wanted today &nbsp; <strong class="orange">${esc(target.name)} · ${bidFor(ticket,ticket.wanted)} coins</strong></p>
    ${listOrder(counterOrder(g,f,ticket))}
    <div class="columns"><section><h3>Buy</h3><div class="list">${Object.keys(ticket.shelf).map(k=>line(k)).join('')}</div></section>
      <section><h3>Sell</h3><div class="list">${available.flatMap(k=>saleLots(g,k).map(lot=>line(k,lot))).join('')||'<p>No spare goods.</p>'}</div></section></div>
    <p class="note">Select a row to trade one item. Stock changes at midnight. Worn items and the test rack stay with you.</p>
    <div class="actions">${button('pack','Backpack','pack')}${button('close','Leave','arrow','primary')}</div>`
}
