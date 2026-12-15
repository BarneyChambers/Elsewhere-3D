// Keep camera latency samples separate from frame time. Mouse timing ends
// at the WebGL submission, before compositor and monitor presentation.
const history=300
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
    this.slow=this.fast=0
    this.samples=0
    this.cursor=-1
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
    this.busy+=Math.min(seconds,.05)
    if(this.age<.73)return
    metrics.fps=Math.round(this.frames/this.age)
    metrics.worst=Math.round(this.longest*1000)
    metrics.input=this.pointer==null?null:Math.round(this.pointer)
    if(display)this.report(metrics)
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
