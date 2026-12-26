import {dist,readableDistance} from './geo.js'
import {button,esc} from './icons.js'
import {keyName} from './key-bindings.js'
import {formatMessage} from './message-format.js'
import {items} from './items.js'
import {favourHistory,favourNote,offerNote} from './crew/favours.js'
import {bearings,carts,firstLight,firstLightEnding,lightRules,lightVoices,lockSeconds,windowSeconds} from './first-light-story.js'

export function firstLightWords(a){
  const {stops,job}=a.firstLight,v=lightVoices[a.outfit]
  const ending=firstLightEnding(a)
  if(ending)return ending.words
  if(!job)return v.next[stops.length-1]
  return formatMessage(a.follow?v[job.route]:v.waiting,{driver:carts[stops.length].name,bearing:bearings[job.bearing]})
}

const report=a=>a.round.ending==='radio'?'Your call saved the shelter frequency. Each radio fix takes 2 seconds less.':
  'Your meal gave the drivers time to rest. They can wait 10 seconds longer before calling.'
const brief='Three supply carts need directions to the night shelter. The people you found there need water, blankets and a hot meal.'
const risk=g=>g.mode==='survival'?'Radio calls can draw infected.':''

function advice(g,j){
  if(j.route==='radio')return 'Stay on foot together within '+lightRules.radius+' m. Turn the camera to '+bearings[j.bearing]+
    ' on the compass. Keep the centre pointer inside the brackets for '+Math.ceil(lockSeconds(g.partner)-j.lock)+' s more. Looking away pauses the call.'
  const quiet=j.remaining>0?'The driver will call in '+Math.ceil(j.remaining)+' s.':'The driver has called. You can still finish.'
  return 'Go to '+j.name+' together. Face clear ground and crouch with '+keyName('crouch')+' to set the supplied lamp. '+quiet
}

export function firstLightOptions(g,reply,duty){
  const a=g.partner,f=a.firstLight,j=f?.job,ending=firstLightEnding(a)
  if(ending)return 'First light complete · '+ending.title+'.'
  const i=f?.stops.length||0
  const name=carts[i].name
  if(j){
    reply.push(duty('lightMove'+i,j.route==='lamp'?'Find another crossing':'Move the post here','map'))
    reply.push(j.route==='lamp'?duty('lightRadio'+i,'Switch to radio here','radio'):
      duty('lightLamp'+i,'Switch to a route lamp','compass'))
    const help=favourNote(g,reply,duty)
    return advice(g,j)+' '+risk(g)+' You can switch without losing progress. '+help
  }
  reply.push(duty('lightLamp'+i,'Place a route lamp · '+windowSeconds(a)+' s before a call','compass',true))
  reply.push(duty('lightRadio'+i,'Guide by radio here · '+lockSeconds(a)+' s','radio'))
  return 'First light · '+name+' · '+carts[i].load+'. '+(!f?brief+' ':'')+
    'Set a supplied lamp at a crossing or hold a compass bearing here. '+risk(g)+' '+offerNote(a)
}

const pin=(g,s,key,label)=>button('crewMap:'+key,label+' · '+s.name+' · '+readableDistance(dist(g.p,s.p)),'pin')
const daily=key=>items[firstLight.endings[key].supply].name
function manifest(stops,job){
  const rows=carts.map((cart,i)=>{
    const done=stops[i],active=job?.cart===i
    const state=done?'home':active?'guiding':'waiting'
    const status=done?'Home':active?job.route==='lamp'?'Lamp run':'On air':'Waiting'
    return '<div class="'+state+'"><b>'+esc(cart.name)+'</b><span>'+esc(cart.load)+'</span><small>'+status+'</small></div>'
  })
  return '<div class="firstLightManifest">'+rows.join('')+'</div>'
}
export function firstLightJournal(g){
  const a=g.partner,f=a.firstLight,j=f?.job,ending=firstLightEnding(a)
  const stops=f?.stops||[]
  const title='First light · '+stops.length+' / '+carts.length
  const rows=stops.map((s,i)=>{
    const cart=carts[i]
    const route=s.route==='lamp'?'Amber lamp':'Radio '+bearings[s.bearing]
    const alert=s.late?' · Driver called for help':''
    return '<li><p><b>'+esc(cart.load+' · Day '+s.day+' · '+route+alert)+'</b></p><p>'+esc(cart[s.route])+'</p>'+
      '<p class="note">'+esc(cart.reply)+'</p>'+pin(g,s,'light'+i,'Revisit')+'</li>'
  })
  let body
  if(ending){
    body='<p><b>'+esc(ending.title)+'</b> · All three carts reached the shelter.</p>'+
      '<p class="dialogue">“'+esc(ending.words)+'”</p>'+
      '<p>'+esc(ending.training+' practice earned · New daily option · '+items[ending.supply].name)+
      '. Choose one supply per day. Your journey can continue.</p>'
  }else{
    const cart=carts[stops.length]
    const step=j?advice(g,j):'Talk to '+a.name+' to choose a lamp crossing or a radio post.'
    const first=j?'':'<p>'+esc(brief)+'</p>'
    body=first+'<p><b>'+esc(cart.name+' · '+cart.load)+'</b> · '+esc(step)+'</p>'+
      (j?pin(g,j,'light',j.route==='lamp'?'Find crossing':'Find post'):'')+
      '<p class="note">'+esc(report(a)+' '+lightVoices[a.outfit].gift)+'</p>'+
      '<p>'+esc(risk(g)+' Talk to '+a.name+' to move a blocked stop or change methods. Each cart can take a different route.')+'</p>'+
      '<p class="note">'+esc('Daily options · Three lamps unlock a '+daily('lamps').toLowerCase()+'. Three radio fixes unlock a '+daily('radioHome').toLowerCase()+
        '. Mix the two to unlock '+daily('mixed').toLowerCase()+'.')+'</p>'
  }
  const favour=favourHistory(a),scout=a.passbook?.scout
  const support=favour?'<p class="note">'+esc(favour)+'</p>'+(scout?pin(g,scout,'scout','Check shortcut'):''):''
  return '<section class="lastRound"><h3>'+esc(title)+'</h3>'+manifest(stops,j)+body+support+(rows.length?'<ol>'+rows.join('')+'</ol>':'')+'</section>'
}
