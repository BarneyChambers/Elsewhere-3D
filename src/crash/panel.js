import {carName,registration} from '../motor-record.js'
import {esc,button,icon} from '../icons.js'
import {crashes,pileUp} from './record.js'
import {chainCards,chainPins} from './pile-up.js'
import {trialControls} from './workshop.js'
import {canRematch} from './rematch.js'
import {comparisonControls,laneCondition,laneNames,reading,rematchNote,rematchResult} from './rematch-panel.js'
import {positionName,slopes,strips} from './trial.js'
import {describe,kmh,reelSummary,signedTime,tilt} from './playback.js'
import {timeline} from './lineup.js'

export function replayLink(g){
  const list=crashes(g)
  if(!list.length)return ''
  const c=list[0]
  return `<button type="button" class="cutLink" data-do="motors:replay0">
    ${icon('clock',19)}<strong>Impact replay</strong>
    <span>${esc(carName(c.bike))} · ${Math.round(c.kg)} kg · ${kmh(c.contact.car.speed)}</span>
    <b>View ${list.length>1?list.length+' clips':'clip'} →</b></button>`
}

function stats(label,id,value){
  return `<div><dt>${label}</dt><dd data-reading="${id}">${value}</dd></div>`
}
function comparison(list,selected,study){
  if(list.length<2)return ''
  return `<div class="cutRack" aria-label="Previous impacts">${list.map((c,i)=>{
    const {incoming,after,metres}=reelSummary(c)
    return `<button type="button" data-do="motors:replay${i}" aria-pressed="${i===selected}">
      <b>${study?laneNames[i]:c.trial?'Test '+(i+1):i===0?'Latest':'−'+i} · ${esc(carName(c.bike))} · ${Math.round(c.kg)} kg</b>
      ${study?`<span>${esc(laneCondition(study,i))}</span>`:''}
      ${c.trial?`<span>${esc(carName(c.car))} · ${strips[c.trial.road]} · ${slopes[c.trial.grade][0]} · ${c.trial.angle}° · ${positionName(c.trial.offset)}</span>`:''}
      <span>${(incoming*3.6).toFixed(1)} → ${kmh(after)} · ${metres.toFixed(1)} m</span></button>`
  }).join('')}</div>`
}

export function jumpButtons(line){
  return line.jumps.map(([title,t])=>`<button type="button" data-moment="${t}" aria-pressed="${!t}">${title}</button>`).join('')
}

function liveCards(list,study){
  return `<div class="cutLive cutCard" role="group" aria-label="Synchronized bike readings">
    ${list.map((cut,i)=>`<div class="cutRow">
      <small>${i+1} · ${Math.round(cut.kg)} kg · <span data-phase></span></small>
      <b>${study?laneNames[i]:esc(carName(cut.bike))}</b>
      ${study?`<span>${i===2?reading(study.choice):'Hit · '+kmh(cut.contact.car.speed)}</span>`:''}
      <span data-travel></span>
      <span class="cutBar" aria-hidden="true"><i></i></span>
      <span data-speed></span>
    </div>`).join('')}
  </div>`
}

export const replayCuts=(g,book)=>book.rematch?.list||book.trials||crashes(g)

