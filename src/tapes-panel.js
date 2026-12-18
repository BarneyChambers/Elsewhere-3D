import {cap} from './control-labels.js'
import {recordings,recording,noteTapes,tapeSource,carriedTapes,runTime,musicMuted} from './recordings.js'
import {stamp} from './inventory-art.js'
import {icon} from './icons.js'

export function shelf(g){
  noteTapes(g)
  const held=carriedTapes(g),count=recordings.filter(t=>g.deck.found&1<<t.index).length
  return {count,held,tape:held.find(t=>t.id===g.deck.id)||held[0]||recording(g.deck.id)}
}
function keys(d,canPlay){
  const control=(cmd,symbol,title,disabled=!canPlay)=>`<button type="button" class="key-${cmd}" data-do="deck:${cmd}" title="${title}" aria-label="${title}" ${disabled?'disabled':''}>${symbol}</button>`
  const loop='Repeat '+(d.repeat==='off'?'off':d.repeat==='one'?'track':'all')
  return `<div class="deckKeys">
    ${control('prev','❙◀','Previous tape')}
    ${control('toggle',d.playing?'❚❚':'▶',d.playing?'Pause tape':'Play tape')}
    ${control('next','▶❙','Next tape')}
    ${control('repeat',icon('rotate',16)+loop,loop,false)}
    <label>${icon('sound',18)}<input type="range" id="deckLevel" min="5" max="100" step="1" value="${Math.round(d.volume*100)}" aria-label="Tape level"></label>
  </div>`
}
export function deckPanel(app,g){
  const {held,tape:t}=shelf(g)
  const d=g.deck,active=!!held.length,at=t?.id===d.id?d.at:0
  app.deckActive=d.playing;app.deckTape=d.id;app.deckFrame=at
  const status=musicMuted(app.settings)?'Music muted in settings':
    d.playing?'Playing':active?at?'Paused':'Ready':'Find a tape'
  const duration=t?.duration||0
  const list=recordings.map(x=>{
    const source=tapeSource(g,x.id),known=d.found&1<<x.index
    const playing=d.playing&&t===x
    const hint=source?source:known?'Stored':'Missing'
    const title=(source?playing?'Pause ':'Play ':'')+x.name+' · '+(source||'Not carried')
    return `<button class="sleeve ${playing?'spinning':''} ${known?'':'missing'}" aria-label="${title}" title="${title}" ${source?'data-do="deck:'+x.id+'"':'disabled'}>
      ${stamp(x.id)}<span>${x.number} · ${hint}</span><strong>${x.name}</strong>
    </button>`
  }).join('')
  const tip='Search the tape tables in front gardens, car boots and Night Owl Radio shelves.'
  const none=`<div class="blankReel" aria-hidden="true"><div>ROAD TAPES</div><span>TYPE I &nbsp; • &nbsp; 60</span></div>`
  return `<section class="tapeShelf">
    <div class="tapeSide">
      <div class="tapeHero">
        ${t?stamp(t.id):none}
        <div class="vinylCredit">
          <small>${t?t.label:'Elsewhere · Nine recordings'}</small>
          <h3>${t?.name||'Side A'}</h3><b>${t?.artist||'No cassette loaded'}</b>
          <span>${t?.style||'Portable stereo'}</span>
          <p>${t&&active?t.note:tip}</p>
        </div>
      </div>
      <div class="hiFi ${d.playing?'playing':''}" id="stereo">
        <div class="cassette">
          <i></i><div class="sliderWindow"><b id="deckStrip" style="width:${duration?100*at/duration:0}%"></b></div><i></i>
        </div>
        <div class="readout"><span>${status}</span><b id="tapeTime">${runTime(at)}</b> / ${runTime(duration)}</div>
        <input id="deckSeek" type="range" aria-label="Tape position" max="${duration}" step=".1" value="${at}" ${active?'':'disabled'}>
        ${keys(d,active)}
      </div>
      <div class="deckGuide">${cap('music')} Play or pause ${cap('previousTape')} ${cap('nextTape')} Skip ${cap('tapes')} Tapes</div>
    </div>
    <div class="tapeGrid">${list}</div>
  </section>`
}
// Never replace the focused seek bar to advance the clock. A redraw is
// needed only on a new side or a change to the transport controls.
export function turnDeck(app,redraw){
  const g=app.game,d=g.deck
  if(app.deckFrame===d.at&&app.deckActive===d.playing&&app.deckTape===d.id)return
  if(app.deckActive!==d.playing||d.playing&&app.deckTape!==d.id)redraw(app)
  app.deckFrame=d.at;app.deckActive=d.playing;app.deckTape=d.id
  const t=recording(d.id),at=t&&tapeSource(g,t.id)?d.at:0
  const seeker=document.getElementById('deckSeek')
  if(!seeker)return
  if(!seeker.matches(':active'))seeker.value=at
  document.getElementById('deckStrip').style.width=(t?100*at/t.duration:0)+'%'
  document.getElementById('tapeTime').textContent=runTime(at)
}
export function tuneDeck(g,el){
  if(el.id==='deckLevel'){
    g.deck.volume=el.valueAsNumber/100
    return true
  }
  if(el.id!=='deckSeek')return false
  const {tape:t,held}=shelf(g)
  if(t&&held.length){
    g.deck.id=t.id
    g.deck.at=Math.max(0,Math.min(t.duration-.05,el.valueAsNumber))
  }
  return true
}
