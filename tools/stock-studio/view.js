import {items} from '../../src/items.js'
import {stamp} from '../../src/inventory-art.js'
import {esc} from '../../src/icons.js'
import {sourceIndex} from '../../src/stock/sources.js'
import {study,forecast} from './model.js'
import {routes,filters,searchTerms,traceView,sampleNotes} from './traces.js'

const $=id=>document.getElementById(id)
const lab=study(JSON.parse($('data').textContent))
const report=JSON.parse($('examples').textContent)
const inventory=Object.values(items)
const tables=[...lab.sources.values()]
const leads=sourceIndex()
const sorted=(a,b)=>a.name.localeCompare(b.name,'en')||String(a.ref??a.id).localeCompare(b.ref??b.id,'en')
inventory.sort(sorted)
tables.sort(sorted)
const normal=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const terms=new Map()
for(const it of inventory)terms.set(it,normal([it.name,it.id,it.group].join(' ')))
for(const t of tables)terms.set(t,normal([t.type,t.name,t.key,t.description,...[...t.goods.keys()].map(id=>terms.get(items[id]))].join(' ')))
const pathTerms=new Map()
if(report)for(const it of inventory)pathTerms.set(it,terms.get(it)+' '+normal(routes(report,it.id).map(searchTerms).join(' ')))
const pct=p=>p<=1e-12?'0%':p>=1-1e-12?'100%':p<.001?'&lt;0.1%':p>.999?'&gt;99.9%':+(p*100).toFixed(1)+'%'
const pretty=n=>Number(n.toFixed(3))
const meter=p=>`<b class="meter">${pct(p)}<i style="--chance:${(100*p).toFixed(3)}%"></i></b>`
const dropdown=(key,min,max,value)=>{
  for(let i=min;i<=max;i++)$(key).add(new Option(i,i))
  $(key).value=String(value)
  $(key).onchange=()=>render()
}
dropdown('skill',0,10,0)
dropdown('count',1,12,3)
dropdown('goal',1,24,1)
const rate=(t,id,original=false)=>forecast(t,original?t.original:lab.current(t),id,+$('skill').value,+$('count').value,+$('goal').value)
let source=lab.sources.get('Specialist/sweets'),focus='chocolate',mode='sources',editing=false,limit=50
let timer
function notice(message){
  clearTimeout(timer)
  $('notice').textContent=message
  $('notice').hidden=false
  timer=setTimeout(()=>$('notice').hidden=true,6000)
}
function pick(t,id){
  source=t
  focus=id
  editing=false
  render()
  $('work').scrollTop=0
  $('study').scrollTop=0
  if(matchMedia('(max-width:760px)').matches)$('work').scrollIntoView()
}
function switchMode(next){
  const changeView=next==='paths'||mode==='paths'
  mode=next
  limit=50
  const sources=mode==='sources'
  $('sources').setAttribute('aria-pressed',sources)
  $('items').setAttribute('aria-pressed',next==='items')
  $('paths').setAttribute('aria-pressed',next==='paths')
  document.querySelector('.settings').hidden=next==='paths'
  if(changeView)editing=false
  const types=new Set(sources?tables.map(t=>t.type):inventory.map(i=>i.group))
  const options=sources?[['All sources',''],['Editable weights','edit'],['Changed tables','changed']]:
    next==='paths'?[['All paths',''],...filters]:[['All items',''],['With rates','rates'],['Source notes only','notes']]
  $('category').replaceChildren(...options.map(row=>new Option(...row)),...[...types].sort().map(k=>new Option(k,k)))
  if(changeView){
    render()
    $('work').scrollTop=$('study').scrollTop=0
  }else list()
}
function list(){
  const words=normal($('query').value).split(' ')
  const group=$('category').value,sources=mode==='sources'
  const paths=mode==='paths',index=paths?pathTerms:terms
  const visible=(sources?tables:inventory).filter(row=>{
    if(!words.every(w=>index.get(row).includes(w)))return false
    if(!group)return true
    if(group.startsWith('route/'))return routes(report,row.id).some(r=>r.kind===group.slice(6))
    if(group==='changed')return lab.drafts.has(row.ref)
    if(group==='edit')return !!row.original
    if(group==='rates'||group==='notes')return lab.byItem.has(row.id)===(group==='rates')
    return group===(row.type??row.group)
  })
  if(!group&&!$('query').value){
    const i=visible.indexOf(sources?source:items[focus])
    if(i>0)visible.unshift(...visible.splice(i,1))
  }
  $('total').textContent=visible.length.toLocaleString('en')+' '+(sources?'sources':'items')
  const rows=visible.slice(0,limit).map(row=>{
    const id=sources?(row===source?focus:row.goods.keys().next().value):row.id
    const current=sources?row===source:row.id===focus
    const attr=sources?'source':paths?'trace':'item'
    const label=sources?row.type:row.group
    const count=sources?row.goods.size:paths?routes(report,id).length:lab.byItem.get(id)?.length||'–'
    return `<button class="entry" data-${attr}="${esc(row.ref??id)}" aria-current="${current}">
      ${stamp(id)}<span>${esc(row.name)}<small>${esc(label)} ${lab.drafts.has(row.ref)?' · Edited':''}</small></span>
      <b>${count}</b></button>`
  })
  $('rows').innerHTML=(rows.join('')||'<p>No matches. Try a shorter word or another category.</p>')+
    (visible.length>limit?'<button id="more">Show more</button>':'')
}
function showMode(next){
  if(mode==='paths'&&next!=='paths'&&location.hash.startsWith('#path='))history.replaceState(null,'',location.href.split('#')[0])
  switchMode(next)
}
$('sources').onclick=()=>showMode('sources')
$('items').onclick=()=>showMode('items')
$('paths').hidden=!report
$('paths').onclick=()=>trace(focus,false)
$('query').oninput=$('category').onchange=()=>{limit=50;list();$('rows').scrollTop=0}

