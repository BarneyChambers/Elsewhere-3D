const byId=id=>document.getElementById(id)
const {rows,generator}=JSON.parse(byId('data').textContent)
const entries=byId('entries'),search=byId('search'),group=byId('group'),article=byId('article')
const index=new Map(rows.map(r=>[r.id,r]))
const groups=new Map()
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const formatted=s=>esc(s).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>')
const fold=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
for(const row of rows){
  groups.set(row.group,(groups.get(row.group)||0)+1)
  row.words=fold([row.title,row.subtitle,row.group,row.id,...row.body,...(row.facts||[]).flat(),...row.links.map(l=>l.file)].join(' '))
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
async function copyArticle(id){
  const result=byId('copyResult'),field=byId('copyText')
  const text=(web?location.origin+location.pathname:'')+'#'+id
  const tip=web?'Open it in your browser.':'Paste it in the Wiki search box and press Enter.'
  field.value=text
  field.hidden=false
  result.textContent='Copying…'
  try{
    await navigator.clipboard.writeText(text)
    result.textContent='Copied. '+tip
  }catch{
    result.textContent='Select and copy the text below. '+tip
    if(document.activeElement===byId('copy')&&field===byId('copyText')){
      field.focus()
      field.select()
    }
  }
}
function filter(){
  const tokens=fold(search.value.trim()).split(/\s+/)
  const code=search.value.trim(),linked=code.startsWith('#')&&index.get(code.slice(1))
  if(linked)group.value=''
  filtered=linked?[linked]:rows.filter(r=>(!group.value||r.group===group.value)&&tokens.every(t=>r.words.includes(t)))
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
function read(){
  current=index.get(location.hash.slice(1))||index.get('first-steps')
  const {id,title,body,links,facts,subtitle,related}=current
  document.title=title+' · Elsewhere Wiki'
  const details=facts?'<dl>'+facts.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':''
  const more=(related||[]).map(key=>'<a href="#'+esc(key)+'">'+esc(index.get(key).title)+'</a>').join('')
  const refs=links.map(l=>'<a rel="noopener" target="_blank" href="'+esc(l.url)+'" title="'+esc(l.file||l.label)+'">'+esc(l.label)+' ↗</a>').join('')
  const example=id==='fuel-and-roadside-stops'?'<p><a target="_blank" rel="noopener" href="'+
    (offline?'./Elsewhere%203D.html':'http://127.0.0.1:4173/')+'?capture=off#seed=Survey-8d8afa50&amp;x=-11047.162&amp;y=-18401.352&amp;z=17">Visit Daybreak Motel on the E97 ↗</a></p>':''
  article.innerHTML='<div class="crumb"><span>'+esc(current.group)+(subtitle?' / '+esc(subtitle):'')+'</span><button id="copy">'+(web?'Copy link':'Copy article code')+'</button></div>'+
    '<p id="copyResult" role="status"></p><input id="copyText" aria-label="Article link or code" aria-describedby="copyResult" dir="ltr" translate="no" spellcheck="false" readonly hidden>'+
    '<h1>'+esc(title)+'</h1>'+body.map(p=>'<p>'+formatted(p)+'</p>').join('')+example+details+
    (more?'<h3>Related articles</h3><div class="links">'+more+'</div>':'')+
    '<h3>Source and tests on GitHub</h3><div class="links sources">'+refs+'</div>'
  byId('copy').onclick=()=>copyArticle(id)
  entries.querySelector('[aria-current]')?.removeAttribute('aria-current')
  const link=Array.from(entries.querySelectorAll('a')).find(a=>a.hash==='#'+id)
  if(link){
    link.setAttribute('aria-current','page')
    const top=link.getBoundingClientRect().top-entries.getBoundingClientRect().top
    if(top<0||top+link.offsetHeight>entries.clientHeight)entries.scrollTop+=top-32
  }
  byId('reader').scrollTop=0
  if(matchMedia('(max-width:760px)').matches&&location.hash)article.scrollIntoView()
}
function reset(){
  search.value=group.value=''
  filter()
  search.focus()
}
search.oninput=group.onchange=filter
byId('reset').onclick=reset
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
  if(e.key==='/'&&e.target!==search){e.preventDefault();search.focus();search.select()}
  if(e.key==='Escape'&&e.target===search)reset()
  if(e.key==='Enter'&&e.target===search&&filtered.length){
    location.hash=filtered[0].id
    article.focus()
  }
})
window.addEventListener('hashchange',read)
filter()
read()
