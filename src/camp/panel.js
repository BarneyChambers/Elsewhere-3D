import {dist2,heading,sub} from '../geo.js'
import {button,esc} from '../icons.js'
import {items,weight} from '../items.js'
import {stamp,packStamp} from '../inventory-art.js'
import {keyName} from '../key-bindings.js'
import {phrase} from '../message-format.js'
import {firstExpiry,firstPortion} from '../food/freshness.js'
import {harvestPlan,harvestTime,plotPrompt} from '../fieldwork.js'
import {shelterPanel} from '../shelter-care.js'
import {lightRadius} from '../camp-light.js'
import {contacts,defence,wear,rating,bracedHealth,campTarget} from './state.js'
import {workOrders,workReach,campWork} from './work.js'
import {crateNumber,crateStock} from './harvest.js'
import {campSearchPanel,campSurvey,surveyKit,useCampSurvey} from './survey.js'
import {liftItem,liftQuote} from './handling.js'
import {barrelAdvice,plotAdvice} from './garden.js'
import {rackLeft,rackMinutes} from './rack-time.js'
import {nextBottle} from './rain.js'

const eligible=s=>!s.pane&&items[s.type]?.place
const near2=24**2
const compass=['N','NE','E','SE','S','SW','W','NW']
const pressed=active=>active?' aria-pressed="true"':' aria-pressed="false"'
const kg=n=>n.toFixed(2)+' kg'
const line=text=>'<p>'+esc(text)+'</p>'
const duration=minutes=>{
  const n=Math.max(0,Math.ceil(minutes)),h=Math.floor(n/60)
  return [h&&h+' h',(n%60||!h)&&n%60+' min'].filter(Boolean).join(' ')
}

export const hasCamp=g=>!!g.structures?.some(eligible)
function location(g,s,d){
  const direction=compass[(Math.round(heading(sub(s.p,g.p))*4/Math.PI)+8)%8]
  return (d<.25?'Here':d.toFixed(1)+' m '+direction)+
    (s.y>g.y+1.22?' · Above':s.y<g.y-1.22?' · Below':'')
}

export function nearbyCamp(g){
  const rows=[]
  for(const s of g.structures){
    if(!eligible(s))continue
    const d=dist2(g.p,s.p)
    if(d>near2||!g.space.get(s.p))continue
    const reach=workReach(g,s)
    rows.push({s,d,reach,where:location(g,s,Math.sqrt(d))})
  }
  return rows.sort((a,b)=>!!a.reach-!!b.reach||a.d-b.d||a.s.id.localeCompare(b.s.id)).slice(0,32)
}

function crate(g,s,reach){
  if(reach||!g.cache[s.id])return {status:'Lid closed',detail:'Stand beside the crate to check its contents.'}
  const {bag,dates}=crateStock(g,s)
  const entries=Object.entries(bag).filter(([,n])=>n>0)
  const total=entries.reduce((n,[,v])=>n+v,0),load=items.stash.weight+weight(bag)
  entries.sort(([a],[b])=>(firstExpiry(dates[a])??Infinity)-(firstExpiry(dates[b])??Infinity))
  const contents=entries.slice(0,6).map(([id,n])=>{
    const date=firstExpiry(dates[id]),first=firstPortion(dates[id],n)
    const note=date==null?'':first+(first===1?' expires in ':' expire in ')+duration(date-g.clock)
    return '<li>'+packStamp(g,id,items[id]?.icon,s)+'<span>'+esc(items[id].name)+' × '+n+
      (note?'<small>'+esc(note)+'</small>':'')+'</span></li>'
  }).join('')
  return {status:total?phrase('camp.ledger.stock','{n} stored · {mass} with crate',{n:total,mass:kg(load)}):'Empty',
    detail:total?'Moving the closed crate keeps every stack, dye and expiry date. Open it in the world to sort supplies.':
      'Use the crate in the world to store food, equipment and spare clothing.',
    extra:contents?'<ul class="campContents">'+contents+'</ul>'+(entries.length>6?
      line(phrase('camp.ledger.other','{n} more kinds inside',{n:entries.length-6})):''):''}
}

