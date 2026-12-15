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
    this.requested=true
    this.requestedAt=performance.now()
    try{
      this.canvas.requestPointerLock()?.catch(()=>{})
    }catch{
      // Dragging the canvas still works if the browser refuses capture.
      this.requested=false
    }
  }
  release(){
    this.requested=false
    if(this.locked)this.page.exitPointerLock()
  }
  accept(){
    if(!this.locked)return false
    if(this.requested&&this.foreground)return true
    this.release()
    return false
  }
}
