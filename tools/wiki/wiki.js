const byId=id=>document.getElementById(id)
const {rows,generator,art={}}=JSON.parse(byId('data').textContent)
const entries=byId('entries'),search=byId('search'),group=byId('group'),article=byId('article')
const index=new Map(rows.map(r=>[r.id,r]))
const groups=new Map()
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const formatted=s=>esc(s).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>')
const fold=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
for(const row of rows){
  groups.set(row.group,(groups.get(row.group)||0)+1)
  row.words=fold([row.title,row.subtitle,row.group,row.id,...row.body,...(row.facts||[]).flat(),...(row.supplies||[]).flat(2),
    ...(row.groups||[]).flatMap(([,parts])=>parts.map(([id])=>index.get('item-'+id).title)),...row.links.map(l=>l.file)].join(' '))
}
for(const [name,count] of groups)group.add(new Option(name+' ('+count+')',name))
byId('catalogue').textContent=rows.length+' articles · Atlas '+generator.slice(0,8)
byId('catalogue').title=generator
const offline=location.protocol==='file:'
if(offline)byId('tracker').href='./Elsewhere%203D%20-%20Production%20Review.html'
let current,filtered
// A local address can contain a username. Only web pages need an origin
// and a path. Build from the current article in the index, never a query.
const web=location.protocol==='http:'||location.protocol==='https:'
function previewCode(code){
  const match=/^(item-[\w-]+)\/3d(?:\/([\w-]+)\/([\w-]+))?$/.exec(code)
  if(match&&index.has(match[1])&&art[match[1]])return {id:match[1],ink:match[2],sheet:match[3]}
}

