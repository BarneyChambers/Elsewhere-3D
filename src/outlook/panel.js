import {button,esc,icon} from '../icons.js'
import {items} from '../items.js'
import {dist2} from '../geo.js'
import {relativePlace} from '../map-bearing.js'
import {clockText} from '../finds.js'
import {utilityCutoff} from '../household.js'
import {harvestTime} from '../fieldwork.js'
import {besidePost} from '../relief/posts.js'
import {canRelieve,sickLimit} from '../condition-guide.js'
import {firstExpiry,packAt} from '../food/freshness.js'
import {phrase} from '../message-format.js'
import {project,forecastHours,forecastModes,forecastKeys,packedFood} from './projection.js'

const label={health:'Health',warmth:'Warmth',water:'Water',food:'Food',energy:'Energy'}
const style={health:['#e8f2d1',''],warmth:['#ffbe65',''],water:['#7cdeff','5 4'],food:['#bcd985','10 3'],energy:['#e5b1ed','1 4']}
const modes={here:'Stay here',inside:'Go indoors',outside:'Walk outside'}
const advice={bleed:'Stop the bleeding with a dressing.',illness:'Use electrolyte salts or travel drops.',
  infection:'Treat the infection with salve or an inhibitor.',food:'Have a safe meal before you set out.',
  water:'Drink clean water or boil a bottle over a fire.',warmth:'Get inside or make a fire. Dry wet layers before travelling.',
  health:'Check your injuries and infection.'}
const note=s=>'<p class="note">'+esc(s)+'</p>'
const number=v=>v>0&&v<1?'≈0':String(Math.floor(v))
const date=t=>'Day '+(1+Math.floor(t/1440))+' · '+clockText(t)
const clock=(at,now)=>at<=now?'Now':clockText(at)
const gain=(n,label)=>'<b>'+(n>=0?'+':'')+esc(n)+'</b> '+label
const use=id=>button('outlookPack:'+id,'Check '+items[id].name,items[id].icon)
const entry=(time,what,hint)=>'<li><time>'+esc(time)+'</time><div><strong>'+esc(what)+'</strong>'+note(hint)+'</div></li>'

function trace(plan){
  const {rows,last,now,until,failed}=plan
  const x=t=>Math.round((t-now)/(until-now)*6000)/10,y=v=>120-v*1.1
  const grid=[0,25,50,75,100].map(v=>'<path d="M0 '+y(v)+'h600"/>').join('')+
    [0,150,300,450,600].map(v=>'<path d="M'+v+' 10v110"/>').join('')
  const lines=forecastKeys.map(key=>{
    const [ink,dash]=style[key]
    const d=rows.map(r=>x(r.at)+','+y(r.values[key]).toFixed(1)).join(' ')
    return '<polyline stroke="'+ink+'" stroke-dasharray="'+(dash||'none')+'" vector-effect="non-scaling-stroke" points="'+d+'"/>'
  }).join('')
  const death=failed?'<path stroke="#fe8468" stroke-width="2" d="M'+x(failed.at)+' 2v124"/>':''
  const ticks=[0,3,6,9,12].map(h=>'<span>'+clockText(now+h*60)+'</span>').join('')
  const keys=forecastKeys.map(k=>'<div><span style="color:'+style[k][0]+'">'+label[k]+'</span>'+
    '<strong>'+number(rows[0].values[k])+' → '+number(last.values[k])+'</strong></div>').join('')
  return '<div class="shiftChart"><div class="shiftTurns"><span>Now</span><span>'+esc(date(last.at))+'</span></div>'+
    '<svg viewBox="0 0 600 130" width="600" height="130" preserveAspectRatio="none" aria-hidden="true" fill="none">'+
    '<g stroke="#b7cac8" stroke-opacity=".19">'+grid+'</g><g stroke-width="2.5" stroke-linecap="round">'+lines+'</g>'+death+'</svg>'+
    '<div class="shiftTicks">'+ticks+'</div><div class="shiftNumbers">'+keys+'</div></div>'
}
function support(g,key){
  g=packAt(g)
  const target=key==='bleed'||key==='infection'?g[key]:key==='illness'?g.illness-sickLimit:100
  const ready=Object.keys(g.bag).filter(id=>canRelieve(g,items[id],key))
  const points=id=>Math.min(items[id][key],target)
  const soon=id=>firstExpiry(g.perishable[id])??Infinity
  const salty=id=>Number(g.water<12&&items[id].water<0)
  ready.sort((a,b)=>salty(a)-salty(b)||points(b)-points(a)||soon(a)-soon(b)||items[a][key]-items[b][key])
  if(ready.length)return use(ready[0])
  if(key==='warmth')return button('outlookCraft:fire','Campfire recipe','fire')
  if((key==='food'||key==='water')&&g.postRun?.stamps&&besidePost(g))return button('outlookStores','Visit counter','food')
  return ''
}

function alert(g,plan){
  const {failed,damage,low,minimum,now}=plan
  const note=damage?advice[damage.key]:low<18?'Warmth dips to '+number(low)+'. Plan a warm stop.':
    'Low point · '+number(minimum)+' health, '+number(low)+' warmth.'
  const title=failed?'Fatal · '+failed.reason+' by '+clockText(failed.at):damage?
    'Health may fall · '+clock(damage.at,now):'No health loss expected'
  const onset=failed&&damage?'Health starts falling '+(damage.at<=now?'now. ':'around '+clockText(damage.at)+'. '):''
  const lead=damage?support(g,damage.key):''
  return '<div class="shiftAlert'+(damage?' danger':'')+'">'+icon(damage?'cross':'clock',25)+
    '<div><strong>'+esc(title)+'</strong><p>'+esc(onset+note)+'</p></div>'+lead+'</div>'
}

