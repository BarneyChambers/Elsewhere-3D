// Inject before the first script, into an isolated diagnostic browser only.
// No strong reference to a counted GL object, bitmap or Worker survives the
// instrumentation. Counts of explicit releases and live objects differ.
export function measurePageResources(){
  if(self!==top)return
  const urls=new Set()
  const observe=(target,key,after)=>{
    const fn=target?.[key]
    if(fn)target[key]=function(...args){
      const result=Reflect.apply(fn,this,args)
      after(result,args,this)
      return result
    }
  }
  observe(URL,'createObjectURL',url=>urls.add(url))
  observe(URL,'revokeObjectURL',(_,args)=>urls.delete(String(args[0])))
  function counter(){
    const refs=new Set(),active=new WeakMap()
    let created=0,closed=0
    return {
      add(value){
        if(!value||active.has(value))return
        const ref=new WeakRef(value)
        refs.add(ref)
        active.set(value,ref)
        created++
      },
      release(value){
        if(refs.delete(active.get(value)))closed++
        active.delete(value)
      },
      read(){
        for(const ref of refs)if(!ref.deref())refs.delete(ref)
        return {live:refs.size,created,closed,collected:created-closed-refs.size}
      }
    }
  }
  const pool={workers:counter(),bitmaps:counter()}
  const image=value=>{if(value instanceof ImageBitmap)pool.bitmaps.add(value)}
  self.Worker=new Proxy(Worker,{
    construct(target,args,ctor){
      const worker=Reflect.construct(target,args,ctor)
      pool.workers.add(worker)
      // Include chart sheets transferred from a generator. Never traverse
      // or retain the sector packets on the render path.
      worker.addEventListener('message',({data})=>image(data?.data?.sheet??data?.sheet))
      return worker
    }
  })
  observe(Worker.prototype,'terminate',(_,args,worker)=>pool.workers.release(worker))
  observe(self,'createImageBitmap',promise=>promise.then(image,()=>{}))
  observe(self.OffscreenCanvas?.prototype,'transferToImageBitmap',image)
  observe(ImageBitmap.prototype,'close',(_,args,bitmap)=>pool.bitmaps.release(bitmap))
  for(const [kind,name] of Object.entries({
    textures:'Texture',buffers:'Buffer',programs:'Program',renderbuffers:'Renderbuffer',framebuffers:'Framebuffer'
  })){
    const bin=pool[kind]=counter()
    for(const proto of [self.WebGLRenderingContext?.prototype,self.WebGL2RenderingContext?.prototype]){
      observe(proto,'create'+name,bin.add)
      observe(proto,'delete'+name,(_,args)=>bin.release(args[0]))
    }
  }
  const timing={frames:0,over50:0,over100:0,over250:0,maxGap:0,longTasks:0,taskMs:0}
  let last
  function frame(t){
    if(last!=null){
      const gap=t-last
      timing.frames++
      if(gap>50)timing.over50++
      if(gap>100)timing.over100++
      if(gap>250)timing.over250++
      timing.maxGap=Math.max(timing.maxGap,Math.round(gap))
    }
    last=t
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  new PerformanceObserver(items=>{
    for(const item of items.getEntries()){
      timing.longTasks++
      timing.taskMs+=Math.round(item.duration)
    }
  }).observe({type:'longtask'})
  self.readLifetime=()=>{
    const decoded=Object.fromEntries(Object.entries(pool).map(([name,bin])=>[name,bin.read()]))
    const canvas=document.getElementById('game')
    const gl=canvas?.getContext('webgl2')
    const ext=gl?.getExtension('WEBGL_debug_renderer_info')
    const device=gl&&gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
    return {urls:urls.size,...decoded,timing:{...timing},device,locked:!!document.pointerLockElement}
  }
}

export async function readUsage(page,cdp,collect=true){
  if(collect)await cdp.send('HeapProfiler.collectGarbage')
  const {usedSize,embedderHeapUsedSize,backingStorageSize}=await cdp.send('Runtime.getHeapUsage')
  const {documents,nodes,jsEventListeners}=await cdp.send('Memory.getDOMCounters')
  return {
    heap:usedSize,embedder:embedderHeapUsedSize,backing:backingStorageSize,
    documents,nodes,listeners:jsEventListeners,dedicated:page.workers().length,
    ...await page.evaluate(()=>window.readLifetime())
  }
}
