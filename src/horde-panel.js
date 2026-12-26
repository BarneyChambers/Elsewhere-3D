import {button,esc,icon,identifier} from './icons.js'
import {cap} from './control-labels.js'
import {armedVehicle} from './mount-core.js'
import {carName} from './motor-record.js'
import {isPedal} from './cycles/catalogue.js'
import {hordeAmmo} from './field-kit.js'
import {profiles,knownProfile,profileName,waveLimit} from './horde-rules.js'
import {courierCourse,courierStop} from './horde-courier.js'
import {breakoutLane,escaped,escapeTarget,escapeRadius,escapeSplit,escapeMethods,openingDirection,signalNames} from './horde-breakout.js'
import {splitTime} from './horde-timing.js'
import {dist,readableDistance} from './geo.js'
import {attemptComparison,replaySet} from './replay-start.js'
import {seriesLength,challengeNames,challengeProgress,direction,pursuitNote,roundRestriction,roundOrder,roundTime,stage,
  bonusMet,bonusAmmo,earned,radius,deadline,streakTarget} from './horde-series.js'

const number=n=>n.toLocaleString('en')
const roundName=row=>challengeNames[row.choice]
function growth(){
  const bars=Array.from({length:seriesLength},(_,i)=>{
    const height=waveLimit('build',i+1)/waveLimit('build',seriesLength)*25
    return '<rect x="'+i*10+'" y="'+(25-height)+'" width="9" height="'+height+'"/>'
  })
  return '<div class="hordeGrowth" aria-hidden="true"><svg viewBox="0 0 99 25" preserveAspectRatio="none">'+
    bars.join('')+'</svg><span>R1 · 25</span><span>R5 · 125</span><span>R10 · 250</span></div>'
}
export function hordeSettings(profile,military=false){
  const key=knownProfile(profile)?profile:'standard'
  if(military)return '<p class="note">Standard pace · This opening brings all 250 infected.</p>'
  const options=Object.entries(profiles).map(([id,{name}])=>
    '<option value="'+id+'"'+(id===key?' selected':'')+'>'+name+'</option>').join('')
  return '<div class="hordePace"><label for="hordeProfile">Horde pace</label>'+
    '<select id="hordeProfile" aria-describedby="paceHint">'+options+'</select>'+
    '<p class="note" id="paceHint" role="status">'+profiles[key].hint+'</p>'+growth()+'</div>'
}

function paceNote(r){
  if(!r.profile)return ''
  const extra=r.profile==='practice'?' · 75% speed · Times in game seconds':''
  return '<p class="note">'+profileName(r)+extra+' · Up to '+waveLimit(r.profile,r.number+1)+' next round</p>'
}
const shapes={
  hold:{name:'Close ring',points:[[10,19],[16,10],[28,6],[40,10],[46,19],[44,30],[34,38],[22,38],[12,30]]},
  clock:{name:'Rear column',points:[[28,24],[24,29],[32,29],[20,34],[28,34],[36,34],[16,39],[24,39],[32,39],[40,39]]},
  chain:{name:'Twin packs',points:[[14,24],[7,27],[19,29],[12,32],[5,35],[42,24],[49,27],[37,29],[44,32],[51,35]]}
}

// A diagram of the preferred approach, relative to the player's facing.
// Text names every approach so a narrow or enlarged menu can hide it.
function formationIcon(id){
  const y=id==='hold'?21:14
  return '<svg viewBox="0 0 56 44" width="56" height="44" aria-hidden="true">'+
    '<path fill="currentColor" d="M28 '+(y-7)+'l5 12-5-3-5 3z"/>'+
    '<g fill="var(--warm)">'+shapes[id].points.map(([x,z])=>'<circle cx="'+x+'" cy="'+z+'" r="2.15"/>').join('')+'</g></svg>'
}

