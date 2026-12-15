// Keep camera latency samples separate from frame time. Mouse timing ends
// at the WebGL submission, before compositor and monitor presentation.
export class FrameTimes{
  constructor(){this.reset()}
  reset(){
    this.age=this.frames=this.busy=this.longest=0
    this.pointer=null
    this.slow=this.fast=0
  }
  submitted(stamp,now){
    if(stamp>0&&stamp<=now)this.pointer=Math.max(this.pointer??0,now-stamp)
  }
  measure(seconds,metrics,view,adaptive){
    this.age+=seconds
    this.frames++
    this.longest=Math.max(this.longest,seconds)
    // A single stall (first use of a shader, save, etc.) can't be cured
    // by making every subsequent frame less sharp.
    this.busy+=Math.min(seconds,.05)
    if(this.age<.73)return
    metrics.fps=Math.round(this.frames/this.age)
    metrics.worst=Math.round(this.longest*1000)
    metrics.input=this.pointer==null?null:Math.round(this.pointer)
    const rate=this.frames/this.busy
    this.slow=adaptive&&rate<47?this.slow+1:0
    this.fast=adaptive&&metrics.fps>58?this.fast+1:0
    this.age=this.frames=this.busy=this.longest=0
    this.pointer=null
    if(!adaptive)return
    let scale=view.scale
    // Respond in ~1.5 s to a sustained slowdown. Recover resolution
    // gradually and leave the configured quality and draw distance alone.
    if(this.slow>=2)scale=Math.max(.67,scale-(rate<32?.14:.08))
    if(this.fast>=4){
      scale=Math.min(1,scale+.04)
      this.fast=0
    }
    if(scale!==view.scale){
      view.scale=scale
      view.resize()
    }
  }
}
