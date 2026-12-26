import {keyText} from './control-labels.js'
import {dist2} from './geo.js'
import {utilityCutoff} from './household.js'
import {items} from './items.js'
import {trades,deposits} from './trade-goods.js'
import {button,esc} from './icons.js'
import {roomFor} from './packing.js'
import {patchOffer,patchReach,pickMinutes,wildPatches,wildPicks} from './wild-signs.js'
import {gatherGuide,pickLabel} from './wild-sign-guide.js'
import {endGatherWalk,gatherGround,occupied} from './gather-walk.js'
import {fieldPanel} from './gather-guide.js'

const lessonIds=Object.keys(trades)
const state=g=>g.tradeskills??{known:[],day:g.day,squares:[]}
export function validStudy(s){
  return !!s&&Number.isSafeInteger(s.day)&&s.day>0&&Array.isArray(s.known)&&
    s.known.length<=lessonIds.length&&new Set(s.known).size===s.known.length&&s.known.every(k=>lessonIds.includes(k))&&
    Array.isArray(s.squares)&&s.squares.length<=144&&new Set(s.squares).size===s.squares.length&&
    s.squares.every(k=>typeof k==='string'&&/^-?\d{1,10}:-?\d{1,10}$/.test(k))
}
function lesson(g){
  const room=g.space.room(g.p,g.y)
  const near=room?.fittings?.some(f=>f.type==='television'&&dist2(g.p,f.p)<=4**2)
  const slot=Math.floor(g.clock/240)
  const key=lessonIds[slot%lessonIds.length],off=g.clock>=utilityCutoff(g,'power')
  const reason=state(g).known.includes(key)?'Already studied':!near?'Stand within 4 m of a TV in this room':
    off&&!g.bag.cell?'Power off · bring a battery':''
  return {reason,key,off,minutes:Math.ceil((slot+1)*240-g.clock)}
}
// The work yard can quote a pick, but only the regular gathering action
// consumes the day's square or creates goods.
export function depositOffer(g,id){
  if(!deposits.includes(id))return
  const {data,reason,square}=gatherGround(g),amount=data?.[id]||0
  const error=reason||(!amount?'No deposit here':roomFor(g,{[id]:amount}))
  return {amount,square,minutes:pickMinutes,reason:error}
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
  const wild=cmd.startsWith('wild/')
  if(!wild&&!deposits.includes(cmd))return false
  const {data,reason,square}=gatherGround(g)
  if(reason){g.message(reason);return false}
  let goods
  if(wild){
    if(g.serverReplica)return false
    // Resolve identity, season, water and reach again in the simulation.
    // No client-supplied item, quantity or location enters the exchange.
    const f=wildPatches(g,g.p,patchReach).find(f=>f.command===cmd)
    if(!f){g.message('Patch changed or out of reach · check the ground again');return false}
    const problem=patchOffer(g,f)
    if(problem){g.message(problem);return false}
    goods=wildPicks[f.crop].goods
  }else goods={[cmd]:data[cmd]}
  const problem=roomFor(g,goods)
  if(problem){g.message(problem);return false}
  if(!g.advance(pickMinutes,'gather'))return false
  // Other items may have spoiled during work. Leave the site untouched on failure.
  if(!g.exchange(goods)){g.message('Make room for the supplies');return false}
  g.tradeskills={...s,day:g.day,squares:s.day===g.day?[...s.squares,square]:[square]}
  if(g.routePlan?.pick?.square===square)endGatherWalk(g)
  g.train('forage',3);g.message('Gathered '+pickLabel(goods));g.sound('stow')
  return true
}
const action=(key,text,ico='craft')=>button('trade:'+key,text,ico)
export function tradePanel(g,plan){
  const s=state(g),tv=lesson(g),site=gatherGround(g)
  const first=plan?.legs[0],chosen=first&&!first.path.metres&&first.square===site.square&&first.id
  const buttons=()=>'<div class="tools">'+deposits.filter(k=>k!==chosen).map(k=>
    action(k,items[k].name+' × '+site.data[k],'tree')).join('')+'</div>'
  const gather=site.reason?'<p>'+site.reason+'</p>':chosen?'<details><summary>Other picks here</summary>'+buttons()+'</details>':buttons()
  const rows=lessonIds.map(k=>{
    const [name,,desc]=trades[k],known=s.known.includes(k)
    return '<article><div class="split"><b>'+name+'</b>'+(known?'<small>Learned</small>':
      g.bag.book?action('read/'+k,'Read manual','book'):'<small>Manual or TV</small>')+'</div><p>'+desc+'</p></article>'
  }).join('')
  const jars=(g.bag.crock||g.bag.waterjar)?'<article><h3>Water storage</h3><p>Transfer two measures of spring water between a jar and two bottles.</p>'+
    (g.bag.crock?action('fill','Fill jar','drop'):'')+(g.bag.waterjar?action('decant','Decant into bottles','drop'):'')+'</article>':''
  return '<div class="fieldLog"><section><small>Day '+g.day+' · '+esc(g.town)+'</small><h3>Gather supplies</h3>'+
    '<p>Each survivor gets one pick per 128 m square each day. Choose a material or a wild patch. Either takes 10 min. Compare areas with '+keyText('inspect')+'.</p>'+
    (!site.reason&&g.clock%1440+pickMinutes>=1440?'<p>This pick counts towards tomorrow.</p>':'')+
    fieldPanel(g,plan,site)+(plan?.pending?'':gather+(!site.reason?gatherGuide(g):''))+
    '<article><small>Workshop TV · Next lesson in '+tv.minutes+' min</small><h3>'+trades[tv.key][1]+'</h3><p>'+trades[tv.key][0]+
    ' · '+(tv.off?'Backup costs 1 battery':'Mains power')+'</p>'+(tv.reason?'<p>'+tv.reason+'</p>':action('watch','Watch · 10 min','book'))+
    '</article>'+jars+'</section><section><div class="split"><h3>Trade lessons</h3>'+button('tradeRecipes','Recipes','craft','primary')+
    '</div><p>Learn each trade once. Spend a field manual or catch the programme on a household TV.</p>'+rows+'</section></div>'
}
