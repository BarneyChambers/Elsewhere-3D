import {controlActions} from './control-actions.js'
import {bindings} from './key-bindings.js'
import {movePanelFocus} from './panel-focus.js'

export function playContext(g){
  if(g.placement)return 'place'
  if(g.passenger)return 'passenger'
  if(g.trainTrip)return 'train'
  if(g.glasses)return 'glass'
  if(g.helm)return 'boat'
  if(g.pilot)return 'plane'
  if(g.flight)return 'flight'
  if(g.driving)return 'car'
  if(g.equip.gun)return g.focus?'aim':'armed'
  return 'foot'
}

// Only a pack opened with the physical Tab key from mouse look owns the
// return shortcut. Shift+Tab hands this visit to keyboard navigation.
// A held opening key must neither close the pack nor advance focus.
export function quickPackTab(app,e){
  if(e.code!=='Tab'||app.panelId!=='pack'||!app.data?.quickPack)return false
  if(e.shiftKey||e.target.closest?.('.weaponRoom,input,textarea,select,[contenteditable]')){
    app.data.quickPack=false
    return false
  }
  e.preventDefault()
  if(!e.repeat)app.close()
  return true
}

export function menuContext(app,target){
  const id=app.panelId
  if(id==='pack'){
    if(target.closest?.('.weaponRoom')){
      if(target.closest('.opticChoices'))return 'optics'
      return target.tagName==='CANVAS'?'weaponModel':'armoury'
    }
    return target.id==='packActor'?'model':'pack'
  }
  if(id==='garage')return target.id==='bayCar'?'garageModel':'garage'
  if(id==='map')return target.id==='fieldmap'?'mapFocus':'map'
  if(id==='journal'){
    if(app.group==='Boats')return target.id==='boatPreview'?'carModel':'cars'
    if(app.group==='Cars')return target.id==='bayCar'?'carModel':'cars'
    if(app.group==='Tapes')return 'tapes'
    return 'journal'
  }
  return ['loot','craft','atlas','inspect','photo'].includes(id)?id:'menu'
}

// Never turn typing, an IME selection or a browser shortcut into a game
// action. Retain native activation and submission even with alternate keys.
export function menuActionFor(context,e){
  if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return
  if(e.code==='Tab')return controlActions.get(e.shiftKey?'previous':'next')
  if(context!=='mapFocus'&&(e.code==='Enter'||e.code==='NumpadEnter'))return controlActions.get('confirm')
  if(e.target?.matches?.('input,textarea,select,[contenteditable]')){
    const search=context==='armoury'&&['ArrowDown','ArrowUp'].includes(e.code)
    const typing=e.target.matches('select,textarea,[contenteditable],input:not([type=range]):not([type=checkbox])')
    const adjust=['Space','Home','End','PageUp','PageDown'].includes(e.code)||e.code.startsWith('Arrow')
    if(typing&&!search&&e.code!=='Escape'&&!/^F\d+$/.test(e.code)){
      // A closed dropdown treats letters as type-ahead. Only assigned focus
      // keys take priority there. Leave editing and native selection intact.
      if(!adjust&&e.target.tagName==='SELECT'&&!e.target.multiple&&e.target.size<=1&&!e.target.matches(':is(:open)')){
        const action=bindings.resolve(context,e)
        if(action?.id==='next'||action?.id==='previous')return action
      }
      return
    }
    if(!typing&&adjust)return
  }
  return bindings.resolve(context,e)
}

// Native Enter clicks still run when loading has suspended menu input.
// The new owner of focus must wait for a fresh press to undo a launch.
export function launchRepeat(e,panel){
  if(!e.repeat||e.code!=='Enter'&&e.code!=='NumpadEnter')return false
  const cmd=e.target?.dataset?.do
  return cmd==='cancelLoad'||cmd==='close'&&(panel==='new'||panel==='travelFailed')||
    !panel&&(cmd==='new'||cmd==='continue')
}

