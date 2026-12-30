import {defaultCombatKit} from './field-kit.js'
import {runId} from './saves.js'
import {randomSeed} from './spawn.js'
import {submitSeed} from './world-depth/start.js'

// Read the visible field again on submit. A pin belongs to an untouched
// link, even when a replacement happens to use the very same seed.
export function submitWorldField(app,field,example){
  const replacement=example??(field.value===''?randomSeed():undefined)
  return submitSeed(field,({seed})=>{
    if(replacement!==undefined||seed!==app.seed)app.point=app.link=app.unconfirmedLink=null
    app.seed=seed
    const {mode,siege,point,hordeProfile}=app
    return {seed,mode,siege,point,hordeProfile}
  },replacement)
}

// One button remains focused as the world changes. Each job owns its own
// signal so a late reply cannot hide the next job's progress or reopen play.
export class LoadControl{
  constructor(button){this.button=button}
  begin(label,foreground,leave){
    if(this.task)throw Error('Another location is still loading.')
    const controller=new AbortController()
    this.task={controller,leave}
    this.button.hidden=false
    this.button.textContent=label
    if(foreground)this.button.focus({preventScroll:true})
    return controller.signal
  }
  finish(signal){
    if(!signal||this.task?.controller.signal!==signal)return
    this.task=null
    this.button.hidden=true
  }
  stop(error){
    const task=this.task
    if(!task)return false
    this.finish(task.controller.signal)
    task.controller.abort()
    task.leave(error)
    return true
  }
}

// Pass the room's starting clothes to the game. The title screen's
// outfit, legacy DNA and fitted body remain a single independent draft.
export function roomStart(session){
  const {settings,profile}=session
  return {...settings,outfit:profile.outfit,testKit:defaultCombatKit(settings.mode),saved:session.restore()}
}

// A cancelled setup is a one-use draft for the title screen. Keep the
// exact pin shared with the link for visits and camera views. A blank
// seed already rolled a world by the time the player saw it loading.
export function launchDraft(app,seed){
  const {mode,point,link,rules,rulesOpen,siege,hordeProfile,testKit,outfit,dna,rememberLook,storedLook}=app
  return {seed,mode,point,link,rules,rulesOpen,siege,hordeProfile,testKit,outfit,dna,human:app.human,rememberLook,storedLook}
}

// Let the browser rasterise the HUD under the loading artwork. Keep
// hidden set until control is actually handed over, and make cleanup
// immediate on cancellation even if the in-flight draw finishes later.
export function stageHud(hud,signal){
  signal?.throwIfAborted()
  if(!hud.hidden)return
  const inert=hud.inert
  let active=true
  function finish(){
    if(!active)return
    active=false
    signal?.removeEventListener('abort',finish)
    hud.classList.remove('preparing')
    hud.inert=inert
  }
  hud.inert=true
  hud.classList.add('preparing')
  signal?.addEventListener('abort',finish,{once:true})
  return finish
}

// Retrying a storage selection must reread it under a fresh claim. An
// imported file has no local identity to reread. Keep its original content
// separate from the mutable game built from it.
export function startAgain(options){
  if(options.release)return {id:runId(options.saved)}
  return {options:options.saved?{...options,saved:structuredClone(options.saved)}:options}
}

// Asset decoding can outlive cancellation. Serialize rig replacement so
// an old outfit cannot finish installing over the new survivor.
export async function prepareView(app,setup){
  const world=app.world
  if(app.viewInit)await app.viewInit.catch(()=>{})
  if(world!==app.world)return
  const init=app.viewInit=setup()
  try{await init}finally{if(app.viewInit===init)app.viewInit=null}
}

export function loadProblem(error,alternative='starting point'){
  const message=error?.message||''
  if(/generator mismatch/i.test(message))return 'The map and game versions differ. Reopen the matching game file.'
  if(/took too long|timed out/i.test(message))return 'The location took too long to load. Close other busy tabs and try again.'
  if(/graphics|webgl|shader/i.test(message))return 'Graphics could not present the location. Check browser support or try a lower quality setting.'
  if(/No public platform|No streets|No safe|No starting/i.test(message))return message
  if(/decode|texture|image|\brig\b|asset/i.test(message))return 'A scene asset could not be read. Retry, or reopen a fresh copy of the game.'
  return 'The map generator stopped before the location was ready. Try again or choose a different '+alternative+'.'
}