function courierChoice(g,unavailable){
  const site=!unavailable&&courierCourse(g)
  if(!site)return '<p class="note"'+(unavailable?' role="status"':'')+'>Courier needs a clear route and room for the horde. '+
    'Choose Stay here, move to an open street on foot and return to Round results.</p>'
  const {home,pickup}=site
  const where=readableDistance(dist(home,pickup))+' '+direction(home,pickup)
  return '<button type="button" class="choice courierChoice" data-do="nextRound:courier">'+
    '<svg viewBox="0 0 56 44" width="56" height="44" aria-hidden="true" fill="none" stroke-width="2">'+
    '<path stroke="currentColor" d="M8 33V10M8 10h10v7H8M35 19h14v13H35zM42 19v5"/>'+
    '<path stroke="var(--warm)" d="M22 14h21l-5-5M31 29H13l5 5M43 14l-5 5M13 29l5-5"/></svg>'+
    '<span><strong>Courier · '+where+'</strong><small>'+roundOrder('courier')+
    ' Atlas travel or noclip cancels an unfinished delivery.</small></span>'+
    '<span class="launch">Start '+icon('arrow',16)+'</span></button>'
}

function breakoutControls(){
  const call=cap('call'),horn=cap('horn')
  const signal=call===horn?'Call, honk or ring '+call:'Call '+call+' or use the horn or bell '+horn
  return signal+'. Sprint '+cap('sprint')+' or board '+cap('use')+' and accelerate '+cap('gas')+'.'
}
function getawayTip(g){
  // Reuse the actual interaction choice, including its facing and reach
  // checks, rather than suggesting an unoccupied vehicle behind a wall.
  const v=!g.driving&&g.prompt?.action==='car'&&g.prompt.item
  if(!v||g.vehicles[v.id]!==v||v.tumble||v.rolling||v.hp<=0||!v.fuel&&!isPedal(v))return ''
  const name=esc(carName(v)),heading=openingDirection([0,0],v.u)
  return '<small>'+name+' faces '+heading+' · '+(v.tip?'Use '+cap('use')+' to lift and ride it '+escapeRadius+' m to record a recovery.':
    'Call before boarding for a running start.')+'</small>'
}
function breakoutChoice(g,unavailable){
  const exit=!unavailable&&breakoutLane(g)
  if(!exit)return '<p class="note"'+(unavailable?' role="status"':'')+'>Breakout needs room to run. '+
    'Choose Stay here and face down a long open street on foot or in a working road vehicle.</p>'
  return '<button type="button" class="choice breakoutChoice" data-do="nextRound:breakout">'+
    '<svg viewBox="0 0 56 44" width="56" height="44" aria-hidden="true" fill="none" stroke-width="2">'+
    '<path stroke="currentColor" d="M28 28V4M21 11l7-7 7 7M11 17a18 18 0 1 0 34 0" stroke-linecap="round"/>'+
    '<g fill="var(--warm)"><circle cx="17" cy="24" r="2.4"/><circle cx="39" cy="24" r="2.4"/>'+
    '<circle cx="22" cy="32" r="2.4"/><circle cx="34" cy="32" r="2.4"/></g></svg>'+
    '<span><strong>Breakout · Opening '+openingDirection(g.p,exit)+'</strong><small>'+roundOrder('breakout',g.round.number+1)+
    ' '+breakoutControls()+' Retry while infected remain.</small>'+getawayTip(g)+'</span>'+
    '<span class="launch">Start '+icon('arrow',16)+'</span></button>'
}

function choices(g,online,noApproach){
  const n=g.round.number+1,profile=g.round.profile
  return '<section class="hordeOffers" aria-labelledby="challengeHeading"><h3 id="challengeHeading">Optional challenges · Round '+n+'</h3>'+
    '<p class="note">Clear for one point per infected. Meet the extra goal for double points and up to '+bonusAmmo+' ammo next round.</p>'+
    '<div class="stack">'+Object.entries(shapes).map(([id,{name}])=>{
      const task=roundOrder(id,n,waveLimit(profile,n))
      return '<button type="button" class="choice" data-do="nextRound:'+id+'">'+formationIcon(id)+
        '<span><strong>'+challengeNames[id]+'</strong><small>'+name+' · '+task+'</small></span>'+
        '<span class="launch">Start '+icon('arrow',16)+'</span></button>'
    }).join('')+(online?'':breakoutChoice(g,noApproach==='breakout')+courierChoice(g,noApproach==='courier'))+
    '</div><p class="note">Approaches adapt to the terrain. A smaller wave can lower the streak target.</p></section>'
}

