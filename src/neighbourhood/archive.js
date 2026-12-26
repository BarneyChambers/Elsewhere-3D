import {dist,readableDistance} from '../geo.js'
import {button,esc,icon,identifier} from '../icons.js'
import {keyName} from '../control-labels.js'
import {stamp} from '../inventory-art.js'
import {skills} from '../items.js'
import {phrase} from '../message-format.js'
import {keyAction} from '../server-actions.js'
import {choiceKey} from '../interaction-choice.js'
import {interactionView} from '../targeting.js'
import {markedPicture} from '../interior-art.js'
import {editions} from './editions.js'
import {destination,finished,nextEdition,storyAt} from './records.js'
import {imprint} from './streets.js'
import {offerPicture} from './stories.js'
import {impression} from './signet.js'

const art={
  pastoral:phrase('corner.art.pastoral','Village watercolour'),
  menu:phrase('corner.art.menu','Chalk menu'),
  mural:phrase('corner.art.mural','Company sign'),
  sail:phrase('corner.art.sail','Sailing boat'),
  pines:phrase('corner.art.pines','Pine trees'),
  cafe:phrase('corner.art.cafe','Steaming cup'),
  pub:phrase('corner.art.pub','Pint glass'),
  archive:phrase('corner.art.archive','Open book'),
  medical:phrase('corner.art.medical','Medical cross'),
  salon:phrase('corner.art.salon','Striped pole'),
  wheel:phrase('corner.art.wheel','Wheel'),
  thread:phrase('corner.art.thread','Reel of thread'),
  bank:phrase('corner.art.bank','Bank columns')
}

function directions({offset:[right,ahead]}){
  const x=right>0?phrase('corner.right','{n} m right',{n:right}):
    right<0?phrase('corner.left','{n} m left',{n:-right}):''
  if(!right&&!ahead)return phrase('corner.near','Just inside the entrance.')
  const y=ahead>0?phrase('corner.in','{n} m in',{n:ahead}):
    ahead<0?phrase('corner.back','{n} m back',{n:-ahead}):phrase('corner.beside','level with the door')
  return phrase('corner.enter','As you enter, about {offset}.',{offset:[x,y].filter(Boolean).join(' · ')})
}

function location(g,site,s,key){
  const active=s&&!finished(s)&&site===destination(s)
  const distance=readableDistance(dist(g.p,site.p))
  const label=phrase('corner.pin','Map door · {distance}',{distance})
  const pin=s?button('journalMap:c.'+s.id+'.'+key,label,'map'):''
  return `<div class="cornerSite${active?' next':''}">
    <div><b>${impression(site.art)}${identifier(site.name)}</b>${pin}</div>
    <small>${esc(art[site.art])} · ${esc(phrase('corner.built','Building · {year}',{year:site.year}))}<br>
    ${esc(directions(site))}</small>
  </div>`
}

function task(s){
  if(s.stage===0)return s.to?phrase('corner.visit','Find the matching corner at {name}.',{name:s.to.name}):
    phrase('corner.alone','There is a second slip under this corner. Lift the fold here.')
  if(s.stage===1)return phrase('corner.return','Compare the slips at {name}.',{name:s.from.name})
  if(!finished(s))return phrase('corner.revisit','Optional · Take a rubbing at {name} for the last line and extra practice.',{name:s.to.name})
  return phrase('corner.done','Both slips restored')
}

function pick(f,label=f.label){
  return `<button type="button" class="button primary" data-corner-pick="${esc(f.item.id)}">${esc(label)}</button>`
}

// Reproject while the journal is open. A network confirmation can arrive
// after the simulation paused, leaving yesterday's stage on the reticle.
function live(g){
  if(!g.room||g.interaction||g.descent||g.vault||g.support||g.helm||g.pilot)return []
  const choices=(g.interactionChoices||[]).filter(f=>f.action!=='corner')
  offerPicture(g,interactionView(g),choices)
  return choices.filter(f=>f.action==='corner')
}

function controls(g,s){
  if(finished(s))return ''
  const offers=destination(s).id===g.room?.id?live(g):[]
  const step=offers.find(f=>f.item.step==='clue'||f.item.step==='seal')
  if(step)return pick(step)
  const reach=phrase('corner.focus','Stand close and face the gold corner. Press {use} or open this page.',{use:keyName('use')})
  if(s.stage!==1)return '<small>'+esc(reach)+'</small>'
  const answers=offers.filter(f=>Number.isInteger(f.item.step))
  if(!answers.length)return '<small>'+esc(reach)+'</small>'
  const choose=phrase('corner.choose','Choose here, or use {before} and {after} to select an answer in the room and {use} to confirm.',
    {before:keyName('before'),after:keyName('after'),use:keyName('use')})
  return `<div class="cornerAnswers">${answers.map(f=>pick(f,editions[s.id].copies[f.item.step].answer)).join('')}</div>
    <small>${esc(choose)}</small>`
}