function change(t,id,amount){
  if(!lab.drafts.has(t.ref))return ''
  const delta=(amount-rate(t,id,true).chance)*100
  if(Math.abs(delta)<1e-7)return ''
  return `<small class="${delta<0?'loss':'gain'}">${delta>0?'+':''}${delta.toFixed(2)} pp</small>`
}
function contents(){
  const rows=[...source.goods.keys()].map(id=>({id,...rate(source,id)}))
  rows.sort((a,b)=>b.chance-a.chance||b.mean-a.mean||sorted(items[a.id],items[b.id]))
  return `<table>
    <thead><tr><th>Item</th><th>Once</th><th>In ${$('count').value}</th><th>Mean</th></tr></thead>
    <tbody>${rows.map(({id,one,chance,mean})=>`<tr aria-selected="${id===focus}">
      <th scope="row"><button data-focus="${esc(id)}">${stamp(id)}<span>${esc(items[id].name)}</span></button></th>
      <td>${pct(one)}</td><td>${meter(chance)}${change(source,id,chance)}</td><td>${mean.toFixed(2)}</td>
    </tr>`).join('')}</tbody></table>
    <p class="hint">Chances of finding at least ${$('goal').value} in one fresh search or across ${$('count').value}. Mean is the average total units across those searches.${lab.drafts.has(source.ref)?' Changes use percentage points (pp).':''}</p>`
}

const packed=choice=>Object.entries(choice.items).map(([id,n])=>esc(items[id].name)+' × '+n).join(' &nbsp;·&nbsp; ')
function explain(t){
  const bin=lab.current(t)
  if(!bin)return `<p class="hint">${t.type==='Clothing'?'Pieces from a single outfit can be found together.':'One pocket draw per infected person with this job. A special reward can come with it.'} Forage has no effect.</p>`
  const {draws:[lo,hi],chance,extra}=bin
  const draws=(lo===hi?lo:lo+'–'+hi)+' '+(hi===1?'draw':'draws')
  if(!extra)return `<p>${draws} · ${pct(chance)} extra draw</p>`
  const sum=extra.choices.reduce((n,r)=>n+r.weight,0)
  return `<div class="tags"><span>${draws}</span><span>${pct(extra.chance)} bundle</span>
    <span>${bin.kind==='woodland'?'No Forage bonus':'Forage '+$('skill').value}</span></div>
    <details class="bundles"><summary>Possible bundles</summary>
    ${extra.choices.map(choice=>`<p>${pct(extra.chance*choice.weight/sum)} &nbsp; ${packed(choice)}</p>`).join('')}</details>`
}