function condition(g,row){
  const {s,reach}=row,kind=s.type
  if(defence(s)&&s.hp>0){
    const state=wear(s),n=contacts(s),mat=kind==='snare'
    const label={plain:'Sound',worn:'Worn',failing:'Near failure',braced:'Riveted'}[state]
    const left=mat?(n===1?'1 contact':n+' contacts'):(n===1?'1 blow':n+' blows')
    const count=phrase('camp.ledger.durability','{health} health · {contacts} until it breaks',{health:s.hp,contacts:left})
    const advice=s.hp<rating(s)?'Repair to '+rating(s)+' to pack the whole kit. Dismantling returns only parts, at your feet if your pack is full.':
      state==='braced'?'Moving keeps the rivets. Packing removes them.':'Reinforce with scrap metal for '+bracedHealth+' health.'
    return {status:label+' · '+count,value:s.hp,max:bracedHealth,alert:state==='failing',
      detail:(mat?'Each catch slows one infected for four seconds. ':'Infected can batter the boards from either side. ')+advice}
  }
  if(kind==='collector'){
    const n=Math.floor(s.litres),wait=nextBottle(g,s),covered=s.catchment==='covered'
    const plan=n?'Each litre fills one bottle.'+(g.mode==='survival'?' Save one litre to put out an outdoor shelter fire.':''):
      'Catches fresh water when it rains. One litre fills an empty bottle.'
    const outlook=covered?phrase('camp.rain.covered','Under cover. Move the barrel into the open to catch rain.'):
      wait===Infinity?phrase('camp.rain.dry','No more full bottles expected here in the next 12 hours.'):
      wait?phrase('camp.rain.next','Next bottle in about {time} if left here.',{time:duration(wait)}):''
    const status=n===7?'Full':n?n+' ready':covered?phrase('camp.rain.roof','Under cover'):
      phrase('camp.rain.empty','Less than one bottle')
    return {status:(Math.floor(s.litres*10)/10).toFixed(1)+' / 7 L · '+status,alert:covered&&!n,
      value:s.litres,max:7,detail:(outlook?outlook+' ':'')+plan+
        (n&&!g.bag.empty?' '+phrase('camp.work.carry','Bring an empty bottle to take water with you.'):'')+barrelAdvice(g,s)}
  }
  if(kind==='stash')return crate(g,s,reach)
  if(kind==='fire'){
    const left=s.until-g.clock
    const light=g.mode==='survival'?' Blocks new spawns within '+lightRadius(kind)+' m.':''
    return left>0?{status:'Lit · '+duration(left)+' left',value:left,max:840,alert:left<=60,
      detail:'Cook and warm up on this side of the fire.'+light+
        (left>420?' Wait until seven hours remain to add more timber.':'')+' Putting it out returns the bottle.'}:
      {status:'Cold ashes',detail:'Add timber to cook and keep warm. The fire stays cold when moved.'}
  }
  if(kind==='bedroll'){
    const watch=g.shelter?.find(site=>site.id===s.id)
    return watch?{status:'Shelter watch · '+watch.condition+'% condition',value:watch.condition,max:100,
      alert:watch.condition<=20,detail:'This roll holds the shelter in place. See Shelter watch for upkeep.'}:
      {status:'Laid out',detail:'Rest here for up to four hours.'+
        (g.mode==='survival'?' Adopt this bedroll outdoors to keep watch over a camp.':'')}
  }
  if(kind==='plot'){
    const due=harvestTime(s),left=due-g.clock,max=due-s.created
    const status=left<=0?plotPrompt(g,s):phrase('camp.plot.left','{crop} · {time} left',
      {crop:harvestPlan(g,s).title,time:duration(left)})
    return {status,detail:plotAdvice(g,s),value:max-left,max}
  }
  const radius=lightRadius(kind)
  if(radius)return {status:'Lit'+(g.mode==='survival'?' · '+radius+' m protection':''),
    detail:g.mode==='survival'?'Stops new infected from appearing on this level. The protected area moves with the light.':
      'A steady light. Turn it to face the path from camp.'}
  return {status:'Placed',detail:''}
}

