import {rollCharacter,variation} from './creator.js'
import {bodyEntry,faceEntry,mountBodyPanel} from './body-panel.js'
import {decodeAppearance,profileNames} from '../../Elsewhere/characters/appearance.js'
import {attachSculpt,dragHandle} from './direct.js'
import {profileSeed,tileIndex,tileColumns} from './thumbnails.js'
import {regions,coverageChoices,gearChoices,turnForGear,fromStarter,visibleControls,sculpt,words,fieldValue,restoreArea} from './editor-model.js'
import {adultEnabled,disableAdult,enableAdult} from './library.js'
import {starterDNA,parseSurvivor} from '../wardrobe/identity.js'
import {studioLights} from './studio-light.js'
import {emotions,visemes} from './face.js'

const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
const captions={macro:'Proportions',iris:'Eyes & brows',asym:'Asymmetry',stance:'Posture',clothes:'Clothing',
  genitals:'Pelvic fit',breast:'Chest',Profile:'Nose & lips',grey:'Greying'}
const title=id=>captions[id]||words(id)
const cuts={short02:'Crop',short01:'Side part',short03:'Taper',short04:'Fringe',afro01:'Coils',
  long01:'Long',bob01:'Bob',bob02:'Sweep',braid01:'Braid',ponytail01:'Ponytail',
  longshirt:'Long sleeves',moustache:'Moustache',none:'None'}
const labelFor=id=>cuts[id]||title(id).replace(/(eyebrow|eyelashes)0*(\d+)/i,'$1 $2')
const tiles=(group,choices,active)=>'<div class="sculptTiles" role="group" aria-label="'+
  (group==='profile'?'Starting looks':words(group))+'">'+choices.map(id=>{
    const index=tileIndex(group,id),dx=index%tileColumns,dy=Math.floor(index/tileColumns)
    const label=labelFor(id)
    return '<button type="button" class="sculptTile" data-cut="'+group+'" data-choice="'+id+
      '" aria-pressed="'+(active===id)+'" title="'+label+'"><span style="background-position:'+
      100*dx/(tileColumns-1)+'% '+100*dy/(tileColumns-1)+'%" aria-hidden="true"></span><b>'+label+'</b></button>'
  }).join('')+'</div>'
const hex=n=>'#'+n.toString(16).padStart(6,'0')
const btn=(id,label,active=false)=>'<button type="button" data-sculpt="'+id+'" aria-pressed="'+active+'">'+label+'</button>'
const select=(id,label,list,value)=>'<select aria-label="'+label+'" id="'+id+'">'+list.map(v=>
  '<option value="'+v+'" '+(value===v?'selected':'')+'>'+title(v)+'</option>').join('')+'</select>'
const field=(m,current,linked)=>{
  const value=current[m.id]??m.default
  const label=(linked&&m.mirror?m.label.replace(/^(Left|Right) /,''):m.label)
    .replace(/([a-z])(\d+)/gi,'$1 $2').replace(/^./,v=>v.toUpperCase())
  const attr=' data-channel="'+m.id+'" aria-label="'+label+'"'
  let input,amount=''
  if(m.choices)input='<select'+attr+'>'+m.choices.map(v=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+
    labelFor(v)+'</option>').join('')+'</select>'
  else if(m.color)input='<input type="color"'+attr+' value="'+hex(value)+'">'
  else{
    const step=m.id==='age'?1:.001
    input='<input type="range" min="'+m.min+'" max="'+m.max+'" step="'+step+'" value="'+value+'"'+attr+
      ' style="--progress:'+100*(value-m.min)/(m.max-m.min)+'%">'
    const years=m.id==='age'
    amount='<input type="text" maxlength="9" inputmode="'+(years?'numeric':'decimal')+'" autocomplete="off" '+
      'class="sculptNumber" data-amount="'+m.id+'" value="'+display(m,value)+'" aria-label="'+label+
      (years?' in years':' in percent')+'" title="'+(years?'Years':'Percent')+' · '+display(m,m.min)+' to '+display(m,m.max)+'">'
  }
  return '<div class="sculptField"><label><span>'+label+'</span>'+input+'</label>'+amount+
    '<button type="button" data-default="'+m.id+'" title="Reset '+label+'" aria-label="Reset '+label+'">↺</button></div>'+
    (m.choices?tiles(m.id,m.choices,value):'')
}
const display=(m,n)=>m.id==='age'?String(Math.round(n)):Math.round(1000*n)/10+'%'
function readout(input,m,v){
  input.closest('.sculptField').querySelector('[data-amount]').value=display(m,v)
  input.setAttribute('aria-valuetext',display(m,v))
  input.style.setProperty('--progress',100*(v-m.min)/(m.max-m.min)+'%')
}
const firstPerson=draft=>draft.initial.human?decodeAppearance(draft.initial.human):
  fromStarter(draft.initial.outfit,draft.initial.dna??starterDNA(draft.initial.outfit))
