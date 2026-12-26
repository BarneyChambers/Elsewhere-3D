import {button,esc,icon,identifier} from './icons.js'
import {cap} from './control-labels.js'
import {readableDistance,pad2} from './geo.js'
import {modes} from './play-glossary.js'
import {outfits} from './survivor.js'
import {outfits as occupations} from './professions.js'
import {items} from './items.js'
import {airframes} from './airframes.js'
import {savedTrip} from './postcards.js'
import {atlasPosition} from './atlas-bridge.js'
import {journeyName,rulesSummary} from './world-rules.js'
import {utilityReport} from './household.js'
import {relayDefence,relayParts,relayStages,missionRules,needsRelayPart} from './mission-rules.js'
import {nightWatch,watchSeconds} from './night-watch.js'
import {roundTime} from './horde-series.js'
import {profileName} from './horde-rules.js'
import {hordeFinal,roundDown} from './horde-panel.js'
import {localEndStatus,recentHits} from './after-action.js'
import {attemptComparison,replaySource} from './replay-start.js'

const number=n=>n.toLocaleString('en')
const time=seconds=>Math.floor(seconds/60)+':'+pad2(seconds%60)
const searches=n=>number(n)+(n===1?' search':' searches')

function runLine(g){
  const preset=g.mode==='survival'&&g.rules?journeyName(g.rules):g.mode==='horde'&&g.round.siege?'Siege':''
  const kit=g.testKit?'Playtest kit':g.postcard?'Postcard supplies':'Standard kit'
  const pace=g.mode==='horde'&&g.round.profile&&profileName(g.round)+(g.round.profile==='practice'?' · 75% speed · Game time':'')
  const label=[preset,pace,outfits[g.outfit],kit].filter(Boolean).join(' · ')
  return '<div class="split"><p class="note">'+esc(modes[g.mode][0])+' · '+identifier(g.seed)+'</p>'+
    '<p class="note">'+esc(label)+'</p></div>'
}

function progress(g,down){
  if(g.mode==='horde'){
    const r=g.round
    if(r.cleared)return 'Round '+r.number+' cleared'+(r.duration===undefined?'':' in '+roundTime(r.duration))+' · Died between rounds'
    // Freeze the round clock before the fall, even after a reload.
    const seconds=Math.max(0,Math.floor(g.deathTime-r.start))
    return 'Round '+r.number+' · Survived '+time(seconds)+' · '+down+' of '+r.size+' infected down'
  }
  const m=g.mission,a=g.partner
  if(g.mode!=='survival')return ''
  if(m?.phase===relayStages.complete){
    if(a?.settled)return 'Relay restored · Recovered the pack with '+a.name
    return 'Relay restored'+(a?.joined?' · '+a.name+' joined you':'')
  }
  if(m?.phase===relayStages.answer)return 'Signal held · The broadcast went unanswered'
  if(m?.phase===relayStages.defend)return 'Relay defence · '+Math.max(0,Math.ceil(m.timer))+' s left to hold the signal'
  if(g.nightfall){
    const watch=nightWatch(g)
    if(watch?.evening===0)return 'Nightfall · '+time(watchSeconds(g,watch))+' until '+(watch.night?'dawn':'sunset')
  }
  if(!m)return ''
  const missing=relayParts.filter(id=>needsRelayPart(g,id))
  return missing.length?'Relay still needed '+missing.map(id=>missionRules.relay.parts[id].request).join(' and '):
    'Fuse and battery secured · Ready to broadcast'
}

function tally(g){
  const stats=g.stats,down=g.mode==='horde'&&roundDown(g),goal=progress(g,down),comparison=attemptComparison(g)
  return (goal?'<p><strong>'+esc(goal)+'</strong></p>':'')+
    '<p class="note">'+(g.mode==='horde'?'':stats.kills+' infected down · ')+
    readableDistance(stats.distance)+' on foot · '+searches(stats.searched)+'</p>'+
    hordeFinal(g,down)+(comparison?'<p class="note">'+esc(comparison)+'</p>':'')
}