function editor(){
  const table=lab.current(source),single=Object.keys(table.stock).length===1
  const field=(attr,k,v)=>`<label>${k}<input type="number" ${attr} value="${v}" required></label>`
  return `<div class="editBox"><h3>Draw weights</h3><p>${single?'The only item is always drawn. Adjust its optional bundle below.':'Each chance is its weight divided by the total weight. Use whole weights from 1 to 1,000.'}</p>
    <div class="draws">${Object.entries(table.stock).map(([id,v])=>
      field((single?'disabled ':'')+'min="1" max="1000" data-weight="'+esc(id)+'"',esc(items[id].name),v)).join('')}</div>
    <h3>Optional bundle</h3>
    ${field('min="0.001" max="100" step="any" data-bonus','Chance per search (%)',pretty(table.extra.chance*100))}
    ${table.extra.choices.map((row,i)=>field((table.extra.choices.length===1?'disabled ':'')+'min="1" max="1000" data-bundle="'+i+'"',packed(row),row.weight)).join('')}
    <button id="reset-source">Reset this table</button></div>`
}
function view(){
  if(mode==='paths')return traceView(report,focus)
  if(!source)return `<small>${esc(items[focus].group)}</small><h2>${esc(items[focus].name)}</h2>
    <p>This item has source notes. Its acquisition rules are outside the repeatable tables in this view.</p>${notes(true)}`
  return `<div class="title"><div><small>${esc(source.type+' / '+source.key)}</small><h2>${esc(source.name)}</h2></div>
    ${source.original?`<button id="edit" aria-pressed="${editing}">${editing?'Done':'Edit weights'}</button>`:''}</div>
    <p>${esc(source.description)}</p>
    ${editing?editor():explain(source)}
    <div id="results">${contents()}</div>`
}
function notes(open=false){
  const groups=leads.get(focus)
  return `<details class="notes" ${open?'open':''}><summary>Where to look</summary>${[...groups].map(([key,list])=>
    `<small>${esc(key)}</small><p>${esc([...list].join(' · '))}</p>`).join('')}</details>`
}

function histogram(dist){
  const bars=dist.slice(0,6)
  if(dist.length>6)bars.push(dist.slice(6).reduce((a,b)=>a+b,0))
  const max=Math.max(...bars)
  return `<div class="bars">${bars.map((p,n)=>
    `<div><span>${n}${n===6?'+':''}</span><i><b style="width:${p*100/max}%"></b></i><strong>${pct(p)}</strong></div>`).join('')}</div>`
}
function side(){
  const item=items[focus]
  let top=`<div class="item">${stamp(focus)}<div><small>${esc(item.group)}</small><h3>${esc(item.name)}</h3>
    <code>${esc(focus)} · ${item.weight} kg</code></div></div>`
  if(report){
    if(mode==='paths')return top+'<button class="jump" data-compare="'+esc(focus)+'">View item and odds →</button>'+sampleNotes(report)+notes()
    top+='<button class="jump" data-trace="'+esc(focus)+'">Trace this item →</button>'
  }
  if(!source)return top+`<p>${esc(item.note)}</p>`
  const current=rate(source,focus)
  const others=lab.byItem.get(focus).filter(t=>t!==source).map(t=>({t,p:rate(t,focus).chance})).sort((a,b)=>b.p-a.p||sorted(a.t,b.t))
  const links=others.map(({t,p})=>`<button class="other" data-source="${esc(t.ref)}">
    <span>${esc(t.name)}<small>${esc(t.type)}</small></span>${meter(p)}</button>`)
  return top+`<div class="metric"><small>At least ${$('goal').value} in ${$('count').value} ${$('count').value==='1'?'search':'searches'}</small>
    <strong>${pct(current.chance)}</strong>${change(source,focus,current.chance)}
    <small>Quantity distribution</small>${histogram(current.distribution)}</div>
    ${links.length?`<h3>Other sources</h3>${links.slice(0,4).join('')}${links.length>4?
      `<details><summary>Show ${links.length-4} more</summary>${links.slice(4).join('')}</details>`:''}`:''}${notes()}`
}
function refresh(){
  $('changes').innerHTML='Changes <b>'+lab.drafts.size+'</b>'
  $('study').innerHTML=side()
}
function render(){
  list()
  $('detail').innerHTML=view()
  refresh()
}

