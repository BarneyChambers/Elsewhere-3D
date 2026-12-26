import {keyName} from '../control-labels.js'
import {dist2} from '../geo.js'
import {button,esc,identifier} from '../icons.js'
import {items,skills} from '../items.js'
import {phrase} from '../message-format.js'
import {roomFor} from '../packing.js'
import {learning} from '../wellbeing.js'
import {chart,imprint,reading,relative} from './chart.js'
import {boxAction,command,contact,found,keys,practice} from './play.js'
import {names,prints,stores} from './prints.js'
import {boxPin,hasReply} from './records.js'
import {returnMap,traceReturn} from './return-map.js'
import {traceTrail} from './route.js'
import {followLead,scoutLetters,scoutPanel} from './scout.js'
import {conditions,markCover,seekCover} from './shelter.js'
import {available,currentSheet,outside,spacing} from './sites.js'
import {closing,localHistory,pages,replies} from './stories.js'

const writing=note=>'<p class="boxLetter">'+esc(note)+'</p>'
const mark=(g,step,k,label,ico='check',style='')=>button('letterbox:'+command(g,step,k),label,ico,style)
const point=(g,k,label)=>button('journalMap:box.'+g.trailBoxes.revision+'.'+k,label,'pin')
const stock=goods=>Object.entries(goods).map(([k,n])=>(n>1?n+' × ':'')+items[k].name).join(' + ')
const merit=(k,n,g)=>g?skills[k]+' +'+Number((n*learning(g,k)).toFixed(2)):
  phrase('box.base','{skill} +{n} base XP',{skill:skills[k],n})
const heading=(site,i)=>`<div class="boxHeading">${imprint(site.kind,i+1)}<div>
  <small>${esc(prints[site.kind].title)} · ${identifier(site.name)}</small>
  <h3>${i+1}. ${esc(pages[i].title)}</h3></div></div>`

export function trailSurvey(g,a){
  if(!a?.p||!outside(g)||dist2(g.p,a.p)>48**2)return ''
  const job=g.trailBoxes?.job,{sheet}=currentSheet(g)
  if(!job&&!sheet)return ''
  const label=job?phrase('box.surveyOpen','Letterboxing · Show my trail'):
    phrase('box.surveyStart','Letterboxing here · {title}',{title:prints[sheet.kind].title})
  return '<div class="boxSurvey">'+button('boxOpen',label,'journal')+'</div>'
}

function decision(g,k,goods,skill){
  const reason=roomFor(g,goods)
  const pack=phrase('box.pack','Pack {items}',{items:stock(goods)})
  const leave=phrase('box.leave','Leave for another walker · {xp}',{xp:merit(skill,7,g)})
  const coffee=k==='tin'&&g.mode==='survival'&&!roomFor(g,{brew:1})?
    mark(g,'flask',k,phrase('box.flask','Pack {name} · drink for +{n} energy',{name:items.brew.name,n:items.brew.energy}),'pack'):''
  return `<div class="boxDecision">
    ${reason?'<small>'+esc(pack+' · '+reason)+'</small>':mark(g,'pack',k,pack,'pack','primary')}
    ${coffee}${mark(g,'leave',k,leave)}</div>`
}

function newSlip(g,sheet,reason,i,view){
  if(i===pages.length)return ''
  const hint=i?phrase('box.next','Next letter · {title}. Try another landmark or patch of open country at least {metres} m from earlier starts.',
    {title:pages[i].title,metres:spacing}):
    phrase('box.post','Elsie plants trees. Her address changes every week. Walk the post with Kit to find nine letters in the hills, on the shore or in town.')
  const offer=sheet?`<div>${heading(sheet,i)}
    <p>${esc(phrase('box.stock','Inside · {items}. Take them or leave them for {xp}.',{items:stock(stores(sheet.kind)),xp:merit(prints[sheet.kind].skill,7,g)}))}</p>
    ${mark(g,'start',sheet.key,phrase('box.slip','Take a trail slip'),'postcard','primary')}</div>`:''
  return `<div class="boxStart">${offer}<div>
    <p>${esc(hint)}</p>
    ${!i?'<p>'+esc(phrase('box.play','Walk to either painted sign for a compass bearing. Read both signs for a map pin, or follow one bearing to the tin. Every third stamp sends a reply back along the line.'))+'</p>':''}
    ${reason&&(!i||!outside(g))?'<b>'+esc(reason)+'</b>':''}</div></div>${scoutPanel(g,view)}`
}

