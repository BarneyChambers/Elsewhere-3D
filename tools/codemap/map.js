// Indexes refer to one immutable inventory for the lifetime of this page.
// The fragment stores portable project paths, never the sorted row numbers.
const project={atlas:'Atlas',game:'3D'}
const root={atlas:'Elsewhere',game:'Elsewhere-3D'}
const key=f=>f.repo+'/'+f.path
const base=f=>f.path.split('/').at(-1)
const lower=s=>s.toLowerCase()
const number=n=>n.toLocaleString('en-GB')
const blank=()=>({scope:'all',kind:'',system:'',term:''})

export function fileSearch({files,groups}){
  const rows=files.map((f,i)=>{
    const path=lower(f.path),name=lower(base(f))
    const symbols=f.symbols.map(([label])=>lower(label))
    const group=groups[f.group]
    const body=[project[f.repo],path,f.kind,group.title,group.about,...symbols].join('\n').toLowerCase()
    return {f,i,path,name,symbols,body}
  })
  return filters=>{
    const {scope,kind,system,term}={...blank(),...filters}
    const q=lower(term.trim()),words=q.split(/\s+/)
    const hits=[]
    for(const {f,i,path,name,symbols,body} of rows){
      if(scope!=='all' && scope!==f.repo || kind && kind!==f.kind || system!=='' && +system!==f.group)continue
      if(q && !words.every(word=>body.includes(word)))continue
      const pick=q?symbols.findIndex(s=>s===q):-1
      const match=pick!==-1?pick:q?symbols.findIndex(s=>s.includes(q)):-1
      const score=!q?0:path===q||name===q||name===q+'.js'?0:pick!==-1?1:
        name.startsWith(q)?2:name.includes(q)?3:path.includes(q)?4:match!==-1?5:6
      hits.push({i,score,line:match===-1?0:f.symbols[match][1],symbol:match===-1?'':f.symbols[match][0]})
    }
    if(q)hits.sort((a,b)=>a.score-b.score||a.i-b.i)
    return hits
  }
}

export function checksFor({files,trails},i){
  const f=files[i],direct=new Set(f.usedBy.filter(id=>files[id].kind==='Tests'))
  const related=new Set()
  const include=id=>{
    if(id!==i&&!direct.has(id)&&files[id].kind==='Tests')related.add(id)
  }
  for(const t of trails)if(t.steps.includes(i))t.steps.forEach(include)
  files.forEach((g,id)=>{if(f.group===g.group)include(id)})
  return {direct:[...direct],related:[...related]}
}

export function github(model,i,line=0){
  const f=model.files[i]
  let {ref,dirty}=model.revisions[f.repo]
  const path=f.path.split('/').map(encodeURIComponent).join('/')
  const repo='https://github.com/BarneyChambers/'
  if(f.path==='Elsewhere')return repo+root.atlas+'/tree/'+model.revisions.atlas.ref
  return repo+root[f.repo]+'/blob/'+ref+'/'+path+(line>0&&!dirty?'#L'+line:'')
}