const saveKey='elsewhere.human.gallery.1'
function savedLooks(rigs){
  try{
    const raw=localStorage.getItem(saveKey)||'[]'
    if(raw.length>1200000)return []
    const data=JSON.parse(raw)
    if(!Array.isArray(data))return []
    return data.slice(0,12).filter(item=>{
      try{return !!parseSurvivor(item.code,rigs[0],rigs)?.human&&typeof item.image==='string'&&item.image.length<90000&&
        /^data:image\/webp;base64,[\w+/=]+$/.test(item.image)}catch{return false}
    })
  }catch{return []}
}

export function mountSculpt({box,stand,fitting,stage,rigs,getDraft,history,refresh,refreshPreview,report}){
  const panel=box.querySelector('.sculptStudio')
  const find=id=>panel.querySelector('#'+id)
  const state={mode:'Basic',region:'Body',linked:true,query:'',preset:'Civilian',sculpt:false}
  let controls=[],saved=savedLooks(rigs),person
  let height,torsoScale=1
  fitting.readHeight=(metres,scale=1)=>{
    height=metres
    torsoScale=scale
    const hint=find('fitNotice')
    if(hint){
      const limited=scale<1
      hint.textContent=limited?'Torso fit reduced to '+Math.round(scale*100)+'% to prevent overlap':'Full torso fit'
      hint.classList.toggle('limited',limited)
    }
    const label=find('standingHeight')
    if(label)label.textContent=(height*100).toFixed(1)+' cm'
  }
  const read=()=>decodeAppearance(getDraft().profile.human)
  const write=(next,gesture)=>{
    if(fitting.compareCode)compare(false)
    getDraft().sculpt(next,gesture)
    person=read()
    history()
    refreshPreview()
  }
  const close=()=>['Face','Eyes','Profile','Hair','Skin'].includes(state.region)
  const body=mountBodyPanel({fitting,stage,read,write,getDraft,report})
  const editingBody=()=>state.humanoit&&['Face','Body'].includes(state.region)&&!!fitting.library
  const direct=stand.parentElement.querySelector('#directSculpt')
  const activate=attachSculpt(stand,fitting,{
    read,edit(start,handle,dx,dy){
      const next=dragHandle(start,handle,dx,dy,state.linked)
      write(next,'point:'+handle.name)
      for(const id of [handle.x,handle.y]){
        const m=controls.find(e=>e.id===id||state.linked&&e.mirror===id)
        if(!m)continue
        const input=panel.querySelector('[data-channel="'+m.id+'"]')
        if(input){
          input.value=person.morphs[m.id]??m.default
          readout(input,m,Number(input.value))
        }
      }
    },finish(){
      getDraft()?.end()
      if(editingBody())body.refresh()
    }
  })
  function active(on){
    preview.querySelector('#sculptCoverage').value=fitting.layerPreview?fitting.layerChoice??'Fitted base':'Outfit'
    direct.hidden=!on
    direct.setAttribute('aria-pressed',String(state.sculpt))
    activate(on&&state.sculpt)
  }
  direct.onclick=()=>{
    state.sculpt=!state.sculpt
    active(true)
  }
  function fields(){
    const el=find('sculptFields')
    const reset=panel.querySelector('[data-sculpt="reset"]')
    if(editingBody()){
      controls=[]
      body.render(el,state.region==='Face',state.query)
      if(height)fitting.readHeight(height,torsoScale)
      reset.textContent=state.query.trim()?'Reset matches':state.region==='Face'?'Reset face':'Reset build'
      el.scrollTop=0
      return
    }
    const results=visibleControls({...state,adult:adultEnabled()})
    const set=new Set(results.map(m=>m.id))
    controls=results.filter(m=>!state.linked||m.side!=='right'||!set.has(m.mirror))
    const groups=new Map()
    for(const m of controls){
      if(!groups.has(m.category))groups.set(m.category,[])
      groups.get(m.category).push(m)
    }
    const rows=[]
    if(!state.query&&state.region==='Face')rows.push(faceEntry)
    if(!state.query&&state.region==='Body')rows.push(bodyEntry+'<div class="sculptPresets">'+select('sculptPreset','Character profile',profileNames,state.preset)+
      btn('roll','Randomise')+btn('vary','Vary')+btn('family','Relative')+'</div>'+
      '<details class="sculptProfiles" '+(state.profiles?'open':'')+'><summary>Starting looks <small>'+profileNames.length+
      '</small></summary>'+tiles('profile',profileNames,person.seed===profileSeed(person.profile)?person.profile:'')+'</details>')
    if(!controls.length)rows.push('<p>No matching controls. Try a shorter search.</p>')
    for(const [name,items] of groups){
      rows.push('<details open><summary>'+title(name)+' <small>'+items.length+'</small>'+
        (name==='macro'?'<small id="standingHeight" title="Standing height without shoes" aria-label="Standing height"></small>':'')+'</summary>'+
        items.map(m=>field(m,m.style?person.style:person.morphs,state.linked)).join('')+'</details>')
    }
    if(!state.query&&state.region==='Body'&&state.mode==='Expert')rows.push(
      '<details class="adultFit"><summary>Adult tailoring · 18+</summary><p>Local, adult-only fit controls. Opaque base layers stay on. Optional controls are excluded from online profiles.</p>'+
      (adultEnabled()?btn('disable','Unload extension'):'<label>Load Adult tailoring.bin from this release<input type="file" id="adultPack" accept=".bin"></label>')+'</details>')
    if(!state.query)rows.push('<details class="sculptGallery"><summary>Favourite looks <small>'+saved.length+' / 12</small></summary>'+
      btn('save','Save this look')+'<div>'+saved.map(({image},i)=>'<figure><button data-saved="'+i+'" aria-label="Load look '+(i+1)+'"><img src="'+image+'" alt=""></button>'+
        '<button data-remove="'+i+'" aria-label="Remove look '+(i+1)+'">Remove</button></figure>').join('')+'</div></details>')
    el.innerHTML=rows.join('')
    if(height)fitting.readHeight(height,torsoScale)
    reset.textContent=state.query?'Reset matches':'Reset area'
    const profiles=el.querySelector('.sculptProfiles')
    if(profiles)profiles.ontoggle=()=>{if(profiles.isConnected)state.profiles=profiles.open}
    el.scrollTop=0
  }
  function render(){
    person=read()
    state.preset=person.profile
    if(state.mode!=='Expert')state.linked=true
    panel.innerHTML='<div class="sculptNav"><div class="sculptModes">'+['Basic','Advanced','Expert'].map(m=>btn(m,m,state.mode===m)).join('')+
      '<input type="search" id="sculptSearch" aria-label="Search controls" placeholder="Search features"></div>'+
      '<div class="sculptRegions">'+Object.keys(regions).map(r=>btn(r,title(r),r===state.region)).join('')+'</div>'+
      (adultEnabled()?'<div id="fitNotice" role="status"></div>':'')+'</div>'+
      '<div class="sculptScroll" id="sculptFields" tabindex="0"></div>'+
      '<div class="sculptBar">'+btn('compare','Compare')+(state.mode==='Expert'&&!editingBody()?btn('symmetry',state.linked?'Linked':'Separate',state.linked):'')+
      btn('layer',fitting.layerPreview?'Outfit':'Base layer',fitting.layerPreview)+
      btn('reset','Reset area')+btn('restore','Reset all')+btn('classic','Classic')+'</div>'
    find('sculptSearch').value=state.query
    if(editingBody())find('sculptSearch').placeholder='Search '+state.region.toLowerCase()
    fields()
  }
  function change(el){
    const id=el.dataset.channel
    const m=controls.find(c=>c.id===id)
    if(!m)return
    const v=m.color?parseInt(el.value.slice(1),16):m.choices?el.value:Number(el.value)
    write(sculpt(person,id,v,state.linked),id)
    if(m.choices){
      for(const b of panel.querySelectorAll('[data-cut="'+id+'"]'))b.setAttribute('aria-pressed',String(b.dataset.choice===v))
      uncover(id)
    }
    if(el.type==='range'){
      readout(el,m,v)
    }
  }
  function uncover(id){
    if(id==='hat'){
      fitting.revealHeadgear=true
      fitting.force=fitting.dirty=true
    }
    if(state.region==='Outfit'&&fitting.layerPreview){
      fitting.layerPreview=false
      const b=panel.querySelector('[data-sculpt="layer"]')
      b.textContent='Base layer'
      b.setAttribute('aria-pressed','false')
    }
  }
  panel.oninput=e=>{
    const el=e.target
    if(el.id==='sculptSearch'){
      state.query=el.value
      fields()
    }else if(el.dataset.channel)change(el)
  }
  panel.onfocusin=e=>{
    if(e.target.dataset.amount)e.target.select()
  }
  panel.onkeydown=e=>{
    const el=e.target,id=el.dataset.amount
    if(!id)return
    if(e.key==='Enter'||e.key==='Escape'){
      e.preventDefault()
      e.stopPropagation()
      if(e.key==='Escape'){
        const m=controls.find(c=>c.id===id)
        el.value=display(m,(m.style?person.style:person.morphs)[id]??m.default)
      }
      el.blur()
    }
  }
  panel.onchange=async e=>{
    const el=e.target
    if(el.dataset.amount){
      const m=controls.find(c=>c.id===el.dataset.amount)
      if(!m)return
      const v=fieldValue(m,el.value)
      const range=el.closest('.sculptField').querySelector('[type=range]')
      if(v===null){
        report('Enter a value from '+display(m,m.min)+' to '+display(m,m.max)+'.')
        readout(range,m,Number(range.value))
        return
      }
      report('')
      if(v!==Number(range.value)){
        range.value=v
        change(range)
        getDraft()?.end()
      }else readout(range,m,v)
    }else if(el.id==='sculptPreset'){
      state.preset=el.value
      write(rollCharacter(seed(),state.preset))
      render()
    }else if(el.id==='adultPack'){
      const file=el.files?.[0]
      if(!file)return
      try{
        if(!await enableAdult(file))return
        if(getDraft()?.profile.human){
          fitting.layerPreview=true
          refresh()
          report('Adult tailoring enabled on this device.')
        }
      }catch(error){report(error.message)}
    }else getDraft()?.end()
  }
  function save(){
    try{
      localStorage.setItem(saveKey,JSON.stringify(saved))
      const old=find('sculptFields').scrollTop
      render()
      panel.querySelector('.sculptGallery').open=true
      find('sculptFields').scrollTop=old
    }catch{report('Device storage is full or unavailable. Copy the survivor code instead.')}
  }
  function compare(on){
    fitting.compareCode=on?getDraft().initial.human:null
    if(on&&!fitting.compareCode)fitting.compareCode=fitting.starterCode
    fitting.dirty=fitting.force=true
    panel.querySelector('[data-sculpt=compare]')?.setAttribute('aria-pressed',String(on))
  }
  panel.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const key=b.dataset.sculpt,draft=getDraft()
    if(key==='compare'){compare(!fitting.compareCode);return}
    if(fitting.compareCode)compare(false)
    if(b.dataset.cut){
      const {cut,choice}=b.dataset
      if(cut==='profile'){
        state.profiles=true
        write(rollCharacter(profileSeed(choice),choice))
        render()
        panel.querySelector('[data-cut="profile"][aria-pressed="true"]')?.focus({preventScroll:true})
      }else{
        const select=panel.querySelector('[data-channel="'+cut+'"]')
        select.value=choice
        change(select)
        draft.end()
      }
      return
    }
    if(key==='humanoit'){
      if(!fitting.library)return report('Wait for the model to load.')
      state.humanoit=!state.humanoit
      state.query=''
      fitting.setView(close(),state.region)
    }else if(Object.hasOwn(regions,key)){
      report('')
      if(!['Body','Face'].includes(key))state.humanoit=false
      state.region=key
      if(key==='Outfit')fitting.layerPreview=false
      state.query=''
      fitting.setView(close(),key)
    }else if(['Basic','Advanced','Expert'].includes(key)){
      state.mode=key
      state.humanoit=false
      state.query=''
    }else if(key==='symmetry')state.linked=!state.linked
    else if(key==='layer')fitting.layerPreview=!fitting.layerPreview
    else if(key==='classic'){
      draft.sculpt(null)
      fitting.layerPreview=false
    }else if(key==='disable'){
      disableAdult()
      report('Adult tailoring unloaded.')
      fitting.layerPreview=false
    }else if(key==='restore'){
      draft.restoreDetailed(fitting.starterCode)
    }else if(key==='roll')write(rollCharacter(seed(),state.preset))
    else if(key==='vary'||key==='family')write(variation(person,seed(),key==='family'))
    else if(key==='save'){
      if(!fitting.rig?.avatar?.root.visible)return report('Wait for the model to load.')
      const active=draft.shareCode(true)
      fitting.takePortrait=image=>{
        if(active!==getDraft()?.shareCode(true))return
        saved=[{code:active,image},...saved.filter(s=>s.code!==active)].slice(0,12)
        save()
      }
      fitting.force=true
      return
    }else if(b.dataset.saved!==undefined){
      if(!draft.loadFavourite(saved[Number(b.dataset.saved)]?.code,rigs))return report('This saved look is unavailable.')
    }
    else if(b.dataset.remove!==undefined){
      saved.splice(Number(b.dataset.remove),1)
      save()
      return
    }else if(key==='reset'&&editingBody())body.reset()
    else if(key==='reset'||b.dataset.default){
      const base=firstPerson(draft)
      if(key==='reset')write(restoreArea(person,base,{...state,adult:adultEnabled()}))
      else{
        const m=controls.find(c=>c.id===b.dataset.default)
        if(!m)return
        write(sculpt(person,m.id,(m.style?base.style:base.morphs)[m.id]??m.default,state.linked))
      }
    }
    const scroll=find('sculptFields').scrollTop
    refresh()
    if(key==='humanoit')panel.querySelector('[data-sculpt="humanoit"]')?.focus({preventScroll:true})
    if(!key||key==='layer'||key==='symmetry'||key==='reset')find('sculptFields').scrollTop=scroll
  }
  const preview=box.querySelector('#humanPerformance')
  const light=name=>{
    fitting.lights.apply(name)
    stand.closest('.fitting').dataset.light=name
  }
  preview.innerHTML='<h4>Expression</h4>'+select('sculptMood','Facial expression',['Rest',...Object.keys(emotions)],'Rest')+
    '<h4>Speech shape</h4>'+select('sculptSpeech','Speech shape',['Off','Sequence',...Object.keys(visemes)],'Off')+
    '<h4>Fitting layers</h4>'+select('sculptCoverage','Fitting layers',coverageChoices,'Outfit')+
    '<h4>Equipment</h4>'+select('sculptGear','Preview equipment',gearChoices,'None')+
    '<h4>Light</h4>'+select('sculptLamp','Lighting environment',studioLights,'Daylight')+
    '<label><input id="sculptNeutral" type="checkbox"> Neutral fitting pose</label>'
  function clearGear(){
    if(!fitting.previewGear)return
    preview.querySelector('#sculptGear').selectedIndex=0
    fitting.previewGear=''
    fitting.force=fitting.dirty=true
  }
  preview.onchange=e=>{
    if(e.target.id==='sculptGear'){
      const kit=e.target.value
      if(kit==='None')clearGear()
      else{
        fitting.previewGear=kit
        fitting.setView(false,turnForGear(kit)?'Pack':'Kit')
        fitting.dirty=true
      }
    }
    if(e.target.id==='sculptCoverage'){
      fitting.layerPreview=e.target.value!=='Outfit'
      if(fitting.layerPreview)fitting.layerChoice=e.target.value
      fitting.dirty=true
    }
    fitting.mood=preview.querySelector('#sculptMood').value
    fitting.viseme=preview.querySelector('#sculptSpeech').value
    fitting.neutral=preview.querySelector('#sculptNeutral').checked
    light(preview.querySelector('#sculptLamp').value)
    fitting.force=true
  }
  return {render,active,close,clearGear,reset(){
    clearGear()
    body.clear()
    state.humanoit=false
    state.sculpt=false
    active(!panel.hidden&&!!getDraft()?.profile.human)
    for(const el of preview.querySelectorAll('select'))el.selectedIndex=0
    preview.querySelector('input').checked=false
    light('Daylight')
    fitting.neutral=fitting.layerPreview=false
    fitting.layerChoice='Fitted base'
    fitting.compareCode=null
    fitting.viseme=fitting.mood=''
    fitting.takePortrait=null
  }}
}
