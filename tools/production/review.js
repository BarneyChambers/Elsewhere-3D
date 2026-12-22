import {catalogue,featureList,featureCsv,visitLink,stages,csv,outfitCsv,outfitFilter,phases,groups,scopes,statuses,priorities,category} from './catalogue.mjs'

const $=id=>document.getElementById(id)
if(location.protocol==='file:')$('wiki').href='./Elsewhere%20Wiki.html'
const {rows,changes,sample,wardrobe,features}=JSON.parse($('data').textContent)
const {select,categories,index,reverse}=catalogue(rows)
const changed=new Set(Object.keys(changes))
const key='elsewhere3d.review.0b28c92'
const game='https://github.com/BarneyChambers/Elsewhere-3D'
const play=location.protocol==='file:'?'./Elsewhere%203D.html':'http://127.0.0.1:4173/'
const baseline='0b28c92'
const atlasPins={
  [baseline]:'0de78731029fcacacef134b6a356c0db43033056',
  '72caafba':'13db9dfd2d48cde9b99f9ad8fe16f025b6502252'
}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const total=fn=>rows.filter(fn).length
const checked=new Set()
try{
  for(const id of JSON.parse(localStorage.getItem(key)||'[]'))if(index.has(id))checked.add(id)
}catch{}
const owners=[...new Set(rows.map(i=>i.owner))].sort()
const summary=[
  [rows.length,'Work items','all'],
  [total(i=>i.priority==='P0'),'P0 blockers','urgent'],
  [total(i=>i.scope==='Core'),'Core items','core'],
  [checked.size,'Reviewed','checked']
]
const wrap=(text,href)=>`<a href="${esc(href)}" rel="noopener" target="_blank">${esc(text)} ↗</a>`
const jump=(label,target)=>`<button class="jump" data-item="${target}">${esc(label)}<span>↗</span></button>`
const phasePlan=[
  'Agree on the paid game, target devices and mode rules. Prove a clean build, document asset sources and recover interrupted saves.',
  'Run one polished expedition from a fresh install to a saved and resumed journey. Benchmark the 250-infected chase on a named machine.',
  'Play every promised system together. Validate world generation at difficult addresses, close critical progression gaps and rehearse upgrades.',
  'Freeze content. Test long sessions, controls, readability, hardware support and purchasing on the actual candidate.',
  'Confirm delivery, recovery, public claims and support coverage. Record who can approve the release and who can stop it.',
  'Triage issues, test patches against existing saves and track problems reported by players.'
]
const updates=i=>{
  const update=changes[i.id]
  return update?`<aside class="update"><span>Since the audit · ${wrap(update[0],game+'/commit/'+update[0])}</span><p>${esc(update[1])}</p></aside>`:''
}
const menu=(label,name,values)=>`<select id="${name}" aria-label="${label}" data-filter="${name}"><option value="">${label}</option>${values.map(([value,text])=>`<option value="${esc(value)}">${esc(text)}</option>`).join('')}</select>`
const options=values=>values.map(v=>[v,v])
const filters={}
let current=[],opened=null,view='list'
$('filters').innerHTML=menu('All categories','areaMenu',Array.from(categories))+menu('All priorities','priority',options(priorities))+menu('All evidence','status',options(statuses))+menu('All phases','phase',options(phases))+menu('All scopes','scope',options(scopes))
$('extended').innerHTML=menu('All owners','owner',options(owners))+menu('Review state','review',options(['Reviewed','Unread']))
const mark=(id,isChecked)=>`<input type="checkbox" aria-label="Reviewed ${id}" data-check="${id}" ${isChecked?'checked':''}>`
const flag=i=>`<span class="priority ${i.priority}"><i></i>${i.priority}</span>`
const state=i=>`<span class="status ${i.status}"><i></i>${i.status}</span>`
function results(){
  current=select(filters,checked,$('sort').value)
  $('hits').textContent=current.length+' / '+rows.length
  $('area').textContent=categories.get(filters.area)||'All categories'
  $('clear').hidden=!Object.values(filters).some(Boolean)
  $('changed').setAttribute('aria-pressed',String(!!filters.updates))
  $('export').disabled=!current.length
  const extra=['owner','review'].filter(k=>filters[k]).length
  $('more').lastChild.textContent=extra?'Filters ('+extra+')':'Filters'
  for(const b of document.querySelectorAll('[data-area]'))b.setAttribute('aria-pressed',String(b.dataset.area===(filters.area||'')))
  for(const el of document.querySelectorAll('[data-filter]')){
    el.value=filters[el.id==='areaMenu'?'area':el.id]||''
    el.classList.toggle('active',!!el.value)
  }
  $('rows').innerHTML=current.length?current.map(i=>`<div class="row dataRow">
    ${mark(i.id,checked.has(i.id))}
    <button data-item="${i.id}">
      <strong>${esc(i.title)}</strong>
      <small><b>${i.id}</b> · ${esc(i.category)}${changed.has(i.id)?'<i class="dot" title="Has a follow-up"></i>':''}</small>
    </button>${flag(i)}${state(i)}<span class="phase">${esc(i.phase)}</span><span class="chevron">›</span>
  </div>`).join(''):'<div class="empty"><strong>No matching work items</strong><p>Try a different search or remove a filter.</p><button data-summary="all">Show all items</button></div>'
}
function countBar(){
  summary[3][0]=checked.size
  $('counts').innerHTML=summary.map(([n,label,k])=>`<button data-summary="${k}"><strong>${n}</strong>${label}</button>`).join('')
  $('progress').textContent=checked.size+' of '+rows.length+' reviewed'
}
function categoryBar(){
  const line=id=>`<button data-area="${id}"><span>${esc(categories.get(id)||'All categories')}</span><b>${id?total(i=>category(i)===id):rows.length}</b></button>`
  $('categories').innerHTML=line('')+groups.map(([name,ids])=>`<h3>${esc(name)}</h3>${ids.split(' ').map(line).join('')}`).join('')
}
function brief(){
  $('brief').innerHTML=`<div class="essay">
    <div class="sectionTitle">Recommendation</div>
    <h2>Prove one complete expedition.</h2>
    <p>The atlas is the strongest reason to play. Pick an address on the map, enter the building, recover the relay supplies, take a vehicle across town with another survivor and return after saving. Test that journey under pressure, through a weather change and on the slowest supported device.</p>
    <p>Keep the game in development until that loop holds up and the team can support a paying player. The highest risks are lost progress, blocked objectives, uneven performance, depth after the first mission, asset clearance and delivery.</p>
    <div class="sectionTitle">What to resolve first</div>
    <div class="actions">${['PRD-01','SAV-01','MOD-02','PRF-02','GEO-01','CLR-01'].map(k=>jump(k+'   '+index.get(k).title,k)).join('')}</div>
    <h3>How to read this report</h3>
    <p>The initial audit covered build ${wrap(baseline,game+'/tree/'+baseline)}. Later items cover <a href="#search=building+interiors">building interiors</a> and <a href="#search=zombie+outfits&amp;item=ART-12">zombie outfits and loot</a>. Each item links to its evidence build. A dot <i class="dot"></i> marks later work to inspect. Review marks belong to this browser and do not certify any fix.</p>
    <p><b>P0</b> blocks the relevant milestone. <b>P1</b> needs delivery or explicit acceptance of the risk. <b>P2</b> covers targeted improvements. <b>P3</b> covers possible expansions.</p>
    <p><b>Core</b> is the proposed scope. <b>Conditional</b> depends on product commitments. <b>Optional</b> is a separate choice. The audit includes decisions and evidence requests alongside implementation work.</p>
    <p>${wrap('Read the full assessment and reproductions',game+'/blob/main/docs/Production-readiness.md')}</p>
  </div><div class="timeline">
    <div class="sectionTitle">Milestones</div>
    ${phases.map((p,n)=>`<button data-phase="${p}"><span class="num">0${n+1}</span><span><b>${p} <small>${total(i=>i.phase===p)} items · ${total(i=>i.phase===p&&i.priority==='P0')} P0</small></b>${phasePlan[n]}</span><span class="chevron">›</span></button>`).join('')}
    <div class="sectionTitle">Evidence at review</div>
    ${statuses.map((s,n)=>`<button data-status="${s}">${state({status:s})}<span>${['Implemented with a limitation','Missing in the reviewed tree','Proof needed','Choice required'][n]}</span><b>${total(i=>i.status===s)}</b></button>`).join('')}
  </div>`
}
let stage='',visible=[]
function places(row){
  const links=Object.entries(row.places||{})
  if(row.postcard)links.unshift(['Start at Postcard',visitLink(row)])
  if(!links.length)return ''
  return `<span class="visits"><small>Open in game</small>${links
    .map(([label,hash])=>wrap(label,play+hash)).join('')}</span>`
}
function drawFeatures(sync=true){
  const search=$('featureSearch').value
  visible=featureList(features,stage,search)
  $('stages').innerHTML=['',...stages].map(k=>`<button data-stage="${k}" aria-pressed="${k===stage}"><strong>${featureList(features,k,search).length}</strong>${k||'All entries'}</button>`).join('')
  $('featureCount').textContent=visible.length+' / '+features.length
  $('export').disabled=!visible.length
  $('featureRows').innerHTML=visible.map(row=>`<article class="logRow">
    <div><small>${esc(row.area)}</small><h2>${esc(row.title)}</h2></div>
    <p>${esc(row.note)}${places(row)}
    ${row.track?`<span class="visits"><a href="#search=${encodeURIComponent(row.track)}">Open ${esc(row.track)} worklist →</a></span>`:''}</p>
    <div><span class="stage stage${stages.indexOf(row.state)}">${esc(row.state)}</span>
    ${row.commit?wrap(row.commit,game+'/commit/'+row.commit):''}</div>
  </article>`).join('')||'<p class="empty">No matching requests. Try another search or select All entries.</p>'
  if(sync)updateLink()
}
$('featureSearch').oninput=()=>drawFeatures()
function pickPage(name){
  view=name
  $('list').hidden=name!=='list'
  $('brief').hidden=name!=='brief'
  $('auditCover').hidden=name==='features'
  $('featureLog').hidden=name!=='features'
  $('export').hidden=name==='brief'
  $('export').title=name==='features'?'Download the filtered features and fixes':'Download the filtered worklist with your review marks'
  if(name==='features')drawFeatures(false)
  else $('export').disabled=!current.length
  for(const b of document.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String(b.dataset.page===name))
}
function reset(params={},syncLink=true){
  for(const k in filters)delete filters[k]
  Object.assign(filters,params)
  $('search').value=filters.search||''
  if(syncLink)updateLink()
  pickPage('list')
  results()
}
function setChecked(id,value){
  if(value)checked.add(id)
  else checked.delete(id)
  try{localStorage.setItem(key,JSON.stringify([...checked]))}
  catch{$('retention').textContent='Browser storage is unavailable. Export a CSV before closing to retain review marks.'}
  countBar()
  if(filters.review)results()
  else{
    const box=document.querySelector('[data-check="'+id+'"]')
    if(box)box.checked=value
  }
}
function evidence(text,revision){
  const source=game+'/blob/'+revision+'/'
  const generator='https://github.com/BarneyChambers/Elsewhere/blob/'+(atlasPins[revision]||atlasPins[baseline])+'/'
  return esc(text).replace(/\b(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+\.(?:js|mjs|md|css|json|yaml|html|webp|glb|txt)\b/g,path=>wrap(path,path.startsWith('Elsewhere/')?generator+path.slice(10):source+path))
}
function homeSample(){
  const {totals:t,stops,revision}=sample
  const fmt=n=>n.toLocaleString('en-GB')
  const link=s=>wrap(s.title,play+'?postcard='+encodeURIComponent(s.id))
  return `<details class="homes">
    <summary>Compare interiors at ${stops.length} city stops</summary>
    <p>Build ${wrap(revision,game+'/tree/'+revision)} generated ${fmt(t.floors)} floors in ${fmt(t.buildings)} buildings. The ${fmt(t.homes)} homes use ${Object.keys(sample.layouts).length} layouts and ${Object.keys(sample.households).length} household themes. The ${wrap('earlier audit',game+'/blob/main/docs/Interior-sample.json')} found no wash fixtures in 1,100 homes.</p>
    <p>In the current sample, ${fmt(t.beds)} homes have a bed or cot, ${fmt(t.kitchens)} have cooking facilities and ${fmt(t.bath)} have a separate wash fixture. These include ${fmt(t.shower)} showers. Of ${fmt(t.aboveStore)} floors above businesses, ${fmt(t.homesAboveStore)} are homes.</p>
    <table><caption>Open a street to inspect its buildings</caption>
      <thead><tr><th scope="col">Postcard</th><th scope="col">Homes</th><th scope="col">Showers</th><th scope="col">Garages</th></tr></thead>
      <tbody>${stops.map(s=>`<tr><th scope="row">${link(s)}</th><td>${s.homes}</td><td>${s.shower}</td><td>${s.garages}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">All stops</th><td>${fmt(t.homes)}</td><td>${fmt(t.shower)}</td><td>${fmt(t.garages)}</td></tr></tfoot>
    </table>
    <p>Route checks on ${fmt(t.checked)} floors found ${fmt(t.blocked)} blocked stair routes and ${fmt(t.outOfReach)} unreachable fixtures. We sampled one 128 m sector per stop in a single world and counted shared buildings once. Walk the rooms to judge how usable and distinct they feel.</p>
  </details>`
}
function outfitPanel(expanded){
  const {outfits,rareEvery}=wardrobe
  const settings=[...new Set(outfits.map(o=>o.group))]
  const rare=outfits.filter(o=>o.rare).length
  return `<details class="homes outfits"${expanded?' open':''}>
    <summary>Browse all ${outfits.length} in-game outfits and drops</summary>
    <p>Nearby workplaces, routes and the region influence which outfits appear. Each zombie drops one of the three items listed for its role. Worn gear can drop separately.</p>
    <p>Each new zombie has a 1 in ${rareEvery.toLocaleString('en-GB')} chance of wearing one of the ${rare} super-rare outfits. These roles always drop their exclusive item as well.</p>
    <div class="outfitFilters">
      <input type="search" id="outfitSearch" aria-label="Search outfits, settings, loot and effects" placeholder="Search a job, place, item or effect">
      <select id="outfitSetting" aria-label="Filter outfits by setting or rarity">
        <option value="">All settings</option><option value="rare">Super rare only</option>
        ${settings.map(name=>`<option>${esc(name)}</option>`).join('')}
      </select>
    </div>
    <div class="outfitControls">
      <span id="outfitCount" role="status"></span>
      <button id="outfitPrev" aria-label="Previous outfits">Prev</button>
      <button id="outfitNext" aria-label="Next outfits">Next</button>
      <button id="outfitExport" aria-label="Export matching outfits as CSV">Export CSV</button>
    </div>
    <div id="outfitList"></div>
  </details>`
}
function bindOutfits(){
  const {outfits,weights}=wardrobe
  const size=10
  let matches,start
  function show(offset){
    start=offset
    const end=Math.min(start+size,matches.length)
    $('outfitPrev').disabled=start===0
    $('outfitNext').disabled=end===matches.length
    $('outfitExport').disabled=!end
    $('outfitCount').textContent=end?`${start+1}–${end} of ${matches.length}`:'No matches'
    let setting
    $('outfitList').innerHTML=matches.slice(start,end).map(o=>{
      const heading=setting!==o.group?`<h4>${esc(o.group)}</h4><div class="outfitNear">${esc(o.near)}</div>`:''
      setting=o.group
      return `${heading}<article>
        <strong>${esc(o.role)}</strong> <span class="outfitId">${esc(o.id)}</span>
        ${o.rare?'<span class="rareTag">Super rare</span>':''}
        <div>${esc(o.clothing)}</div>
        <ul>${o.loot.map((item,k)=>`<li><b>${weights[k]}%</b> ${esc(item)}</li>`).join('')}</ul>
        ${o.rare?`<div class="bonus"><strong>Guaranteed · ${esc(o.rare.name)}</strong> · ${esc(o.rare.action)}<br>${esc(o.rare.use)}</div>`:''}
      </article>`
    }).join('')||'<p>Try another search or choose All settings.</p>'
  }
  function filter(){
    matches=outfitFilter(outfits,$('outfitSetting').value,$('outfitSearch').value)
    show(0)
  }
  $('outfitSearch').oninput=filter
  $('outfitSetting').onchange=filter
  $('outfitPrev').onclick=()=>show(start-size)
  $('outfitNext').onclick=()=>show(start+size)
  $('outfitExport').onclick=()=>download(outfitCsv(matches,weights),'zombie-outfits',matches.length)
  filter()
}
function relations(label,ids){
  if(!ids.length)return ''
  return `<h3>${label} <small>${ids.length}</small></h3>${ids.map(id=>jump(id+'   '+index.get(id).title,id)).join('')}`
}
function details(id){
  const i=index.get(id)
  if(!i)return
  opened=id
  const n=current.indexOf(i)
  $('position').textContent=n<0?'Linked item':(n+1)+' of '+current.length
  $('back').disabled=n<=0
  $('next').disabled=n<0||n+1>=current.length
  $('reviewed').checked=checked.has(id)
  $('item').innerHTML=`<div class="sectionTitle">${i.id} &nbsp; / &nbsp; ${esc(i.category)}</div>
    <h2 id="itemTitle">${esc(i.title)}</h2>
    <div class="facts">${flag(i)}${state(i)}<span>${i.scope}</span><span>${i.phase}</span></div>
    <p class="owner">Proposed owner &nbsp; <strong>${esc(i.owner)}</strong></p>
    ${updates(i)}
    ${i.track===wardrobe.track?outfitPanel(id==='ART-12'):''}
    <h3>${i.track===wardrobe.track?'Gap at the original review':'What is missing'}</h3><p>${esc(i.gap)}</p>
    <h3>Acceptance criteria</h3><p>${esc(i.acceptance)}</p>
    <h3>Evidence at ${esc(i.revision||baseline)}</h3><p class="evidence">${evidence(i.evidence,i.revision||baseline)}</p>
    ${i.track==='Building interiors'?homeSample():''}
    ${relations('Depends on',i.dependencies)}${relations('Needed by',reverse.get(id))}`
  if(i.track===wardrobe.track)bindOutfits()
  if(!$('details').open)$('details').showModal()
  $('item').scrollTop=0
  updateLink(id)
}
function step(d){
  const i=current.indexOf(index.get(opened))
  if(i>=0&&current[i+d])details(current[i+d].id)
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button'),d=b?.dataset
  if(d?.item)return details(d.item)
  if(d?.page){pickPage(d.page);updateLink()}
  if(d?.stage!==undefined){
    stage=d.stage;drawFeatures()
    $('stages').querySelector('[aria-pressed=true]').focus({preventScroll:true})
  }
  if(d?.area!==undefined){filters.area=d.area;results();$('searchbar').scrollIntoView({block:'nearest'})}
  if(d?.summary)reset(({urgent:{priority:'P0'},core:{scope:'Core'},checked:{review:'Reviewed'}})[d.summary])
  if(d?.phase)reset({phase:d.phase})
  if(d?.status)reset({status:d.status})
  if(d?.phase||d?.status||d?.summary)window.scrollTo(0,0)
  if(!b&&!e.target.closest('input')){
    const row=e.target.closest('.dataRow')
    if(row)details(row.querySelector('button').dataset.item)
  }
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.dataset.check)setChecked(el.dataset.check,el.checked)
  if(el.dataset.filter)filters[el.id==='areaMenu'?'area':el.id]=el.value
  if(el.dataset.filter||el.id==='sort')results()
})
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('select,input[type=search]'))return
  if(opened){
    if(e.key==='ArrowLeft')step(-1)
    if(e.key==='ArrowRight')step(1)
  }else if(e.key==='/'){
    e.preventDefault()
    if(view==='features'){$('featureSearch').focus();return}
    if(view==='brief')pickPage('list')
    $('search').focus()
  }
})
$('changed').onclick=()=>{filters.updates=filters.updates?null:changed;results()}
$('more').onclick=()=>{
  $('extended').hidden=!$('extended').hidden
  $('more').setAttribute('aria-expanded',String(!$('extended').hidden))
}
$('search').oninput=e=>{filters.search=e.target.value;updateLink();results()}
$('clear').onclick=()=>reset()
$('back').onclick=()=>step(-1)
$('next').onclick=()=>step(1)
$('close').onclick=()=>$('details').close()
$('details').onclick=e=>{if(e.target===$('details')&&e.clientX<$('details').getBoundingClientRect().left)$('details').close()}
$('details').onclose=()=>{
  opened=null
  updateLink()
}
$('reviewed').onchange=e=>setChecked(opened,e.target.checked)
function download(data,name,count){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\uFEFF',data],{type:'text/csv;charset=utf-8'}))
  link.download='Elsewhere-3D-'+name+'-'+count+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
$('export').onclick=()=>view==='features'?download(featureCsv(visible),'features',visible.length):download(csv(current,checked,changes),'review',current.length)
categoryBar()
countBar()
brief()
// Fragments work in the self-contained offline report as well as the local server.
function updateLink(id){
  const params=new URLSearchParams()
  if(filters.search)params.set('search',filters.search)
  if(id)params.set('item',id)
  if(view==='features'){
    params.delete('search')
    params.set('features',stage)
    if($('featureSearch').value)params.set('q',$('featureSearch').value)
  }
  const hash=view==='features'?(stage||$('featureSearch').value?params.toString():'features'):filters.search?params.toString():id||''
  if(location.hash.slice(1)===hash)return
  try{history.replaceState(null,'','#'+hash)}
  catch(error){
    // Some local viewers restrict the History API even for a fragment.
    if(error.name!=='SecurityError')throw error
    location.replace('#'+hash)
  }
}
function readLink(event){
  const hash=location.hash.slice(1),params=new URLSearchParams(hash)
  if(params.has('features')){
    if(!current.length)results()
    stage=stages.includes(params.get('features'))?params.get('features'):''
    $('featureSearch').value=params.get('q')||''
    pickPage('features')
    if($('details').open)$('details').close()
    return
  }
  if(view==='features')pickPage('list')
  const search=params.get('search')||''
  const id=params.get('item')||(search?'':hash)
  // A fragment change made above already has the right filters and dialog.
  if(event&&search===(filters.search||'')&&id===(opened||''))return
  if(search||filters.search)reset({search},false)
  else results()
  if(index.has(id))details(id)
  else if($('details').open)$('details').close()
  if(search&&!index.has(id))$('searchbar').scrollIntoView({block:'nearest'})
}
readLink()
window.addEventListener('hashchange',readLink)