const method=r=>signalNames[r.signal]+' → '+escapeMethods[r.by]+(r.lifted?' · Lifted bike':'')
function breakoutResult({number,breakout:b,duration}){
  const splits=b.runs.map(r=>method(r)+' '+escapeSplit(r.seconds))
  if(b.timeouts)splits.push(b.timeouts+' timed out')
  if(b.attempt)splits.push('Last escape unfinished')
  if(duration!==undefined&&!b.timeouts&&!escaped(b,number))splits.push('Wave ended before the last escape')
  return [b.runs.length+'/'+escapeTarget(number)+' escapes',...splits].join(' · ')
}

// Compare like with like. A sprint into a parked motorcycle and a horn
// at speed can both finish on that bike, but have different start costs.
function escapeComparison(history){
  const runs=history.at(-1).breakout?.runs
  if(!runs?.length||!bonusMet(history.at(-1)))return ''
  const best=runs.reduce((a,b)=>a.seconds<=b.seconds?a:b)
  for(let i=history.length-2;i>=0;i--){
    const row=history[i],same=row.breakout?.runs.filter(r=>r.by===best.by&&r.signal===best.signal&&r.lifted===best.lifted)
    if(!same?.length||!bonusMet(row))continue
    const prior=Math.min(...same.map(r=>r.seconds))
    return '<p class="note">Fastest '+method(best)+' this round · '+escapeSplit(best.seconds)+
      ' vs '+escapeSplit(prior)+' in round '+row.number+'</p>'
  }
  return ''
}

function escapeRecords(history){
  const best=new Map()
  for(const row of history)if(row.breakout&&bonusMet(row))for(const run of row.breakout.runs){
    const previous=best.get(run.by)
    if(!previous||previous.seconds>run.seconds)best.set(run.by,{...run,round:row.number})
  }
  if(!best.size)return ''
  const methods=Object.entries(escapeMethods)
  return '<strong>Breakout records · '+best.size+'/'+methods.length+' methods</strong>'+
    '<small>Fastest escapes in bonus wins shown below</small><dl class="escapeRecords">'+
    methods.map(([id,label])=>{
      const r=best.get(id)
      return '<div><dt>'+label+'</dt><dd>'+(r?escapeSplit(r.seconds)+'<small>'+
        (r.lifted?'Lifted bike':signalNames[r.signal])+' · Round '+r.round+'</small>':'No record')+'</dd></div>'
    }).join('')+'</dl>'
}