function rackChoice(g,o){
  if(o.task==='rack'){
    if(o.reason)return '<div class="campCaution">'+line(o.label+' · '+o.reason)+'</div>'
    const take=o.crate?'Move to crate '+(crateNumber(g,o.crate)||o.crate.id):'Collect to pack'
    return button('campWork:'+o.key,take,o.icon,'rackTake')
  }
  const top='<span class="rackFrom"><b>'+esc(o.from)+'</b><span>'+o.minutes+' min</span></span>'
  const title='<span class="rackDish">'+stamp(o.id,'food')+'<b>'+esc(o.product)+'</b></span>'
  const price='<span>'+esc(o.price).replaceAll(' × ','&nbsp;×&nbsp;')+'</span>'
  const extra=o.packed?'<span>Pack '+esc(o.packed)+'</span>':''
  const lines=top+title+price+extra
  if(o.reason)return '<div class="rackChoice campCaution">'+lines+'<b>'+esc(o.reason)+'</b></div>'
  return '<button class="button rackChoice" type="button" data-do="campWork:'+esc(o.key)+'" aria-label="'+
    esc(o.label)+'">'+lines+'</button>'
}

function rackPanel(g,s,jobs){
  const slots=jobs.filter(job=>job.task==='rack'||job.task==='dry')
  const title='<strong>Drying rack</strong>'
  if(!s.rack&&!slots.length){
    const hint=s.until>g.clock?'Bring two greens, apples or pears, or one river fish and herbs. Stand near a ripe plot or crate to load from it directly.':
      'Light the fire to dry spare produce here.'
    return '<div class="campRack">'+title+line(hint)+'</div>'
  }
  const sorted=slots.map(o=>rackChoice(g,o)).join('')
  const actions=sorted?'<div class="campJobs">'+sorted+'</div>':''
  if(!s.rack)return '<div class="campRack">'+title+
    line('Dry up to two trays. Oldest first.')+actions+'</div>'
  const {id,n}=s.rack,total=rackMinutes(id,n),left=rackLeft(g,s)
  const state=!left?'Ready to collect':s.until<=g.clock?'Paused · Add timber':duration(left)+' left'
  const label=items[id].name+(n>1?' × '+n:'')
  return '<div class="campRack"><div class="rackLoad">'+stamp(id,'food')+
    '<div>'+title+'<p>'+esc(label)+'</p><small>'+esc(state)+'</small></div></div>'+
    '<progress aria-label="'+esc(label)+'" value="'+(total-left)+'" max="'+total+'"></progress>'+
    (left?line('Leave it to dry. Putting the fire out pauses the rack.'):line('Pack it or store it in a nearby crate.'))+
    actions+'</div>'
}

function orders(g,row){
  const {s,reach}=row
  if(reach)return '<p class="campCaution">'+esc(reach)+'</p>'
  const quote=liftQuote(g,s)
  const all=workOrders(g,s)
  const rack=s.type==='fire'?rackPanel(g,s,all):''
  const jobs=rack?all.filter(job=>job.task!=='rack'&&job.task!=='dry'):all
  const ready=jobs.filter(o=>!o.reason&&o.task!=='strip').map(o=>button('campWork:'+o.key,o.label,o.icon||'craft')).join('')
  const dismantle=jobs.find(o=>o.task==='strip')
  const problems=jobs.filter(o=>o.reason).map(o=>line(o.label+' · '+o.reason)).join('')
  const move=quote.source?button('campLift:'+quote.source,
    phrase('camp.ledger.lift','Move intact · {cost} stamina',{cost:quote.cost}),'rotate'):''
  return rack+(ready||move?'<div class="campJobs">'+ready+move+'</div>':'')+
    (problems||quote.reason?'<div class="campCaution">'+problems+(quote.reason?line(quote.reason):'')+'</div>':'')+
    (dismantle?button('campWork:'+dismantle.key,dismantle.label,dismantle.icon,'campDismantle'):'')+
    (move?'<p class="campMoveNote">'+esc(phrase('camp.ledger.instructions',
      'Stay beside it and aim up to 3 m away. Rotate with {turn}, confirm with {use} or cancel with {back}.',
      {turn:keyName('turn'),use:keyName('place'),back:keyName('back')}))+'</p>':'')
}

