// Keep camera latency samples separate from frame time. Mouse timing ends
// at the WebGL submission, before compositor and monitor presentation.
const history=300
const floor=.67,recovery=8
const p95=(sorted,n)=>Math.round(sorted[Math.floor(n*.95)]*10)/10

export class FrameTimes{
  constructor(){
    this.durations=new Float64Array(history)
    this.delays=new Float64Array(history)
    this.sorted=new Float64Array(history)
    this.reset()
  }
  reset(){
    this.age=this.frames=this.busy=this.longest=0
    this.pointer=null
    this.observed=this.elapsed=0
    this.manual=false
    this.slow=this.fast=this.pressure=this.trial=0
    this.recovery=recovery
    this.samples=0
    this.cursor=-1
  }
  option(view,key){
    // Changes to the HUD, sound or controls must not inflate the frame
    // buffer again, especially when turning on the FPS display.
    if(key&&key!=='quality'&&key!=='adaptive'&&key!=='adaptiveEffects')return
    this.reset()
    view.adaptiveStep=0
    if(key==='adaptiveEffects')return
    view.scale=1
    view.resize()
  }
  submitted(stamp,now){
    if(!(stamp>0&&stamp<=now))return
    const delay=now-stamp
    this.pointer=Math.max(this.pointer??0,delay)
    if(this.cursor>=0)this.delays[this.cursor]=delay
  }
  report(metrics){
    // Reuse a scratch buffer at HUD cadence. Keep the frame and its input
    // in the same ring slot so idle frames also age out old mouse samples.
    const n=this.samples,sorted=this.sorted
    sorted.set(this.durations.subarray(0,n))
    sorted.subarray(0,n).sort()
    metrics.p95=p95(sorted,n)
    const tail=Math.ceil(n*.01)
    let total=0,inputs=0
    for(let i=n-tail;i<n;i++)total+=sorted[i]
    metrics.low=Math.round(1000*tail/total)
    for(let i=0;i<n;i++)if(this.delays[i]>=0)sorted[inputs++]=this.delays[i]
    sorted.subarray(0,inputs).sort()
    metrics.inputP95=inputs?p95(sorted,inputs):null
  }
  measure(seconds,metrics,view,adaptive,display=false){
    if(display){
      if(this.cursor<0)metrics.p95=metrics.low=metrics.inputP95=null
      this.cursor=(this.cursor+1)%history
      this.samples=Math.min(this.samples+1,history)
      this.durations[this.cursor]=seconds*1000
      this.delays[this.cursor]=-1
    }else if(this.cursor>=0){
      this.cursor=-1
      this.samples=0
      metrics.p95=metrics.low=metrics.inputP95=null
    }
    this.age+=seconds
    this.frames++
    this.longest=Math.max(this.longest,seconds)
    // A single stall (first use of a shader, save, etc.) can't be cured
    // by making every subsequent frame less sharp.
    if(!adaptive)this.manual=true
    this.busy+=Math.min(seconds,.05)
    this.elapsed+=seconds
    this.observed++
    if(this.age>=.73){
      metrics.fps=Math.round(this.frames/this.age)
      metrics.worst=Math.round(this.longest*1000)
      metrics.input=this.pointer==null?null:Math.round(this.pointer)
      if(display)this.report(metrics)
      this.age=this.frames=this.longest=0
      this.pointer=null
    }
    // Two first-use stalls can each fill an entire HUD window. Report
    // them in full but wait for several frames before resizing targets.
    // Keep accumulating so genuinely slow devices can still adapt.
    if(this.elapsed<.73||this.observed<8)return
    const rate=this.observed/this.busy,auto=!this.manual
    this.manual=false
    this.slow=auto&&rate<47?this.slow+1:0
    this.fast=auto&&Math.round(this.observed/this.elapsed)>58?this.fast+1:0
    this.elapsed=this.observed=this.busy=0
    if(!auto){this.pressure=0;return}

    // First spend the resolution budget. Avoid a second allocation just
    // to move from 68% to the 67% floor on the next timing window.
    let scale=view.scale
    if(this.slow>=2){
      scale-=rate<32?.14:.08
      if(scale<floor+.015)scale=floor
    }
    const step=view.adaptiveStep||0
    if(!step&&this.fast>=4){
      // Mirror the floor tolerance. Avoid reallocating every target
      // twice for the final .95 to .99 to 1 recovery.
      scale+=.04
      if(scale>1-.015)scale=1
      this.fast=0
    }
    if(scale!==view.scale){
      this.pressure=this.trial=0
      this.recovery=recovery
      view.scale=scale
      view.resize()
      return
    }
    // An expensive draw can still be slow at the smallest buffer. Reduce
    // scene detail without reallocating targets or changing the user's
    // preset. A brief stall or a single poor window cannot trigger this.
    const s=view.settings
    if(scale!==floor||!s?.adaptiveEffects)return
    this.pressure=rate<45?this.pressure+1:0
    if(this.pressure>=3&&step<s.quality){
      view.adaptiveStep=step+1
      if(this.trial)this.recovery=Math.min(32,this.recovery*2)
      this.trial=this.pressure=0
    }else if(step&&this.fast>=this.recovery){
      view.adaptiveStep=step-1
      // Slow down repeated retries if the restored effects immediately
      // push frames over budget again on a refresh-limited display.
      this.trial=6
      this.fast=0
    }else if(this.trial){
      this.trial--
      if(!this.trial)this.recovery=recovery
    }
  }
}
