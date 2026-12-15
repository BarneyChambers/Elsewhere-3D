import {storedCount} from './packing.js'
import {stamp} from './inventory-art.js'
import {items} from './items.js'
import {button,esc} from './icons.js'
import {dist,readableDistance} from './geo.js'
import {countersNearby,localCounter,marketDay,quote,saleList,bidFor} from './trade.js'

export function counterPanel(g){
  const f=localCounter(g)
  if(!f){
    const counters=countersNearby(g)
    return '<p>Look for an enamel scales sign inside a shop. Take your goods to the cabinet by the entrance and open your backpack to trade.</p>'+
      (counters.length?'<div class="list">'+counters.map((c,i)=>`<div class="setting"><span>${esc(c.name)}</span>${button('counterMap:'+i,readableDistance(dist(g.p,c.p)),'map')}</div>`).join('')+'</div>':'<p>No exchange nearby. Try another street or town.</p>')+
      '<div class="actions">'+button('pack','Back to pack','pack')+'</div>'
  }
  const ticket=marketDay(g,f)
  const line=(k,sell)=>{
    const item=items[k],{amount,error}=quote(g,ticket,k,sell)
    const featured=k===ticket.wanted&&sell
    const count=sell?storedCount(k,g.bag,g.equip,g.testKit):ticket.shelf[k]
    const price=amount+(amount===1?' coin':' coins')
    return `<button class="marketLine${featured?' premium':''}" data-do="${sell?'sell':'buy'}:${k}" ${error?'disabled':''}>
      ${stamp(k,item.icon)}
      <span>${esc(item.name)}<small>${esc(error||(featured?'Wanted today':(sell?'Sell':'Buy')+' one · '+count+(sell?' spare':' left')))}</small></span>
      <b>${price}</b>
    </button>`
  }
  const available=saleList(g).sort((a,b)=>Number(b===ticket.wanted)-Number(a===ticket.wanted))
  const target=items[ticket.wanted]
  return `<div class="split counterTop"><div>${stamp('coins')}<b>${g.bag.coins||0} coins</b> · Till ${ticket.float}</div><div>${esc(f.name)}</div></div>
    <p>Wanted today &nbsp; <strong class="orange">${esc(target.name)} · ${bidFor(ticket,ticket.wanted)} coins</strong></p>
    <div class="columns"><section><h3>Buy</h3><div class="list">${Object.keys(ticket.shelf).map(k=>line(k,false)).join('')}</div></section>
      <section><h3>Sell</h3><div class="list">${available.map(k=>line(k,true)).join('')||'<p>No spare goods.</p>'}</div></section></div>
    <p class="note">Select a row to trade one item. Stock changes at midnight. Worn items and the test rack stay with you.</p>
    <div class="actions">${button('pack','Backpack','pack')}${button('close','Leave','arrow','primary')}</div>`
}
