import {button,esc,icon,identifier} from '../icons.js'
import {keyName} from '../key-bindings.js'
import {clockText} from '../finds.js'
import {relativePlace} from '../map-bearing.js'
import {items} from '../items.js'
import {readableDistance} from '../geo.js'
import {phrase} from '../message-format.js'
import {cashLimit,dispatch,signedLetter,stages,stock,cardTitle,signedRun} from './dispatches.js'
import {printCard} from './prints.js'
import {calendar,dayAt,day,lastCard,postLimit,stampWindow} from './book.js'
import {postDesk,supplies,redirect} from './work.js'
import {skipWarning} from '../outlook/panel.js'
import {groundSketch} from '../ground-sketch.js'
import {canSurvey} from './survey.js'
import {yardFor,yardOpening} from './yard.js'
import {yardPrint} from './yard-print.js'

const date=n=>'Day '+dayAt(n)+' · '+clockText(n)
const small=t=>'<p class="note">'+esc(t)+'</p>'
const choice=(ref,text,ico,active,n)=>button('postView:'+ref,text,ico,active?'active':'',
  n==null?'':'<small>· '+n+'</small>').replace('<button ',active?'<button aria-current="page" ':'<button ')
const deskName=(b,post)=>post===b.posts[0]?'Home':'Road'
const jobNumber=b=>(b?.count||0)%stages
const info=(label,value)=>'<div><small>'+esc(label)+'</small><b>'+esc(value)+'</b></div>'

function register(b){
  const count=b?.count||0
  const seals=Array.from({length:stages},(_,i)=>{
    const row=i<jobNumber(b)&&b.log.at(i-jobNumber(b))
    const glyph=row?.method==='road'?'path':row?.method==='relief'?'clock':row?.method==='yard'?'craft':'box'
    return '<span class="'+(row?'sealed':i===jobNumber(b)?'due':'')+'">'+(row?icon(glyph,20):i+1)+'</span>'
  }).join('')
  return '<div class="reliefSeals" aria-hidden="true">'+seals+'</div>'+
    '<small>Card '+(1+Math.floor(count/stages))+' · '+jobNumber(b)+' of '+stages+' signed</small>'
}

function letter(b,job){
  const n=b?.count||0
  return '<article class="reliefLetter"><div class="reliefMast">'+icon('postcard',26)+'<b>'+esc(cardTitle(n))+'</b>'+
    '<span>№ '+String(n+1).padStart(3,'0')+'</span></div>'+printCard(Math.floor(n/stages))+'<h3>'+esc(job.title)+'</h3>'+
    '<p>'+esc(job.letter)+'</p>'+register(b)+'</article>'
}

function actionLabel(w){
  switch(w.action){
    case 'start':return 'Raise home pennant'
    case 'move':return 'Move home post here'
    case 'stores':return 'Send '+supplies(w.load)
    case 'yard':return (w.id?'Bring ':'Use ')+supplies(w.load)
    case 'gather':return 'Gather '+items[w.material].name+(w.amount?' × '+w.amount:'')
    case 'carry':return 'Carry the dispatch'
    case 'deliver':return w.newSite?'Deliver and raise a post':'Deliver at this post'
    case 'return':return 'Withdraw dispatch'
    case 'relief':return 'Cover a shift'
    case 'draw':return 'Collect '+items[w.id].name
    case 'serve':return w.food?'Eat a bowl of beans · +'+w.food+' food':'Drink a mug · +'+w.water+' water'
  }
}

function offer(w,ico,primary=false){
  const price=w.cost?'−'+w.cost:w.change?'+'+w.change:''
  const note=[w.minutes?w.minutes+' min':'',price?price+(Math.abs(w.cost||w.change)===1?' stamp':' stamps'):''].filter(Boolean).join(' · ')
  const row=button('postView:'+w.key,actionLabel(w),ico,primary&&!w.reason?'primary':'',note?'<small>'+esc(note)+'</small>':'')
  if(!w.reason)return row
  return '<div class="reliefUnavailable">'+row.replace('<button ','<button disabled ')+small(w.reason)+'</div>'
}

const search=(g,d)=>canSurvey(g,d)?button('postSurvey:find','Find clear ground','path'):''