function controls(g,k,destination,label,view){
  const on=view.walk?.revision===g.trailBoxes.revision&&view.walk.key===k
  const trace=on?phrase('box.hide','Fold profile'):phrase('box.trace','Trace walk')
  const target=k==='origin'?phrase('box.start','Start'):names[keys.indexOf(k)]
  const description='<span class="srOnly"> · '+esc(target)+'</span>'
  return `<div class="boxButtons">
    ${point(g,k,label)}
    ${dist2(destination.p,g.p)<140**2&&outside(g)?button('boxWalk:'+k,trace,'',on?'active':'',description):''}</div>`
}

function flags(g,job,i,view){
  const k=keys[i],stop=job[k],done=found(job.mask,i),here=contact(g,k)
  const pin=phrase('box.map','Map {name}',{name:names[i]})
  const read=here&&!done?mark(g,'read',k,phrase('box.sign','Read · {sign}',{sign:names[i]}),'check','primary'):''
  const clue=done?`<p>${esc(pages[g.trailBoxes.pages.length][k])}</p>
    <small>${esc(phrase('box.from','From the sign to the tin'))}<br>
      ${reading(g,stop.p,job.tin.p,job.mask!==3)}</small>`:''
  return `<section class="boxFlag ${k}"><b>${i?'●':'▲'} ${esc(names[i])}${done?' ✓':''}</b>
    <span>${esc(relative(g.p,stop.p))}</span>${read}${clue}
    ${controls(g,k,stop,pin,view)}</section>`
}

function hunt(g,job,view){
  const i=g.trailBoxes.pages.length,here=contact(g,'tin'),entry=prints[job.kind]
  const path=view.walk?.revision===g.trailBoxes.revision?view.walk:null
  const traced=path&&path.result?phrase('box.profile','Solid line · {name}',{
    name:path.key==='origin'?phrase('box.start','Start'):names[keys.indexOf(path.key)]
  }):path?phrase('box.broken','No clear walk from here. Try the dotted start, another bank or a drier day.'):''
  const advice=job.mask===3?phrase('box.ready','Both signs read. Find the cream-striped tin at the gold diamond.'):
    job.mask?phrase('box.half','The bearing starts at the sign. Follow it to the printed range. Look for a cream-striped tin inside 12 m, or read the other sign for a pin.'):
      phrase('box.instructions','Face either sign within 2.6 m. Press {use} or read it here. The compass headings are clockwise from north.',{use:keyName('use')})
  const benefits=phrase('box.methods','One sign earns {one} · both earn {two}',{one:merit('forage',5,g),two:merit('fitness',5,g)})
  const foundTin=here?`<div class="boxArrival"><b>${esc(phrase('box.seal','Stamp the page · {xp}',{xp:merit(practice(job.mask),5,g)}))}</b>
      ${decision(g,'tin',stores(job.kind),entry.skill)}</div>`:''
  const tin=job.mask===3&&!here?`<section class="boxFlag gold"><b>◆ ${esc(names[2])}</b>
    <span>${esc(relative(g.p,job.tin.p))}</span>
    ${controls(g,'tin',job.tin,phrase('box.mapTin','Map tin'),view)}</section>`:''
  return `<article class="boxHunt">
    ${heading(job,i)}${foundTin||'<p>'+esc(advice)+'</p>'}
    <div class="boxSpread"><div>
      ${chart(g,job,path?.result)}<small role="status">${esc(traced)}${path?.result?.via?' · '+esc(phrase('box.via','Via start')):''}</small>
      <p>${esc(benefits)}</p>
      <small>${esc(phrase('box.origin','Start · {bearing} · {height} m elevation',{bearing:relative(g.p,job.origin.p),height:Math.round(job.origin.y)}))}</small>
      ${controls(g,'origin',job.origin,phrase('box.mapStart','Map start'),view)}
    </div><div>${tin}${flags(g,job,0,view)}${flags(g,job,1,view)}</div></div>
    <details><summary>${esc(phrase('box.discard','Return unfinished slip'))}</summary>
      <p>${esc(phrase('box.warning','Remove both signs and the unstamped tin. Keep the letters already stamped and try this one somewhere else.'))}</p>
      ${mark(g,'discard',job.key,phrase('box.cancel','Remove this trail'),'back')}</details>
    </article>`
}