function review(){
  $('reset').disabled=!lab.drafts.size
  $('edits').innerHTML=[...lab.drafts].map(([ref,now])=>{
    const t=lab.sources.get(ref),old=t.original,lines=[]
    const diff=(name,a,b)=>{if(a!==b)lines.push(esc(name)+' · '+a+' → '+b)}
    for(const id of Object.keys(now.stock))diff(items[id].name,old.stock[id],now.stock[id])
    diff('Bundle (%)',pretty(old.extra.chance*100),pretty(now.extra.chance*100))
    for(const [i,v] of now.extra.choices.entries())diff('Bundle '+(i+1),old.extra.choices[i].weight,v.weight)
    return `<button class="diff" data-source="${esc(ref)}">${esc(t.name)}<small>${lines.join('<br>')}</small></button>`
  }).join('')||'<p>No edits yet. Open a specialist, vehicle or harvest table to adjust its weights.</p>'
  $('review').showModal()
}
$('detail').oninput=e=>{
  const el=e.target
  if(el.type!=='number'||!el.validity.valid)return
  try{
    lab.revise(source,{id:el.dataset.weight,bundle:Number(el.dataset.bundle),chance:el.hasAttribute('data-bonus')},el.valueAsNumber)
    $('results').innerHTML=contents()
    refresh()
  }catch(error){notice(error.message)}
}
$('detail').onchange=e=>{
  if(!e.target.validity.valid){
    notice('That value is outside the range. The last valid change is kept.')
    render()
  }else list()
}
function bestSource(id){
  const sources=lab.byItem.get(id)??[]
  return sources.map(t=>({t,p:rate(t,id).chance})).sort((a,b)=>b.p-a.p)[0]?.t
}
function trace(id,scroll=true){
  if(!report||!Object.hasOwn(report.paths,id))return
  source=bestSource(id)
  focus=id
  if(mode!=='paths')switchMode('paths')
  else render()
  if(location.hash!=='#path='+id)location.hash='path='+id
  $('work').scrollTop=$('study').scrollTop=0
  if(scroll){
    $('detail').setAttribute('tabindex','-1')
    $('detail').focus({preventScroll:true})
    if(matchMedia('(max-width:760px)').matches)$('detail').scrollIntoView()
  }
}
function followLink(){
  const id=location.hash.slice(6)
  if(location.hash.startsWith('#path=')&&(id!==focus||mode!=='paths'))trace(id)
  else if(!location.hash&&mode==='paths')switchMode('items')
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button')
  if(!button)return
  const d=button.dataset
  if(d.source){
    if(mode==='paths')showMode('sources')
    const t=lab.sources.get(d.source)
    $('review').close()
    pick(t,t.goods.has(focus)?focus:t.goods.keys().next().value)
  }else if(d.trace)trace(d.trace)
  else if(d.compare){
    showMode('items')
    pick(bestSource(d.compare),d.compare)
  }else if(d.item){
    pick(bestSource(d.item),d.item)
  }else if(d.focus){
    focus=d.focus
    for(const b of $('detail').querySelectorAll('[data-focus]'))b.closest('tr').setAttribute('aria-selected',b===button)
    $('study').scrollTop=0
    list()
    refresh()
    if(matchMedia('(max-width:1080px)').matches)$('study').scrollIntoView()
  }else if(button.id==='edit'){
    editing=!editing
    render()
    $('edit').focus()
  }else if(button.id==='reset-source'){
    lab.drafts.delete(source.ref)
    render()
    $('edit').focus()
  }else if(button.id==='more'){
    const previous=limit
    limit+=50
    list()
    $('rows').children[previous]?.focus()
  }
})
$('changes').onclick=review
$('credits').onclick=()=>$('studio-notices').showModal()
$('reset').onclick=()=>{
  if(!confirm('Discard all unsaved weights in this tab?'))return
  lab.drafts.clear()
  $('review').close()
  render()
}
$('save').onclick=()=>{
  try{
    const payload=JSON.stringify(lab.exportDraft(),null,2)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([payload],{type:'application/json'}))
    link.download='Loot draft.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    notice('Draft validated. Keep the downloaded catalogue to reopen your edits.')
  }catch(error){notice('Export blocked. '+error.message)}
}
$('open').onclick=()=>$('file').click()
$('file').onchange=async()=>{
  const file=$('file').files[0]
  $('file').value=''
  if(!file||lab.drafts.size&&!confirm('Replace the current edits with this draft?'))return
  try{
    if(file.size>16*1024*1024)throw Error('Choose a catalogue under 16 MB.')
    lab.reopen(JSON.parse(await file.text()))
    const next=lab.sources.get(lab.drafts.keys().next().value)??source
    if(mode==='paths')showMode('sources')
    if(next)pick(next,next.goods.has(focus)?focus:next.goods.keys().next().value)
    else render()
    notice('Opened '+file.name)
  }catch(error){notice('Could not open this draft. '+error.message)}
}
switchMode(mode)
render()
if(report){
  addEventListener('hashchange',followLink)
  followLink()
}
