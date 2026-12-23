import {keyText} from './control-labels.js'
import {button,esc} from './icons.js'
import {albumTabs} from './album-tabs.js'

// Keep these directions consistent with the atlas even west and north
// of the origin. The actual visit uses the authored full-precision point.
function distance(value,positive,negative){
  return Math.abs(Math.round(value)).toLocaleString('en-US')+' m '+(value<0?negative:positive)
}

export function buildingAlbum(cards,id,inside=false,formations=true,districts=false){
  const active=cards.find(c=>c.id===id)??cards[0]
  const groups=new Map()
  for(const c of cards)if(!groups.has(c.group))groups.set(c.group,c.id)
  const options=Array.from(groups,([name,key])=>
    `<option value="${key}"${name===active.group?' selected':''}>${esc(name)}</option>`).join('')
  const strip=cards.filter(c=>c.group===active.group).map(c=>
    `<button class="tripThumb" data-do="buildingCard:${c.id}" aria-pressed="${c===active}">
      <img alt="" src="${inside?c.inside:c.picture}"><span>${esc(c.title)}</span></button>`).join('')
  const {point:[x,z],seed,title}=active
  const view=inside?'Inside':'Approach'
  return `<div class="tripSpread surveySpread buildingSpread">
    <div class="tripPage" aria-live="polite">
      <div class="tripPrint">
        <img alt="${esc(title)} · ${view}" src="${inside?active.inside:active.picture}">
        <div class="tripPlace">${view}<span>${cards.indexOf(active)+1} / ${cards.length}</span></div>
      </div>
      <div class="tripCopy"><h3>${esc(title)}</h3><p>${esc(active.text)}</p>
        <small>${esc(seed)} · ${distance(x,'E','W')} · ${distance(z,'S','N')}</small>
      </div>
    </div>
    <div class="tripAlbum">
      ${albumTabs('buildingCard',formations,true,districts)}
      <label class="surveySelect">Building type<span class="surveyPicker">
        <span class="surveyName" aria-hidden="true">${esc(active.group)}</span>
        <select id="buildingGroup">${options}</select></span></label>
      <div class="tripThumbnails" role="group" aria-label="${esc(active.group)}">${strip}</div>
    </div>
  </div>
  <div class="tripFooter buildingFooter">
    ${button('buildingView',inside?'View approach':'Look inside','postcard')}
    <p>Exploration · Separate save. <br>Use ${keyText('use')} to open the door.</p>
    ${button('buildingVisit:'+active.id,'Visit building','play','primary')}
  </div>`
}
