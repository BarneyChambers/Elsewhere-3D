import {separation} from './reunion.js'
import {roundDistance,roundNote} from './last-round.js'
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
const shift=missionRules.lastRound
const duty=(id,label,icon,primary=false)=>button('contactAction:'+id,label,icon,primary?'primary':'')

function wordsFor(a){
  const v=shift.voices[a.outfit],r=a.round,m=a.memory
  if(!a.joined)return formatMessage(v.meet||lines.meet,{home:a.home.name})
  if(!a.health)return v.down||lines.down
  if(a.health<35)return v.hurt||lines.hurt
  if(m?.event==='rescued')return v.recovered
  if(m?.event==='travel')return formatMessage(v.travel,{town:m.town})
  if(!a.settled)return formatMessage(a.follow?v.guiding||lines.guiding:v.waiting||lines.waiting,{home:a.home.name})
  if(a.health<58)return v.hurt
  if(!r)return v.settled
  if(r.ending)return v[r.ending]
  if(r.call)return 'Keep close to the radio. If we move away we’ll need to come back to finish the call.'
  return r.read.length===2?v.choice:v.search
}

function shiftOptions(g,reply){
  const a=g.partner,r=a.round
  if(!r){
    reply.push(duty('round','Walk the last round together','compass',true))
    return 'Check two local stops in either order. You can keep travelling while the search is open.'
  }
  if(r.ending){
    const item=items[shift.reserve[r.ending]].name.toLowerCase()
    if(a.shared!==g.day)reply.push(duty('reserve','Ask for '+item,'plus'))
    return 'Choose one daily supply from your companion or the shelter.'
  }
  if(r.call){
    reply.push(duty('silence','End the call and keep both notes','radio'))
    return 'Stay on foot together within '+shift.radius+' m. '+Math.ceil(shift.seconds-r.call.elapsed)+' seconds left. Ending now resets the timer.'
  }
  if(r.read.length<2){
    reply.push(duty('redirect','Replace the next stop nearby','map'))
    return 'Look in Crew for the next stop. You can replace a blocked stop without losing a note.'
  }
  reply.push(duty('transmit','Call the shelter  ·  '+shift.seconds+' s','radio'))
  const ready=Object.entries(shift.cargo).every(([k,n])=>g.bag[k]>=n)
  const give=duty('deliver',ready?'Deliver spring water and beans':'Need spring water and beans','pack')
  reply.push(ready?give:give.replace('<button ','<button disabled '))
  return 'Radio noise can draw infected. A call unlocks batteries. A quiet handover uses one water and one tin of beans from your bag and unlocks bandages.'
}

function journal(g){
  const a=g.partner,r=a.round,m=a.memory
  if(!a.joined)return ''
  const history=['Met at '+a.post.name,m?.town&&'Travelled to '+m.town,m?.rescues&&'Rescues '+m.rescues]
  const head='<p class="note">'+esc(history.filter(Boolean).join(' · '))+'</p>'
  if(!r)return head+(a.settled?'<p>'+esc(profile(a).line)+'</p><p>Ask '+esc(a.name)+' about the last round.</p>':'')
  const report=r.ending?'Day '+r.day+' · '+(r.ending==='radio'?'Shelter reached on 88.4 FM':'Relief delivery complete')+
      '. Daily alternative · '+items[shift.reserve[r.ending]].name:
    r.call?'Return to the radio with '+a.name+'. '+Math.ceil(shift.seconds-r.call.elapsed)+' seconds left.':
    r.read.length===2?'Talk to '+a.name+' to choose between a call and a relief delivery.':
    'Approach either unread stop on foot together. Talk to '+a.name+' if the next stop is blocked.'
  const order=r.read.concat([0,1].filter(i=>!r.read.includes(i)))
  const rows=order.map(i=>{
    const note=roundNote(a,i),s=r.sites[i]
    const label=(note?'Revisit ':'Find ')+s.name+' · '+roundDistance(g,i)
    return '<li><p>'+esc(note||'Unchecked · '+s.name)+'</p>'+button('crewMap:'+(i?'second':'first'),label,'pin')+'</li>'
  })
  const pin=r.call?button('crewMap:call','Return to radio','radio'):''
  const after=r.ending?'<p class="dialogue">“'+esc(shift.voices[a.outfit][r.ending])+'”</p>':''
  return head+'<section class="lastRound"><h3>Last round · '+r.read.length+' / 2</h3><p>'+esc(report)+'</p>'+
    after+pin+'<ol>'+rows.join('')+'</ol></section>'
}

export function conversation(g){
  const a=g.partner,trade=profile(a),reply=[],words=wordsFor(a)
  let note=''
  if(!a.joined){
    reply.push(action('join',!!g.bag[replies.join.cost],true))
  }else{
    if(a.health<100)reply.push(action('aid',!!g.bag[replies.aid.cost],true))
    if(a.health&&a.settled)note=shiftOptions(g,reply)
    if(a.health)reply.push(action(a.follow?'wait':'follow',true,!a.follow))
    reply.push(action('packs',true,false,{weight:weight(g.cache[a.id]).toFixed(1),capacity:missionRules.lostPack.capacity}))
    if(a.health&&a.settled)reply.push(action('share',a.shared!==g.day,a.shared!==g.day&&!!a.round?.ending,{item:items[trade.supply].name.toLowerCase()}))
  }
  reply.push(button('resume',a.joined?'Back':'Maybe later','back'))
  return `<p class="dialogue">“${esc(words)}”</p>${a.joined?health(a):''}${note?'<p class="note">'+esc(note)+'</p>':''}<div class="responses">${reply.join('')}</div>`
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
    <div class="actions">${button('crewMap:friend','Locate '+a.name,'pin')}${split&&split.kind!=='distance'?button('crewMap:meet','Find a meeting point','compass'):''}${a.joined&&!a.settled&&goal&&a.health?button('crewMap:home','Find the pack','map'):''}</div>${journal(g)}</div>`
}