const drawing=(g,s)=>stamp(s.type==='fire'&&s.until<=g.clock?'coldFire':s.type,'camp')
function card(g,row){
  const {s,where,reach}=row,{status,detail,extra,alert,value,max}=condition(g,row)
  const gauge=max?'<progress aria-label="'+esc(status)+'" value="'+Math.min(value,max)+'" max="'+max+'"></progress>':''
  return '<article class="campRecord'+(alert?' campUrgent':'')+'" aria-labelledby="campReadout">'+
    '<div class="campPicture" aria-hidden="true">'+drawing(g,s)+'</div>'+
    '<div class="campIdentity"><span>'+esc(where)+' · '+(reach?'Out of reach':'In reach')+'</span>'+
    '<h3 id="campReadout" tabindex="-1" aria-live="polite">'+esc(items[s.type].name)+'<small>'+esc(status)+'</small></h3>'+gauge+'</div>'+
    '<div class="campInfo">'+line(detail)+(extra||'')+orders(g,row)+'</div></article>'
}

function labelFor(g,s){
  if(defence(s)&&s.hp>0)return s.hp+' health'
  if(s.type==='collector')return Math.floor(s.litres)+' L ready'
  if(s.rack)return rackLeft(g,s)>0?s.until>g.clock?'Drying':'Paused':'Food ready'
  if(s.type==='fire')return s.until>g.clock?'Lit':'Cold'
  if(s.type==='plot')return s.ripe?'Ripe':'Growing'
  if(s.type==='stash')return crateNumber(g,s)
  return ''
}

function roster(g,rows,chosen){
  const title=phrase('camp.ledger.survey','Camp kit within {range} m',{range:24})
  const options=rows.map(({s,where})=>'<option value="'+esc(s.id)+'"'+(s===chosen?' selected':'')+'>'+
    esc([items[s.type].name,where,labelFor(g,s)].filter(Boolean).join(' · '))+'</option>').join('')
  const recent=rows.slice(0,5).map(({s,reach,where})=>{
    const caption=labelFor(g,s)
    return '<button type="button" data-do="campPick:'+esc(s.id)+'"'+pressed(s===chosen)+'>'+
      drawing(g,s)+'<span>'+esc(items[s.type].name)+'<small>'+esc(where+(caption?' · '+caption:reach?'':' · In reach'))+
      '</small></span></button>'
  }).join('')
  return '<aside class="campRoster"><label for="campPicker">'+esc(title)+'</label>'+
    '<select id="campPicker">'+options+'</select><div class="campNearby">'+recent+'</div></aside>'
}

function switcher(g,show){
  const count=g.shelter?.filter(s=>s.stage===1||s.stage===2).length
  return '<div class="campSwitch" role="group" aria-label="Shelter and camp">'+
    '<button type="button" data-do="campView:watch"'+pressed(!show)+'>Shelter watch'+
    (count?' <strong>Fire · '+count+'</strong>':'')+'</button>'+
    '<button type="button" data-do="campView:bench"'+pressed(show)+'>Camp workbench</button></div>'
}

