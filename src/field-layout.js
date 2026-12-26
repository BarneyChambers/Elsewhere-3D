import {esc} from './icons.js'
import {phrase} from './message-format.js'

// Use logical room inside the game sheet. In particular the 150% option
// gives a 960 px viewport roughly the same space as a 640 px viewport.
export function fieldLayout(w,h){
  if(w>=740&&h>=574)return ''
  return w>=395&&(h<432||w>h*1.24)?'across':'stack'
}

const pages=['map','find','route','more']
export function fieldTabs(){
  const captions=[
    ['map',phrase('field.caption.map','Map'),phrase('field.section.map','Map controls'),'mapControls'],
    ['find',phrase('field.caption.find','Find'),phrase('field.section.find','Find a place'),'mapControls'],
    ['route',phrase('field.caption.route','Route'),phrase('field.section.route','Route options'),'surfaceRoute'],
    ['more',phrase('field.caption.more','More'),phrase('field.section.more','More tools and location'),'fieldTools']
  ]
  return '<div id="fieldbar" role="group" aria-label="'+esc(phrase('field.sections','Field map sections'))+'" hidden>'+
    captions.map(([id,label,title,target])=>'<button type="button" data-field-page="'+id+
      '" aria-label="'+esc(title)+'" aria-controls="'+target+'" aria-pressed="false">'+
      esc(label)+'</button>').join('')+'</div>'
}

// Keep a single copy of every real control. Changing the available room
// must not reopen the map, reset a preview or replace a pending route.
export function bindFieldLayout(map,canvas,prior){
  const doc=canvas.ownerDocument,win=doc?.defaultView,bar=doc?.getElementById?.('fieldbar')
  if(!win||!bar)return
  const sheet=canvas.closest('.sheet'),body=bar.closest('.fieldShell')
  const tools=doc.getElementById('fieldTools'),controls=doc.getElementById('mapControls')
  const route=doc.getElementById('surfaceRoute'),title=doc.getElementById('panelTitle')
  const routeTools=route.querySelector('.mapRoute .tools'),modes=routeTools.querySelector('.fieldModes')
  const legend=doc.getElementById('mapLegend'),directions=doc.getElementById('routestatus')
  const tabs=Array.from(bar.querySelectorAll('button')),byPage=id=>tabs[pages.indexOf(id)]
  const reference=sheet.querySelector('.mapSeed'),stamp=reference?.cloneNode(false)
  if(stamp){
    stamp.className='fieldStamp'
    tools.append(stamp)
  }
  let active=pages.includes(prior)?prior:'map',below,size
  const panelFor=el=>tools.contains(el)?'more':route.contains(el)?'route':
    controls.contains(el)?el.closest('.mapPlaces,#floorKey')?'find':'map':null
  const show=(key,reveal=false)=>{
    active=map.onFloor&&key==='route'?'map':key
    body.dataset.view=active
    for(const button of tabs)button.setAttribute('aria-pressed',String(button.dataset.fieldPage===active))
    if(!size)return
    const pane=active==='more'?tools:active==='route'?route:controls
    pane.scrollTop=0
    if(reveal)byPage(active).focus({preventScroll:true})
  }
  const location=()=>{
    title.title=title.textContent
    doc.getElementById('fieldName').textContent=title.textContent
    if(stamp)stamp.replaceChildren(...Array.from(reference.childNodes,n=>n.cloneNode(true)))
  }
  const sync=()=>{
    if(below===map.onFloor)return
    below=map.onFloor
    location()
    const find=byPage('find')
    find.textContent=below?phrase('field.caption.rooms','Rooms'):phrase('field.caption.find','Find')
    find.setAttribute('aria-label',below?phrase('field.section.rooms','Rooms on this floor'):phrase('field.section.find','Find a place'))
    byPage('route').hidden=below
    show(active)
  }
  const fit=()=>{
    const zoom=parseFloat(win.getComputedStyle(sheet).zoom)||1
    const type=fieldLayout(doc.documentElement.clientWidth/zoom,doc.documentElement.clientHeight/zoom)
    if(type===size)return
    const focused=doc.activeElement
    const previous=panelFor(focused)
    const compact=!!size
    size=type
    map.cancelGesture?.()
    if(type){
      sheet.dataset.fieldSize=type
      if(!compact){
        body.append(tools)
        route.append(legend)
        routeTools.prepend(modes)
      }
      bar.hidden=false
      if(previous)active=previous
      show(active)
      sheet.scrollTop=0
    }else if(compact){
      delete sheet.dataset.fieldSize
      bar.hidden=true
      body.prepend(tools)
      route.prepend(legend)
      routeTools.append(modes)
      controls.scrollTop=route.scrollTop=tools.scrollTop=0
    }
    if(!size&&bar.contains(focused))canvas.focus()
    else if(previous){
      focused.focus({preventScroll:true})
      focused.scrollIntoView({block:'nearest',inline:'nearest'})
    }
  }
  bar.onclick=e=>{
    const button=e.target.closest('[data-field-page]')
    if(button)show(button.dataset.fieldPage,true)
  }
  bar.onkeydown=e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||e.defaultPrevented)return
    const allowed=tabs.filter(t=>!t.hidden),i=allowed.indexOf(e.target)
    const delta=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0
    if(!delta||i<0)return
    e.preventDefault()
    e.stopPropagation()
    show(allowed[(i+delta+allowed.length)%allowed.length].dataset.fieldPage,true)
  }
  sync()
  fit()
  win.addEventListener('resize',fit)
  return {
    sync,location,
    result(){
      // A route can finish after the reader has gone back to the map.
      // Reveal the answer only on this page, leaving other tabs alone.
      if(!size||active!=='route')return
      route.scrollTop=0
      if(routeTools.contains(doc.activeElement))directions.focus({preventScroll:true})
    },
    get page(){return active},
    dispose(){
      win.removeEventListener('resize',fit)
      bar.onkeydown=bar.onclick=null
    }
  }
}