function survey(g,plan){
  const action=!plan?'<p role="status">No clear spot found on these short walks. Try another stretch of dry ground away from buildings and water.</p>':
    groundSketch(g,plan)+(plan.metres?
      button('postSurvey:mark','Guide me there','path','primary')+
      small(g.marker?'Replaces the current pin. Find it in Return trips.':'This marks a spot on your map. Walk there and check Posts again.'):
      button('postSurvey:face','Face this spot','path','primary')+small('You can review the site before raising a pennant.'))
  return '<h3>Ground check</h3>'+action+choice('request','Back to request','back')
}

function first(g,d){
  return '<h3>One post or an open road</h3>'+
    '<p>Help the high street, the ferry and a radio loft reopen. Each sends a signed card after seven handovers. Bring goods here or take a dispatch to another stop.</p>'+
    '<p>Face clear ground outside. The pennant goes two metres ahead, just to your right. Return for stamps, supplies and a letter from the district.</p>'+
    offer(d.offers[0],'camp',true)+search(g,d)+small('Optional · One handover a day. Missed days keep the same request.')
}

function sites(g,b){
  return b.posts.map(s=>'<div class="reliefPlace"><div><small>'+deskName(b,s)+' · '+esc(relativePlace(g.p,s.p))+
    '</small><h3>'+identifier(s.name)+'</h3></div>'+button('postPin:'+s.no,'Map','map')+'</div>').join('')+
    small('The home post stays put. Your three most recent road stops keep their pennants. See Home and crew on the map.')
}

function onRoad(g,d,b){
  const w=d.offers[0],left=Math.max(0,stampWindow-Math.floor(g.clock)+calendar(b,b.letter.sent))
  const target=phrase('post.range','{n} m from {name} · Need {min} m',{n:w.metres,name:d.origin.name,min:d.job.metres})
  return '<h3>'+esc(target)+'</h3><p>Travel in any direction. Get out on dry ground, face a clear spot and raise a new pennant. You can also use a post far enough away.</p>'+
    small(left>=w.minutes?'Deliver within '+left+' min for a second stamp. Allow '+w.minutes+' min to sign.':'The express window has closed. You can still deliver for one stamp.')+
    offer(w,'postcard',true)+search(g,d)+button('map','View delivery ring','map')+
    offer(d.offers[1],'back')+small(d.near?'Withdrawing keeps the request. Take it up again at a post.':
      'Stranded? Withdraw to keep the request. You can then move your home post to clear ground here in '+redirect+' min. You keep your stamps.')
}

function request(g,d,b){
  if(d.origin)return onRoad(g,d,b)
  const move=d.offers.find(w=>w.action==='move')
  const last=b.log.at(-1)
  if(d.until||move){
    const where=move?'<h3>Visit a pennant</h3>'+sites(g,b)+offer(move,'camp')+search(g,d):''
    const outcome=last&&d.until?'<h3>Signed · '+esc(last.place)+'</h3><p>'+esc(last.method==='road'?dispatch(b.count-1).road:
      last.method==='relief'?'The crew caught up while you kept watch.':last.method==='yard'?
        yardFor(b.count-1).reply:dispatch(b.count-1).home)+'</p>'+
      small('Next handover · '+date(d.ready)):''
    const thanks=d.until&&b.count%stages===0?(b.count%signedRun===0?
      '<h3>All three cards signed</h3><p>The line is open. Continue with a fresh round tomorrow.</p>':'')+
      choice('book','Read the signed card','postcard'):''
    return outcome+thanks+where+(!move?choice('stores','Spend stamps','coins'):'')
  }
  const options=d.offers.filter(w=>w.action==='stores')
  const carry=d.offers.find(w=>w.action==='carry'),late=d.offers.find(w=>w.action==='relief')
  return '<h3>On the road · '+d.job.metres+' m</h3>'+offer(carry,'path',true)+
    small('Raise a post at least '+d.job.metres+' m away for a stamp. Deliver within three hours to earn two.')+
    '<h3>Supply this post</h3>'+options.map(w=>offer(w,'box')).join('')+
    (yardFor(b.count)?choice('yard','Work locally · '+yardFor(b.count).title,'craft',false,'1 stamp'):
      small('The work yard opens after '+yardOpening+' handovers.'))+
    (late?offer(late,'clock')+small('No goods required. This clears the request without earning stamps.'):
      small('Short of supplies? A shift opens here on '+date(d.ready+day)+'.'))
}