// Mention a missed opportunity only when the item really was in the pack.
// Multiple simultaneous needs retain their full fatal cause above this line.
const care={
  'Blood loss':[['bandage','kit','fieldPad','rescueRoll'],'Stop bleeding with a dressing before travelling.'],
  Dehydration:[['water','soda'],'Drink before your water runs out. Purify dirty water over a fire.'],
  Starvation:[['beans','crackers'],'Carry a ready meal and eat before setting out.'],
  Exposure:[['tea','heatPouch'],'Get out of the water and warm up indoors or near a lit fire.'],
  Illness:[['tonic','travelDrops'],'Cook risky food and use electrolyte salts when sickness sets in.'],
  Infection:[['serum','salve'],'Use an inhibitor or herbal salve. Bring infection down to zero to stop it growing.']
}
function nextTime(g,cause,hit){
  switch(cause){
    case 'Infected attack':
      if(g.bag.lure)return 'Throw a noise lure with '+cap('lure')+' to draw pursuers away before they surround you.'
      return 'Dodge with '+cap('dodge')+' to get clear. With your hands free, face the attacker and hold '+cap('guard')+' to block.'
    case 'Raider gunfire':return 'Break sight behind a wall. Back away during a warning before the crew opens fire.'
    case 'Aircraft impact':return airframes[hit?.source]?.rotor?
      'Climb clear of the rooftops before turning. Slow your descent near the ground.':
      'Level the wings and ease the descent before touching down.'
    case 'Caught in the fire':return 'Leave burning ground immediately. Flames keep hurting you after the first hit.'
    case 'Caught in an explosion':return 'Give the blast more room. A solid wall can shield you.'
  }
  const advice=cause.split(' · ').filter(k=>Object.hasOwn(care,k)).map(k=>care[k])
  if(!advice.length)return ''
  const [supplies,hint]=advice.find(([ids])=>ids.some(id=>g.bag[id]))||advice[0]
  const id=supplies.find(id=>g.bag[id])
  return hint+(id?' In your pack · '+esc(items[id].name)+' × '+g.bag[id]+'.':'')
}

const directions=['ahead','front right','right','rear right','behind','rear left','left','front left']
function hitName(h,showCause=true){
  const name=h.cause==='Infected attack'?occupations[h.source]?.role:
    h.cause==='Aircraft impact'?airframes[h.source]?.name:items[h.source]?.name
  const direction=Number.isFinite(h.angle)?directions[(Math.round(h.angle*4/Math.PI)+8)%8]:''
  const range=h.range==null?'':h.range<1?'under 1 m':readableDistance(h.range)
  return [name||(showCause&&h.cause),range,direction].filter(Boolean).join(' · ')
}

// The dot is relative to the camera at contact. Keep each earlier hit
// separate as the survivor can turn between them. The text also names
// the direction and both health readings, independent of colour.
function bearing(hit){
  if(!Number.isFinite(hit?.angle))return ''
  const x=24+Math.round(Math.sin(hit.angle)*17),y=24-Math.round(Math.cos(hit.angle)*17)
  return '<svg class="hitBearing" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">'+
    '<circle cx="24" cy="24" r="17" stroke="currentColor" fill="none"/>'+
    '<path d="M24 15l6 15-6-3-6 3z" fill="currentColor"/>'+
    '<circle cx="'+x+'" cy="'+y+'" r="5" fill="var(--warm)" stroke="var(--ink)" stroke-width="2"/></svg>'
}

function hitHealth({before,after}){
  const health=n=>n>0&&n<.1?'&lt;0.1':String(+n.toFixed(1))
  return '<span>'+health(before)+' → '+health(after)+' health'+
    '<svg class="hitHealth" viewBox="0 0 100 4" width="100" height="4" aria-hidden="true">'+
    '<rect width="100" height="4" fill="var(--line)"/>'+
    '<rect width="'+before.toFixed(2)+'" height="4" fill="var(--warm)"/>'+
    '<rect width="'+after.toFixed(2)+'" height="4" fill="currentColor"/></svg></span>'
}

