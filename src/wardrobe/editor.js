import {mountSculpt} from '../human/studio.js'
import {encodeAppearance} from '../../Elsewhere/characters/appearance.js'
import {fromStarter} from '../human/editor-model.js'
import {starterDNA} from './identity.js'
import {watchOverflow} from '../panel-focus.js'
import {bodyTypes,buildFields,underwearField} from './physique.js'
import {fields,groups,limitByte} from './dna.js'
import {SurvivorDraft} from './studio-draft.js'
import {buildChoices,hairPreview,sectionTitles,traitRows} from './studio-view.js'

const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
const all=fields.map((_,i)=>i)
const closeView=name=>name!=='Look'&&name!=='Build'
const progress=el=>el.style.setProperty('--progress',100*(el.value-el.min)/(el.max-el.min)+'%')
const step=(select,dir)=>{
  const choices=[...select.options].filter(o=>!o.disabled)
  const index=choices.findIndex(o=>o.selected)
  select.value=choices[index<0?(dir<0?choices.length-1:0):(index+dir+choices.length)%choices.length].value
  select.dispatchEvent(new Event('change',{bubbles:true}))
}

export function mountEditor(fitting,app,stand){
  const root=stand.closest('.createGrid'),sheet=root.closest('.sheet')
  const one=selector=>root.querySelector(selector)
  const by=id=>one('#'+id)
  const action=id=>one('[data-edit="'+id+'"]')
  const heading=one('.studioHeader'),box=one('.dnaPanel'),tabs=one('.dnaTabs')
  const page=by('dnaPage'),rows=by('dnaRows'),build=by('buildRow'),layers=one('.dnaLayers')
  const rig=by('outfit'),stage=by('dnaStage'),light=by('studioLight'),amount=by('dnaAmount')
  const tools=one('.studioTools'),code=by('dnaCode'),note=by('dnaNote')
  watchOverflow(page,{watchChildren:true})
  let draft,group='Look',tool='',returnTo,restoreView,timer,expanded,scroll=0
  let locks=new Set()
  const report=(text,announceOnly=false)=>{
    clearTimeout(timer)
    note.classList.toggle('srOnly',announceOnly)
    note.textContent=text
    if(text)timer=setTimeout(()=>{note.textContent=''},2600)
  }
  const refreshPreview=()=>{
    const profile=draft?.profile||app
    rig.value=profile.outfit
    if(fitting.pending!==profile.outfit)fitting.load(profile.outfit)
    fitting.force=fitting.dirty=true
  }
  const history=()=>{
    action('undo').disabled=!draft.canUndo
    action('redo').disabled=!draft.canRedo
  }
  const showBuild=values=>{
    if(build.hidden)return
    const selected=Object.keys(bodyTypes).find(name=>buildFields.every((i,j)=>values[i]===bodyTypes[name][j]))
    by('dnaBuild').value=selected||''
    by('buildName').value=selected||'Custom'
    for(const b of build.querySelectorAll('[data-build]'))b.setAttribute('aria-pressed',String(b.dataset.build===selected))
  }
  const showOptions=i=>{
    if(expanded!==undefined){
      by('options'+expanded).hidden=true
      action('more'+expanded).setAttribute('aria-expanded','false')
    }
    expanded=i
    if(i===undefined)return
    const options=by('options'+i)
    options.hidden=false
    action('more'+i).setAttribute('aria-expanded','true')
    options.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  const sculpt=mountSculpt({box,stand,fitting,stage,rigs:[...rig.options].map(o=>o.value),getDraft:()=>draft,history,refresh:()=>refresh(),refreshPreview,report})
  const detailed=one('.sculptStudio')
  function render(){
    const values=draft.values
    fitting.section=group
    box.classList.toggle('usingTool',!!tool)
    tools.hidden=!tool
    for(const section of tools.querySelectorAll('[data-tool]'))section.hidden=section.dataset.tool!==tool
    action('preview').setAttribute('aria-expanded',String(tool==='preview'))
    action('code').setAttribute('aria-expanded',String(tool==='code'))
    const modern=!!draft.profile.human
    tabs.hidden=page.hidden=one('.dnaFooter').hidden=!!tool||modern
    detailed.hidden=!!tool||!modern
    sculpt.active(!detailed.hidden)
    by('humanPerformance').hidden=!modern
    history()
    if(tool)return
    if(modern){
      expanded=undefined
      sculpt.render()
      return
    }
    for(const b of tabs.querySelectorAll('button')){
      b.setAttribute('aria-selected',String(b.dataset.edit===group))
      b.tabIndex=b.dataset.edit===group?0:-1
    }
    by('sectionTitle').textContent=sectionTitles[group]
    action('shuffle').title='Shuffle '+sectionTitles[group].toLowerCase()
    page.setAttribute('aria-labelledby','tab'+group)
    layers.hidden=closeView(group)
    const underwear=values[underwearField]===1
    action('outfit').setAttribute('aria-pressed',String(!underwear))
    action('underwear').setAttribute('aria-pressed',String(underwear))
    build.hidden=group!=='Build'
    if(!build.hidden){
      const female=rig.value==='female-mechanic'
      if(build.dataset.female!==String(female)){
        build.dataset.female=String(female)
        build.innerHTML=buildChoices(female)
      }
      showBuild(values)
    }
    expanded=undefined
    rows.innerHTML=traitRows(draft,group)
    const count=draft.locks.size
    const footer=one('.dnaFooter [data-edit=roll]')
    footer.title=count?'Randomise all except '+count+' locked traits':'Randomise all'
  }
  const refresh=()=>{
    draft.end()
    refreshPreview()
    render()
  }
  const showGroup=name=>{
    const changeCamera=closeView(name)!==closeView(group)||group===name
    const changeTarget=name==='Profile'||group==='Profile'
    group=name
    render()
    if(changeCamera||changeTarget&&fitting.framing!=='face')fitting.setView(closeView(name))
    else if(changeTarget){
      // Keep the current magnification, but discard a pan from the old target.
      fitting.pan=0
      fitting.updateCamera()
    }
    page.scrollTop=0
    action(group).focus({preventScroll:true})
  }
  const focusTool=()=>{
    if(tool==='code'){code.focus();code.select()}
    else if(tool==='discard')one('[data-tool="discard"] [data-edit=back]').focus()
    else one('.toolBack').focus()
  }
  function showTool(name){
    if(tool==='preview'){
      sculpt.clearGear()
      restoreView()
    }
    if(name==='preview')restoreView=fitting.rememberView()
    if(!tool)returnTo=document.activeElement
    const top=page.scrollTop
    tool=name
    render()
    tools.scrollTop=0
    report('')
    if(tool==='code'){
      const shared=draft.shareCode(),local=draft.shareCode(true)
      const include=by('codeLocal')
      include.parentElement.hidden=shared===local
      include.checked=false
      code.value=shared
      include.onchange=()=>{
        code.value=include.checked?local:shared
        by('codeStatus').textContent=include.checked?'This copy includes private edits.':'Public appearance only.'
        code.focus()
        code.select()
      }
      code.oninput=()=>{
        // A pasted code is now owned by the user. Do not replace it when
        // an inclusion setting for the previous code is changed.
        include.parentElement.hidden=true
        by('codeStatus').textContent=''
      }
      by('codeStatus').textContent=shared===local?'':'Public appearance only.'
    }
    if(tool){
      tools.dataset.position=top
      focusTool()
    }else{
      page.scrollTop=Number(tools.dataset.position)||0
      const target=returnTo?.isConnected&&returnTo.getClientRects().length?returnTo:action(group)
      target.focus({preventScroll:true})
    }
  }
  function setStage(){
    fitting.stage=stage.selectedIndex-1
    action('preview').querySelector('span').textContent=fitting.stage<0?'Preview':stage.value
    action('preview').classList.toggle('infected',fitting.stage>=0)
    fitting.force=fitting.dirty=true
  }
  function setLight(){
    progress(light)
    light.nextElementSibling.value=Math.round(100*Number(light.value))+'%'
    fitting.lights.apply(undefined,Number(light.value))
    fitting.force=true
  }
  function resetPreview(){
    stage.selectedIndex=0
    light.value='1'
    setLight()
    setStage()
    fitting.pose=0
    sculpt.reset()
    fitting.transition()
  }
  function editing(open){
    sheet.classList.toggle('isEditing',open)
    sheet.setAttribute('aria-labelledby',open?'studioTitle':'panelTitle')
    sheet.querySelector(':scope > header').hidden=one('.worldPick').hidden=open
    heading.hidden=box.hidden=!open
    by('editBody').hidden=open
    sheet.scrollTop=open?0:scroll
  }
  by('editBody').onclick=()=>{
    scroll=sheet.scrollTop
    fitting.draft=draft=new SurvivorDraft(app)
    fitting.starterCode=app.human||encodeAppearance(fromStarter(app.outfit,draft.code))
    draft.locks=new Set(locks)
    tool=''
    editing(true)
    refresh()
    page.scrollTop=0
    fitting.setView(draft.profile.human?sculpt.close():closeView(group))
    if(draft.profile.human)detailed.querySelector('button').focus({preventScroll:true})
    else action(group).focus({preventScroll:true})
  }
  function finish(apply){
    if(apply){
      Object.assign(app,draft.profile,{human:draft.profile.human,classicLook:!draft.profile.human})
      locks=draft.locks
    }
    sculpt.active(false)
    fitting.draft=draft=null
    tool=''
    report('')
    editing(false)
    resetPreview()
    refreshPreview()
    fitting.setView(false)
    by('editBody').focus()
  }
  function cancel(){
    if(draft.edited)showTool('discard')
    else finish(false)
  }
  fitting.back=()=>{
    if(!draft)return false
    if(tool)showTool('')
    else if(expanded!==undefined){
      action('more'+expanded).focus()
      showOptions()
    }else cancel()
    return true
  }
  const restore=by('restoreFrame')
  restore.onclick=()=>{
    fitting.setView(false)
    stand.focus({preventScroll:true})
  }
  fitting.cameraChanged=()=>{
    restore.hidden=!!draft||fitting.zoom===1&&!fitting.pan
    for(const key of ['body','face'])by(key+'View').setAttribute('aria-pressed',String(fitting.framing===key))
  }
  fitting.headgearChanged=available=>{
    const button=action('headgear'),text=fitting.revealHeadgear?'Hide headgear':'Show headgear'
    button.hidden=!available
    button.classList.toggle('gearVisible',!!fitting.revealHeadgear)
    button.querySelector('span').textContent=text
    button.setAttribute('aria-label',text+' in preview')
    button.title=text+' in preview'
  }
  fitting.cameraChanged()
  by('faceView').onclick=()=>fitting.setView(true)
  by('bodyView').onclick=()=>fitting.setView(false)
  by('previousRig').onclick=()=>step(rig,-1)
  by('nextRig').onclick=()=>step(rig,1)
  rig.onchange=()=>{
    if(!draft){
      app.outfit=rig.value
      if(app.human)app.human=encodeAppearance(fromStarter(rig.value,starterDNA(rig.value)))
      fitting.setView(false)
      refreshPreview()
      return
    }
    if(draft.profile.human)draft.sculpt(fromStarter(rig.value,starterDNA(rig.value)),undefined,rig.value)
    else draft.choose(rig.value)
    if(tool==='code')showTool('')
    refresh()
  }
  stage.onchange=setStage
  light.oninput=setLight
  amount.oninput=()=>{
    by('dnaPercent').value=amount.value+'%'
    progress(amount)
  }
  progress(amount)
  resetPreview()

  // A live drag updates the linked values without removing the focused control.
  function adjust(el,commit=false){
    const i=Number(el.dataset.number??el.dataset.trait)
    const number=one('[data-number="'+i+'"]'),range=by('trait'+i)
    if(!commit&&!el.validity.valid)return
    const min=Number(range.min)
    const value=el.value===''?draft.values[i]:limitByte(el.valueAsNumber-min)
    if(el.value===''&&!commit)return
    if(draft.values[i]!==value){
      draft.trait(i,value)
      history()
      refreshPreview()
      if(group==='Build')showBuild(draft.values)
      if(i===0)by('hairShade').innerHTML=hairPreview(draft.values)
    }
    range.value=value+min
    if(number!==el||commit)number.value=value+min
    progress(range)
    if(commit)draft.end()
  }
  rows.oninput=e=>{
    if(e.target.tagName==='INPUT')adjust(e.target)
  }
  rows.onchange=e=>{
    const el=e.target
    if(el.tagName==='INPUT')adjust(el,true)
    if(el.tagName==='SELECT'){
      draft.trait(Number(el.dataset.trait),Number(el.value))
      const focus=document.activeElement
      refresh()
      const next=focus?.dataset.edit?action(focus.dataset.edit):by(el.id)
      next?.focus({preventScroll:true})
    }
  }
  rows.onfocusout=()=>draft?.end()
  function preset(name){
    draft.physique(name)
    refresh()
    if(draft.locks.size&&buildFields.some(i=>draft.locks.has(i)))report('Locked proportions kept.')
  }
  build.onchange=e=>preset(e.target.value)

  const copyCode=async()=>{
    const text=code.value.trim()
    code.focus()
    code.select()
    try{
      await navigator.clipboard.writeText(text)
      by('codeStatus').textContent='Survivor code copied.'
    }catch{
      by('codeStatus').textContent='Code selected. Use your device’s Copy command.'
    }
  }
  const changeHistory=key=>{
    if(!draft||tool==='discard')return
    if(tool)showTool('')
    fitting.compareCode=null
    draft[key]()
    refresh()
    if(document.activeElement===document.body)action(group).focus({preventScroll:true})
  }
  const random=indices=>draft.random(seed(),by('dnaPreset').value,indices,Number(amount.value)/100)
  const cameras={
    turnLeft:()=>fitting.turn(-Math.PI/8),turnRight:()=>fitting.turn(Math.PI/8),
    zoomOut:()=>fitting.zoomBy(1/1.36),zoomIn:()=>fitting.zoomBy(1.36)
  }
  root.onclick=e=>{
    const b=e.target.closest('button')
    const key=b?.dataset.edit
    if(!b||!draft)return
    if(Object.hasOwn(cameras,key)){cameras[key]();return}
    if(b.dataset.pose!==undefined){
      fitting.pose=Number(b.dataset.pose)
      fitting.transition()
      return
    }
    if(b.dataset.build){preset(b.dataset.build);return}
    if(!key)return
    if(key==='headgear'){
      fitting.revealHeadgear=!fitting.revealHeadgear
      fitting.force=fitting.dirty=true
      return
    }
    if(key==='sculpt'){
      draft.sculpt(fromStarter(draft.profile.outfit,draft.code))
      refresh()
      fitting.setView(false)
      return
    }
    if(key==='done'){finish(true);return}
    if(key==='cancel'){cancel();return}
    if(key==='discard'){finish(false);return}
    if(key==='back'){showTool('');return}
    if(['preview','code','random'].includes(key)){showTool(tool===key?'':key);return}
    if(key==='resetPreview'){resetPreview();return}
    if(key==='export'){copyCode();return}
    if(key==='import'){
      if(!draft.import(code.value,[...rig.options].map(o=>o.value))){
        by('codeStatus').textContent='Invalid survivor code. Check the whole code and try again.'
        code.focus()
        code.select()
        return
      }
      showTool('')
      refresh()
      report('Survivor imported.')
      return
    }
    if(key==='undo'||key==='redo'){changeHistory(key);return}
    if(Object.hasOwn(groups,key)){showGroup(key);return}
    if(key==='outfit'||key==='underwear'){
      draft.layer(key==='underwear')
      if(key==='underwear'&&group!=='Build')showGroup('Build')
      if(key==='underwear'&&fitting.zoom>2)fitting.setView(false)
      refresh()
      return
    }
    if(key==='resetLook'){
      draft.resetLook()
      refresh()
      fitting.setView(closeView(group))
      report('Back to the starting look.')
      return
    }
    if(key==='tone'||key==='style'){
      const i=Number(b.dataset.trait)
      draft.trait(i,Number(b.value))
      refresh()
      one('[data-trait="'+i+'"][aria-checked=true]').focus({preventScroll:true})
      return
    }
    if(key==='roll'||key==='shuffle'||key==='reset'){
      if(key==='reset')draft.reset(groups[group])
      else random(key==='roll'?all:groups[group])
      if(tool)showTool('')
      refresh()
      if(key==='reset')report(draft.locks.size?'Section reset. Locked traits kept.':'Section reset.')
      else if(!Number(amount.value))report('Increase variation in Randomise settings.')
      return
    }
    const i=Number(key.match(/\d+/)?.[0])
    if(key.startsWith('prev')||key.startsWith('next')){
      step(key.endsWith('Build')?by('dnaBuild'):by('trait'+i),key.startsWith('prev')?-1:1)
    }else if(key.startsWith('more'))showOptions(expanded===i?undefined:i)
    else if(key.startsWith('lock')||key.startsWith('zero')||key.startsWith('vary')){
      if(key.startsWith('lock'))draft.lock(i)
      else if(key.startsWith('zero'))draft.reset([i])
      else random([i])
      refresh()
      action('more'+i)?.focus()
      if(key.startsWith('lock'))report(fields[i]+(draft.locks.has(i)?' locked for randomisation.':' unlocked.'),true)
    }
  }

  root.onkeydown=e=>{
    if(e.isComposing||e.altKey)return
    const target=e.target
    if(e.ctrlKey||e.metaKey){
      if(!draft||target.matches('input[type=number],textarea')||!['KeyZ','KeyY'].includes(e.code))return
      e.preventDefault()
      changeHistory(e.shiftKey||e.code==='KeyY'?'redo':'undo')
      return
    }
    if(target===stand){
      if(e.key==='Home'){e.preventDefault();fitting.setView(false);return}
      const key={ArrowLeft:'turnLeft',ArrowRight:'turnRight','+':'zoomIn','=':'zoomIn','-':'zoomOut'}[e.key]
      if(key){e.preventDefault();cameras[key]()}
      return
    }
    if(!draft)return
    if(target.matches('[role=tab],[role=radio]')){
      const options=[...target.parentElement.querySelectorAll('button')]
      const dir={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key]
      const at=e.key==='Home'?0:e.key==='End'?options.length-1:
        dir?(options.indexOf(target)+dir+options.length)%options.length:-1
      if(at<0)return
      e.preventDefault()
      options[at].click()
    }else if(e.key==='Enter'&&target.type==='number'){
      e.preventDefault()
      adjust(target,true)
      target.select()
    }
  }
  return ()=>{
    clearTimeout(timer)
    fitting.draft=fitting.back=fitting.cameraChanged=fitting.headgearChanged=null
  }
}