export function replayPanel(g,book){
  const {rematch:study,replay:index}=book,list=replayCuts(g,book),cut=list[index]
  if(!cut)return
  const {car,bike}=cut.contact
  const group=!!book.together&&list.length>1,line=timeline(group?list:[cut])
  const cameras=['Pair','Bike','Car','Track']
  const scene=!study&&!cut.trial&&pileUp(cut)
  if(scene)cameras.push('Pile-up')
  if(list.length>1)cameras.push('Together','Paths')
  const {after,metres}=reelSummary(cut)
  const label=study?[carName(cut.car),carName(cut.bike)].join(' · '):
    cut.trial?'Private strip · No damage to your vehicles':[cut.place,'Day '+cut.day,cut.surface].filter(Boolean).join(' · ')
  return `<section class="cutRoom motorBook${group?' cutGroup':''}" aria-label="Impact replay">
    <div class="cutTitle">
      <div><b>${study?'Street vs strip':cut.trial?'Impact tests':'Impact replay'}</b><small>${esc(label)}${study?` · <span data-lane="${laneNames[index]}">${group?'Same contact point':laneNames[index]}</span>`:''}</small></div>
      <div>
        ${study?button('motors:sourceHit','Back to replay','back'):
    !cut.trial&&canRematch(cut)?button('motors:matchHit','Test this hit','car','primary'):''}
        ${button('motors:done','Motor book','back','quiet')}
      </div>
    </div>
    ${study?comparisonControls(study):cut.trial?trialControls(book,cut):''}
    <div class="cutGrid">
      <div class="cutMain">
        <div class="cutView">
          <canvas id="cutModel" tabindex="0" width="640" height="360" aria-label="Recorded vehicles. Drag or press arrow keys to rotate."></canvas>
          ${list.length>1?`<div class="cutTags" aria-hidden="true">${list.map((c,i)=>`<span>${i+1}${study?' · '+laneNames[i]:`<span> · ${Math.round(c.kg)} kg</span>`}</span>`).join('')}</div>`:''}
          <span class="cutScale" hidden></span>
          ${scene?chainPins(scene):''}
          <span class="cutCounter"><b data-reading="action">${describe(cut,0)}</b><span data-reading="clock">0.00 s</span></span>
          <span class="cutMessage" role="status" hidden></span>
        </div>
        <div class="cutTools" role="group" aria-label="Camera">
          ${cameras.map(v=>`<button type="button" data-camera="${v}" aria-pressed="${v===(group?'Together':'Pair')}">${v}</button>`).join('')}
          ${list.length>1?'<button type="button" data-cut="follow" aria-pressed="false" hidden>Follow pairs</button>':''}
          ${scene?'<button type="button" data-cut="all" hidden>Play from start</button>':''}
          <button type="button" data-cut="reset">Reset view</button>
        </div>
      </div>
      ${list.length>1?liveCards(list,study):''}
      ${scene?chainCards(scene):''}
      <div class="cutSolo cutCard">
        <div class="cutCar"><small>Car · ${esc(registration(cut.car))}</small><b>${esc(carName(cut.car))}</b>
          <dl>${stats('Speed','car',kmh(car.speed))}${stats('Condition','health',Math.round(car.hp)+'%')}</dl></div>
        <div class="cutBike"><small>Bike · ${Math.round(cut.kg)} kg</small><b>${esc(carName(cut.bike))}</b>
          <dl>${stats('Speed','bike',kmh(bike.speed))}${stats('Tilt','lean',tilt(bike))}${stats('Travel','path','0.00 m')}${stats('Condition','frame',Math.round(bike.hp)+'%')}</dl></div>
        <div class="cutResult"><small>Speed across impact</small>
        <strong>${(car.speed*3.6).toFixed(1)} → ${kmh(after)}</strong>
        <span>${cut.ended==='At rest'?'Rest':'Recorded'} · ${metres.toFixed(2)} m in ${cut.end.toFixed(2)} s</span></div>
      </div>
    </div>
    <div class="cutTime">
      <button type="button" data-cut="play">Play</button>
      <label>Speed <select aria-label="Playback speed"><option value=".25">¼×</option><option value=".5" selected>½×</option><option value="1">1×</option></select></label>
      <input type="range" step="1" min="${Math.round(line.from*1000)}" max="${Math.round(line.end*1000)}" value="0" aria-label="Time from impact" aria-valuetext="Impact">
    </div>
    <div class="cutTools cutMarks" role="group" aria-label="Jump to moment">
      ${jumpButtons(line)}
      <span>${group?'Bikes centred · bars show distance':'Drag to rotate · dots every 0.1 s'}</span>
    </div>
    ${study?rematchResult(study):''}
    ${scene?'<p class="cutLegend">The numbers show the order of first contact. Car marks a direct hit. Via 1 means bike 1 struck that bike. Select a number above to watch that moment.</p>':''}
    ${comparison(list,index,study)}
    <p>${study?rematchNote(study):cut.trial?'Each run starts with empty, undamaged vehicles. The driver coasts after impact. Choose Compare three to test a superbike, bicycle and sidecar with the same car.':'Last three solo impacts this session. The camera shows the two vehicles on a measured grid. The track view includes their full paths.'}</p>
  </section>`
}
