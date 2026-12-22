import {keyText} from './control-labels.js'
import {esc,button} from './icons.js'

// Profiles include the floor under an arch and the free surface of water.
// Each section stops at the edge of the surveyed analytical interior.
function sectionBounds(card){
  const {rows,span}=card
  const low=Math.min(...rows.map(r=>card.volume?Math.min(r[1],r[4]):r[1]))-2.1*(card.spacing??0)
  const high=Math.max(...rows.map(r=>Math.max(r[0],r[3]??r[0],card.volume?r[4]:r[0])))
  // The drawing spans 576 units across and 137 units from its
  // lowest to highest sample. The SVG keeps this ratio at every zoom.
  const factor=137*span/(576*Math.max(high-low,.01))
  const scale='Vertical scale ×'+factor.toFixed(factor<.1?3:2)
  return {low,high,scale}
}

export function sectionArt(card){
  const {rows,span,title}=card
  const {low,high,scale}=sectionBounds(card)
  const y=h=>(178-137*(h-low)/Math.max(high-low,.01)).toFixed(1)
  const coordinates=rows.map(([h],i)=>[i*6,y(h)].join(',')).join(' ')
  let rock='',surface='',geology=''
  for(let i=1;i<rows.length;i++){
    const l=6*(i-1),r=6*i,a=rows[i-1],b=rows[i]
    if(a[2]!=null&&b[2]!=null)rock+='<polygon points="'+[l,y(a[1]),l,y(a[2]),r,y(b[2]),r,y(b[1])].join(' ')+'"/>'
    if(a[3]!=null&&b[3]!=null)surface+='<polygon points="'+[l,y(a[1]),l,y(a[3]),r,y(b[3]),r,y(b[1])].join(' ')+'"/>'
  }
  if(card.volume){
    const previous=rows.map((r,i)=>[i*6,y(r[4])].join(',')).join(' ')
    const fill=[]
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i]
      const ink=a[4]+b[4]>a[0]+b[0]?'#c66755':'#317166'
      const poly=[6*(i-1),y(a[0]),6*i,y(b[0]),6*i,y(b[4]),6*(i-1),y(a[4])].join(' ')
      fill.push('<polygon fill="'+ink+'" opacity=".73" stroke="'+ink+'" stroke-width=".4" points="'+poly+'"/>')
    }
    geology='<g data-change="cut-and-fill">'+fill.join('')+'<polyline fill="none" stroke="#9c372b" stroke-width="1.5" stroke-dasharray="4 3" points="'+previous+'"/></g>'
  }
  if(card.beds){
    const colours={limestone:'#b5b9ac',sandstone:'#d58e64',basalt:'#636674',shale:'#7d7b87',granite:'#b49a88'}
    const line=n=>rows.map((r,i)=>[i*6,y(Math.max(low,Math.min(r[1]-r[5],r[4]+n*card.spacing)))].join(',')).join(' ')
    const contacts=[]
    for(let n=-10;n<12;n++){
      const colour=colours[card.beds[(n%4+4)%4]]
      const belt=line(n)+' '+line(n+1).split(' ').reverse().join(' ')
      contacts.push('<polygon fill="'+colour+'" stroke="'+colour+'" stroke-width=".8" points="'+belt+'"/>')
    }
    let marker=''
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i]
      if(a[4]<a[1]-a[5]&&b[4]<b[1]-b[5]&&Math.min(a[4],b[4])>low)
        marker+='M'+(i-1)*6+','+y(a[4])+'L'+i*6+','+y(b[4])
    }
    geology='<g data-geology="beds">'+contacts.join('')+'<path stroke="#a3322b" stroke-width="2.3" d="'+marker+'"/></g>'
  }
  const axis=card.cross?'Across':'Along'
  return `<svg role="img" aria-label="${esc(title)} · Distance ${span} m · Elevation ${low.toFixed(1)} to ${high.toFixed(1)} m · ${scale}" viewBox="0 0 576 216" xmlns="http://www.w3.org/2000/svg" style="width:100%;display:block;background:#f3eedb">
    <path d="M0 42H576M0 87H576M0 132H576M0 177H576M288 28V185" stroke="#d7caad" stroke-dasharray="4 4" fill="none"/>
    <polygon points="0,185 ${coordinates} 576,185" fill="${card.beds?'#dec092':'#bd7949'}"/>
    ${geology}
    <polyline points="${coordinates}" stroke="#5e3d27" stroke-width="2" fill="none"/>
    <g stroke="#192f35" fill="#192f35">${rock}</g>
    <g stroke="#5d9aaf" fill="#5d9aaf">${surface}</g>
    <g font-family="monospace" font-size="14" fill="#3c5555"><text x="10" y="20">Elevation ${high.toFixed(1)} m</text><text x="564" text-anchor="end" y="20">${axis} · Distance ${span} m</text>
    <text x="10" y="206">${low.toFixed(1)} m</text><text x="227" text-anchor="middle" y="206">${scale}</text><text x="564" text-anchor="end" y="206">Vertical range ${(high-low).toFixed(1)} m</text></g>
  </svg>`
}

