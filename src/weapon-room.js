import * as T from 'three'
import {equipmentHint,equipmentLeads} from './stock/locations.js'
import {readableDistance} from './geo.js'
import {guns,weapons,starterIds} from './field-kit.js'
import {selectGun} from './field-state.js'
import {packAction} from './server-actions.js'
import {setMechanism} from './weapon-finish.js'
import {opticChoices,weaponFit} from './weapon-design.js'
import {esc,icon} from './icons.js'
import {menuActionFor,menuContext} from './input-keys.js'
import {cap,keyName,keyText} from './control-labels.js'

const collection={...weapons,...Object.fromEntries(starterIds.map(id=>[id,guns[id]]))}
const ids=Object.keys(collection)
const section=id=>!weapons[id]?4:Number(id.slice(2))<=100?0:Number(id.slice(2))<=150?1:Number(id.slice(2))<=175?2:3
const groups=['Firearms','Melee','Throwables','Specialist','Originals']
const normalize=text=>text.toLowerCase().replace(/[^a-z0-9]/g,'')
const title=id=>collection[id].category||collection[id].familyName
const keywords=new Map(ids.map(id=>[id,normalize(collection[id].name+' '+title(id)+' '+groups[section(id)]+' '+equipmentHint(id))]))
const sights={
  iron:['Iron','M2 8h4v9h12V8h4M12 17V7m-1 0h2'],
  reflex:['Red dot','M4 18V9c0-7 16-7 16 0v9ZM2 21h20M11 11a1 1 0 1 0 2 0 1 1 0 1 0-2 0'],
  scope:['4× Scope','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M2 12h6m8 0h6M12 2v6m0 14v-8m-3 1 3-3 3 3'],
  precision:['8× Scope','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M2 12h20M12 2v20M8 11v2m8 0v-2m-5 5h2']
}

// The paused turntable uses the same GL context and mesh as play. Only
// input, a selection change or a resize produces another render/readback.
export class WeaponStudio{
  constructor(){
    this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(25,1,.01,10)
    this.target=new T.WebGLRenderTarget(2,2,{samples:4})
    this.center=new T.Vector3()
  }
  paint(view,canvas,id,yaw,pitch,zoom,opticKey){
    const {gl,props,uniforms}=view,{camera,scene,target}=this
    const w=Math.min(1780,Math.round(canvas.clientWidth*1.6)),h=Math.round(canvas.clientHeight*w/canvas.clientWidth)
    if(!canvas.isConnected||!w||!h)return
    const {geometry,material}=props.get(id,opticKey)
    if(!this.item){
      this.item=new T.Mesh(geometry,material)
      scene.add(this.item)
    }
    const item=this.item
    item.geometry=geometry;item.material=material
    setMechanism(material)
    geometry.boundingBox.getCenter(this.center)
    const distance=geometry.boundingSphere.radius
    item.rotation.set(pitch,yaw,0,'XYZ')
    item.position.copy(this.center).negate().applyQuaternion(item.quaternion)
    camera.aspect=w/h
    const size=geometry.boundingBox.getSize(this.size??=new T.Vector3())
    const span=Math.max(size.x,size.y,Math.max(size.x,size.z)/camera.aspect,distance*.71)
    camera.position.z=(span*2.7+distance*.32)/zoom
    camera.updateProjectionMatrix()
    const previous=gl.getRenderTarget(),alpha=gl.getClearAlpha(),studio=uniforms.inPack.value
    if(canvas.width!==w||canvas.height!==h){
      canvas.width=w;canvas.height=h
      target.setSize(w,h)
    }
    if(this.image?.width!==w||this.image?.height!==h){
      this.image=new ImageData(w,h)
      this.buffer=new Uint8Array(this.image.data.buffer)
    }
    try{
      uniforms.inPack.value=1
      gl.setClearAlpha(0);gl.setRenderTarget(target);gl.render(scene,camera)
      gl.setRenderTarget(previous)
      gl.readRenderTargetPixels(target,0,0,w,h,this.buffer)
      canvas.getContext('2d').putImageData(this.image,0,0)
    }finally{
      gl.setRenderTarget(previous);gl.setClearAlpha(alpha)
      uniforms.inPack.value=studio
    }
  }
}

