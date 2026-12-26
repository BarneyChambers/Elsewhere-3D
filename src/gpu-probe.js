// Optional, bounded, non-blocking WebGL 2 measurements. A fence reports
// when the CPU first observed command completion, including polling delay.
// Neither the fence nor a GPU timer measures scan-out on a monitor.
const ms=n=>Math.round(n*1000)/1000
const terminal=(ticket,state)=>{
  if(ticket.gpu==='pending')ticket.gpu=state
  if(ticket.completion==='pending')ticket.completion=state
}

export class GraphicsProbe{
  constructor(gl,now=()=>performance.now()){
    this.gl=gl
    this.now=now
    this.queue=[]
    this.frame=0
    this.skipped=0
    this.disjoint=0
    this.failures=0
    // An even stride can measure only redraws or only reused mirrors.
    this.stride=5
    try{this.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')}catch{this.ext=null}
    this.fences=typeof gl.fenceSync==='function'&&typeof gl.clientWaitSync==='function'
  }
  release(entry){
    const gl=this.gl
    if(entry.query)gl.deleteQuery(entry.query)
    if(entry.sync)gl.deleteSync(entry.sync)
    entry.sync=entry.query=null
  }
  reset(reason='incomplete'){
    for(const entry of this.queue){
      terminal(entry.ticket,reason)
      if(reason!=='lost')this.release(entry)
    }
    this.queue.length=0
  }
  poll(){
    const gl=this.gl
    if(!this.queue.length)return
    if(gl.isContextLost()){this.reset('lost');return}
    try{
      // Reject the entire outstanding timer window on a disjoint event.
      // Fence completion is independent of the hardware timer clock.
      const bad=this.ext&&gl.getParameter(this.ext.GPU_DISJOINT_EXT)
      if(bad)this.disjoint++
      for(let i=this.queue.length-1;i>=0;i--){
        const entry=this.queue[i],{sync,query,ticket}=entry
        if(query&&(bad||gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))){
          const ns=bad?null:gl.getQueryParameter(query,gl.QUERY_RESULT)
          if(Number.isFinite(ns)&&ns>0){ticket.gpuMs=ms(ns/1e6);ticket.gpu='ready'}
          else ticket.gpu=bad?'disjoint':'invalid'
          gl.deleteQuery(query);entry.query=null
        }
        if(sync){
          const result=gl.clientWaitSync(sync,0,0)
          if(result===gl.ALREADY_SIGNALED||result===gl.CONDITION_SATISFIED){
            ticket.completionMs=ms(Math.max(0,this.now()-entry.end))
            ticket.completion='ready'
          }else if(result===gl.WAIT_FAILED)ticket.completion='failed'
          if(ticket.completion!=='pending'){gl.deleteSync(sync);entry.sync=null}
        }
        if(this.now()-entry.end>3000){
          terminal(ticket,'expired')
          this.release(entry)
        }
        if(!entry.sync&&!entry.query)this.queue.splice(i,1)
      }
    }catch{
      this.failures++
      this.reset('failed')
    }
  }
  draw(render){
    this.poll()
    if(this.frame++%this.stride!==0){render();return}
    const gl=this.gl,ext=this.ext
    if(gl.isContextLost()||this.queue.length>=16){this.skipped++;render();return}
    const ticket={gpu:'unavailable',completion:'unavailable'}
    const entry={ticket,query:null,sync:null}
    try{
      if(ext&&!gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
        entry.query=gl.createQuery()
        if(entry.query){
          gl.beginQuery(ext.TIME_ELAPSED_EXT,entry.query)
          ticket.gpu='pending'
        }
      }
    }catch{
      ticket.gpu='failed'
      this.failures++
      this.release(entry)
    }
    const start=this.now()
    let ok=false
    try{render();ok=true}
    finally{
      try{
        if(entry.query)gl.endQuery(ext.TIME_ELAPSED_EXT)
        if(ok&&this.fences){
          entry.sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
          if(entry.sync)ticket.completion='pending'
        }
        entry.end=this.now()
        ticket.submissionMs=ms(entry.end-start)
      }catch{
        terminal(ticket,'failed')
        this.failures++
        this.release(entry)
      }
      if(!ok)this.release(entry)
    }
    if(entry.sync||entry.query)this.queue.push(entry)
    return ticket
  }
  summary(){
    return {stride:this.stride,extension:!!this.ext,fences:this.fences,skipped:this.skipped,
      disjoint:this.disjoint,failures:this.failures,outstanding:this.queue.length}
  }
}
