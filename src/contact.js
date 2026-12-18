import {separation} from './reunion.js'
import {formatMessage} from './message-format.js'
import {lines,missionRules,replies} from './mission-rules.js'
import {keyName} from './key-bindings.js'
import {companionGoal,profile,status} from './company.js'
import {items,weight} from './items.js'
import {esc,button} from './icons.js'

const health=a=>`<div class="aid"><span>Health</span><div class="track"><i style="width:${a.health}%"></i></div><small>${Math.round(a.health)}%</small></div>`
const action=(id,enabled=true,primary=false,values)=>{
  const row=replies[id]
  const label=enabled?formatMessage(row.label,values):row.blocked
  const html=button('contactAction:'+id,label,row.icon,primary?'primary':'')
  return enabled?html:html.replace('<button ','<button disabled ')
}
export function conversation(g){
  const a=g.partner,trade=profile(a),home=a.home.name,reply=[]
  let words
  if(!a.joined){
    words=formatMessage(lines.meet,{home})
    reply.push(action('join',!!g.bag[replies.join.cost],true))
  }else{
    if(!a.health)words=lines.down
    else if(!a.settled)words=formatMessage(a.follow?lines.guiding:lines.waiting,{home})
    else if(a.health<58)words=lines.hurt
    else words=trade.line
    if(a.health<100)reply.push(action('aid',!!g.bag[replies.aid.cost],true))
    if(a.health)reply.push(action(a.follow?'wait':'follow',true,!a.follow))
    reply.push(action('packs',true,false,{weight:weight(g.cache[a.id]).toFixed(1),capacity:missionRules.lostPack.capacity}))
    if(a.health&&a.settled)reply.push(action('share',a.shared!==g.day,a.shared!==g.day,{item:items[trade.supply].name.toLowerCase()}))
  }
  reply.push(button('resume',a.joined?'Back':'Maybe later','back'))
  return `<p class="dialogue">“${esc(words)}”</p>${a.joined?health(a):''}<div class="responses">${reply.join('')}</div>`
}

export function crewTab(g){
  const a=g.partner,goal=companionGoal(g)
  const split=separation(g,true)||separation(g)
  const label=a.joined&&a.settled?'Recovered the pack at '+a.home.name+'. Ask for supplies each day.':
    !a.joined?'Bring a bottle of spring water.':'Walk together to '+a.home.name+' to find the missing pack.'
  return `<div class="crew"><div class="split"><h3>${esc(a.name)} · ${esc(profile(a).trade)}</h3><small>${esc(status(g))}</small></div>
    ${a.joined?health(a):''}
    <p>${esc(label)}</p>
    ${split?'<p class="note" role="status">'+esc(split.hint)+'</p>':''}
    <p class="note">${a.joined?'Talk nearby to exchange supplies, give a bandage or ask them to stay. Keep them close to travel together.':'Look for the green marker on the local map. Talk with '+keyName('use')+'.'}</p>
    <div class="actions">${button('crewMap:friend','Locate '+a.name,'pin')}${split&&split.kind!=='distance'?button('crewMap:meet','Find a meeting point','compass'):''}${a.joined&&!a.settled&&goal&&a.health?button('crewMap:home','Find the pack','map'):''}</div></div>`
}

