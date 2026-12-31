// The WebGL restore event only restores the context. Shader linking and
// the next valid render still have to finish before the simulation resumes.
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))

// Three installs disposal listeners on the resources it uploads. A new
// context has new caches, but the old listeners still hold the old handles.
// Retire them while the old context is lost, before a later batch expansion
// or sector unload tries to delete those handles from the new context.
function releaseBindings(view,app){
  // Traverse the original geometries even when a pass was interrupted.
  view.sectorCuts?.restorePass?.()
  const resources=new Set(),materials=new Set()
  const texture=t=>{if(t?.isTexture&&!t.isRenderTargetTexture)resources.add(t)}
  const geometry=g=>{if(g?.isBufferGeometry)resources.add(g)}
  function uniforms(values){
    if(values)for(const u of Object.values(values))texture(u?.value)
  }
  function material(m){
    if(!m||materials.has(m))return
    materials.add(m)
    uniforms(m.uniforms)
    texture(m.map)
    texture(m.userData?.hmGrain?.value)
  }
  function visit(mesh){
    geometry(mesh.geometry)
    if(mesh.isInstancedMesh){
      resources.add(mesh)
      texture(mesh.morphTexture)
    }
    if(mesh.isBatchedMesh){
      // Three stores these data textures on BatchedMesh, outside its
      // material. Calling mesh.dispose() would destroy the live batch.
      texture(mesh._matricesTexture)
      texture(mesh._indirectTexture)
      texture(mesh._colorsTexture)
    }
    texture(mesh.skeleton?.boneTexture)
    if(Array.isArray(mesh.material))mesh.material.forEach(material)
    else material(mesh.material)
  }
  // Include invisible batches and off-screen studios using this renderer.
  // The fitting room has a different WebGL context and owns its resources.
  for(const root of [view.scene,view.effect,view.humanSample,view.eyeView?.scene,view.player?.root,view.friend?.root,
    app?.weaponStudio?.scene,app?.packStage?.actor?.root,app?.yardPreview?.scene])root?.traverse?.(visit)
  for(const entry of view.peerView?.entries?.values()||[])entry.actor?.root?.traverse(visit)
  // Warmup uploads these through temporary meshes before the first outfit
  // or dashboard is attached. They share atlases with live actors later.
  material(view.player?.outfitMaterial)
  material(view.friend?.outfitMaterial)
  material(view.cockpit?.fascia?.material)
  for(const group of [view.crowd,view.citizens])group?.fittings?.materials?.forEach(material)
  // Cached train bodies and door leaves may have no attached instance.
  geometry(view.trainGeo)
  geometry(view.boatGeo)
  for(const pool of [view.doorGeo,view.shutters,view.entranceGeo,view.bulkheads])
    if(pool)for(const item of Object.values(pool))geometry(item)
  view.carriages?.forEach(geometry)
  texture(view.cockpit?.sleeves?.skin?.boneTexture)
  uniforms(view.uniforms)
  for(const target of [view.frame,view.bodyPass,view.reflect,view.depth,view.roomDepth,
    view.cockpit?.fascia?.target,app?.weaponStudio?.target,app?.packStage?.target,
    app?.garageStage?.target,app?.yardPreview?.target]){
    if(!target?.isWebGLRenderTarget)continue
    // The render target frees its attached depth texture itself.
    resources.delete(target.depthTexture)
    target.dispose()
  }
  // Only release GPU bindings. The cut indices, shared attributes and
  // decoded textures remain valid and will be uploaded on demand.
  for(const r of resources)r.dispatchEvent({type:'dispose',contextLost:true})
}

export class GraphicsRecovery{
  constructor(waitFrame=frame){
    this.frame=waitFrame
    this.epoch=0
    this.lost=false
    this.pendingView=null
    this.waiters=new Set()
  }
  suspend(view,app){
    this.lost=true
    this.epoch++
    // The menu can retain a renderer after releasing its world.
    this.pendingView=view
    if(view){
      view.programsReady=false
      releaseBindings(view,app)
    }
  }
  async warm(view,mode,active=()=>true,progress){
    const token=this.epoch,current=()=>token===this.epoch&&active()
    if(!current())return
    try{
      if(this.pendingView===view)await view.restorePrograms(current,mode,progress)
      else await view.preparePrograms(current,mode,false,progress)
      if(current())this.pendingView=null
    }catch(error){
      if(current())throw error
    }
  }
  wait(timeout=45000,signal){
    if(signal?.aborted)return Promise.reject(signal.reason)
    if(!this.lost)return Promise.resolve()
    return new Promise((resolve,reject)=>{
      const abort=()=>ready(signal.reason)
      const ready=error=>{
        clearTimeout(timer)
        this.waiters.delete(ready)
        signal?.removeEventListener('abort',abort)
        if(error)reject(error)
        else resolve()
      }
      const timer=setTimeout(()=>ready(Error('Graphics are still unavailable. Return to the menu and load your last saved game.')),timeout)
      this.waiters.add(ready)
      signal?.addEventListener('abort',abort,{once:true})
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
  async present(draw,signal,view,mode){
    // A context can go away between issuing the draw and presenting it.
    // Only a frame from one uninterrupted generation may be checkpointed.
    for(;;){
      if(this.lost)await this.wait(undefined,signal)
      signal?.throwIfAborted()
      if(this.lost)continue
      const token=this.epoch
      // Loss can interrupt first-tile compilation or the first draw itself.
      // Finish any preparation that the previous renderer lost.
      if(view&&this.pendingView===view){
        await this.warm(view,mode,()=>!signal?.aborted)
        signal?.throwIfAborted()
        if(this.lost||token!==this.epoch)continue
      }
      draw()
      await this.frame()
      signal?.throwIfAborted()
      if(!this.lost&&token===this.epoch)return
    }
  }
}

// Poll the renderer program list at frame boundaries. A lost
// context invalidates its former programs, even if another one is ready.
export async function linkedPrograms(gl,current,waitFrame=frame,progress){
  let pending=gl.info.programs.slice()
  const total=pending.length,unready=p=>p.isReady&&!p.isReady()
  let next=0
  while(current()&&pending.length){
    // Sample all outstanding links once a second for the display. On
    // intervening frames stop at the first unfinished job as usual.
    if(progress&&performance.now()>=next){
      pending=pending.filter(unready)
      progress(total-pending.length,total)
      if(!pending.length)return
      next=performance.now()+1000
    }else if(!pending.some(unready)){
      progress?.(total,total)
      return
    }
    await waitFrame()
  }
}
