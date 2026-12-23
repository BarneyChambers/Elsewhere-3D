import {parcelContents} from './stock/parcels.js'
import {phrase} from './message-format.js'
import {keyText} from './control-labels.js'
import {species} from './habitats.js'
import {icon,button,esc} from './icons.js'
import {stamp} from './inventory-art.js'
import {items} from './items.js'
import {dist,readableDistance} from './geo.js'
import {validPrint,printLimit,journalPoint,clockText,nextRing} from './finds.js'

function pin(g,key){
  const p=journalPoint(g,key)
  return p?button('journalMap:'+key,'Map · '+readableDistance(dist(g.p,p)),'map'):''
}
function byline(note){
  const text=phrase('journal.byline','Day {day} / {time} \u00a0 · \u00a0 {place}',{day:note.day,time:note.time,place:note.where})
  return '<small>'+esc(text)+'</small>'
}
function sheet(g,n,i){
  const goods=parcelContents(n),q=goods?n.target:null
  const header=q?(n.shared?'Opened by the group at':n.found?'Collected':'A parcel at'):'No address'
  const summary=q?Object.entries(goods).filter(([k])=>Object.hasOwn(items,k))
    .map(([k,v])=>esc(items[k].name)+(v>1?' × '+esc(v):'')).join(' · '):'The rest of the address has faded.'
  const hint=n.personal&&q?'Your parcel · separate from shared supplies':q?.via==='mail'?'Held with the mail':q?.via==='home'?'Left with the residents':''
  return `<article class="foundSheet">
    <div class="foundHeading">${stamp(n.item,'book')}<div>${byline(n)}<h3>${esc(n.title)}</h3></div></div>
    <p>${esc(n.text)}</p>
    <footer><div><b>${n.found?'✓ ':''}${header} ${esc(q?.name)}</b><small>${summary}</small>${hint?'<small>'+hint+'</small>':''}</div>${q?pin(g,'n'+i):''}</footer>
  </article>`
}
export function findsPanel(g,data){
  const focus=data?.paper
  const indices=g.finds.map((n,i)=>i).reverse()
  // Leave older leads visible when the player reads one particular paper.
  if(focus)indices.sort((a,b)=>Number(g.finds[b].item===focus)-Number(g.finds[a].item===focus))
  const home=g.homePin?`<div class="split homeMark"><div><b>Home</b> · ${esc(g.homePin.where)}</div>${pin(g,'home')}</div>`:''
  const copy=indices.length?'Addresses are copied when you pick up a paper. Search the marked shelf for the parcel.':'Take a letter, photograph or printed slip to copy it here. Try a mailbox, a cinema box office or a railway ticket hall.'
  return home+'<p class="note">'+copy+'</p><div class="logbook">'+indices.map(i=>sheet(g,g.finds[i],i)).join('')+'</div>'
}
export function album(g,selected,online=false){
  const top=g.bag.camera?button('photo','Frame photo','camera','primary'):'<small>Look for a camera in a traveller’s home.</small>'
  return `<div class="split homeMark"><b>${esc(phrase('journal.prints','{count} of {limit} prints',{count:g.prints.length,limit:printLimit}))}</b> ${top}</div>`+
    (online?'<p>Prints last for this visit only. Choose Save photo in Photo mode to keep a file on this device.</p>':'')+
    (!g.prints.length?'<p>A camera lets you keep the places you visit. Use it from your backpack or open Photo mode with '+keyText('photo')+'.</p>':
      '<div class="albumGrid">'+g.prints.map((e,i)=>!validPrint(e?.jpeg)?'':`<article class="fieldPrint">
        <img src="${e.jpeg}" alt="${esc(e.where)}" loading="lazy" />
        <div>${byline(e)}<b>${Object.hasOwn(species,e.subject)?species[e.subject].label+' · ':''}${esc(e.weather)}</b></div>
        <footer>${String(i)===selected?button('discardPrint:'+i,'Remove print','x','primary')+button('select:none','Cancel'):pin(g,'p'+i)+button('select:'+i,'Remove')}</footer>
      </article>`).reverse().join('')+'</div>')
}
export function alarmPanel(g){
  const ring=nextRing(g)
  const preset=Number.isFinite(ring)?ring:Math.floor(g.clock/60)*60+120
  const value=clockText(preset)
  return `<div class="foundHeading">${stamp('watch')}<div><small>It is ${g.date}</small>
    <h3>${Number.isFinite(ring)?'Alarm at '+value:'Alarm off'}</h3></div></div>
    <p>Wake early if this time falls during a rest. Keep the watch with you. Danger and urgent needs still take priority.</p>
    <div class="wake"><label for="alarmTime">Wake at</label>
      <input type="time" id="alarmTime" value="${value}" step="60" required>
      ${icon('clock')}<span>Every day</span></div>
    <div class="actions">${button('setAlarm:off','Switch off')}${button('setAlarm:apply','Set alarm','clock','primary')}</div>`
}