function page(g,s){
  const edition=editions[s.id],copy=edition.copies[s.edition],solved=s.stage>=2,complete=finished(s)
  const day=1+Math.floor(s.minute/1440),t=phrase('corner.day','Day {day}',{day})
  const clue=s.stage?(s.to?phrase('corner.matchAt','Found at {name}',{name:s.to.name}):phrase('corner.under','Under the fold')):''
  const award=solved?phrase('corner.calm','Restored · up to +8 mood and −10 stress'):''
  const practice=complete&&s.to?phrase('corner.practice','Rubbing · {name} practice',{name:skills[edition.skill]}):''
  const ink=(label,line)=>`<p><b class="cornerInk">${esc(label)}</b>${esc(line)}</p>`
  const hint=s.stage===1&&s.hint?ink(phrase('corner.hint','A note in the margin'),edition.hint):''
  return `<div class="cornerSpread">
    <article class="cornerLeaf">
      <div class="cornerHeading"><span aria-hidden="true">${stamp(edition.art,'journal')}</span>
      <div><small>${esc(t)} · ${identifier(s.from.name)}</small><h3>${esc(edition.title)}</h3></div></div>
      <p>${esc(edition.question(s.from.name))}</p>
      ${clue?ink(clue,copy.clue):''}${hint}
      ${solved?ink(copy.answer,copy.ending):''}
      ${complete?'<p class="cornerTail">'+esc(copy.after)+'</p>':''}
    </article>
    <div class="cornerIndex">
      <strong>${esc(task(s))}</strong>${controls(g,s)}
      ${s.to&&destination(s)===s.to?location(g,s.to,s,'to'):''}
      ${location(g,s.from,s,'from')}
      ${s.to&&destination(s)===s.from?location(g,s.to,s,'to'):''}
      ${award?'<small>'+esc([award,practice].filter(Boolean).join(' · '))+'</small>':''}
    </div>
  </div>`
}

function here(g){
  const f=live(g).find(f=>f.item.step==='open')
  const label=f?location(g,imprint(g.room,markedPicture(g.room))):''
  const action=f&&(nextEdition(g,g.room)?pick(f):'<small>'+
    esc(phrase('corner.exhausted','You have read the local titles for this picture. Try another kind of building or district.'))+'</small>')
  const intro=phrase('corner.intro','Find a ground-floor picture with a gold corner. Watch for the journal mark. Face the picture up close and press {use} or open this page. Match two slips to bring a local story back to life.',{use:keyName('use')})
  return `<p class="cornerGuide">${icon('journal',17)} ${esc(intro)}</p>
    ${f?'<div class="cornerIndex">'+label+action+'</div>':''}`
}

function current(g,key){
  const s=g.localStories?.find(s=>s.id===key)
  return s?page(g,s):here(g)
}

// The hints describe eligible neighbourhoods. They never advertise an
// exact spot until the player has found it or we have walked the route.
const shelves={
  bell:phrase('corner.seek.bell','Clinics and pharmacies'),
  saucer:phrase('corner.seek.saucer','Cafés, bakeries and pubs'),
  scales:phrase('corner.seek.scales','Grocers and food shops'),
  cuff:phrase('corner.seek.cuff','Tailors and hairdressers'),
  wheel:phrase('corner.seek.wheel','Garages and tool shops'),
  signal:phrase('corner.seek.signal','Electronics shops and labs'),
  library:phrase('corner.seek.library','Bookshops and schools'),
  curtain:phrase('corner.seek.curtain','Theatres and town halls'),
  ledger:phrase('corner.seek.ledger','Banks and post offices'),
  onward:phrase('corner.seek.onward','Stations and hotels'),
  jug:phrase('corner.seek.jug','Villages and farmhouses'),
  lamp:phrase('corner.seek.lamp','Rooms near the coast'),
  climb:phrase('corner.seek.climb','Hillside streets'),
  relay:phrase('corner.seek.relay','Gyms and sports halls'),
  negative:phrase('corner.seek.negative','An artist’s or photographer’s home'),
  chime:phrase('corner.seek.chime','A home with a clock'),
  initials:phrase('corner.seek.initials','A family kitchen'),
  thread:phrase('corner.seek.thread','A home with a sewing table'),
  chalk:phrase('corner.seek.chalk','A street you know well'),
  spare:phrase('corner.seek.spare','Another picture on a familiar street')
}
function unread(stories){
  const found=new Set(stories.map(s=>s.id))
  const left=Object.keys(editions).filter(id=>!found.has(id))
  if(!left.length){
    const complete=stories.every(finished)
    const addresses=stories.reduce((n,s)=>n+(s.to?2:1),0)
    return complete?'<p class="cornerGuide">'+esc(phrase('corner.colophon',
      'This copy holds every last line, gathered at {addresses} different doors. The neighbours could put a street back together from these pages.',{addresses}))+'</p>':''
  }
  const legend=phrase('corner.seek.label','Where to look next · {count} unread',{count:left.length})
  const guide=phrase('corner.seek.guide','Try ground-floor pictures in these places. Some fit several stories. Every new story needs a fresh frame.')
  return `<details class="cornerTrails"><summary>${esc(legend)}</summary>
    <small>${esc(guide)}</small><ul>${left.map(id=>'<li>'+esc(shelves[id])+'</li>').join('')}</ul></details>`
}