export function landformAlbum(cards,model,profile=false){
  const active=cards.find(t=>t.model===model)??cards[0]
  const id=active.model
  const family=new Map()
  for(const c of cards)if(!family.has(c.family))family.set(c.family,c)
  const group=cards.filter(t=>t.family===active.family)
  const strip=group.map(t=>
    `<button class="tripThumb" data-do="surveyCard:${t.model}" aria-pressed="${t===active}">${t.picture?'<img alt="" src="'+t.picture+'">':sectionArt(t)}<span>${esc(t.title)}</span></button>`).join('')
  const familyChoices=Array.from(family.values(),t=>
    `<option value="${t.model}"${t.family===active.family?' selected':''}>${esc(t.heading)}</option>`).join('')
  const image=active.picture&&!profile
  const dune=id==='barchan-dune'
  const description=dune?'Wind pushes sand up the gentle windward slope (stoss). Sand spills down the steep, sheltered slip face. The two tips of the crescent point downwind.':active.text
  const note=dune?'One steady wind · Limited sand · Little vegetation':active.needs.join(' · ')
  const detail=image?note:sectionBounds(active).scale+' relative to distance · ×1 shows the true slope.'
  // A family with one site needs context, not a second copy of its photo.
  const list=group.length===1?
    `<div class="surveyOnly"><small>One site · ${esc(active.heading)}</small>
      <h3>${esc(active.title)}</h3><p>${esc(active.change)}</p>
      <small>${esc(active.processes.join(' · '))}</small></div>`:
    `<div class="tripThumbnails" role="group" aria-label="Formations">${strip}</div>`
  return `<div class="tripSpread surveySpread">
    <div class="tripPage" aria-live="polite">
    <div class="tripPrint">${image?'<img alt="'+esc(active.title)+'" src="'+active.picture+'">':sectionArt(active)}</div>
    <div class="tripCopy"><h3>${esc(active.title)}</h3><p>${esc(description)}</p>
    <small>${esc(detail)}</small>
    <small>${esc(active.seed)} &nbsp; ${active.centre.join(', ')} m &nbsp; · &nbsp; ${esc(active.rock)}</small></div></div>
    <div class="tripAlbum">
      <div class="tripSwitch tripVolumes" role="group" aria-label="Postcard collection">
       <button data-do="volume:0">Mainland</button><button data-do="volume:13">Outer Isles</button><button data-do="surveyCard" aria-pressed="true">Landforms</button></div>
      <label class="surveySelect">Formation family<span class="surveyPicker">
        <span class="surveyName" aria-hidden="true">${esc(active.heading)}</span>
        <select id="surveyFamily">${familyChoices}</select></span></label>
      ${list}
    </div>
    </div>
    <div class="tripFooter">
      ${active.picture?button('sectionCard',image?'View section':'View photograph','map'):''}
      <p>Exploration · Separate save<br>Press ${keyText('atlas')} for the atlas.</p>
      ${button('surveyVisit:'+id,active.volume?'Walk from crown':active.basin?'Walk from bank':active.walk?'Walk from entrance':'Walk here','compass')}
      ${button('surveyFly:'+id,'Fly over','play','primary')}
    </div>`
}

export function surveyStart(card,fly){
  const {seed,centre,camera}=card
  return {seed,point:fly?[camera.x,camera.y]:(card.walk??centre).slice(),
    ...(!fly&&card.walk&&{headingIn:card.headingIn}),
    ...(fly&&{view:{alt:camera.alt,yaw:camera.yaw,pitch:camera.pitch,clock:camera.clock,
      sky:camera.sky,fov:camera.fov,level:!!camera.level}})}
}
