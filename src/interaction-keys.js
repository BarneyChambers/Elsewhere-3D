import {holdFocus,liftFocus} from './field-state.js'
import {input} from './play-clock.js'
import {cancelChoice} from './interaction-choice.js'
import {pressDockPrompt,advanceDockPrompt,cancelDockPrompt} from './boats/dock-prompt.js'

export function cancelUse(g){
  return cancelDockPrompt(g)||cancelChoice(g)
}

// The caller captured the reachable offer before forwarding a network command.
// Never look up a different offer after the command has changed the scene.
export function useGameKey(app,{command,offer,action,raw}){
  const g=app.game,driving=g.driving
  // A resolved command can arrive without the physical key metadata.
  // It can still use a chair, but cannot stand in for a boarding press.
  const routed=pressDockPrompt(app,raw,offer,action?.id??null)
  if(routed===undefined)g.interact(command.shiftKey,offer)
  // Space can still be down as a car stops between samples.
  if(driving&&!g.driving)app.input.jump=false
  if(g.pilot||g.helm){app.input=input();app.lookAt=-Infinity}
}

export function releaseGameKey(app,e){
  cancelDockPrompt(app.game,e.code,app.playing)
  const code=app.keys.release(e.code)
  if(!code||!app.playing)return
  const g=app.game
  app.input.effort.release(g,code,app.settings)
  if(code==='KeyY'&&!g.driving&&!g.pilot&&!g.helm)liftFocus(g,'key',e.timeStamp)
}

// Sample once per simulation tick before merging pad and vehicle controls.
export function sampleGameKeys(app,{down,dt,target}){
  const g=app.game,i=app.input
  if(advanceDockPrompt(app,dt,target)?.accepted){
    if(g.helm){app.input=input();app.lookAt=-Infinity}
    return
  }
  if(!g.pilot&&!g.helm)holdFocus(g,performance.now())
  i.w=down('KeyW');i.a=down('KeyA');i.s=down('KeyS');i.d=down('KeyD')
  i.run=down('ShiftLeft')||down('ShiftRight')
  i.slow=down('KeyZ')
  i.rise=down('Space')||!g.pilot&&down('KeyE')
  i.sink=down('KeyC')||!g.pilot&&down('KeyQ')
  return i
}