function times(g,plan,food){
  const events=[]
  function add(at,text,hint){
    if(at>=plan.now&&at<=plan.last.at)events.push({at,text,hint})
  }
  for(const {key,at} of plan.events){
    if(!['food','water','warmth'].includes(key))continue
    add(at,phrase('food.reserve','{reserve} reaches zero',{reserve:label[key]}),advice[key])
  }
  const first=food.first
  if(first)add(first.at,items[first.id].name+' × '+first.n+' will spoil',first.cook?'Check recipes before eating.':'Eat first or move it into cold storage.')
  if(plan.heat)add(plan.heat,'Campfire goes cold','One timber gives seven more hours of heat.')
  if(g.torch)add(g.clock+g.charge/.31,'Torch runs out','Keep a cell or switch off the torch.')
  const cut=utilityCutoff(g,'water'),power=utilityCutoff(g,'power')
  add(cut,'Mains water ends','Three reserve bottles at each household sink.')
  add(power,'Mains power ends','Keep a battery for your fridge or connect a floor station.')
  let next
  for(const b of g.structures)if(b.type==='plot'&&(!next||harvestTime(next)>harvestTime(b)))next=b
  if(next)add(Math.max(plan.now,harvestTime(next)),'Harvest ready',relativePlace(g.p,next.p)+' · Leave room for produce and seeds.')
  if(!events.length)return ''
  return '<h3>Coming up</h3><ol class="shiftDates">'+events.sort((a,b)=>a.at-b.at).map(e=>
    entry(clock(e.at,plan.now),e.text,e.hint)).join('')+'</ol>'
}
function pantry(g,food){
  const {first,unsafe,spoiled}=food
  let action=''
  if(first)action=use(first.id)
  else if(g.bag.water)action=use('water')
  else if(g.bag.empty)action=use('empty')
  const detail=first?'<p>'+esc(items[first.id].name)+' × '+first.n+' · Use by '+date(first.at)+'</p>':''
  const caution=unsafe?note(unsafe+' unsafe portions excluded. Cook or purify them first.'):''
  return '<h3>Pack · '+food.portions+' ready portions</h3><p>'+gain(food.food,'food')+' · '+gain(food.water,'water')+'</p>'+
    note('Total before spoilage or overflow. Includes the water cost of salty food.')+detail+caution+
    (spoiled?note('Spoiled × '+spoiled+' · Turn waste into compost to speed up a crop.'):'')+
    '<div class="shiftActions">'+action+button('planMeal','Plan a meal','food')+
    (spoiled?button('outlookCraft:compost','Make compost','craft'):'')+'</div>'
}

function nearby(g){
  const post=g.postRun
  const closest=post?.posts.reduce((a,b)=>dist2(g.p,a.p)<=dist2(g.p,b.p)?a:b)
  return '<h3>Supply stops</h3>'+
    (closest?note('Nearest post · '+relativePlace(g.p,closest.p)+' · '+post.stamps+' stamps. One stamp buys a serving at the counter, even with a full pack.'):
      note('Raise a post outside. Trade supplies or carry a letter to earn stamps for water and meals.'))+
    '<div class="shiftActions">'+button('group:Posts','Relief posts','postcard')+
    button('outlookCraft:fire','Campfire recipe','fire')+
    button('group:Field','Local radio','radio')+'</div>'
}

export function outlookPanel(g,mode){
  const plan=project(g,forecastHours*60,mode)
  if(!plan)return note('Check again when you are back on the ground.')+button('planShift:back','Condition','back')
  const local=mode==='here'?'Stay awake here with your current cover.':
    mode==='outside'?'Walk unhurried on open ground in this area.':'Stay awake in a sheltered room.'
  const food=packedFood(g)
  const choice=forecastModes.map(k=>button('planShift:'+k,modes[k],null,k===mode?'active':'')
    .replace('<button ','<button aria-pressed="'+String(k===mode)+'" ')).join('')
  return '<section class="shiftPlan"><div class="shiftHead">'+button('planShift:back','Condition','back')+
    '<h3>Next '+forecastHours+' hours</h3></div>'+
    '<div class="shiftChoices" role="group" aria-label="Forecast activity">'+choice+'</div>'+
    '<p>'+esc(local)+'</p>'+alert(g,plan)+trace(plan)+
    note('Estimates use local weather and worn gear. No meals, rest, treatment, hostile encounters or shelter events. Times in game.')+
    '<div class="shiftBody"><div>'+pantry(g,food)+'</div><div>'+times(g,plan,food)+nearby(g)+'</div></div></section>'
}

export function skipWarning(g,minutes){
  const plan=project(g,minutes)
  if(!plan)return ''
  if(plan.failed)return '<p class="shiftSkip" role="alert">'+esc('This could be fatal · '+plan.failed.reason+' by '+clockText(plan.failed.at)+'.')+'</p>'
  if(plan.damage)return '<p class="shiftSkip">'+esc('Health may fall to '+number(plan.minimum)+'. '+advice[plan.damage.key])+'</p>'
  return ''
}
