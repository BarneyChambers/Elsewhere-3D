import {parcelContents} from './stock/parcels.js'
import {storyCount,originalText} from './papers.js'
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
function reference(id,count,print=false){
  if(!Object.hasOwn(items,id))return ''
  const name=esc(items[id].name)
  return `<button type="button" class="${print?'letterPrint':'letterGood'}" data-do="findGoods:${id}" aria-label="Find ${name}" title="Find ${name}">
    ${stamp(id,'book')}${print?'':`<span>${name}${count>1?' × '+count:''}</span>`}</button>`
}
function sheet(g,n,i){
  const goods=parcelContents(n),q=goods?n.target:null
  const header=q?(n.shared?'Opened by the group at':n.found?'Collected':'A parcel at'):'No address'
  const summary=q?Object.entries(goods).map(([k,v])=>reference(k,v)).join(''):''
  const hint=!q?'The rest of the address has faded.':n.personal?'Your parcel · separate from shared supplies':
    q.via==='mail'?'Held with the mail':q.via==='home'?'Left with the residents':''
  return `<article class="foundSheet">
    <div class="foundHeading">${reference(n.item,1,true)}<div>${byline(n)}<h3>${esc(n.title)}</h3></div></div>
    <p>${esc(n.text)}</p>
    <footer><div><b>${n.found?'✓ ':''}${header}${q?' '+esc(q.name):''}</b>${hint?'<small>'+hint+'</small>':''}</div>${q?pin(g,'n'+i):''}</footer>
    ${summary?'<div class="letterGoods">'+summary+'</div>':''}
  </article>`
}

const filters={all:'All',open:'Open',found:'Collected',faded:'No address'}
const fold=value=>value.toLowerCase().normalize('NFD').replace(/[\p{M}'’]/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const pageSize=6
export function storyProgress(g){
  const read=new Set(g.finds.filter(originalText).map(n=>n.title))
  return read.size+' of '+storyCount+' stories'
}
export function matchingLetters(g,view={},focus){
  const scope=view.filter||'all',terms=fold(view.query||'').split(' ').filter(Boolean)
  const counts={all:g.finds.length,open:0,found:0,faded:0}
  const matches=[]
  for(const [i,n] of g.finds.entries()){
    const goods=parcelContents(n)
    const status=goods?(n.found?'found':'open'):'faded'
    counts[status]++
    if(scope!=='all'&&scope!==status)continue
    if(terms.length){
      const names=Object.keys(goods||{}).map(id=>items[id]?.name)
      const field=fold([n.where,n.title,n.text,items[n.item]?.name,goods?n.target.name:'',...names].join(' '))
      if(!terms.every(w=>field.includes(w)))continue
    }
    const distance=scope==='open'?dist(g.p,n.target.p):0
    matches.push({i,distance,read:scope==='all'&&!terms.length&&focus===n.item})
  }
  matches.sort((a,b)=>Number(b.read)-Number(a.read)||a.distance-b.distance||b.i-a.i)
  const total=matches.length
  const page=Math.max(0,Math.min(Math.floor((total-1)/pageSize),view.page||0)),start=page*pageSize
  return {counts,total,page,start,indices:matches.slice(start,start+pageSize).map(row=>row.i)}
}

function results(g,view,focus){
  const {indices,total,page,start}=matchingLetters(g,view,focus)
  if(!total)return '<div class="letterEmpty" role="status">No matching entries. <button type="button" data-letter="reset">Show all</button></div>'
  const end=start+indices.length
  const selected=focus&&(!view.filter||view.filter==='all')&&!view.query
  const order=view.filter==='open'?'Nearest first':selected?'Selected paper first':'Newest first'
  const status=(start+1)+'–'+end+' of '+total+' · '+order
  const more=total>pageSize?`<div class="letterPages">
    <button type="button" data-letter="prev" ${page?'':'disabled'}>${icon('back',16)} Previous</button>
    <button type="button" data-letter="next" ${end<total?'':'disabled'}>Next ${icon('arrow',16)}</button></div>`:''
  return `<div class="letterStatus" data-letter-page="${page}"><span role="status">${status}</span>${more}</div>
    <div class="logbook">${indices.map(i=>sheet(g,g.finds[i],i)).join('')}</div>`
}

export function findsPanel(g,data,view={}){
  const home=g.homePin?`<div class="split homeMark"><div><b>Home</b> · ${esc(g.homePin.where)}</div>${pin(g,'home')}</div>`:''
  if(!g.finds.length)return home+'<p class="note">Take a letter, photograph or printed slip to copy it here. Try a mailbox, a cinema box office or a railway ticket hall.</p>'
  const {counts}=matchingLetters(g)
  const tabs=Object.entries(filters).map(([key,label])=>`<button type="button" data-letter-filter="${key}" aria-pressed="${key===(view.filter||'all')}">${label} <b>${counts[key]}</b></button>`).join('')
  return home+`<section class="letterBook">
    <div class="letterTools">
      <input type="search" id="letterSearch" maxlength="64" spellcheck="false" aria-label="Search journal entries" placeholder="Item, place or story" value="${esc(view.query||'')}">
      <nav aria-label="Filter journal entries">${tabs}</nav>
    </div>
    <div class="letterResults">${results(g,view,data?.paper)}</div>
  </section>`
}

export function bindFinds(app,panel){
  const book=panel.querySelector('.letterBook')
  if(!book)return
  const view=app.letterView??={},search=book.querySelector('#letterSearch'),list=book.querySelector('.letterResults')
  const update=()=>{
    for(const b of book.querySelectorAll('[data-letter-filter]'))b.setAttribute('aria-pressed',String(b.dataset.letterFilter===(view.filter||'all')))
    list.innerHTML=results(app.game,view,app.data?.paper)
    panel.querySelector('.journalPage').scrollTop=0
  }
  search.oninput=()=>{view.query=search.value;view.page=0;update()}
  search.onkeydown=e=>{
    if(e.key!=='Enter')return
    e.preventDefault()
    const button=list.querySelector('[data-do^="journalMap:"]')||list.querySelector('button')
    button?.focus()
  }
  book.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    const {letter:action,letterFilter:filter}=b.dataset
    if(filter){view.filter=filter;view.page=0;update()}
    if(action==='reset'){
      view.filter='all';view.query=search.value='';view.page=0
      update();search.focus()
    }
    if(action==='prev'||action==='next'){
      const page=Number(list.querySelector('[data-letter-page]').dataset.letterPage)
      view.page=page+(action==='next'?1:-1)
      update()
      const same=list.querySelector(`[data-letter="${action}"]:enabled`)
      const button=same||list.querySelector('button:enabled')
      button?.focus({preventScroll:true})
    }
  }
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
