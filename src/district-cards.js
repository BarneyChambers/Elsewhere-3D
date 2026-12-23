import {button,esc,icon} from './icons.js'
import {albumTabs} from './album-tabs.js'

// A card and its two photographs share a registered, walkable arrival.
// A time toggle changes which new visit starts. It cannot edit a save.
export function districtKey(card,midnight){
  return card.id+(midnight?'-night':'')
}

export function districtAlbum(cards,id,midnight,formations,buildings){
  const active=cards.find(c=>c.id===id)??cards[0]
  const groups=new Map()
  for(const c of cards)if(!groups.has(c.region))groups.set(c.region,c.id)
  const options=Array.from(groups,([name,key])=>
    `<option value="${key}"${name===active.region?' selected':''}>${esc(name)}</option>`).join('')
  const stops=cards.filter(c=>c.region===active.region)
  const clock=midnight?'Midnight':'Noon'
  const photo=c=>midnight?c.night:c.picture
  const strip=stops.map(c=>`<button class="tripThumb" data-do="districtCard:${c.id}" aria-pressed="${c===active}">
    <img alt="" src="${photo(c)}"><span>${esc(c.title)}</span></button>`).join('')
  return `<div class="tripSpread surveySpread buildingSpread districtSpread">
    <div class="tripPage" aria-live="polite" aria-atomic="true">
      <div class="tripPrint">
        <img alt="${esc(active.title)} · ${clock}" src="${photo(active)}">
        <div class="tripPlace">${clock}<span>${stops.indexOf(active)+1} / ${stops.length}</span></div>
      </div>
      <div class="tripCopy"><h3>${esc(active.title)}</h3><p>${esc(active.text)}</p>
        <small>${icon('pin',16)}<bdi lang="${active.lang}" dir="auto">${esc(active.street)} · ${esc(active.town)}</bdi></small>
      </div>
    </div>
    <div class="tripAlbum">
      ${albumTabs('districtCard',formations,buildings,true)}
      <label class="surveySelect">Region<span class="surveyPicker">
        <span class="surveyName" aria-hidden="true">${esc(active.region)}</span>
        <select id="districtGroup">${options}</select></span></label>
      <div class="tripThumbnails" role="group" aria-label="${esc(active.region)}">${strip}</div>
    </div>
  </div>
  <div class="tripFooter buildingFooter">
    ${button('districtTime',midnight?'Show noon':'Show midnight',midnight?'clear':'clock')}
    <p>Exploration · Separate save<br>Time stays at ${clock.toLowerCase()}.</p>
    ${button('districtVisit:'+districtKey(active,midnight),'Walk here','play','primary')}
  </div>`
}