function oldPage(g,page,i,here,view){
  const story=pages[i],entry=prints[page.kind],gift=replies[Math.floor(i/3)]
  const pending=hasReply(g.trailBoxes,i)
  const place=esc(phrase('box.past','Day {day} · {point}',{day:page.day,point:relative(g.p,page.tin.p)}))
  const bonus=page.choice==='leave'?merit(entry.skill,7):page.choice==='flask'?items.brew.name:stock(stores(page.kind))
  const reply=page.reply?`${writing(gift.note)}<small>${esc(page.reply==='pack'?items[gift.stock].name:merit(gift.skill,7))}</small>`:
    pending&&here?decision(g,String(i),{[gift.stock]:1},gift.skill):''
  return `<article class="boxPage">${heading(page,i)}
    ${pending&&here?'<b>'+esc(phrase('box.delivered','One reply is waiting. Collect it here or at the other tin.'))+'</b>'+reply:''}
    ${writing(story.letter)}<p>${esc(localHistory(g.trailBoxes.pages,i,entry.margin))}</p>
    <small>${place} · ${esc(merit(practice(page.mask),5)+' · '+bonus)}</small>
    ${page.reply?reply:''}
    <details><summary>${esc(phrase('box.fragments','Read the signs again'))}</summary>
      ${keys.slice(0,2).map((k,j)=>found(page.mask,j)?'<p><b>'+esc(names[j])+'</b> · '+esc(story[k])+'</p>':'').join('')}
    </details>
    ${point(g,String(i),phrase('box.revisit','Map tin {n}',{n:i+1}))}
    ${returnMap(g,i,view)}</article>`
}

function archive(g,selected,here,view){
  const b=g.trailBoxes,list=b?.pages||[],n=list.length
  if(!n)return ''
  const replies=list.filter(s=>s.reply).length
  const pear=replies===3?`<div class="boxHeading boxPear">${imprint('pear',10)}<div>
    <h3>${esc(phrase('box.fullTitle','The tenth mark'))}</h3>
    ${esc(phrase('box.fullStory','Three replies made the return journey. At {place} a small hand pressed a pear beside your name. The bench has a new keeper.',{place:list.findLast(p=>p.reply).name}))}</div></div>`:''
  const pins=list.map((p,i)=>hasReply(b,i)?point(g,String(i),
    phrase('box.return','{n} · {place} · {where}',{n:i+1,place:p.name,where:relative(g.p,p.tin.p)})):'')
  const routes=pins.map((p,i)=>i%3===0&&p?
    '<p>'+esc(phrase('box.oneReply','One reply · revisit either tin'))+'</p><div class="boxButtons">'+p+pins[i+1]+'</div>':'').join('')
  const options=list.map((p,i)=>`<option value="${i}"${i===selected?' selected':''}>${i+1}. ${esc(pages[i].title)} · ${esc(p.name)}</option>`).join('')
  const reader=`<label>${esc(phrase('box.saved','Stamped letters · {n} · Replies {r}/3',{n,r:replies}))}
    <select data-box-page>${options}</select></label>
    <div class="boxSelected">${oldPage(g,list[selected],selected,here===selected,view)}</div>`
  const collecting=here>=0&&hasReply(b,here)
  return `<section class="boxArchive">${collecting?reader:''}
    ${n===pages.length?writing(closing(list)):''}${pear}${routes}${collecting?'':reader}</section>`
}

export function trailBook(g,data,view={}){
  if(!available(g))return ''
  const {sheet,reason}=currentSheet(g),{job,pages:list=[]}=g.trailBoxes||{}
  const n=list.length,name=job?.name||sheet?.name
  const here=list.findIndex((_,i)=>contact(g,String(i)))
  const justStamped=view.boxLatest===g.trailBoxes?.revision&&n
  const selected=view.boxPage??(here>=0?here:n-1),i=list[selected]?selected:n-1
  const another=!job&&here>=0&&n<pages.length&&!hasReply(g.trailBoxes,here)&&outside(g)
  const follow=another?`<div class="boxFollow">
    <b>${esc(phrase('box.after','Next letter · {title}',{title:pages[n].title}))}</b>${scoutPanel(g,view)}</div>`:''
  const active=another?'':job?hunt(g,job,view):newSlip(g,sheet,reason,n,view)
  const shelf=archive(g,i,here,view),first=here>=0||justStamped
  const open=view.boxOpen??(data?.letterbox||job&&!data?.corner&&!data?.paper||here>=0)
  const waiting=Math.floor(n/3)-list.filter(p=>p.reply).length
  const label=esc(phrase('box.title','Letterboxing · {n}/9',{n}))+
    (waiting?' · '+esc(phrase('box.waiting','Replies waiting · {n}',{n:waiting})):'')
  return `<details class="trailBook"${open?' open':''}>
    <summary>${label} ${name?' · '+identifier(name):''}</summary>
    <div class="boxStatus" role="status" tabindex="-1">${esc(view.boxStatus)}</div>
    ${conditions(g,view)}${follow}${first?shelf+active:active+shelf}</details>`
}