// Removing the loading layer can reset the native click count. Only
// suppress the rest of this pointer sequence at the cancellation point.
export function cancelClickGuard(){
  let last
  return (command,e)=>{
    if(last&&e.detail&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<6&&
       (e.detail>1?e.timeStamp-last.time<850:!last.consumed&&e.timeStamp-last.time<350)){
      if(e.type==='click')last.consumed=true
      return true
    }
    if(e.type==='click')last=e.detail&&command==='cancelLoad'?{x:e.clientX,y:e.clientY,time:e.timeStamp}:null
    return false
  }
}

const protectedChoice=/^(?:(?:assemble|make|batch|reclaim|gatherWalk|trade|postWork|campWork|campLift|campPick|campView|shelter|crewMeet):|contactAction:meet|postView:\d+\/|(?:(select|personal):(background|trait)|personal:dress)\/)/
const transferChoice=/^(?:take|stow|takeAmount|stowAmount|dress|all|recipeSize)(?::|$)/
const counterChoice=/^(?:buy|sell|buyList|counterMap):/
const packChoice=/^(?:take|wear|amount|storeAmount|deposit|outfit|pick|use|drop|stack|copies|all)(?::|$)/

// Rebuilding the journal can reset the browser's click count even though
// Confirm or another supply appeared under the pointer.
export function journalClickGuard(){
  let last
  return (command,e)=>{
    // Repeated single takes from the same stack are intentional. A row
    // sliding underneath the pointer must still wait for a fresh tap.
    // A trade changes the price board under the pointer. Even another
    // purchase of the same item needs a fresh activation.
    if(e.detail&&(last?.counter||last?.transfer&&last.command!==command)&&
       e.timeStamp-last.time<(e.detail>1?800:350)&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<6)return true
    const counter=counterChoice.test(command)
    if(e.detail&&(counter||transferChoice.test(command))){
      last={time:e.timeStamp,x:e.clientX,y:e.clientY,command,counter,transfer:!counter}
      return false
    }
    if(!e.detail||!protectedChoice.test(command)){
      last=null
      return false
    }
    const repeat=e.detail>1||!!last&&e.timeStamp-last.time<350&&
      Math.hypot(e.clientX-last.x,e.clientY-last.y)<6
    last={time:e.timeStamp,x:e.clientX,y:e.clientY}
    return repeat
  }
}

export function navigateMenu(host,action,event){
  if(!action)return false
  if(action.id==='next'||action.id==='previous'){
    if(event.code==='Tab')return true
    event.preventDefault()
    movePanelFocus(host,action.id==='previous')
    return true
  }
  if(action.id!=='confirm'||event.code==='Space')return false
  const el=event.target
  if(event.code==='Enter'||event.code==='NumpadEnter'){
    // The journal focuses Confirm or the next dressing after rebuilding.
    // A held Enter must not activate that new button.
    if(!event.repeat||!(host?.dataset?.panelKind==='exchange'||protectedChoice.test(el.dataset?.do)||
      transferChoice.test(el.dataset?.do)||packChoice.test(el.dataset?.inv)))return false
    event.preventDefault()
    return true
  }
  if(el.matches('button,a[href],summary,input[type=checkbox],input[type=radio]')){
    event.preventDefault()
    if(!event.repeat)el.click()
    return true
  }
  return false
}

// Keep DOM events intact. Only this view, containing the stable command
// and its semantic modifier, reaches the game and server action handlers.
export function commandEvent(e,action){
  return {
    code:action.code,shiftKey:action.shifted,repeat:e.repeat,timeStamp:e.timeStamp,
    target:e.target,preventDefault:()=>e.preventDefault()
  }
}

// Release the command chosen at keydown, even if Shift, focus or the
// simulation context changed first. Multiple keys can hold one command.
export class HeldKeys{
  constructor(){
    this.held=new Map()
    this.counts=new Map()
  }
  get size(){return this.counts.size}
  has(key){return this.counts.has(key)}
  clear(){this.held.clear();this.counts.clear()}
  press(physical,code){
    if(this.held.has(physical))return false
    this.held.set(physical,code)
    const count=this.counts.get(code)||0
    this.counts.set(code,count+1)
    return count===0
  }
  release(physical){
    const code=this.held.get(physical)
    if(!code)return
    this.held.delete(physical)
    const count=this.counts.get(code)-1
    if(count){this.counts.set(code,count);return}
    this.counts.delete(code)
    return code
  }
}