export function campPanel(app,g){
  if(app.online?.dedicated)readings.set(app,{at:0,key:deskKey(g)})
  const watch=g.mode==='survival',show=!watch||app.data?.campView==='bench'
  let tabs=watch?switcher(g,show):''
  if(!show)return tabs+shelterPanel(g)
  if(watch&&!app.online?.dedicated){
    tabs+=campSearchPanel(g,app.data)
    if(surveyKit(g,app.data?.groundKit))return tabs
  }
  const rows=nearbyCamp(g)
  const selected=rows.find(r=>r.s.id===app.data?.campItem)||
    rows.find(r=>!r.reach&&r.s.id===g.prompt?.item?.id)||rows[0]
  if(!selected)return tabs+'<h3>Camp workbench</h3><p>Place camp kit from your backpack or come within 24 m of a camp. Work from beside the object.</p>'+
    '<div class="actions">'+button('pack','Backpack','pack')+'</div>'
  return tabs+'<section class="campDesk" aria-label="Camp workbench">'+roster(g,rows,selected.s)+card(g,selected)+'</section>'
}

const inCamp=app=>app.panelId==='journal'&&(app.group==='Shelter'||app.group==='Camp')
const readings=new WeakMap()
// Sample only while the guest is reading. A team mate can move a crate
// or douse a watch without changing this reader's pack. Avoid rebuilding
// the panel for every fractional litre or every incoming host frame.
function deskKey(g){
  return JSON.stringify([g.shelter,g.bag,Math.floor(g.clock),nearbyCamp(g).map(({s,reach})=>[
    s.id,s.p,s.u,s.hp,s.until,s.rack,s.rack&&Math.ceil(rackLeft(g,s)),Math.floor(s.litres*10),
    s.ripe,s.watered,s.created,s.crop,reach||liftQuote(g,s).reason,
    s.type==='stash'&&!reach&&[g.cache[s.id],g.storedExpiry[s.id],g.storedFabrics[s.id]]
  ])])
}

export function campChanged(app,time){
  if(!app.online?.dedicated||!inCamp(app))return false
  const prior=readings.get(app)
  if(!prior||time-prior.at<380)return false
  prior.at=time
  return prior.key!==deskKey(app.game)
}

export function campCommand(app,draw,cmd,k){
  if(!inCamp(app))return
  const g=app.game
  let target
  if(cmd==='campView'){
    if(g.mode!=='survival'||!['bench','watch'].includes(k))return
    app.data={...app.data,campView:k,groundKit:null,groundPlan:null}
    target='.campSwitch [aria-pressed=true]'
  }else{
    if(g.mode==='survival'&&app.data?.campView!=='bench')return
    if(cmd==='campSite'){
      if(app.online?.dedicated||g.mode!=='survival')return
      let type=k
      if(k==='guide'||k==='preview'){
        if(useCampSurvey(app,k))return
        type=app.data?.groundKit
        g.message('The site changed. Check the new preview.')
      }
      if(k==='close'){
        app.data={...app.data,groundKit:null,groundPlan:null}
        target='.campSearchLinks button'
      }else{
        if(!surveyKit(g,type))return
        app.data={...app.data,groundKit:type,groundPlan:campSurvey(g,type)}
        target='.groundReadout'
      }
    }else if(cmd==='campPick'){
      if(!nearbyCamp(g).some(r=>r.s.id===k))return
      app.data={...app.data,campItem:k}
      target='#campPicker'
    }else if(cmd==='campLift'){
      const s=liftItem(g,k)
      if(s&&app.startPlacement(s.type,k))return
      g.message('The site changed. Check your camp again.')
    }else if(cmd==='campWork'){
      const s=campTarget(g,k?.split('~')[1])
      if(s)app.data={...app.data,campItem:s.id}
      const order=s&&workOrders(g,s).find(o=>o.key===k&&!o.reason)
      if(app.online?.dedicated){
        if(!order)g.message('Check the job again')
        else if(!app.online.command({cmd:'campWork',k}))g.message('Wait for the host to reconnect')
        else if(order.crate)app.data.campItem=order.crate.id
      }else if(campWork(g,k)){
        if(order?.crate)app.data.campItem=order.crate.id
        app.save()
      }
      target='#campReadout'
    }else return
  }
  draw(app)
  const panel=document.getElementById('panel')
  const page=panel.querySelector('.journalPage')
  if(page&&cmd==='campView')page.scrollTop=0
  const focus=target&&panel.querySelector(target)
  focus?.focus({preventScroll:true})
  focus?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
}