function result(row){
  switch(row.choice){
    case 'clock':return 'Target '+roundTime(deadline(row.number))
    case 'hold':return 'Farthest '+Math.ceil(Math.sqrt(row.extent))+' m of '+radius(row.number)+' m'
    case 'chain':return 'Best '+row.best+' of '+streakTarget(row.number,row.size)
    case 'breakout':return breakoutResult(row)
    case 'courier':return {pickup:'Dispatch uncollected',return:'Dispatch collected · Return unfinished',
      delivered:'Dispatch delivered',missed:'Left the course'}[row.leg??row.delivery?.leg]
    default:return 'Best streak '+row.best
  }
}
function splits(row){
  const t=row.timing
  if(!t)return ''
  const health=Math.max(1,Math.round(t.health))
  const near=t.near===undefined?'':' · First within 5 m at '+splitTime(t.near)
  const hit=t.hit===undefined?'Unhurt':'First damage at '+splitTime(t.hit)
  const final=t.final===undefined?'':' · Last '+t.left+' took '+roundTime(row.duration-t.final)
  return '<small class="roundSplits"><svg width="45" height="5" viewBox="0 0 100 5" preserveAspectRatio="none" aria-hidden="true">'+
    '<rect width="100" height="5" fill="var(--line)"/><rect width="'+health+'" height="5" fill="currentColor"/></svg>'+
    health+' HP left · '+hit+near+final+'</small>'
}
function advice(row){
  if(row.breakout&&!bonusMet(row))return row.breakout.timeouts?
    'If a pursuer keeps up, throw a lure behind you after calling or line up a ride before you signal.':
    'Leave one infected alive until all escapes are complete. You can use the same pursuer more than once.'
  const t=row.timing
  if(!t)return ''
  if(row.duration-t.final>=6&&row.duration-t.final>=row.duration*.15)
    return 'With three or fewer left, watch the compass. After six seconds without a kill it points to the nearest distant pursuer.'
  if(t.health<70&&row.peak>=3)
    return 'Make room to reload before the next group closes in. You can walk while reloading a gun. Sprinting cancels it.'
  return ''
}
function ledger(s){
  if(!s?.history.length)return ''
  const rows=s.history.slice().reverse().map(row=>{
    const challenge=row.choice!=='standard'
    return '<li><b>'+row.number+'</b><span><strong>'+roundName(row)+'</strong> · '+row.size+' down in '+roundTime(row.duration)+
      '<small class="note">'+result(row)+' · Peak of '+row.peak+' within 5 m</small>'+splits(row)+'</span>'+
      '<span class="orange">+'+earned(row)+(challenge?'<small>'+(bonusMet(row)?'Bonus won':'Base only')+'</small>':'')+'</span></li>'
  })
  const hint=advice(s.history.at(-1))
  return '<details class="hordeHistory"><summary>Round history · Last '+rows.length+'</summary>'+
    escapeRecords(s.history)+(hint?'<p class="note">'+hint+'</p>':'')+'<ol>'+rows.join('')+'</ol></details>'
}
function metric(value,name){
  return '<div><dt>'+name+'</dt><dd>'+value+'</dd></div>'
}
function receipt(g){
  const r=g.round,s=r.series,row=s?.history.at(-1)
  const done=stage(r.number),set=Math.ceil(r.number/seriesLength)
  const heading='<div class="split"><p class="note">Horde · '+identifier(g.seed)+(r.siege?' · Siege':'')+'</p>'+
    '<span class="tiny">Set '+set+' · '+done+' / '+seriesLength+'</span></div>'
  if(!row)return heading+'<p>'+r.size+' infected cleared'+(r.duration===undefined?'':' in '+roundTime(r.duration))+'.</p>'
  const progress=Array.from({length:seriesLength},(_,i)=>'<i'+(i<done?' class="won"':'')+'></i>').join('')
  const outcome=row.choice==='standard'?'':bonusMet(row)?' · Bonus won':' · Bonus missed'
  const points=s.history.reduce((sum,h)=>sum+earned(h),0)
  const finished=done===seriesLength?'<p class="setFinish">'+(s.history.length===seriesLength?
    number(points)+' points this set. ':'')+'Save here or continue. The next set keeps your score and resets the targets.</p>':''
  return heading+'<div class="roundTrack" aria-hidden="true">'+progress+'</div>'+
    '<dl class="roundStats">'+metric(r.size,'Infected down')+metric(roundTime(row.duration),'Clear time')+
    metric('+'+earned(row),'Points')+metric(number(s.points),'Run total')+'</dl>'+
    '<p><strong>'+roundName(row)+outcome+'</strong> · '+result(row)+' · Peak of '+row.peak+' within 5 m</p>'+
    finished+escapeComparison(s.history)+ledger(s)
}

function replayChoice(g){
  const start=replaySet(g)
  if(!start)return ''
  return '<details class="hordeReplay"><summary>Replay the opening · '+identifier(start.town)+'</summary>'+
    '<p class="note">Keep this survivor and score in Saved games. A separate survivor starts round one on the same map, '+
    'at the original start, with the same outfit, fresh supplies and zero points.</p>'+
    button('saveReplay','Save and replay','rotate')+'</details>'
}

