import {restoreBar} from './action-bar.js'
import {contextNames,controlActions} from './control-actions.js'
import {dodgeChoice,Effort,helmLabels,helmToggles} from './effort.js'
import {esc} from './icons.js'
import {HeldKeys} from './input-keys.js'
import {bindings} from './key-bindings.js'
import {phrase} from './message-format.js'
import {dodgeRows,listOpener,shortcutRows} from './shortcut-list.js'

// Keyboard commands, not keycaps. The four toggles use exactly the
// preferences that the next helmsman will have aboard a real boat.
const manoeuvres=[
  ['ahead','w','toggleForward'],['astern','s'],['port','a'],['starboard','d'],
  ['harbour','slow','toggleWalk'],['boatBrake','jump','toggleBrake'],['boatRear','rear','toggleRear']
]
function helmMarkup(){
  const names=helmLabels()
  const buttons=manoeuvres.map(([id])=>'<button type="button" data-helm="'+id+'">'+esc(names[id])+
    ' <kbd>'+esc(labels(id))+'</kbd><span></span></button>')
  return '<div id="practiceHelm" role="group" aria-label="Practice boat movement" aria-describedby="practiceHelp" tabindex="0" hidden>'+
    buttons.join('')+'<button type="button" data-helm="reset">Reset controls</button></div>'
}

export function practiceMarkup(){
  const activities=['foot','car','boat','helm','pack','dodge']
  const options=activities.map(id=>'<option value="'+id+'">'+esc(contextNames[id]||
    (id==='helm'?phrase('practice.boat','Boat movement'):phrase('practice.direction','Dodge direction')))+'</option>')
  return '<details id="shortcutPractice"><summary>Try controls safely</summary>'+
    '<label class="practiceRow"><span>Practice</span><select id="practiceContext">'+options.join('')+'</select></label>'+
    '<p class="note" id="practiceHelp"></p>'+
    '<div id="practiceFeedback"><button type="button" id="practiceLaunch" aria-describedby="practiceHelp">Try shortcuts</button>'+
    helmMarkup()+'<p id="practiceResult" role="status" aria-atomic="true"></p></div>'+
    '<button type="button" data-do="practiceKeys" id="practiceKeys" aria-describedby="practiceEditNote">Edit list key</button>'+
    '<p class="note" id="practiceEditNote">Changes in the keyboard editor apply in play.</p></details>'
}

// Rebuild the example after a remap, never the example character's
// held inputs or its answer with the previous keys.
export function rememberPractice(host){
  const open=host.querySelector('#shortcutPractice').open
  const context=host.querySelector('#practiceContext').value
  return {
    action:context==='dodge'?'dodge':context==='helm'?'ahead':'shiftList',
    restore(){
      host.querySelector('#shortcutPractice').open=open
      const select=host.querySelector('#practiceContext')
      select.value=context
      select.onchange()
    }
  }
}

// The sample character and keys never come from the current save or
// game. Keep this available from Settings before creating a survivor.
function sample(context){
  const game={mode:'survival',equip:{},bag:{water:1,beans:1,bandage:1,lure:1}}
  game.actionBar=restoreBar(game)
  if(context==='car'){game.driving='sample';game.vehicles={sample:{id:'sample'}}}
  if(context==='boat')game.helm={id:'sample'}
  return {game,panelId:context==='pack'?'pack':''}
}

function labels(id){
  return bindings.map.get(id).map((_,i)=>bindings.label(id,i,true)).join(' / ')
}
const skip=e=>e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.code==='Tab'||e.code==='Escape'

function bindPracticeHelm(app,helm,result,reveal,activity){
  const held=new HeldKeys(),names=helmLabels()
  let effort,game
  const buttons=Array.from(helm.querySelectorAll('button[data-helm]'))
  const refresh=()=>{
    const mode=helmToggles(app.settings)
    const input={}
    for(const [id,field] of manoeuvres)input[field]=held.has(controlActions.get(id).code)
    game.rearView=input.rear
    effort.apply(game,input,app.settings,code=>held.has(code))
    const active=[]
    for(const [i,[id,field,option]] of manoeuvres.entries()){
      const button=buttons[i],toggle=mode[option]
      const on=field==='rear'?game.rearView:input[field]
      button.dataset.active=on?'yes':'no'
      if(toggle)button.setAttribute('aria-pressed',String(on))
      else button.removeAttribute('aria-pressed')
      button.querySelector('span').textContent=toggle?(on?'On':'Toggle'):(on?'Held':'Hold')
      if(on)active.push(names[id])
    }
    result.textContent=active.length?phrase('practice.helm','Active · {controls}',{controls:active.join(' · ')}):
      'All controls released'
  }
  const reset=()=>{
    held.clear()
    game={helm:{id:'practice',hp:100,fuel:100}}
    effort=new Effort()
    if(!helm.hidden)refresh()
  }
  const showResult=()=>{
    // The third active control can wrap the readout onto a new line.
    // If the whole set cannot fit, keep the focused button visible.
    reveal()
    const focus=helm.ownerDocument?.activeElement
    if(focus&&focus!==helm&&helm.contains(focus))
      focus.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  }
  helm.onkeydown=e=>{
    if(e.code==='Escape'&&!e.defaultPrevented&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing){
      e.preventDefault()
      if(!e.repeat){reset();activity.focus()}
      return
    }
    if(skip(e))return
    // A button keeps its native activation. The group itself is the
    // direct key test, including a player's brake assigned to Space.
    if(e.target!==helm&&['Space','Enter','NumpadEnter'].includes(e.code))return
    const action=bindings.resolve('boat',e)
    if(!action||!manoeuvres.some(([id])=>id===action.id))return
    e.preventDefault()
    if(!e.repeat&&held.press(e.code,action.code)){
      effort.press(game,action.code,app.settings)
      refresh()
      showResult()
    }
  }
  helm.onkeyup=e=>{if(held.release(e.code)){refresh();showResult()}}
  helm.onclick=e=>{
    const id=e.target.closest('button')?.dataset.helm
    if(id==='reset'){reset();showResult();return}
    const move=manoeuvres.find(([key])=>key===id)
    if(!move)return
    effort.press(game,controlActions.get(id).code,app.settings)
    refresh()
    if(!helmToggles(app.settings)[move[2]])
      result.textContent=phrase('practice.pulse','Hold for {action}. {state}',{action:names[id],state:result.textContent})
    showResult()
  }
  helm.onfocus=reveal
  helm.onfocusout=e=>{if(!helm.contains(e.relatedTarget))reset()}
  return reset
}
function guidance(settings,dodge){
  if(dodge){
    const move=['forward','left','backward','right'].map(labels).join(' · ')
    const key=labels('dodge')
    if(settings.dodgeMode===2)
      return phrase('practice.choose','Press {key} to choose a direction. A held direction works immediately. Movement keys · {move}',{key,move})
    if(settings.dodgeMode===1)
      return phrase('practice.last','Press and release a movement key, then press {key} to dodge that way. Movement keys · {move}',{key,move})
    return phrase('practice.held','Hold a movement key and press {key}, or press it alone to dodge back. Movement keys · {move}',{key,move})
  }
  const key=labels('shiftList')
  if(settings.shortcutMode===3)return phrase('practice.off','The list is off in play. You can still preview it here.')
  if(settings.shortcutMode===1)return phrase('practice.right','Press {key} or release right Shift, then choose a shortcut.',{key})
  if(settings.shortcutMode===2)return phrase('practice.left','Press {key} or release left Shift, then choose a shortcut.',{key})
  return phrase('practice.key','Press {key}, then choose a shortcut.',{key})
}