async function copyArticle(id,model=false){
  const result=byId(model?'model-result':'copyResult'),field=byId(model?'model-field':'copyText')
  const button=byId(model?'model-copy':'copy')
  const text=(web?location.origin+location.pathname:'')+'#'+id
  const tip=web?'Open it in your browser.':'Paste it in the Wiki search box and press Enter.'
  field.value=text
  field.hidden=false
  result.textContent='Copying…'
  try{
    await navigator.clipboard.writeText(text)
    if(field.value===text)result.textContent='Copied. '+tip
  }catch{
    if(field.value!==text)return
    result.textContent='Select and copy the text below. '+tip
    if(document.activeElement===button&&button===byId(model?'model-copy':'copy')){
      field.focus()
      field.select()
    }
  }
}
function filter(){
  const tokens=fold(search.value.trim()).split(/\s+/)
  const code=search.value.trim(),key=code.slice(1)
  const linked=code.startsWith('#')&&index.get(previewCode(key)?.id??key)
  if(linked)group.value=''
  filtered=linked?[linked]:rows.filter(r=>(!group.value||r.group===group.value)&&tokens.every(t=>r.words.includes(t)))
  if(code&&!linked){
    const phrase=fold(code)
    const score=row=>fold(row.title)===phrase?0:fold(row.title).startsWith(phrase)?1:tokens.every(t=>fold(row.title).includes(t))?2:3
    filtered.sort((a,b)=>score(a)-score(b))
  }
  byId('matches').textContent=filtered.length+(filtered.length===1?' article':' articles')
  byId('reset').hidden=!group.value&&!search.value
  let heading=''
  entries.innerHTML=filtered.map(row=>{
    const title=row.group!==heading?'<h2>'+esc(row.group)+'</h2>':''
    heading=row.group
    return title+'<a href="#'+esc(row.id)+'"'+(row===current?' aria-current="page"':'')+'>'+esc(row.title)+
      (row.subtitle?'<small>'+esc(row.subtitle)+'</small>':'')+'</a>'
  }).join('')||'<p>No articles found. Try a shorter name or clear the filters.</p>'
  entries.scrollTop=0
}
const drawing=id=>art[id]?'<span class="drawing" aria-hidden="true" style="'+esc(art[id])+'"></span>':''
function supplyNotes(page){
  if(!page.supplies?.length)return ''
  const rows=page.supplies.map(([label,values])=>{
    const list=values.map(esc)
    const value=list.length>5?'<details><summary>'+list.slice(0,3).join(' · ')+' and '+(list.length-3)+' more</summary>'+
      '<p>'+list.slice(3).join(' · ')+'</p></details>':list.join(' · ')
    return '<div><dt>'+esc(label)+'</dt><dd>'+value+'</dd></div>'
  })
  return '<h3>Where to look</h3><dl class="supplyRows">'+rows.join('')+'</dl>'
}
function illustrated(page,embedded=false){
  return (page.groups||[]).map(([label,parts])=>{
    const goods=parts.map(([id,n])=>{
      const key='item-'+id
      const prefix=typeof n==='number'?n+' × ':'<b>'+esc(n)+' · </b>'
      return '<a href="#'+esc(key)+'">'+drawing(key)+'<span>'+prefix+esc(index.get(key).title)+'</span></a>'
    })
    return (embedded?'':'<h3>'+esc(label)+'</h3>')+'<div class="goods">'+goods.join('')+'</div>'
  }).join('')
}
function read(){
  const key=location.hash.slice(1),view=previewCode(key),modal=byId('model')
  if(modal?.open)modal.close()
  current=index.get(view?.id??key)||index.get('first-steps')
  const {id,title,body,links,facts,subtitle,related}=current
  document.title=title+' · Elsewhere Wiki'
  const visible=(facts||[]).filter(([name])=>name!=='Ingredients per batch'&&!(current.group==='Infected'&&name.endsWith('%')))
  const details=visible.length?'<dl>'+visible.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':''
  const uniform=current.example?index.get(current.example):null
  const clothing=uniform?'<h3>Typical clothing · <a href="#'+esc(uniform.id)+'">'+esc(uniform.title)+'</a></h3>'+illustrated(uniform,true):''
  const tiles=new Set((current.groups||[]).flatMap(([,pieces])=>pieces.map(([key])=>'item-'+key)))
  const more=(related||[]).filter(key=>!tiles.has(key)).map(key=>'<a href="#'+esc(key)+'">'+esc(index.get(key).title)+'</a>').join('')
  const refs=links.map(l=>'<a rel="noopener" target="_blank" href="'+esc(l.url)+'" title="'+esc(l.file||l.label)+'">'+esc(l.label)+' ↗</a>').join('')
  const example=id==='fuel-and-roadside-stops'?'<p><a target="_blank" rel="noopener" href="'+
    (offline?'./Elsewhere%203D.html':'http://127.0.0.1:4173/')+'?capture=off#seed=Survey-8d8afa50&amp;x=-11047.162&amp;y=-18401.352&amp;z=17">Visit Daybreak Motel on the E97 ↗</a></p>':''
  const inspect=art[id]&&byId('model-files')?.textContent?'<button id="inspect">Inspect in 3D</button>':''
  article.innerHTML='<div class="crumb"><span>'+esc(current.group)+(subtitle?' / '+esc(subtitle):'')+'</span><button id="copy">'+(web?'Copy link':'Copy article code')+'</button></div>'+
    '<p id="copyResult" role="status"></p><input id="copyText" aria-label="Article link or code" aria-describedby="copyResult" dir="ltr" translate="no" spellcheck="false" readonly hidden>'+
    (art[id]?'<div class="itemHeading">'+drawing(id)+'<h1>'+esc(title)+'</h1>'+inspect+'</div>':'<h1>'+esc(title)+'</h1>')+body.map(p=>'<p>'+formatted(p)+'</p>').join('')+example+illustrated(current)+clothing+supplyNotes(current)+details+
    (more?'<h3>Related articles</h3><div class="links">'+more+'</div>':'')+
    '<h3>Source and tests on GitHub</h3><div class="links sources">'+refs+'</div>'
  byId('copy').onclick=()=>copyArticle(id)
  function openModel(preview){
    const candidates=filtered.includes(current)?filtered:rows
    const items=candidates.filter(row=>art[row.id])
    modal.dispatchEvent(new CustomEvent('inspect',{detail:{id,rows:items,preview,copyArticle}}))
  }
  if(inspect)byId('inspect').onclick=()=>openModel()
  entries.querySelector('[aria-current]')?.removeAttribute('aria-current')
  const link=Array.from(entries.querySelectorAll('a')).find(a=>a.hash==='#'+id)
  if(link){
    link.setAttribute('aria-current','page')
    const top=link.getBoundingClientRect().top-entries.getBoundingClientRect().top
    if(top<0||top+link.offsetHeight>entries.clientHeight)entries.scrollTop+=top-32
  }
  byId('reader').scrollTop=0
  if(matchMedia('(max-width:760px)').matches&&location.hash)article.scrollIntoView()
  if(inspect&&view){
    byId('inspect').focus({preventScroll:true})
    openModel(view)
  }
}
function reset(){
  search.value=group.value=''
  filter()
  search.focus()
}
search.oninput=group.onchange=filter
byId('reset').onclick=reset
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||byId('model')?.open)return
  if(e.key==='/'&&e.target!==search){e.preventDefault();search.focus();search.select()}
  if(e.key==='Escape'&&e.target===search)reset()
  if(e.key==='Enter'&&e.target===search&&filtered.length){
    const code=search.value.trim()
    const preview=code.startsWith('#')&&previewCode(code.slice(1))
    location.hash=preview?code:filtered[0].id
    article.focus()
  }
})
window.addEventListener('hashchange',read)
filter()
read()