function workSlip(b,yard){
  return '<article class="reliefLetter"><div class="reliefMast">'+icon('craft',25)+
    '<b>Work yard</b><span>№ '+String(b.count+1).padStart(3,'0')+'</span></div>'+
    yardPrint(yard)+'<h3>'+esc(yard.title)+'</h3><p>'+esc(yard.task)+'</p>'+
    register(b)+'<small>Next up · '+esc(yardFor(b.count+1).title)+'</small></article>'
}

function yardPanel(g,d,b,yard){
  const raw=yard.id,made=yard.prepared,need=yard.loads[0][raw]
  const n=g.bag[raw]||0,m=g.bag[made]||0
  const prices='<div class="reliefPrices">'+info(items[raw].name,n+' / '+need)+info(items[made].name,m+' / 1')+'</div>'
  const gather=d.offers.find(w=>w.action==='gather')
  const guide=gather?offer(gather,'tree')+small('One gathering trip per square each day. This leaves the handover open.'):
    n<need&&!m?button('group:Trades','Check ground in Trades','tree'):''
  const open=d.origin?small('Finish or withdraw the dispatch to work here.')+choice('request','See dispatch','postcard'):
    d.until?small('Next shift · '+date(d.ready)):!d.near?choice('sites','Return to a post','pin'):
    d.offers.filter(w=>w.action==='yard').map(w=>offer(w,'craft')).join('')
  return '<h3>Work a shift · 1 stamp</h3><p>The crew will cover “'+esc(d.job.title)+
    '”. Choose one load. This signs today’s handover.</p>'+prices+open+guide+
    small('Timber and matches cost one stamp each in Stores. A full bottle or tin costs two.')
}

function reserve(d,b){
  const service=d.near?'<h3>At the counter</h3>'+small('Eat or drink here. No pocket space needed.')+
    '<div class="reliefStock">'+d.offers.filter(w=>w.action==='serve').map(w=>offer(w,w.food?'food':'drop')).join('')+'</div>':''
  return service+'<h3>Supply chest · '+b.stamps+' / '+cashLimit+' stamps</h3>'+
    small('Collect one item at a time at any relief post. Spend before you reach the limit.')+
    (d.near?'<div class="reliefStock">'+d.offers.filter(w=>w.action==='draw').map(w=>offer(w,'box')).join('')+'</div>':
      '<p>Return to a post to collect supplies.</p>'+stock.map(([id,cost])=>info(items[id].name,cost+' stamps')).join(''))
}

function reply({index,road,relief}){
  return '<article class="reliefLetter"><div class="reliefMast">'+icon('postcard',24)+'<b>Signed card '+(index+1)+
    ' · '+esc(cardTitle(index*stages))+'</b></div>'+printCard(index,true)+'<p>'+esc(signedLetter(road,relief,index))+'</p>'+
    '<small>'+road+' on the road · '+(stages-road-relief)+' supplied · '+relief+' shifts</small></article>'
}

function letters(b){
  const last=lastCard(b),earlier=[1,2].map(n=>lastCard(b,n)).filter(Boolean)
  const page=(last?reply(last):small('The district writes back after seven handovers. The work you choose changes its letter.'))+
    (earlier.length?'<details><summary>Earlier cards · '+earlier.length+'</summary>'+earlier.map(reply).join('')+'</details>':'')
  return page+'<h3>Post book · '+b.count+' signed · '+esc(readableDistance(b.distance))+' carried</h3>'+
    b.log.slice().reverse().map((r,i)=>{
      const job=dispatch(b.count-i-1)
      const yard=r.method==='yard'&&yardFor(b.count-i-1)
      const note=yard?yard.title+' · '+supplies(yard.loads[r.load])+' · '+yard.reply:
        r.method==='road'?readableDistance(r.metres)+' · '+job.road:r.method==='stores'?
        supplies(job.loads[r.load])+' · '+job.home:'You stood in for the crew.'
      const at=calendar(b,r.at)
      return '<article class="reliefRow"><small>'+(at<0?'Earlier post':date(at))+' · '+identifier(r.place)+'</small><h4>'+esc(job.title)+'</h4><p>'+esc(note)+'</p></article>'
    }).join('')
}

