import {releaseFocus} from './field-state.js'

// HUD overlays pass mouse drags through to the world. On touchscreens,
// cancel the compatibility mouse event before it can become a world tap.
export function bindHudTaps(canvas,{hotbar,...panels},activate){
  let tap
  const hit=(e,el)=>{
    const r=el.getBoundingClientRect()
    return e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom&&
      getComputedStyle(el).visibility==='visible'
  }
  canvas.addEventListener('pointerdown',e=>{
    tap=null
    if(e.pointerType!=='touch')return
    // The strip is replaced when an item is used or a vehicle takes
    // over the controls. Keep the pressed node until release so a new
    // item under the same finger cannot be used by mistake.
    const targets={...panels}
    hotbar?.querySelectorAll('.slot').forEach((el,i)=>{targets['slot'+(i+1)]=el})
    for(const [id,el] of Object.entries(targets)){
      if(!hit(e,el))continue
      e.preventDefault()
      if(e.isPrimary)tap={id,el,pointer:e.pointerId,x:e.clientX,y:e.clientY}
      return
    }
  })
  canvas.addEventListener('pointermove',e=>{
    if(tap?.pointer===e.pointerId&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>10)tap=null
  })
  canvas.addEventListener('pointercancel',()=>{tap=null})
  canvas.addEventListener('pointerup',e=>{
    if(tap?.pointer!==e.pointerId)return
    const {id,el}=tap
    tap=null
    if(hit(e,el))activate(id)
  })
}

// A mouse can be released outside the window without a corresponding mouseup.
// Use the browser's current button mask to cancel the missing edges. Only a
// real release can count as a tap, place an object or toggle a weapon sight.
export function reconcileMouse(app,buttons=0){
  const {game,input}=app
  if(!buttons)app.dragging=false
  if(!(buttons&1))input.maybeTap=input.placeTap=input.primary=false
  if(!(buttons&2)){
    input.yoke.look=false
    if(game?.aimPress?.source==='mouse'||game?.guardPress==='mouse')releaseFocus(game)
  }
}

// A permission result may arrive after the player switches apps, opens a
// menu, or returns to the tab. Only the requesting play session may use it.
export class GamePointer{
  constructor(canvas){
    this.canvas=canvas
    this.page=canvas.ownerDocument
    this.requested=false
    this.requestedAt=-Infinity
  }
  get foreground(){
    return !this.page.hidden&&this.page.hasFocus()
  }
  get locked(){
    return this.page.pointerLockElement===this.canvas
  }
  request(){
    if(!this.foreground||this.locked||!this.canvas.requestPointerLock)return
    const browser=this.page.defaultView?.navigator
    // A browser under test can report both focus and an active gesture.
    // Its synthetic clicks must never capture the desktop pointer.
    if(browser?.webdriver)return
    const activation=browser?.userActivation
    if(activation&&!activation.isActive)return
    const pending=this.pending={}
    this.requested=true
    this.requestedAt=performance.now()
    try{
      this.canvas.requestPointerLock()?.catch(()=>{
        if(this.pending===pending)this.cancel()
      })
    }catch{
      // Dragging the canvas still works if the browser refuses capture.
      this.cancel()
    }
  }
  cancel(){
    this.pending=null
    this.requested=false
  }
  release(){
    this.cancel()
    if(this.locked)this.page.exitPointerLock()
  }
  accept(){
    if(!this.locked){this.cancel();return false}
    if(this.requested&&this.foreground)return true
    this.release()
    return false
  }
}
