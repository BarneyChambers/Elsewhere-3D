import {esc,icon} from './icons.js'
import {items} from './items.js'
import {cap,keyText} from './control-labels.js'
import {menuActionFor} from './input-keys.js'
import {preparePanel} from './panel-focus.js'
import {packStamp} from './inventory-art.js'
import {guideItems,sourceGroups} from './stock/guide.js'
import {benefitLine} from './recipe-panel.js'
import {itemMass} from './appraisal.js'
import {ItemPreview,orbit,studyFabric} from './item-preview.js'
import {dyeKey,dyeLots} from './wardrobe/fabric-stack.js'
import {unpickPlan} from './wardrobe/unpick.js'
import {unpickPage} from './wardrobe/unpick-panel.js'
import {printPlan} from './wardrobe/printing.js'
import {printPage,firstPrint} from './wardrobe/printing-panel.js'
import {picker} from './wardrobe/fabric-picker.js'

export function studyButton(g,id,source){
  const label='Inspect '+esc(items[id].name)+' in 3D'
  return `<button type="button" class="studyLaunch" data-do="studyItem:${id}" title="${label}" aria-label="${label}">${packStamp(g,id,undefined,source)}<b>3D</b></button>`
}

// A gallery is a snapshot of the current search or the carried equipment.
// Browsing it never changes the item selected for use or transfer.
export function itemStudyState(app,id){
  const {game:g,panelId:from,supplyPage:page}=app
  if(!g||!Object.hasOwn(items,id))return
  let ids
  if(from==='pack'&&id===app.selected&&g.bag[id]){
    const order=(g.order??[]).filter(Boolean).map(key=>key.split(':')[0])
    ids=[...new Set([...order,...Object.keys(g.bag)])].filter(key=>g.bag[key]&&Object.hasOwn(items,key))
  }
  if(from==='loot'&&g.cache[app.data?.id]?.[id]){
    ids=Object.keys(g.cache[app.data.id]).filter(key=>Object.hasOwn(items,key))
    return {ids,from,index:ids.indexOf(id),source:app.data}
  }
  if(from==='supplies'&&!page?.list&&page?.id===id)ids=page.inspectIds?.slice()
  if(!ids?.includes(id))return
  return {ids,from,index:ids.indexOf(id),query:from==='supplies'?page.query:''}
}

export function endItemStudy(app){
  app.itemStudy?.dispose?.()
  app.itemStudy=null
}

export function studyDetails(g,id,query='',source,chosen){
  const item=items[id],row=guideItems().find(entry=>entry.id===id)
  const locations=sourceGroups(row,query).slice(0,3)
  const count=g.bag[id]||0
  return `<div class="studyTitle">${packStamp(g,id,undefined,source,chosen)}<div>
      <small>${esc(row.group)}</small><h2>${esc(item.name)}</h2></div></div>
    <div class="studyMass"><span>${itemMass(item.weight)} each</span><span>${count?count+' in pack':'Not carried'}</span></div>
    ${source?'<p>'+esc(source.name||'Supplies')+' · × '+(g.cache[source.id]?.[id]??0)+'</p>':''}
    ${picker(g,id,true,source,chosen)}
    ${item.note?'<p>'+esc(item.note)+'</p>':''}${benefitLine(item)}
    ${locations.map(({label,list})=>`<h3>${esc(label)}</h3><p>${esc(list.slice(0,3).join(' · '))}</p>`).join('')}`
}

const turn=.31
const changes={left:[-turn,0],right:[turn,0],up:[0,-turn],down:[0,turn],closer:[0,0,1.25],away:[0,0,.8]}
const keys={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',Equal:'closer',Minus:'away',
  Home:'reset',PageUp:'prev',PageDown:'next'}
function control(name,label,text=label){
  return `<button type="button" data-spin="${name}" aria-label="${label}" title="${label}">${text}</button>`
}

