import {secondaryDescribeAction} from '../world-depth/input/client/secondary.js'
import {localBoardingRun,ownsBoardingInput} from '../world-depth/input/client/bind.js'
import {bindings,shortcutLabel,shortcutOf} from '../key-bindings.js'
import {playContext} from '../input-keys.js'
import {tapTimes} from '../effort.js'
import {choiceIntent,choiceKey,offeredChoice} from '../interaction-choice.js'
import {dockPacket,dockRequest,sameDockPacket,finishDockInput,replayDockInput} from './dock-history.js'
import {boatApproach} from './berths.js'

const shown=new WeakMap(),aboard=new WeakMap(),sent=new WeakSet()
const waiting=new WeakMap(),boarding=new WeakMap()
const modes=['hold','toggle','assisted']

function pier(g,b){
  if(!b?.boarding||b.modified||g.boats?.get(b.id)!==b)return
  const d=g.space?.get(b.p)
  if(!d||d.seed!==g.seedInt)return
  return d.boatSites?.find(s=>s.id===b.id&&s.p[0]===b.p[0]&&s.p[1]===b.p[1])?.gate?.id
}

function inputs(g,offer,settings,raw,layer='world',heldMs=0,arming=false){
  if(!ownsBoardingInput(g,offer)||typeof settings?.mute!=='boolean'||g.dead||
     !Array.isArray(g.interactionChoices)||typeof offer.item?.id!=='string')return
  const service=offer.action==='transit'
  const mode=modes[settings.dockMode]??'hold'
  const use=bindings.map.get('use'),cancel=bindings.map.get('back')[0]
  const target=raw?.target
  const capture=!!(bindings.capturing||target?.isContentEditable||target?.closest?.('input,textarea,select,[contenteditable]'))
  const focus=target?.id||null
  const input={key:'use',actor:offer.item.id,hint:offer.action,bindings:use.slice(),cost:0,
    cue:service?'train':'splash',cancel}
  const candidates=[]
  // Lower aim tiers take precedence. Only the player's explicit pin
  // outranks a centre hit. Within a tier the owner compares gap and role.
  const pinned=g.pinnedChoice===choiceKey(offer)
  let role
  for(const candidate of g.interactionChoices){
    if(candidate?.action!==offer.action||typeof candidate.item?.id!=='string')continue
    const item=candidate.item,sector=g.space?.get(item.p)
    if(!sector||sector.seed!==g.seedInt)continue
    let gate,contact
    if(service){
      if(!sector.fixtures?.includes(item))continue
      gate=item.id
    }else{
      gate=pier(g,item)
      contact=boatApproach(g,item)
      // Taking the helm detaches the hull from its generated pier. A saved
      // vessel still needs the same control settings on the next approach,
      // but its own identity replaces the pier's role. Never reuse the old gate.
      if(!gate){
        if(!item.modified||!contact||!item.id.startsWith('boat/'))continue
        gate=item.id
      }
    }
    if(candidate===offer)role=gate
    candidates.push({actor:item.id,role:gate,eligible:service||!!contact,
      priority:pinned&&candidate===offer?1:0-candidate.tier,
      distance2:contact?.gap??candidate.d**2})
  }
  if(!role)return
  const phase=raw&&!arming?'press':'inspect'
  let binding=raw?shortcutOf(raw):use[0]
  if(raw?.shiftKey&&!use.includes(binding)&&bindings.resolve(playContext(g),raw)?.id==='use')
    binding=raw.code
  const request={mode,phase,layer,capture,remap:bindings.remap,candidates,role,binding}
  if(mode==='assisted'){
    request.assistMs=tapTimes[settings.dockTiming]??tapTimes[1]
    request.heldMs=heldMs
  }
  return {focus,input,request}
}

function describe(g,offer,settings,...args){
  const data=inputs(g,offer,settings,...args)
  if(data)return dockRequest(g,settings,data.focus,data.input,data.request)
}

function packet(g,offer,settings){
  const data=inputs(g,offer,settings)
  if(data)return dockPacket(g,settings,data.focus,data.input,data.request)
}

// The reticle chooses the action. Its angular score can favour the farther
// of two boats in the same tier. Inspect silently before showing a target
// or rechecking it at contact. Only a real key press supplies the play mode.
export function dockChoice(g,aim){
  if(!ownsBoardingInput(g,aim)||g.pinnedChoice||
    !g.interactionChoices.some(c=>c!==aim&&c.action===aim.action&&c.tier===aim.tier))return aim
  for(const c of g.interactionChoices){
    if(c.action===aim.action&&describe(g,c,{mute:true})?.result.ok)return c
  }
  return aim
}