// The book is a view. On a dedicated server the menu command has already
// gone over the normal action channel. Let the journal frame settle it.
export function trailMenu(app,panel,cmd,k){
  const g=app.game,view=app.letterView??={},b=g.trailBoxes
  view.boxOpen=true
  view.boxStatus=''
  view.boxFocus=true
  if(cmd==='boxLead'&&k==='cover'){
    if(markCover(app,view))return
    view.cover=seekCover(g)
    view.boxStatus=phrase('box.coverChanged','The route changed. Check the report before setting out.')
  }else if(cmd==='boxLead'){
    if(followLead(app,view,k))return
    delete view.scout
    view.boxStatus=phrase('box.leadChanged','The suggested walk changed. Scout again from here.')
  }else if(cmd==='boxScout'&&k==='cover'){
    view.cover=view.cover?null:seekCover(g)
    view.boxFocus='cover'
  }else if(cmd==='boxScout'){
    view.scout=scoutLetters(g)
    view.boxFocus='scout'
  }else if(cmd==='boxWalk'&&k?.startsWith('return.')){
    if(!traceReturn(g,view,k))return
  }else if(cmd==='boxWalk'){
    if(!keys.includes(k)&&k!=='origin'||!boxPin(g,'box.'+b?.revision+'.'+k))return
    const on=view.walk?.revision===b.revision&&view.walk.key===k
    view.walk=on?null:{key:k,revision:b.revision,result:traceTrail(g,b.job[k])}
    view.boxFocus=k
  }else if(cmd==='letterbox'){
    if(typeof k!=='string')return
    const [revision,verb,where]=k.split('/')
    delete view.boxPage
    delete view.cover
    delete view.walk
    delete view.homeward
    delete view.mapOpen
    if(where==='tin')view.boxLatest=Number(revision)+1
    if(app.online?.dedicated)return
    const before=g.messages.at(-1)
    if(!boxAction(g,k)){
      const last=g.messages.at(-1)
      view.boxStatus=last!==before?last.text:phrase('box.stale','The trail changed or the stop is out of reach. Check the slip again.')
    }else if(verb==='read')view.boxStatus=phrase('box.justRead','Bearing recorded · {name}',{name:names[keys.indexOf(where)]})
    else if(where==='tin')view.boxStatus=phrase('box.justStamped','Stamped · {title}',{title:pages[g.trailBoxes.pages.length-1].title})
    else if(verb==='pack'||verb==='leave')view.boxStatus=phrase('box.justCollected','Reply collected · {name}',{name:g.trailBoxes.pages[where].name})
  }else return
  panel(app)
}

const taps=new WeakMap()
export function bindTrailBook(app,panel){
  const book=panel.querySelector('.trailBook')
  if(!book)return
  const g=app.game,view=app.letterView??={},select=book.querySelector('[data-box-page]')
  book.ontoggle=()=>{if(book.isConnected)view.boxOpen=book.open}
  if(select)select.onchange=()=>{
    const i=Number(select.value),page=g.trailBoxes?.pages[i]
    if(!page||!book.isConnected)return
    view.boxPage=i
    view.mapOpen=book.querySelector('.boxMap')?.open
    delete view.homeward
    book.querySelector('.boxSelected').innerHTML=oldPage(g,page,i,contact(g,String(i)),view)
  }
  // An accidental double click must never hit the decision replacing
  // a button, especially when a second reply has been waiting nearby.
  book.onkeydown=e=>{
    if(e.repeat&&['Enter','NumpadEnter','Space'].includes(e.code)&&e.target.closest('button'))e.preventDefault()
  }
  book.onclick=e=>{
    if(!e.target.closest('button')||!e.detail)return
    const last=taps.get(app)
    taps.set(app,{time:e.timeStamp,x:e.clientX,y:e.clientY})
    if(e.detail>1||last&&e.timeStamp-last.time<350&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<6){
      e.preventDefault();e.stopPropagation()
    }
  }
  if(view.boxFocus){
    const target=(view.boxFocus==='scout'&&book.querySelector('.boxScout .boxLead button'))||
      (view.boxFocus==='cover'&&book.querySelector('[data-do="boxScout:cover"]'))||
      book.querySelector('[data-do="boxWalk:'+view.boxFocus+'"]')||
      book.querySelector('.boxStatus:not(:empty)')||book.querySelector('summary')
    delete view.boxFocus
    queueMicrotask(()=>{if(book.isConnected)target.focus()})
  }
}