export function hordeResults(g,saveStatus='',online=false,noApproach=false){
  const r=g.round,reason=roundRestriction(g)||(noApproach==='vehicle'&&'No room for that horde. Choose Stay here and move to an open street. Your vehicle and score are intact.')
  const won=bonusMet(r.series?.history.at(-1))
  const comparison=attemptComparison(g)
  const gear='New rounds restore health and needs, refill to at least '+hordeAmmo+' ammo'+
    (g.testKit?' and five grenades':'')+'.'+(armedVehicle(g)?' This mount also reloads.':'')+
    (won?' Bonus ammo tops up to '+bonusAmmo+' if there’s room.':'')
  return receipt(g)+paceNote(r)+(comparison?'<p class="note">'+esc(comparison)+'</p>':'')+
    '<p class="note">'+(reason||gear)+'</p>'+saveStatus+
    '<div class="actions">'+button('home','Save and quit','save')+button('resume','Stay here','compass')+
    (reason?'':button('nextRound','Next horde','skull','primary'))+'</div>'+
    '<p class="note">Keep this survivor and score. After staying here or reloading, press '+cap('back')+' and choose Round results to return.</p>'+
    (online?'':replayChoice(g))+
    (reason?'':choices(g,online,noApproach))
}

export function hordePause(g){
  if(g.mode!=='horde'||g.benchmark)return ''
  const r=g.round,s=r.series
  if(r.cleared)return button('victory','Round results & next horde','skull')+paceNote(r)
  const order=s?roundOrder(s.choice,r.number,r.size):'Defeat all infected'
  const stop=courierStop(s?.delivery)
  const pending=s?.breakout&&!escaped(s.breakout,r.number)
  const bearing=stop?(dist(g.p,stop)<.5?'At stop':readableDistance(dist(g.p,stop))+' '+direction(g.p,stop)):pending?'':pursuitNote(g)
  const progress=[challengeProgress(g),bearing].filter(Boolean).join(' · ')
  const lure=pending&&!g.driving&&g.bag?.lure?' After calling, throw a lure behind you with '+cap('lure')+
    ' to shake off pursuers or buy time to lift a bike.':''
  const escape=pending?'<p class="note">'+breakoutControls()+' Stay outside the ring for the final second.'+lure+
    ' Signal again after a timeout. Atlas travel or noclip resets the current escape.</p>':''
  return '<div class="hordePause"><strong>Round '+r.number+' · '+g.horde.count+' left · '+number(s?.points||0)+' points</strong>'+
    '<p class="note">'+esc(order)+(progress?' · '+esc(progress):'')+'</p>'+escape+paceNote(r)+ledger(s)+'</div>'
}

// A remotely triggered blast can kill the player and the last infected
// between simulation ticks. The crowd counter then still shows the last
// live frame. Consult the actors once here, preserving travel checkpoints.
export function roundDown(g){
  const r=g.round
  const left=g.dead&&g.enemies.length?
    g.enemies.reduce((n,z)=>n+Number(z.hp>0),g.horde.unplaced?.length||0):r.remaining??g.horde.count
  return Math.max(0,Math.min(r.size,r.size-left))
}

export function hordeFinal(g,down){
  const r=g.round,s=r.series
  if(g.mode!=='horde'||!s)return ''
  const bonus=s.choice==='standard'?'':roundName(s)+' · '+result({...s,number:r.number,size:r.size})+' · '
  const outcome=r.cleared?'':down!==r.size?'No points for an unfinished round.':'Survive the last takedown to score.'
  const t=s.timing,compare=r.number===1&&g.runStart?.previous?.opening
  const hit=t?.hit===undefined||compare?'':'First damage at '+splitTime(t.hit)+' · '
  const pressure=t?.near===undefined?'':'First within 5 m at '+splitTime(t.near)+' · Peak of '+s.peak+' · '
  return (outcome?'<p class="note">'+hit+pressure+bonus+outcome+'</p>':'')+
    '<p>Final score · <strong>'+number(s.points)+' points</strong> from cleared rounds</p>'+ledger(s)
}