function activeHold(g,offer){
  const held=waiting.get(g)
  return held?.item===offer.item&&held.intent===choiceIntent(g)?held:null
}

function labelFor(offer,receipt,held){
  const back=shortcutLabel(receipt.cancel,bindings.layout,true)
  if(receipt.mode==='toggle')return offer.label+(held?' · Confirm or '+back+' to cancel':' · Select, then confirm')
  if(receipt.mode==='assisted')return offer.label+' · Hold '+(held?.remainingMs??receipt.remainingMs)+' ms'
  return offer.label
}

// The map may repeat a visible prompt, never issue an action or reveal
// an unseen vessel. Drop the cached line if its target or bindings change.
export function readDockPrompt(g,offer,settings){
  const data=packet(g,offer,settings)
  if(!data){
    shown.delete(g)
    if(ownsBoardingInput(g,offer)&&offeredChoice(g)===offer)return {ok:false,reason:'unavailable'}
    return
  }
  // This is an inspection only. The actual key still goes through the
  // boarding owner and the physical clearance check at hand contact.
  const local={action:data.state,pending:null,completed:[]}
  const {ok,visible,view,receipt,reason,next,events}=secondaryDescribeAction(local,data.input,data.context)
  if(!ok||!visible||view.panels.world!==offer.action){
    shown.delete(g)
    return {ok:false,next:next.action,events,reason:reason??'unavailable',receipt}
  }
  const held=activeHold(g,offer)
  const line={shortcut:shortcutLabel(view.binding,bindings.layout,true),label:labelFor(offer,view,held)}
  if(offer.action==='helm'){
    const text=line.shortcut+' '+dockCue(view.icon)+line.label
    shown.set(g,{boat:offer.item,data,text,held,layout:bindings.layout,label:offer.label,settings})
  }else shown.delete(g)
  return {ok:true,...line,receipt}
}

// The verified visual cue remains available with audio muted. The map
// uses plain text, so both surfaces share the same glyph and full label.
export function dockCue(icon){
  return icon==='splash'?'🌊 ':icon==='train'?'🚆 ':''
}

export function dockMapLabel(g,b){
  const last=shown.get(g)
  if(!last||last.boat!==b||bindings.layout!==last.layout||bindings.remap!=='ready'||
    g.serverReplica||g.coopWorld||g.trafficReplica||g.metroParty||g.helm)return
  const offer=offeredChoice(g)
  if(offer?.item!==b||offer.label!==last.label||offer.action!=='helm'||
    activeHold(g,offer)!==last.held)return
  if(sameDockPacket(last.data,packet(g,offer,last.settings)))return last.text
}

function restore(node,id){
  if(id&&node?.id===id&&node.isConnected!==false)node.focus?.({preventScroll:true})
}

export function cancelDockPrompt(g,code,focus=true){
  const hold=waiting.get(g)
  if(!hold||code&&(hold.mode!=='assisted'||hold.raw.code!==code))return false
  waiting.delete(g)
  shown.delete(g)
  if(focus)restore(hold.raw.target,hold.focus)
  return true
}

// The physical boarding code calls this only after clearance and before
// the synchronous checkpoint. A refused hull never spends the key edge.
export function retainDockPress(g,boat){
  const pending=boarding.get(g)
  if(!pending||pending.boat!==boat||g.helm!==boat)return
  g.dockInput=pending.row
  aboard.set(g,{boat,node:pending.node,prior:pending.row.state.returnFocus,context:pending.row.context})
  shown.delete(g)
}

// A saved ID is never a selector. Rebind only the world canvas belonging
// to this page and an accepted press on the actual restored hull.
export function resumeDockFocus(g,boat){
  if(!localBoardingRun(g)||g.dead||!boat||g.helm!==boat||g.boats.get(boat.id)!==boat)return
  const row=g.dockInput
  if(row?.state.activePrompt?.actor!==boat.id||
    row.state.returnFocus!=='game'||row.input.hint!=='helm'||!replayDockInput(g))return
  const doc=globalThis.document,node=doc?.getElementById?.('game')
  if(node?.tagName==='CANVAS'&&node.isConnected&&node.ownerDocument===doc)
    aboard.set(g,{boat,node,prior:'game',context:row.context,doc})
}

