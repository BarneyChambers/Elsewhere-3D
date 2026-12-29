import {holdFocus,liftFocus} from './field-state.js'
import {input} from './play-clock.js'
export {cancelChoice as cancelUse} from './interaction-choice.js'

// The caller captured the reachable offer before forwarding a network command.
// Never look up a different offer after the command has changed the scene.
export function useGameKey(app,{command,offer}){
  const g=app.game,driving=g.driving
  g.interact(command.shiftKey,offer)
  // Space can still be down as a car stops between samples.
  if(driving&&!g.driving)app.input.jump=false
  if(g.pilot||g.helm){app.input=input();app.lookAt=-Infinity}
}

export function releaseGameKey(app,e){
  const code=app.keys.release(e.code)
  if(!code||!app.playing)return
  const g=app.game
  app.input.effort.release(g,code,app.settings)
  if(code==='KeyY'&&!g.driving&&!g.pilot&&!g.helm)liftFocus(g,'key',e.timeStamp)
}

// Sample once per simulation tick before merging pad and vehicle controls.
export function sampleGameKeys(app,{down}){
  const g=app.game,i=app.input
  if(!g.pilot&&!g.helm)holdFocus(g,performance.now())
  i.w=down('KeyW');i.a=down('KeyA');i.s=down('KeyS');i.d=down('KeyD')
  i.run=down('ShiftLeft')||down('ShiftRight')
  i.slow=down('KeyZ')
  i.rise=down('Space')||!g.pilot&&down('KeyE')
  i.sink=down('KeyC')||!g.pilot&&down('KeyQ')
  return i
}