function moments(g,hits){
  const notes=g.mode==='survival'?g.records.slice(-3).filter(n=>!n.text.startsWith('Arrived in ')):[]
  const s=g.stats,made=[s.built&&number(s.built)+' built or repaired',s.crafted&&number(s.crafted)+' crafted',
    s.driven&&readableDistance(s.driven)+' driven',s.cycled&&readableDistance(s.cycled)+' cycled',
    s.motorcycled&&readableDistance(s.motorcycled)+' by motorbike'].filter(Boolean)
  const rules=g.mode==='survival'&&g.rules?utilityReport(g)+' · '+rulesSummary(g.rules):''
  const pin=g.runStart?.point
  const rows=hits.map(h=>{
    const ago=g.deathTime-h.at
    return '<li><span>'+(h.after===0?'Fatal':ago<1?'&lt;1 s before':Math.floor(ago)+' s before')+'</span>'+
      '<span>'+esc(hitName(h))+'</span>'+hitHealth(h)+'</li>'
  })
  return '<details class="runNotes"><summary>'+(hits.length?'Recent hits & run details':'Run details')+'</summary>'+
    (rows.length?'<ol aria-label="Last hits in this session">'+rows.join('')+'</ol>':'')+
    (made.length?'<p>'+made.join(' · ')+'</p>':'')+
    '<p class="note">Final position · '+atlasPosition(...g.p)+'</p>'+
    (pin?'<p class="note">Starting pin · '+atlasPosition(...pin)+'</p>':'')+
    notes.map(n=>'<p class="note">Day '+n.day+' · '+esc(n.time)+' · '+esc(n.text)+'</p>').join('')+
    (rules?'<p class="note">'+esc(rules)+'</p>':'')+'</details>'
}

function restartChoice(code,name,glyph,note){
  return '<button type="button" class="choice" data-do="'+code+'">'+icon(glyph,24)+
    '<span><strong>'+name+'</strong><small>'+esc(note)+'</small></span></button>'
}

function restarts(g){
  const start=replaySource(g,globalThis.GAME_FILES?.trips)
  const label=start?.postcard?savedTrip(g)?.title||'Original postcard':start?.visit?'Same encounter':start?.point?'Same pin':'Same starting point'
  const reset=g.mode==='horde'?' Round one, zero points.':''
  return '<p class="note"><span id="slotEnd" role="status">'+localEndStatus(g)+'</span> '+
    'Other saves stay intact. A downloaded backup opens as a separate copy.</p>'+
    '<p>Keep the map, mode, rules and starting outfit. Start with fresh equipment and no progress.'+reset+'</p>'+
    (start?'':'<p class="note">This save has no matching start to replay.</p>')+
    '<div class="runChoices">'+button('quit','Main menu','back')+
    (start?restartChoice('replayStart','Replay start','rotate',label+' · '+start.town):'')+
    restartChoice('retry','New survivor','dice',g.postcard?'Random settlement · Standard supplies':'Roll a random settlement')+'</div>'
}

export function deathReport(g,online){
  const hits=online?[]:recentHits(g),fatal=hits.at(-1)?.after===0?hits.at(-1):null
  const cause=g.deathCause||'Health depleted',suggestion=nextTime(g,cause,fatal)
  const floor=g.space.metro(g.p,g.y)
  const location=floor?(floor.tunnel?'Metro tunnel':'Underground'):!g.pilot&&!g.helm&&!g.flight&&g.street
  const where=[g.date,location,fatal&&hitName(fatal,false)].filter(Boolean).join(' · ')
  return runLine(g)+'<div class="runOverview"><div><div class="hitSummary">'+bearing(fatal)+
    '<div><h3 id="runCause">'+esc(cause)+'</h3><p class="note">'+esc(where)+'</p></div></div>'+
    (suggestion?'<p>'+suggestion+'</p>':'')+'</div><div>'+tally(g)+'</div></div>'+
    (online?'<div class="actions">'+button('quit',online.host&&!online.durable?'End session':'Main menu','back')+'</div>':
      moments(g,hits)+restarts(g))
}

export function signalReport(g,online,receipt=''){
  const a=g.partner,comparison=attemptComparison(g)
  return runLine(g)+'<p>Day '+g.day+' · '+esc(g.date)+' · You held the signal for '+relayDefence.seconds+
    ' seconds. A supply pack is waiting near the mast.</p>'+
    (a?'<p>“'+esc(a.name)+' here. I’m at '+esc(a.post.name)+'. If you can hear me, bring water.”</p>':'')+
    (comparison?'<p class="note">'+g.stats.kills+' infected down · '+searches(g.stats.searched)+'</p>'+
      '<p class="note">'+esc(comparison)+'</p>':'')+
    (online?'':'<p class="note">The relay is restored. Keep playing or save this survivor and continue later.</p>')+receipt+
    '<div class="actions">'+(online?'':button('home','Save and quit','save'))+
    button('resume',a?'Follow the signal':'Keep surviving','arrow','primary')+'</div>'
}