const views=['overview','links','tests','symbols','source','system']
export function readState(model,hash){
  const params=new URLSearchParams(hash.replace(/^#/,''))
  const i=model.files.findIndex(f=>key(f)===params.get('file'))
  const fallback=model.files.findIndex(f=>key(f)==='atlas/src/world.js')
  const id=i>=0?i:Math.max(0,fallback)
  const route=model.trails.findIndex(t=>t.name===params.get('via'))
  const via=route>=0?route:Math.max(0,model.trails.findIndex(t=>t.steps.includes(id)))
  const n=Number(params.get('line'))
  const line=Number.isInteger(n)&&n>0&&n<=model.files[id].lines?n:0
  const tab=params.get('tab')
  return {id,via,line,tab:views.includes(tab)?tab:'overview'}
}

export function start(doc,win){
  const $=id=>doc.getElementById(id)
  const model=JSON.parse($('index').textContent)
  const {files,groups,trails,revisions}=model
  const search=fileSearch(model)
  let sources,scope='all',current=readState(model,win.location.hash),hits=[]
  const node=(tag,cls='',label='')=>{
    const el=doc.createElement(tag)
    if(cls)el.className=cls
    el.textContent=label
    return el
  }
  const box=(cls,label)=>node('div',cls,label)
  const span=(cls,label)=>node('span',cls,label)
  const option=(name,value)=>{
    const o=node('option','',name)
    o.value=value
    return o
  }
  const external=(href,title)=>{
    const a=node('a','out',title+' ↗')
    a.href=href;a.target='_blank';a.rel='noreferrer'
    return a
  }
  const addr=(id,tab='overview',line=0,via=current.via)=>{
    const p=new URLSearchParams({file:key(files[id]),via:trails[via].name})
    if(tab!=='overview')p.set('tab',tab)
    if(line)p.set('line',line)
    return '#'+p.toString().replaceAll('%2F','/')
  }
  const badge=repo=>span('badge '+repo,project[repo])
  const jump=(cls,label,...args)=>{
    const a=node('a',cls,label)
    a.href=addr(...args)
    return a
  }
  function fileLink(i,cls='item',line=0,via=current.via){
    const f=files[i]
    const a=jump(cls+' '+f.repo,'',i,line?'source':'overview',line,via)
    a.append(badge(f.repo),span('path',cls==='step'?base(f):f.path))
    a.title=project[f.repo]+' / '+f.path
    if(i===current.id)a.setAttribute('aria-current','page')
    return a
  }
  function list(parent,ids,className='table'){
    const all=box(className)
    for(const i of ids)all.append(fileLink(i))
    parent.append(all)
  }
  function groupByRepo(select,items,fn){
    for(const repo of ['atlas','game']){
      const target=node('optgroup')
      target.label=project[repo]
      items.forEach((item,i)=>{if(item.repo===repo)target.append(fn(item,i))})
      select.append(target)
    }
  }
  function systems(){
    const select=$('system')
    select.replaceChildren(option('All systems',''))
    groupByRepo(select,groups,(g,i)=>option(g.title,i))
    for(const opt of [...select.querySelectorAll('optgroup')]){
      if(scope!=='all'&&opt.label!==project[scope])opt.remove()
    }
    select.value=''
  }
  function filter(){
    hits=search({scope,system:$('system').value,term:$('search').value,kind:$('kind').value})
    const panel=$('files')
    panel.replaceChildren()
    panel.scrollTop=0
    $('total').textContent=number(hits.length)+(hits.length===1?' file':' files')
    if(!hits.length)panel.append(box('empty','No matches. Try another name or clear the filters.'))
    let shown=0
    function more(limit){
      panel.querySelector('.more')?.remove()
      const chunk=doc.createDocumentFragment()
      for(;shown<Math.min(limit,hits.length);shown++){
        const {i,symbol,line,score}=hits[shown]
        const a=fileLink(i,'item',score===1||score===5?line:0)
        if(symbol && (score===1||score===5))a.append(span('matched',symbol+' · '+line))
        chunk.append(a)
      }
      if(shown<hits.length){
        const moreButton=node('button','more','Show '+Math.min(100,hits.length-shown)+' more')
        moreButton.onclick=()=>more(shown+100)
        chunk.append(moreButton)
      }
      panel.append(chunk)
    }
    more(100)
  }
  function setScope(repo){
    scope=repo
    for(const b of $('scope').children)b.setAttribute('aria-pressed',String(b.dataset.scope===scope))
    systems()
    filter()
  }
  function reset(){
    $('search').value=''
    $('kind').value=''
    setScope('all')
  }
  function selectRoute(v){
    const route=(v+trails.length)%trails.length
    win.location.hash=addr(trails[route].steps[0],'overview',0,route)
  }
  function routes(i){
    const nav=box('suggestions')
    trails.forEach((t,v)=>{
      if(t.steps.includes(i)){
        const a=jump('routeLink',t.name+' →',i,'overview',0,v)
        nav.append(a)
      }
    })
    if(nav.children.length){
      $('view').append(node('h3','','Change routes'),nav)
    }
  }
  function heading(parent,title,count){
    const h=node('h3','',title)
    if(count!==undefined)h.append(span('pill',number(count)))
    parent.append(h)
  }
  function connections(i,all){
    const f=files[i],view=$('view')
    const graph=box('graph')
    const side=(title,ids)=>{
      const col=box('side')
      heading(col,title,ids.length)
      if(ids.length)list(col,all?ids:ids.slice(0,5),'nodes')
      else col.append(box('empty','No direct imports'))
      if(!all&&ids.length>5)col.append(jump('plain','See all '+ids.length+' →',i,'links'))
      graph.append(col)
    }
    side('Used by',f.usedBy)
    const middle=box('centre')
    middle.append(badge(f.repo),node('strong','',base(f)),span('eyebrow',f.kind))
    graph.append(middle)
    side('Imports',f.imports)
    view.append(graph)
    if(all){
      if(f.refs.length){
        heading(view,'File references',f.refs.length)
        list(view,f.refs)
      }
      if(f.packages.length){
        heading(view,'Packages and built-ins',f.packages.length)
        const row=box('suggestions')
        for(const name of f.packages)row.append(node('code','package',name))
        view.append(row)
      }
      view.append(node('p','fine','Import edges include static imports, re-exports, literal dynamic imports and require calls. File references include resolvable URL literals, local Python modules and linked page resources. The atlas packer also joins scripts in one scope.'))
    }
  }
  function nearby(f,n){
    const pre=node('pre','preview')
    pre.tabIndex=0
    const lines=sources[current.id].split('\n')
    const lo=Math.max(1,n-2),hi=Math.min(f.lines,n+8)
    for(let k=lo;k<=hi;k++){
      const a=jump('row'+(k===n?' chosen':''),'',current.id,'source',k)
      a.append(span('ln',k),span('line',lines[k-1]||' '))
      pre.append(a)
    }
    return pre
  }
  function outline(i,short){
    const f=files[i],view=$('view')
    if(!f.symbols.length){
      if(!short)view.append(box('empty','No named definitions. See Source or browse this system.'))
      return
    }
    const picks=short?f.symbols.slice(0,7):f.symbols
    heading(view,'Outline',f.symbols.length)
    const block=box('outline')
    for(const [name,line,kind] of picks){
      const a=jump('symbol','',i,'source',line)
      a.append(span('kind',kind),node('code','',name),span('n','L'+line))
      block.append(a)
    }
    view.append(block)
    if(f.symbols.length>picks.length)view.append(jump('plain','Show all definitions →',i,'symbols'))
  }
  function source(i,line){
    const view=$('view'),f=files[i]
    if(!sources)sources=JSON.parse($('sources').textContent)
    if(!sources[i]){
      view.append(box('empty','Binary assets and large datasets are indexed by path. Open the file on GitHub or browse this system for its source tools.'))
      return
    }
    const bar=node('form','lineForm')
    const label=node('label','','Go to line')
    const input=node('input')
    input.type='number';input.min='1';input.max=String(f.lines);input.value=String(line||1);input.required=true
    label.append(input)
    const go=node('button','plain','Go →')
    bar.append(label,go)
    bar.onsubmit=e=>{e.preventDefault();win.location.hash=addr(i,'source',Number(input.value))}
    view.append(bar)
    if(line){
      view.append(nearby(f,line),jump('plain','Clear line selection',i,'source'))
    }
    const full=node('details','full')
    full.open=!line
    full.append(node('summary','','Full file · '+number(f.lines)+' lines'))
    const draw=()=>{
      if(!full.open || full.querySelector('pre'))return
      const pre=node('pre','preview')
      pre.tabIndex=0
      const lines=sources[i].split('\n')
      for(let k=1;k<=f.lines;k++){
        const row=box('row'+(k===line?' chosen':''))
        const anchor=jump('ln',k,i,'source',k)
        anchor.title='Link to line '+k
        row.append(anchor,span('line',lines[k-1]||' '))
        pre.append(row)
      }
      full.append(pre)
      if(line)pre.scrollTop=Math.max(0,(line-4)*21)
    }
    full.ontoggle=draw
    view.append(full)
    draw()
  }
  function detail(){
    const {id:i,tab,line}=current
    const f=files[i],group=groups[f.group],checks=checksFor(model,i)
    const parts=f.path.split('/').slice(0,-1)
    $('crumbs').replaceChildren(badge(f.repo),jump('plain',group.title,i,'system'),span('folder',parts.join('/')))
    $('filename').textContent=base(f)
    doc.title=base(f)+' · Elsewhere code map'
    const actions=$('actions')
    const git=external(github(model,i,line),revisions[f.repo].dirty?'GitHub HEAD':'GitHub')
    actions.replaceChildren(git)
    const traits=[f.kind]
    if(f.lines)traits.push(number(f.lines)+' lines')
    if(f.bytes!==undefined)traits.push(f.bytes>1023?(f.bytes/1024).toFixed(1)+' KiB':f.bytes+' B')
    if(f.path==='Elsewhere')traits.push('Pinned submodule')
    $('stats').textContent=traits.join('  ·  ')
    const tabs=$('tabs')
    tabs.replaceChildren()
    const labels=['Overview','Links','Tests','Outline','Source','System']
    const counts=[0,f.imports.length+f.usedBy.length+f.refs.length,checks.direct.length+checks.related.length,f.symbols.length]
    views.forEach((v,n)=>{
      const a=jump('tab',labels[n],i,v)
      if(v===tab)a.setAttribute('aria-current','page')
      if(counts[n])a.append(span('pill',number(counts[n])))
      tabs.append(a)
    })
    const view=$('view')
    view.replaceChildren()
    if(tab==='overview'||tab==='system'){
      view.append(node('p','about',group.about))
      if(tab==='system'){
        const siblings=files.map((g,id)=>g.group===f.group?id:-1).filter(id=>id>=0)
        for(const kind of new Set(siblings.map(j=>files[j].kind))){
          const ids=siblings.filter(j=>files[j].kind===kind)
          heading(view,kind,ids.length)
          list(view,ids)
        }
      }else{
        connections(i,false)
        routes(i)
        outline(i,true)
      }
    }else if(tab==='tests'){
      heading(view,'Tests importing this file',checks.direct.length)
      if(checks.direct.length)list(view,checks.direct)
      else view.append(box('empty','No test imports this file directly.'))
      heading(view,'Tests in the same system or route',checks.related.length)
      if(checks.related.length)list(view,checks.related)
      else view.append(box('empty','No additional checks are listed for this system.'))
      view.append(node('p','fine','These are code relationships. Test coverage and pass results come from running the suites.'))
    }else if(tab==='links')connections(i,true)
    else if(tab==='source')source(i,line)
    else outline(i,false)
  }
  function render(){
    const {id,via}=current
    const route=trails[via]
    $('trail').value=String(via)
    const stations=$('steps')
    stations.replaceChildren()
    route.steps.forEach((n,k)=>{
      const end=files[n].kind==='Tests'
      if(end) return
      if(k)stations.append(span('arrow','→'))
      stations.append(fileLink(n,'step',0,via))
    })
    const checks=route.steps.filter(n=>files[n].kind==='Tests')
    const row=box('routeTests')
    row.append(span('checkLabel','Check with'))
    for(const n of checks)row.append(fileLink(n,'check',0,via))
    stations.append(row)
    detail()
    filter()
    const panel=$('files')
    const active=panel.querySelector('[aria-current]')
    if(active)panel.scrollTop=active.offsetTop-panel.offsetTop-panel.clientHeight/3
    $('main').scrollTop=0
    if(win.innerWidth<=830)$('main').scrollIntoView?.({block:'start'})
    return id
  }
  for(const [repo,{ref,dirty}] of Object.entries(revisions)){
    const a=external('https://github.com/BarneyChambers/'+root[repo]+'/tree/'+ref,
      ref.slice(0,8)+(dirty?' · working copy':''))
    a.prepend(badge(repo))
    $('revisions').append(a)
  }
  $('inventory').textContent=number(files.length)+' paths · '+groups.length+' systems · '+trails.length+' routes'
  $('foot').textContent='Elsewhere   /   Generator '+model.generator.slice(0,12)+'   ·   Offline snapshot. Rebuild with pnpm codemap.'
  $('kind').append(option('All files',''))
  for(const kind of [...new Set(files.map(f=>f.kind))].sort())$('kind').append(option(kind,kind))
  groupByRepo($('trail'),trails,(t,i)=>option(t.name,i))
  $('trail').onchange=e=>selectRoute(Number(e.target.value))
  $('next').onclick=()=>selectRoute(current.via+1)
  $('prev').onclick=()=>selectRoute(current.via-1)
  for(const b of $('scope').children)b.onclick=()=>setScope(b.dataset.scope)
  $('kind').onchange=filter
  $('system').onchange=filter
  $('search').oninput=filter
  $('search').onkeydown=e=>{
    if(e.key==='Enter')$('files').querySelector('a')?.click()
    if(e.key==='Escape'){e.preventDefault();reset()}
  }
  $('reset').onclick=reset
  $('locate').onclick=()=>{
    reset()
    setScope(files[current.id].repo)
    $('system').value=String(files[current.id].group)
    $('search').value=files[current.id].path
    filter()
    $('files').querySelector('a')?.focus()
  }
  win.addEventListener('keydown',e=>{
    if(e.key==='/'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){
      e.preventDefault()
      $('search').focus()
      $('search').select()
    }
  })
  win.addEventListener('hashchange',()=>{
    current=readState(model,win.location.hash)
    render()
    $('filename').focus({preventScroll:true})
  })
  systems()
  render()
}
if(typeof document!=='undefined')start(document,window)