export function showItemStudy(app){
  const host=document.getElementById('panel'),state=app.itemStudy,g=app.game
  const restore=preparePanel(host,'itemStudy')
  state.dispose?.()
  const {from,ids,source}=state
  const preview=new ItemPreview()
  host.hidden=false
  host.innerHTML=`<section class="locker study" role="dialog" aria-modal="true" aria-label="Inspect item">
    <header class="invBar">
      <div><span class="invInlay">${icon('rotate',22)} Inspect</span><span>${source?'Nearby supplies':from==='pack'?'In your pack':'Supply guide'}</span></div>
      <button data-do="close">Back to ${source?'supplies':from==='pack'?'pack':'guide'} ${cap('back')}</button>
    </header>
    <div class="studyBody">
      <div class="studyBench invPane">
        <div class="studyStage">
          <canvas tabindex="0" role="img" aria-describedby="turnHelp"></canvas>
          <div class="studyOffline" hidden></div>
          <span id="turnHelp">Drag or use ${['modelLeft','modelUp','modelDown','modelRight'].map(keyText).join(' ')} to turn</span>
          <div class="studyScale"></div>
          <output aria-label="Magnification"></output>
        </div>
        <div class="studyTools">
          <div>${control('left','Turn left','←')}${control('right','Turn right','→')}${control('up','Tip up','↑')}${control('down','Tip down','↓')}</div>
          <div>${control('away','Zoom out','−')}${control('closer','Zoom in','+')}${control('reset','Reset view',icon('rotate',19))}</div>
          ${control('light','Light background','Light')}
        </div>
      </div>
      <div class="studySide invPane">
        <article class="invScroll" aria-live="polite" aria-atomic="true"></article>
        <nav aria-label="Browse items">${control('prev','Previous item','‹ Prev')}<span></span>${control('next','Next item','Next ›')}</nav>
      </div>
    </div>
  </section>`
  const root=host.querySelector('.study'),$=s=>root.querySelector(s)
  const canvas=$('canvas'),stage=$('.studyStage'),scale=$('.studyScale'),backup=$('.studyOffline')
  const light=$('[data-spin="light"]')
  let request=0,drag,chosen,finish
  const background=()=>{
    light.setAttribute('aria-pressed',String(!!state.light))
    stage.classList.toggle('paper',!!state.light)
  }
  const failed=()=>{
    const id=ids[state.index]
    backup.innerHTML=packStamp(g,id,undefined,source,chosen)+'<p>3D view unavailable</p>'
    backup.hidden=false
    canvas.hidden=scale.hidden=$('output').hidden=$('#turnHelp').hidden=true
  }
  const draw=()=>{
    if(request||canvas.hidden)return
    request=requestAnimationFrame(()=>{
      request=0
      try{
        const bar=preview.paint(app.view,canvas)
        if(!bar)return
        scale.textContent=bar.label
        scale.style.width=bar.length+'px'
        $('output').textContent=Number(preview.pose.zoom.toFixed(2))+'×'
      }catch{failed()}
    })
  }
  const choose=(index,shade,plan)=>{
    finish=plan
    state.index=(index+ids.length)%ids.length
    const id=ids[state.index],article=$('article')
    const spare=state.unpicking&&unpickPlan(g,id,shade&&dyeKey(shade))
    chosen=spare?.lot.dye??plan?.result??shade
    article.innerHTML=state.unpicking?unpickPage(g,spare):plan?printPage(g,plan):studyDetails(g,id,state.query,source,chosen)
    article.scrollTop=0
    $('nav span').textContent=(state.index+1)+' / '+ids.length
    canvas.setAttribute('aria-label',items[id].name+' in 3D')
    backup.hidden=true
    canvas.hidden=scale.hidden=$('output').hidden=$('#turnHelp').hidden=false
    try{
      const pose=(shade||plan&&preview.item)&&preview.pose
      preview.load(app.view,g,id,source,chosen)
      if(pose)preview.pose=pose
      draw()
    }catch{failed()}
  }
  $('article').onclick=e=>{
    const swatch=e.target.closest('[data-ink],[data-sheet],[data-print-lot],[data-print-reset]')
    if(finish&&swatch){
      const {id,ink,sheet,key}=finish
      const d=swatch.dataset
      const toggle=(choice,previous)=>choice===previous?'':choice??previous
      const plan=printPlan(g,id,d.printLot??key,
        d.printReset!==undefined?'':toggle(d.ink,ink),d.printReset!==undefined?'':toggle(d.sheet,sheet))
      const top=$('article').scrollTop
      const buttons='[data-ink],[data-sheet],[data-print-lot],[data-print-reset]'
      const position=[...root.querySelectorAll(buttons)].indexOf(swatch)
      choose(state.index,undefined,plan)
      $('article').scrollTop=top
      root.querySelectorAll(buttons)[position]?.focus({preventScroll:true})
      return
    }
    const dye=e.target.closest('[data-show-dye]')?.dataset.showDye
    if(!dye)return
    const id=ids[state.index]
    const lot=dyeLots(studyFabric(g,id,source),source?g.cache[source.id]?.[id]:g.bag[id]).find(x=>dyeKey(x)===dye)
    if(!lot)return
    choose(state.index,lot)
    $('[data-show-dye][aria-pressed=true]')?.focus()
  }
  const change=cmd=>{
    if(cmd==='next'||cmd==='prev'){
      if(ids.length>1){
        const index=(state.index+(cmd==='next'?1:-1)+ids.length)%ids.length
        choose(index,undefined,state.printing?firstPrint(g,ids[index]):undefined)
      }
      return
    }
    if(cmd==='light'){state.light=!state.light;background();return}
    if(canvas.hidden)return
    if(cmd==='reset')preview.reset()
    else if(changes[cmd])orbit(preview.pose,...changes[cmd])
    draw()
  }
  for(const b of root.querySelectorAll('[data-spin]'))b.onclick=()=>change(b.dataset.spin)
  if(ids.length<2)for(const b of root.querySelectorAll('nav button'))b.disabled=true
  canvas.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    const key=menuActionFor('weaponModel',e)?.code??(['Home','PageUp','PageDown'].includes(e.code)?e.code:null)
    if(!key||!Object.hasOwn(keys,key))return
    e.preventDefault()
    change(keys[key])
  }
  canvas.onpointerdown=e=>{
    if(e.button||drag)return
    canvas.focus({preventScroll:true})
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  }
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId||canvas.hidden)return
    orbit(preview.pose,(e.clientX-drag.x)*.012,(e.clientY-drag.y)*.012)
    drag.x=e.clientX;drag.y=e.clientY
    draw()
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(drag?.id===e.pointerId)drag=null
  }
  canvas.onwheel=e=>{
    if(e.ctrlKey||e.metaKey||!e.deltaY)return
    e.preventDefault()
    change(e.deltaY<0?'closer':'away')
  }
  const observer=new ResizeObserver(draw)
  observer.observe(canvas)
  state.dispose=()=>{
    observer.disconnect()
    cancelAnimationFrame(request)
    preview.dispose()
  }
  background()
  choose(state.index,undefined,state.printing&&from==='pack'?firstPrint(g,ids[state.index]):undefined)
  restore()
  if(!canvas.hidden)canvas.focus({preventScroll:true})
}