export function cornerHeading(g){
  const restored=(g.localStories||[]).filter(s=>s.stage>=2).length
  const count=phrase('corner.count','{restored} of {total} restored',{restored,total:Object.keys(editions).length})
  return {title:phrase('corner.title','Gold corners'),count}
}

export function cornerBook(g,data,view={}){
  if(g.mode==='horde'||g.benchmark)return ''
  const stories=(g.localStories||[]).slice().reverse()
  const {title,count}=cornerHeading(g)
  const aimed=live(g).length,room=data?.corner||(aimed?g.room?.id:null)
  const at=storyAt(g,room),open=view.cornerOpen??(!data?.paper&&(room||stories.length&&!g.finds?.length))
  const empty=room&&!at
  const options=stories.sort((a,b)=>Number(finished(a))-Number(finished(b)))
    .map(s=>[s.id,(finished(s)?'✓ ':'')+editions[s.id].title+' · '+s.from.name+(s.to?' → '+s.to.name:'')])
  if(empty)options.unshift(['here',phrase('corner.here','This picture')])
  const selected=options.some(([id])=>id===view.cornerId)?view.cornerId:at?.id||options[0]?.[0]
  const option=([id,label])=>`<option value="${id}" ${id===selected?'selected':''}>${esc(label)}</option>`
  const index=phrase('corner.index','Story index')
  const select=options.length>1?`<select aria-label="${esc(title)}">${options.map(option).join('')}</select>`:''
  return `<details class="cornerBook" ${open?'open':''}>
    <summary><strong>${esc(data?.corner?index:title)}</strong><span>${esc(count)}</span></summary>
    ${select}<div class="cornerCurrent">${current(g,selected)}</div>
    <small role="status" class="cornerStatus"></small>${unread(stories)}
  </details>`
}

// When the next step appears under the pointer, browsers can reset detail
// to one. Remember the tap across panel rebuilds, separately for each app.
const taps=new WeakMap()
function repeated(app,e){
  if(!e.detail){taps.delete(app);return false}
  const last=taps.get(app)
  taps.set(app,{time:e.timeStamp,x:e.clientX,y:e.clientY})
  return e.detail>1||last&&e.timeStamp-last.time<350&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<6
}

export function bindCornerBook(app,panel){
  const book=panel.querySelector('.cornerBook')
  if(!book)return
  const g=app.game,view=app.letterView??={},select=book.querySelector('select')
  const content=book.querySelector('.cornerCurrent'),status=book.querySelector('.cornerStatus')
  book.ontoggle=()=>{view.cornerOpen=book.open}
  if(select)select.onchange=()=>{
    view.cornerId=select.value
    status.textContent=''
    content.innerHTML=current(g,view.cornerId)
  }
  book.onkeydown=e=>{
    if(e.repeat&&e.target.closest('[data-corner-pick]')&&['Enter','NumpadEnter','Space'].includes(e.code))e.preventDefault()
  }
  book.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||b.disabled||book.isConnected===false)return
    if(repeated(app,e)){e.preventDefault();e.stopPropagation();return}
    const id=b.dataset.cornerPick
    if(!id||app.game!==g||app.panelId!=='journal'||app.group!=='Finds'||!content.contains(b))return
    g.updateContext()
    const f=g.interactionChoices.find(f=>f.action==='corner'&&f.item.id===id)
    if(!f||g.interaction||g.helm||g.pilot||g.dead){
      status.textContent=phrase('corner.stale','The picture is out of reach or has changed. Face the gold corner again.')
      return
    }
    const intent='pick/'+choiceKey(f)
    if(app.online?.dedicated)app.online.command(keyAction('KeyE',false,intent))
    g.interact(false,intent)
  }
}