export function weaponRoom(app,root,back){
  const g=app.game,studio=app.weaponStudio??=new WeaponStudio()
  const leads=equipmentLeads(g)
  let selected=app.lastInspected||g.loan||g.equip.gun||ids[0],filtered=ids,group=-1
  let yaw=1.32,pitch=.16,zoom=1,pending=false,drag=null
  root.innerHTML=`<section class="weaponRoom" aria-label="Armoury">
    <header class="invBar"><div><span class="invInlay">${icon('pack',21)} Armoury</span><span>${g.testKit?'Playtest rack':'Field catalogue'}</span></div>
      <nav><button data-back>Back to inventory ${cap('back')}</button><button data-do="close" aria-label="Resume game">Resume ${icon('x',19)}</button></nav></header>
    <div class="bench">
      <div class="weaponIndex">
        <input type="search" spellcheck="false" placeholder="Search name, type or source" aria-label="Search weapons">
        <div class="weaponFilters">${['All',...groups].map((label,i)=>`<button data-filter="${i-1}" aria-pressed="${i===0}">${label}</button>`).join('')}</div>
        <div class="invSub"><label class="sourceCheck"><input type="checkbox" data-nearby> Local sources</label><small data-count></small></div>
        <div class="weaponList" role="group" aria-label="Weapon list"></div>
      </div>
      <article class="weaponFile">
        <div data-heading></div>
        <div class="weaponGlass"><canvas tabindex="0" aria-label="Weapon model. Drag or use ${['modelLeft','modelUp','modelDown','modelRight'].map(keyText).join(' ')} to turn. Scroll or use ${keyText('modelNear')} and ${keyText('modelFar')} to zoom."></canvas>
          <div><span>Drag to turn &nbsp; · &nbsp; ${keyText('modelNear')} / ${keyText('modelFar')} to zoom</span><button data-reset>Reset view</button></div>
        </div>
        <div>
          <div class="opticStrip" hidden>
            <small>Optic</small>
            <div class="opticChoices" role="group" aria-label="Fit an optic"></div>
            <span><b data-sight-view></b> · Toggle ${cap('sight')}</span>
          </div>
          <div data-details></div>
        </div>
        <footer><p role="status"></p><button class="invButton gold" data-equip></button></footer>
      </article>
    </div>
  </section>`
  const $=s=>root.querySelector(s),canvas=$('canvas'),search=$('input'),list=$('.weaponList')
  const equip=$('[data-equip]'),status=$('[role=status]')
  const strip=$('.opticStrip'),choices=$('.opticChoices'),sightView=$('[data-sight-view]')
  function updateSightView(){
    sightView.textContent=weaponFit(selected,g.gunOptics[selected]).magnification>1?'Scope view':'First person'
  }
  function showOptics(id){
    const options=guns[id]?opticChoices(id):[]
    strip.hidden=options.length<2
    if(strip.hidden){choices.replaceChildren();return}
    const current=weaponFit(id,g.gunOptics[id]).opticKey,factory=weaponFit(id).opticKey
    choices.innerHTML=options.map(key=>{
      const [label,path]=sights[key]
      return `<button data-optic="${key}" aria-pressed="${key===current}" title="${label}${key===factory?' · Factory sight':''}">
        <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="${path}"/></svg>
        ${label}</button>`
    }).join('')
    updateSightView()
  }
  function fitOptic(button){
    const key=button.dataset.optic
    if(button.getAttribute('aria-pressed')==='true')return
    if(key===weaponFit(selected).opticKey)delete g.gunOptics[selected]
    else g.gunOptics[selected]=key
    app.online?.command({cmd:'optic',k:selected,optic:g.gunOptics[selected]??null})
    app.packChanged=true
    for(const el of choices.children)el.setAttribute('aria-pressed',String(el===button))
    updateSightView()
    paint()
  }
  function paint(){
    if(pending)return
    pending=true
    requestAnimationFrame(()=>{
      pending=false
      if(canvas.isConnected&&filtered.length)studio.paint(app.view,canvas,selected,yaw,pitch,zoom,g.gunOptics[selected])
    })
  }
  function reset(){
    yaw=1.32;pitch=.16;zoom=1
    paint()
  }
  function inspect(id){
    selected=app.lastInspected=id
    const w=collection[id],gun=guns[id],owned=!!g.bag[id],loan=g.testKit&&weapons[id]&&!owned
    const current=g.equip.gun===id||g.equip.blade===id,throwable=section(id)===2
    showOptics(id)
    const stats=gun?[['Power',w.power],['Capacity',w.size],['Interval',w.period+' s'],['Reload',w.reload+' s']]:
      throwable?[['Power',w.power],['Radius',w.radius+' m'],['Control',keyName('slot13')]]:
      [['Power',w.power],['Interval',w.period+' s'],['Length',Math.round(w.length/10)+' cm']]
    stats.push(['Weight',w.mass+' kg'])
    $('[data-heading]').innerHTML=`<small>${esc(groups[section(id)])} &nbsp; / &nbsp; ${esc(title(id))}</small><h2>${esc(w.name)}</h2>`
    const lead=leads.get(id),where=equipmentHint(id)
    const mark=lead?`<button type="button" data-source title="${esc(lead.name)}" aria-label="Mark possible source at ${esc(lead.name)}">${icon('map',16)} Mark · ${readableDistance(Math.sqrt(lead.distance))}</button>`:''
    $('[data-details]').innerHTML=`<div class="weaponStats">${stats.map(([k,v])=>`<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>
      <p>${esc(w.note)}</p>
      <div class="weaponSource"><div><small>Where to look</small><span>${esc(where)}</span></div>${mark}</div>`
    status.textContent=loan?(g.loan?'Returns '+collection[g.loan].name+' to the rack.':'Borrow one selection at a time.') :
      owned?(throwable?'Assign to the '+keyName('slot13')+' slot.':current?'Already in hand.':'Carried in your pack.'):lead?'Possible local source · '+lead.name:'Search these locations to find one.'
    equip.textContent=current?'Equipped':throwable?'Assign to '+keyName('slot13'):loan?'Borrow & equip':'Equip'
    equip.disabled=current||!(owned||loan)
    list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false')
    const row=list.querySelector('[data-model="'+id+'"]')
    row?.setAttribute('aria-pressed','true')
    if(row&&(row.offsetTop<list.scrollTop||row.offsetTop+row.clientHeight>list.scrollTop+list.clientHeight))list.scrollTop=row.offsetTop-list.clientHeight*.4
    reset()
  }
  function filter(){
    const query=normalize(search.value),local=$('[data-nearby]').checked
    filtered=ids.filter(id=>(!local||leads.has(id))&&(group<0||group===section(id))&&keywords.get(id).includes(query))
    $('[data-count]').textContent=filtered.length+' / '+ids.length
    list.innerHTML=filtered.map(id=>`<button data-model="${id}" aria-pressed="false"><i>${weapons[id]?id.slice(2):'•'}</i>
      <span>${esc(collection[id].name)}<small>${esc(title(id))}</small></span>${g.bag[id]?'<em>In pack</em>':''}</button>`).join('')||(local?'<p>No matching sources nearby. Clear Local sources to search the full catalogue.</p>':'<p>No matches. Try another name, category or place.</p>')
    $('.weaponFile').hidden=!filtered.length
    if(filtered.length)inspect(filtered.includes(selected)?selected:filtered[0])
  }
  root.onclick=e=>{
    const button=e.target.closest('button')
    if(!button)return
    const data=button.dataset
    if(data.optic)fitOptic(button)
    if(data.model)inspect(data.model)
    if(data.filter!==undefined){
      group=Number(data.filter)
      for(const el of root.querySelectorAll('[data-filter]'))el.setAttribute('aria-pressed',String(el===button))
      filter()
    }
    if(data.source!==undefined){
      const spot=leads.get(selected)
      if(spot){
        g.marker=spot.p.slice();g.route=g.directions=null
        app.show('map')
      }
      return
    }
    if(data.back!==undefined)back()
    if(data.reset!==undefined)reset()
    if(data.equip!==undefined&&!equip.disabled){
      if(selectGun(g,selected)){
        app.online?.command(packAction('selectGun',selected))
        app.selected=selected;app.packChanged=true
        back()
      }else status.textContent='Finish your current action and try again on foot.'
    }
  }
  $('[data-nearby]').onchange=filter
  search.oninput=filter
  const magnify=factor=>{zoom=T.MathUtils.clamp(zoom*factor,.68,2.4);paint()}
  canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0012))}
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]}
  canvas.onpointermove=e=>{
    if(!drag)return
    yaw=drag[2]+(e.clientX-drag[0])*.012;pitch=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.012,-1.52,1.52)
    paint()
  }
  canvas.onpointerup=canvas.onlostpointercapture=()=>{drag=null}
  root.onkeydown=e=>{
    const key=menuActionFor(menuContext(app,e.target),e)?.code
    if(!key)return
    if(key==='Escape'){
      e.stopPropagation();e.preventDefault();back()
      return
    }
    if(choices.contains(e.target)&&(key==='ArrowLeft'||key==='ArrowRight')){
      e.preventDefault()
      const next=key==='ArrowLeft'?e.target.previousElementSibling||choices.lastElementChild:
        e.target.nextElementSibling||choices.firstElementChild
      next.focus()
      fitOptic(next)
    }else if(e.target===canvas&&(key==='Equal'||key==='Minus')){
      e.preventDefault()
      magnify(key==='Equal'?1.15:1/1.15)
    }else if(e.target===canvas&&key.startsWith('Arrow')){
      e.preventDefault()
      yaw+=(key==='ArrowLeft'?-.2:key==='ArrowRight'?.2:0)
      pitch+=key==='ArrowUp'?-.15:key==='ArrowDown'?.15:0
      pitch=T.MathUtils.clamp(pitch,-1.52,1.52)
      paint()
    }else if((key==='ArrowDown'||key==='ArrowUp')&&filtered.length){
      e.preventDefault()
      inspect(filtered[(filtered.indexOf(selected)+(key==='ArrowDown'?1:filtered.length-1))%filtered.length])
    }else if(key==='Enter'&&e.target===search&&filtered.length){e.preventDefault();equip.click()}
  }
  const resize=new ResizeObserver(()=>{if(canvas.isConnected)paint();else resize.disconnect()})
  resize.observe(canvas)
  filter()
  search.focus({preventScroll:true})
}
