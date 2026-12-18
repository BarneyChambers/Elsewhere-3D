// The WebGL restore event only restores the context. Shader linking and
// the next valid render still have to finish before the simulation resumes.
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))

export class GraphicsRecovery{
  constructor(waitFrame=frame){
    this.frame=waitFrame
    this.epoch=0
    this.lost=false
    this.waiters=new Set()
  }
  suspend(){
    this.lost=true
    this.epoch++
  }
  wait(timeout=45000){
    if(!this.lost)return Promise.resolve()
    return new Promise((resolve,reject)=>{
      const ready=error=>{clearTimeout(timer);if(error)reject(error);else resolve()}
      const timer=setTimeout(()=>{
        this.waiters.delete(ready)
        reject(Error('Graphics are still unavailable. Return to the menu and load your last saved game.'))
      },timeout)
      this.waiters.add(ready)
    })
  }
  async restore(prepare){
    if(!this.lost)return false
    const token=++this.epoch,current=()=>token===this.epoch
    // Let Three restore its renderer in the same event dispatch first.
    await this.frame()
    if(!current())return false
    try{
      await prepare(current)
    }catch(error){
      if(!current())return false
      this.lost=false
      for(const ready of this.waiters)ready(error)
      this.waiters.clear()
      throw error
    }
    if(!current())return false
    this.lost=false
    for(const ready of this.waiters)ready()
    this.waiters.clear()
    return true
  }
  async present(draw){
    // A context can go away between issuing the draw and presenting it.
    // Only a frame from one uninterrupted generation may be checkpointed.
    for(;;){
      if(this.lost)await this.wait()
      if(this.lost)continue
      const token=this.epoch
      draw()
      await this.frame()
      if(!this.lost&&token===this.epoch)return
    }
  }
}

// Poll the renderer program list at frame boundaries. A lost
// context invalidates its former programs, even if another one is ready.
export async function linkedPrograms(gl,current,waitFrame=frame){
  const programs=gl.info.programs.slice()
  while(current()&&programs.some(p=>p.isReady&&!p.isReady()))await waitFrame()
}