function confirm(g,b,d,w){
  let note=''
  const counter=w.action==='serve'
  if(counter)note='Finish it here. The dishes stay at the post.'
  if(w.action==='move')note='This moves your home pennant. Your road posts and progress will stay where they are.'
  if(w.action==='carry')note='Go at least '+d.job.metres+' m in any direction. The dispatch stays in the post book and takes no pocket space.'
  if(w.action==='yard')note='This signs today’s handover. The crew will handle '+d.job.title+'.'
  if(w.action==='gather')note='This uses the daily gathering trip on this square. You keep the materials until you sign.'+
    (g.clock%day+w.minutes>=day?' This pick counts towards tomorrow.':'')
  if(w.action==='return')note='You lose the express window on this trip. No payment. You can start the request again.'
  if(w.newSite&&b.posts.length===postLimit)note='The road pennant at '+b.posts[1].name+' will be folded up.'
  const held=g.bag[w.material]||0
  const spend=w.load?Object.entries(w.load).map(([id,n])=>info(items[id].name,g.bag[id]+' → '+(g.bag[id]-n))).join(''):
    w.action==='gather'?info(items[w.material].name,held+' → '+(held+w.amount)):''
  const stamps=b&&(w.cost||w.reward)?info('Stamps',b.stamps+' → '+(b.stamps+w.change-(w.cost||0))):''
  const serving=counter?['food','water'].filter(k=>w[k]).map(k=>
    info(k,Math.floor(g[k])+' → '+Math.floor(Math.min(100,g[k]+w[k])))).join(''):''
  return '<h3>'+esc(actionLabel(w))+'</h3>'+(w.place?'<p>'+identifier(w.place.name)+'</p>':'')+
    '<div class="reliefPrices">'+spend+stamps+serving+(w.minutes?info('Finish',date(Math.floor(g.clock)+w.minutes)):'')+'</div>'+
    (note?'<p>'+esc(note)+'</p>':'')+
    (w.reward>w.change?small('Your stamp book is full. Extra stamps will be lost.'):'')+
    (w.minutes?skipWarning(g,w.minutes)||small('World time passes. Exposure, injuries and hunger continue.'):'')+
    button('postWork:'+w.key,'Confirm'+(w.minutes?' · '+w.minutes+' min':''),'check','primary')+
    choice(w.action==='draw'||counter?'stores':w.action==='yard'||w.action==='gather'?'yard':'request','Back','back')
}

export function postPanel(g,view,plan){
  const d=postDesk(g),b=g.postRun
  if(!d)return small('Relief posts are available on foot in Survival.')
  const pending=d.offers.find(w=>w.key===view&&!w.reason),job=d.job||dispatch(0)
  const yard=yardFor(b?.count),slip=yard&&(view==='yard'||pending?.action==='yard'||pending?.action==='gather')
  const nav=b?'<nav class="reliefTabs" aria-label="Relief posts">'+choice('request','Request','postcard',!view||view==='request')+
    (yard?choice('yard','Yard','craft',slip):'')+
    choice('stores','Stores','coins',view==='stores',b.stamps)+choice('sites','Posts','pin',view==='sites',b.posts.length)+
    choice('book','Letters','book',view==='book')+'</nav>':''
  const active=view==='survey'&&canSurvey(g,d)?survey(g,plan):pending?confirm(g,b,d,pending):!b?first(g,d):view==='stores'?reserve(d,b):view==='sites'?sites(g,b):
    view==='book'?letters(b):slip?yardPanel(g,d,b,yard):request(g,d,b)
  const receipt=g.messages.at(-1)
  const status=receipt?.group==='relief'&&receipt.until>g.time?'<p role="status" class="reliefStatus">'+esc(receipt.text)+'</p>':''
  const instruction=phrase('post.reach','Face the post and press {use} or open {journal} → Posts beside the flag.',{use:keyName('use'),journal:keyName('journal')})
  const next=d.until?'<h3 class="reliefNext">Next request</h3>':''
  return '<div class="reliefDesk">'+nav+status+'<div class="reliefSpread"><div>'+next+(slip?workSlip(b,yard):letter(b,job))+small(instruction)+
    '</div><section class="reliefOptions">'+active+'</section></div></div>'
}
