import {dist,readableDistance} from '../geo.js'
import {keyName} from '../control-labels.js'
import {button,esc} from '../icons.js'
import {items} from '../items.js'
import {inHands,needsHands} from '../action-bar.js'
import {together} from '../company.js'
import {departureProblem} from '../reunion.js'
import {carName,registration} from '../motor-record.js'
import {journeyCheck,earlierStop} from './check.js'
import {wayBack,ticketTime,stationParking} from './stubs.js'

const day=t=>Math.floor(t/1440)+1
const stamp=(g,t)=>ticketTime(t)+(day(t)!==g.day?' · Day '+day(t):'')
const number=x=>x>0&&x<.1?'<0.1':Number(x.toFixed(1)).toString()
function supply(g,k){
  const it=items[k],parts=[]
  for(const key of ['water','food','infection','illness','bleed']){
    const gain=['water','food'].includes(key)
    const n=Math.min(gain?100-g[key]:g[key],it[key]||0)
    if(n>0)parts.push((gain?'+':'−')+number(n)+' '+key)
  }
  const draw=needsHands(k)&&inHands(g)!==k
  return button((draw?'hold:':'use:')+k,(draw?'Take in hands · ':'Use ')+it.name+' × 1'+(parts.length?' · '+parts.join(' · '):''),it.icon)
}
function reserve(g,s,key,label){
  const warn=key==='health'?s.health<g.health:key!=='energy'&&s[key]<18
  return '<div'+(warn?' class="ticketWarn"':'')+'><dt>'+label+'</dt><dd>'+
    esc(number(g[key]))+' → <b>'+esc(number(s[key]))+'</b></dd></div>'
}

function prepare(g,trips,to,check){
  if(!check)return ''
  const {state:s,loss,options,cost}=check
  const short=['water','food'].filter(k=>cost[k]>g[k]).map(k=>number(cost[k]-g[k])+' '+k)
  const earlier=earlierStop(g,trips,to,s)
  const next=earlier?button('trip:'+trips.indexOf(earlier),'Check earlier stop · '+earlier.name,'arrow'):''
  const help=options.map(k=>supply(g,k)).join('')
  const fail=!s.health
  const message=fail?'Fatal before arrival · '+stamp(g,s.clock)+' · '+s.deathCause:
    short.length?'Short by '+short.join(' and '):
    s.health<g.health?'Health will fall on this journey. Check your condition before leaving.':''
  const risk=loss.map(({id,amount})=>items[id].name+' × '+amount)
  return '<section class="ticketCheck" aria-label="Journey check">'+
    '<div class="tiny">'+(fail?'Now → Last reading':short.length?'Now → Without supplies':'Now → Arrival')+' · Sheltered</div>'+
    '<dl>'+reserve(g,s,'health','Health')+reserve(g,s,'water','Water')+
    reserve(g,s,'food','Food')+reserve(g,s,'energy','Energy')+'</dl>'+
    (message?'<p role="alert" class="ticketWarn">'+esc(message)+'</p>':'')+
    (risk.length?'<p>Will spoil · '+esc(risk.join(' · '))+'</p>':'')+
    (help||next?'<div class="ticketKit">'+help+next+'</div>':'')+'</section>'
}

export function passengerPanel(g,trips,to,start,duration,issue,check=journeyCheck(g,to)){
  const v=stationParking(g),back=wayBack(g,to)
  const leaving=v?'Stays here · '+carName(v)+' · '+registration(v)+' · '+readableDistance(dist(g.p,v.p)):
    'Your backpack travels with you. Parked vehicles stay here.'
  const previous=back?'Return to '+back.from+' · Day '+day(back.at)+' ticket':''
  const a=g.partner
  const passenger=!a?.joined||departureProblem(g)?'':a.name+(a.health<=0?' needs help and will stay here.':
    together(g,15)?' will travel with you.':' will stay behind.')
  return '<div class="journey passengerPass"><div class="eyebrow">'+esc(previous||to.via)+'</div>'+
    '<div class="station"><b>'+g.date+'</b>'+esc(start)+'</div>'+
    '<div class="segment">'+[duration,readableDistance(to.metres),to.kind==='Ferry'?'Foot passengers':to.stops+' stop'+(to.stops===1?'':'s')].join('  ·  ')+'</div>'+
    '<div class="station"><b>'+stamp(g,g.clock+to.minutes)+'</b>'+esc(to.name)+'</div>'+
    prepare(g,trips,to,check)+'</div>'+
    (issue?'<p class="ticketWarn" role="status">'+esc(issue)+'</p>':'')+
    '<p class="note">'+(passenger?esc(passenger)+'<br>':'')+esc(leaving)+'<br>'+esc(keyName('map'))+' → Return trips · Last six tickets</p>'
}

export function departureLabels(g,trips,planned){
  const back=trips.map(t=>wayBack(g,t))
  const order=trips.map((_,i)=>i)
  const priority=i=>i===planned?-2:back[i]?-1:0
  order.sort((a,b)=>priority(a)-priority(b))
  return order.map(i=>({i,prefix:i===planned?'Planned route · ':back[i]?'Return · ':''}))
}
