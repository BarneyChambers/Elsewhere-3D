import {separation} from './reunion.js'
import {keyName} from './key-bindings.js'
import {companionGoal,profile,status} from './company.js'
import {items,weight} from './items.js'
import {esc,button} from './icons.js'

const health=a=>`<div class="aid"><span>Health</span><div class="track"><i style="width:${a.health}%"></i></div><small>${Math.round(a.health)}%</small></div>`
const action=(id,label,symbol,enabled=true,primary=false)=>{
  const html=button('contactAction:'+id,label,symbol,primary?'primary':'')
  return enabled?html:html.replace('<button ','<button disabled ')
}
export function conversation(g){
  const a=g.partner,trade=profile(a),home=esc(a.home.name),reply=[]
  let words
  if(!a.joined){
    words='“I left a pack at '+home+'. I’d go back for it if I had someone to watch the street. Can you spare some water?”'
    reply.push(action('join',g.bag.water?'Give water and go together':'Requires spring water','drop',!!g.bag.water,true))
  }else{
    if(!a.health)words='“Please, I need a bandage. I can’t stand up.”'
    else if(!a.settled)words='“'+(a.follow?'Keep going. We’re looking for ':'I’ll be here if you want to look for the pack at ')+home+'.”'
    else if(a.health<58)words='“I could use some help with this cut.”'
    else words='“'+trade.line+'”'
    if(a.health<100)reply.push(action('aid',g.bag.bandage?'Give a bandage':'Requires a bandage','health',!!g.bag.bandage,true))
    if(a.health)reply.push(action(a.follow?'wait':'follow',a.follow?'Stay here':'Follow me',a.follow?'pin':'compass',true,!a.follow))
    reply.push(action('packs','Share supplies  ·  '+weight(g.cache[a.id]).toFixed(1)+' / 12 kg','pack'))
    if(a.health&&a.settled)reply.push(action('share',a.shared===g.day?'More supplies tomorrow':'Ask for '+items[trade.supply].name.toLowerCase(),'plus',a.shared!==g.day,a.shared!==g.day))
  }
  reply.push(button('resume',a.joined?'Back':'Maybe later','back'))
  return `<p class="dialogue">${words}</p>${a.joined?health(a):''}<div class="responses">${reply.join('')}</div>`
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