function act(app,raw,intent,prior,elapsed=0){
  const g=app.game,offer=offeredChoice(g)
  const layer=app.playing&&!app.panelId&&!app.loading&&!app.opening&&!app.graphicsLost?'world':'hidden'
  const arm=!prior&&app.settings?.dockMode===1
  const described=describe(g,offer,app.settings,raw,layer,Math.floor(elapsed),arm)
  const {result,input,context}=described??{}
  const deny=reason=>{
    cancelDockPrompt(g,null,false)
    // An accepted press focuses the actor before physical boarding can
    // still fail. Restore the original control, never the hull's ID.
    const next=result?.next
    if(layer==='world'&&reason!=='captured_input'){
      if(prior)restore(prior.raw.target,prior.focus)
      else restore(raw.target,next?.activePrompt?next.returnFocus:next?.focus)
    }
    return {accepted:false,reason}
  }
  if(!result||choiceIntent(g)!==intent)return deny('focus_changed')
  if(!result.ok)return deny(result.reason)
  if(prior&&(prior.item!==offer.item||prior.intent!==intent||prior.mode!==context.mode||
    prior.binding!==context.binding||prior.assistMs!==context.assistMs||
    prior.requestId!==context.requestId||prior.raw.target!==raw.target||prior.device!==app.input))
    return deny('focus_changed')
  const {receipt}=result
  if(arm||receipt.remainingMs){
    waiting.set(g,{raw,item:offer.item,intent,focus:result.next.focus,mode:context.mode,
      binding:context.binding,requestId:context.requestId,assistMs:context.assistMs,elapsed,
      remainingMs:receipt.remainingMs,device:app.input})
    return {accepted:false,pending:true,receipt}
  }
  const [event]=result.events
  if(result.events.length!==1||event.key!=='use'||event.actor!==offer.item.id)return deny('focus_changed')
  waiting.delete(g)
  const row={state:result.next,input,context,receipt}
  if(offer.action==='transit'){
    g.interact(false,intent)
    if(app.panelId!=='departures'||app.data?.fixture!==offer.item)return deny('unavailable')
    g.dockInput=row
    finishDockInput(g)
  }else{
    boarding.set(g,{boat:offer.item,node:raw.target,row})
    try{g.interact(false,intent)}finally{boarding.delete(g)}
    if(g.helm!==offer.item||g.dockInput!==row)return deny('unavailable')
  }
  return {accepted:true,event,receipt}
}

export function pressDockPrompt(app,raw,intent,action='use'){
  const g=app.game
  if(app.online)return
  if(sent.has(raw))return {accepted:false,reason:'repeat'}
  const prior=waiting.get(g)
  if(!prior&&!ownsBoardingInput(g,offeredChoice(g)))return
  if(!raw||raw.shortcut||action!=='use'){
    cancelDockPrompt(g,null,false)
    if(raw)sent.add(raw)
    return {accepted:false,reason:'binding_conflict'}
  }
  if(raw.repeat||prior?.mode==='assisted')return {accepted:false,reason:'repeat'}
  const result=act(app,raw,intent,prior)
  if(result)sent.add(raw)
  return result
}

// Use foreground play time. A menu, key-up, remap or changed actor
// invalidates the hold instead of transferring it to another command.
export function advanceDockPrompt(app,dt,active){
  const g=app.game,prior=waiting.get(g)
  if(!prior)return
  if(prior.device!==app.input||!app.playing||app.online||app.panelId||g.dead||
     prior.intent!==choiceIntent(g)||active&&active!==prior.raw.target||
     prior.mode==='assisted'&&app.keys.held.get(prior.raw.code)!=='KeyE'){
    cancelDockPrompt(g,null,false)
    return {accepted:false,reason:'focus_changed'}
  }
  if(prior.mode==='assisted'){
    // The first foreground frame can start before the actual key press.
    const elapsed=prior.elapsed+1000*dt,since=app.clock?.last-prior.raw.timeStamp
    return act(app,prior.raw,prior.intent,prior,Number.isFinite(since)&&since>=0?Math.min(elapsed,since):elapsed)
  }
}

export function releaseDockFocus(g,boat){
  const previous=aboard.get(g)
  if(!previous||previous.boat!==boat||g.helm)return
  aboard.delete(g)
  const {node,prior,context,doc}=previous
  if(g.dockInput?.context!==context||g.dockInput.state.focus!==prior||
    !localBoardingRun(g)||g.dead||!replayDockInput(g))return
  if(doc){
    // Leaving a restored hull must not steal focus from a dialog or a
    // control the player moved to after opening the save.
    const active=doc.activeElement
    if(doc!==globalThis.document||doc.getElementById('game')!==node||node.ownerDocument!==doc||
       node.hidden||node.inert||doc.hidden||doc.hasFocus?.()===false||
       active&&active!==node&&active!==doc.body&&active!==doc.documentElement)return
  }
  restore(node,prior)
}
