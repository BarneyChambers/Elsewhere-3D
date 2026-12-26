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
  if(input.mountMouse&&!(buttons&1))input.mountMouse=false
  if(input.heavyButton&&!(buttons&input.heavyButton))input.heavyButton=0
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
    this.releasing=false
    this.look=null
  }
  get foreground(){
    return !this.page.hidden&&this.page.hasFocus()
  }
  get locked(){
    return this.page.pointerLockElement===this.canvas
  }
  // A menu needs the cursor, but closing it with Escape is not a fresh
  // activation. Only restore a lock we held and released for this menu.
  // Keyboard navigation, background tabs and drag-only play never opt in.
  resume(enabled=true){
    const restore=enabled&&this.look==='menu'&&this.foreground&&this.page.activeElement===this.canvas
    this.look=restore?'returning':null
    if(enabled&&!this.releasing)this.request()
  }
  get returning(){
    return this.look==='returning'||this.look==='local'
  }
  canLook(target){
    if(this.locked&&!this.releasing)return true
    // A browser may require a new gesture. In the meantime, honour
    // movement only over the focused world, never over a menu or toolbar.
    return this.returning&&target===this.canvas&&this.page.activeElement===this.canvas&&this.foreground
  }
  retryLook(){
    if(this.look!=='returning'||this.requested||this.releasing||!this.canLook(this.canvas))return
    if(this.page.defaultView?.navigator.userActivation?.isActive===false)return
    this.look='local' // one retry per return, even if permission is denied
    this.request()
  }
  request(){
    if(this.requested||this.releasing||!this.foreground||this.page.pointerLockElement||!this.canvas.requestPointerLock)return
    const browser=this.page.defaultView?.navigator
    // A browser under test can report both focus and an active gesture.
    // Its synthetic clicks must never capture the desktop pointer.
    if(browser?.webdriver)return
    const activation=browser?.userActivation
    if(activation&&!activation.isActive&&this.look!=='returning')return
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
  release(menu=false){
    this.look=menu&&this.foreground&&(this.look||this.locked&&this.requested)?'menu':null
    this.cancel()
    if(this.locked&&!this.releasing){
      this.releasing=true
      this.page.exitPointerLock()
    }
  }
  accept(){
    if(!this.locked){
      // The unlock notification can arrive after a quick Tab / Escape.
      // Drain it before requesting the next lock so it cannot cancel it.
      const released=this.releasing
      this.releasing=false
      this.cancel()
      if(!released)this.look=null
      else if(this.returning&&this.canLook(this.canvas))this.request()
      return false
    }
    // A delayed change event can still report the old canvas while an
    // unlock is draining. Preserve the return until the real unlock.
    if(this.releasing)return false
    if(this.requested&&this.foreground){
      this.pending=null
      this.look=null
      return true
    }
    this.release()
    return false
  }
}
