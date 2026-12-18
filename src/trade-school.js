import {keyText} from './control-labels.js'
import {tileAt,dist2} from './geo.js'
import {utilityCutoff} from './household.js'
import {items} from './items.js'
import {trades,deposits} from './trade-goods.js'
import {button,esc} from './icons.js'
import {roomFor} from './packing.js'

const lessonIds=Object.keys(trades)
const state=g=>g.tradeskills??{known:[],day:g.day,squares:[]}
export function validStudy(s){
  return !!s&&Number.isSafeInteger(s.day)&&s.day>0&&Array.isArray(s.known)&&
    s.known.length<=lessonIds.length&&new Set(s.known).size===s.known.length&&s.known.every(k=>lessonIds.includes(k))&&
    Array.isArray(s.squares)&&s.squares.length<=144&&new Set(s.squares).size===s.squares.length&&
    s.squares.every(k=>typeof k==='string'&&/^-?\d{1,10}:-?\d{1,10}$/.test(k))
}
const occupied=g=>g.driving||g.flight||g.pilot||g.helm||g.swimming||g.air||g.board||g.trainTrip||g.vault||g.evading||g.descent
function lesson(g){
  const room=g.space.room(g.p,g.y)
  const near=room?.fittings?.some(f=>f.type==='television'&&dist2(g.p,f.p)<=4**2)
  const slot=Math.floor(g.clock/240)
  const key=lessonIds[slot%lessonIds.length],off=g.clock>=utilityCutoff(g,'power')
  const reason=state(g).known.includes(key)?'Already studied':!near?'Stand within 4 m of a TV in this room':
    off&&!g.bag.cell?'Power off · bring a battery':''
  return {reason,key,off,minutes:Math.ceil((slot+1)*240-g.clock)}
}
function ground(g){
  const data=g.space.get(g.p)?.fieldwork?.materials
  const s=state(g),square=tileAt(g.p)
  const reason=!data||g.space.room(g.p,g.y)||occupied(g)||g.space.water(g.p,g.y)||g.seat||
    Math.abs(g.space.height(g.p)-g.y)>1.5?'Stand on open, dry ground':
    s.day===g.day&&s.squares.length>=144?'Rest until tomorrow':
    s.day===g.day&&s.squares.includes(square)?'Gathered today · try the next square':''
  return {data,reason,square}
}
function learn(g,key){
  const s=state(g)
  s.known.push(key);g.tradeskills=s
  g.train('craft',6)
  g.message('Learned '+trades[key][0]+' · See Craft → Trades')
  g.log('Workshop lesson · '+trades[key][0])
}
function bottle(g,fill){
  const delta=fill?{water:-2,crock:-1,empty:2,waterjar:1}:{empty:-2,waterjar:-1,crock:1,water:2}
  if(!g.exchange(delta)){g.message(roomFor(g,delta));return false}
  g.message(fill?'Stored two measures of water':'Refilled two bottles')
  g.sound('pour')
  return true
}
export function tradeAction(g,cmd){
  if(g.dead||g.health<=0||g.benchmark||g.trainTrip||g.mode==='horde')return false
  if(cmd==='fill'||cmd==='decant')return bottle(g,cmd==='fill')
  const s=state(g)
  if(cmd.startsWith('read/')){
    const key=cmd.slice(5)
    if(!lessonIds.includes(key)||s.known.includes(key)||!g.give('book',-1))return false
    learn(g,key);g.sound('page');return true
  }
  if(occupied(g)||g.enemies.some(z=>z.hp>0&&dist2(z.p,g.p)<12**2)){
    g.message('Stop somewhere safe first');return false
  }
  if(cmd==='watch'){
    const {key,reason,off}=lesson(g)
    if(reason){g.message(reason);return false}
    if(off&&!g.give('cell',-1))return false
    if(!g.advance(10,'study'))return false
    learn(g,key);g.sound('radio');return true
  }
  if(!deposits.includes(cmd))return false
  const {data,reason,square}=ground(g)
  if(reason){g.message(reason);return false}
  const n=data[cmd],problem=roomFor(g,{[cmd]:n})
  if(problem){g.message(problem);return false}
  if(!g.advance(10,'gather'))return false
  // Other items may have spoiled during work. Leave the site untouched on failure.
  if(!g.give(cmd,n)){g.message('Make room for the materials');return false}
  g.tradeskills={...s,day:g.day,squares:s.day===g.day?[...s.squares,square]:[square]}
  g.train('forage',3);g.message('Gathered '+items[cmd].name+' × '+n);g.sound('stow')
  return true
}
const action=(key,text,ico='craft')=>button('trade:'+key,text,ico)
export function tradePanel(g){
  const s=state(g),tv=lesson(g),site=ground(g)
  const gather=site.reason?'<p>'+site.reason+'</p>':'<div class="tools">'+deposits.map(k=>
    action(k,items[k].name+' × '+site.data[k],'tree')).join('')+'</div>'
  const rows=lessonIds.map(k=>{
    const [name,,desc]=trades[k],known=s.known.includes(k)
    return '<article><div class="split"><b>'+name+'</b>'+(known?'<small>Learned</small>':
      g.bag.book?action('read/'+k,'Read manual','book'):'<small>Manual or TV</small>')+'</div><p>'+desc+'</p></article>'
  }).join('')
  const jars=(g.bag.crock||g.bag.waterjar)?'<article><h3>Water storage</h3><p>Transfer two measures of spring water between a jar and two bottles.</p>'+
    (g.bag.crock?action('fill','Fill jar','drop'):'')+(g.bag.waterjar?action('decant','Decant into bottles','drop'):'')+'</article>':''
  return '<div class="fieldLog"><section><small>Day '+g.day+' · '+esc(g.town)+'</small><h3>Gather supplies</h3>'+
    '<p>Choose one material per 128 m square each day. Gather for 10 min. Compare areas with '+keyText('inspect')+'.</p>'+gather+
    '<article><small>Workshop TV · Next lesson in '+tv.minutes+' min</small><h3>'+trades[tv.key][1]+'</h3><p>'+trades[tv.key][0]+
    ' · '+(tv.off?'Backup costs 1 battery':'Mains power')+'</p>'+(tv.reason?'<p>'+tv.reason+'</p>':action('watch','Watch · 10 min','book'))+
    '</article>'+jars+'</section><section><div class="split"><h3>Trade lessons</h3>'+button('tradeRecipes','Recipes','craft','primary')+
    '</div><p>Learn each trade once. Spend a field manual or catch the programme on a household TV.</p>'+rows+'</section></div>'
}
