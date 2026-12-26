import {atViewer,lookViewer,lowerViewer} from './observe.js'

// Captured mouse look already goes through the normal input handler.
// In drag-only play the gesture belongs to this one raised viewer. A
// release after interruption must never fire, interact, or pan a new eye.
export function bindViewerDrag(canvas,app){
  let grip
  canvas.addEventListener('pointerdown',e=>{
    if(!app.playing||app.graphicsLost)return
    const state=atViewer(app.game)
    if(!state||e.pointerType!=='touch'&&app.pointer.canLook(canvas))return
    e.preventDefault()
    if(!e.isPrimary)return
    grip=undefined
    if(e.button!==0){lowerViewer(app.game);return}
    const width=Math.min(canvas.clientHeight,canvas.clientWidth)
    const rate=e.pointerType==='touch'?.89/Math.max(240,width):.00128
    grip={id:e.pointerId,state,x:e.clientX,y:e.clientY,moved:false,rate:rate*app.settings.sensitivity}
    canvas.setPointerCapture(e.pointerId)
  })
  const holding=e=>{
    if(!grip||e.pointerId!==grip.id)return false
    if(app.playing&&!app.graphicsLost&&atViewer(app.game)===grip.state)return true
    grip=undefined
    return false
  }
  canvas.addEventListener('pointermove',e=>{
    if(!holding(e))return
    const x=e.clientX-grip.x,y=e.clientY-grip.y
    if(!grip.moved&&Math.abs(x)+Math.abs(y)<6)return
    grip.x=e.clientX;grip.y=e.clientY;grip.moved=true
    lookViewer(app.game,x*grip.rate,y*grip.rate)
  })
  canvas.addEventListener('pointerup',e=>{
    if(!holding(e))return
    if(!grip.moved)lowerViewer(app.game)
    grip=undefined
  })
  const cancel=e=>{if(grip?.id===e.pointerId)grip=undefined}
  canvas.addEventListener('pointercancel',cancel)
  canvas.addEventListener('lostpointercapture',cancel)
}