export function bindShortcutPractice(app,host){
  const activity=host.querySelector?.('#practiceContext')
  if(!activity)return
  const launch=host.querySelector('#practiceLaunch')
  const helm=host.querySelector('#practiceHelm'),edit=host.querySelector('#practiceKeys')
  const help=host.querySelector('#practiceHelp'),result=host.querySelector('#practiceResult')
  const feedback=host.querySelector('#practiceFeedback')
  // The menu can have reflowed while the preview was open. Keep the
  // focused button with its (possibly wrapped) answer in the same view.
  const reveal=()=>feedback.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  const resetHelm=bindPracticeHelm(app,helm,result,reveal,activity)
  const answer=text=>{result.textContent=text;reveal()}
  const held=new HeldKeys()
  let rows,profile,dodge,effort,pending,showMove
  const reset=()=>{
    pending=null
    held.clear()
    effort=new Effort()
    if(showMove)result.textContent=''
    showMove=false
  }
  const update=()=>{
    reset()
    launch.hidden=activity.value==='helm'
    helm.hidden=!launch.hidden
    resetHelm()
    edit.textContent=launch.hidden?'Edit boat keys':activity.value==='dodge'?'Edit dodge key':'Edit list key'
    if(launch.hidden){
      help.textContent='Focus the boat controls to try your keys, or tap a button for a single press. Escape releases all controls and returns to the activity list.'
      return
    }
    dodge=activity.value==='dodge'
    profile=sample(activity.value)
    rows=dodge?dodgeRows():shortcutRows(profile,activity.value)
    launch.textContent=dodge?'Try a dodge':'Try shortcuts'
    help.textContent='Focus the button to practice on a sample character. '+guidance(app.settings,dodge)
    result.textContent=''
  }
  const report=row=>{
    showMove=false
    answer(dodge?phrase('practice.dodged','Practice dodge · {direction}',{direction:row.name}):
      phrase('practice.shortcut','Practice only · {action}',{action:row.name}))
  }
  const attempt=()=>{
    pending=null
    if(dodge){
      const k=dodgeChoice(held,app.settings.dodgeMode,effort.lastMove)
      if(k){report(rows.find(row=>row.direction===k));return}
    }
    result.textContent=''
    app.shortcuts.preview(launch,dodge?'foot':activity.value,rows,report,dodge)
  }
  launch.onkeydown=e=>{
    if(e.code!==pending)pending=null
    if(skip(e))return
    const opener=!dodge&&listOpener(app.settings.shortcutMode,e)
    const action=bindings.resolve(dodge?'foot':activity.value,e)
    const row=rows.find(r=>(dodge?r.id:r.action.id)===action?.id)
    if(!opener&&!row&&!(dodge&&action?.id==='dodge'))return
    e.preventDefault()
    if(e.repeat)return
    if(opener==='release')pending=e.code
    else if(!row||opener)attempt()
    else if(!dodge)report(row)
    else if(held.press(e.code,row.direction)){
      effort.press(profile.game,row.direction,app.settings)
      showMove=true
      answer(phrase('practice.holding','Holding · {direction}',{direction:row.name}))
    }
  }
  launch.onkeyup=e=>{
    if(pending===e.code){attempt();return}
    const released=held.release(e.code)
    if(!released||held.size||!showMove)return
    if(effort.lastMove){
      const row=rows.find(r=>r.direction===effort.lastMove)
      answer(phrase('practice.remembered','Last movement · {direction}',{direction:row.name}))
    }else result.textContent=''
  }
  launch.onclick=attempt
  launch.onfocus=reveal
  launch.onblur=reset
  activity.onchange=update
  for(const id of ['shortcutMode','dodgeMode','helmMode','toggleForward','toggleWalk','toggleBrake','toggleRear'])
    host.querySelector('[data-option="'+id+'"]').onchange=update
  update()
}
