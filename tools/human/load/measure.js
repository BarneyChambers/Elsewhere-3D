export const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
const heap=()=>performance.memory?.usedJSHeapSize??null
const samples=8

export function describe(values){
  if(!values.length)return null
  const list=values.slice().sort((a,b)=>a-b)
  return {n:list.length,median:(list[(list.length-1)>>1]+list[list.length>>1])/2,
    mean:list.reduce((a,b)=>a+b,0)/list.length,max:list.at(-1)}
}

// Keep the GPU moving. Poll only finished queries and never call finish()
// or treat a CPU stopwatch around render() as an elapsed GPU measurement.
export function gpuTimer(gl,wait=nextFrame){
  const extension=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const pending=new Set(),raw=[]
  let reason=extension?null:'EXT_disjoint_timer_query_webgl2 unavailable'
  function release(){
    for(const q of pending)gl.deleteQuery(q)
    pending.clear()
  }
  return {
    draw(fn){
      if(reason)return fn()
      const q=gl.createQuery()
      if(!q){reason='Query allocation failed';return fn()}
      pending.add(q)
      gl.beginQuery(extension.TIME_ELAPSED_EXT,q)
      try{return fn()}
      finally{gl.endQuery(extension.TIME_ELAPSED_EXT)}
    },
    async results(){
      try{
        for(let tick=0;pending.size&&tick<8;tick++){
          await wait()
          if(gl.getParameter(extension.GPU_DISJOINT_EXT)){
            reason='Disjoint GPU clock'
            break
          }
          for(const q of pending){
            if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))continue
            const value=gl.getQueryParameter(q,gl.QUERY_RESULT)
            if(Number.isFinite(value)&&value>0)raw.push(value)
            else reason='Invalid GPU interval'
            gl.deleteQuery(q)
            pending.delete(q)
          }
        }
        if(pending.size&&!reason)reason='GPU query timeout'
        return {gpuMs:reason?null:describe(raw.map(ns=>ns/1e6)),gpuNs:reason?null:raw,gpuStatus:reason??'Recorded'}
      }finally{release()}
    },
    release
  }
}

// Count the actual active draw ranges, including all per-instance buffers.
// GPU driver padding and mip levels are excluded from the byte estimates.
export function visibleStorage(scene){
  const arrays=new Set(),textures=new Set()
  let triangles=0,draws=0
  const buffer=a=>{if(a)arrays.add(a.array??a.data.array)}
  const texture=t=>{if(t?.isTexture)textures.add(t)}
  scene.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    const {geometry:g,material:m}=mesh
    const count=mesh.isInstancedMesh?mesh.count:1
    if(!count)return
    draws++
    const length=(g.index??g.attributes.position).count
    triangles+=Math.floor(Math.min(length-g.drawRange.start,g.drawRange.count)/3)*count
    buffer(g.index)
    for(const a of Object.values(g.attributes))buffer(a)
    buffer(mesh.instanceMatrix);buffer(mesh.instanceColor)
    texture(mesh.skeleton?.boneTexture)
    for(const t of Object.values(m))texture(t)
    for(const u of Object.values(m.uniforms??{}))texture(u.value)
  })
  const bytes=t=>{
    const image=t.image
    return image?.data?.byteLength??(image?.width||0)*(image?.height||0)*4
  }
  const sum=(items,fn)=>[...items].reduce((n,item)=>n+fn(item),0)
  return {draws,triangles,geometryBytes:sum(arrays,a=>a.byteLength),textures:textures.size,
    baseTextureBytes:sum(textures,bytes)}
}

export async function sampleWorkload(renderer,workload,count){
  const startHeap=heap()
  const meta=workload.setup(count)
  const {scene,camera}=workload
  const pose=[],submit=[],total=[],frames=[]
  const draw=()=>renderer.render(scene,camera)
  let previous
  for(let i=0;i<2;i++){
    previous=await nextFrame()
    workload.animate(i/60)
    draw()
  }
  const timer=gpuTimer(renderer.getContext())
  try{
    for(let i=0;i<samples;i++){
      const tick=await nextFrame()
      frames.push(tick-previous)
      previous=tick
      const t0=performance.now()
      workload.animate((i+2)/60)
      const t1=performance.now()
      timer.draw(draw)
      const t2=performance.now()
      if(workload.submitted!==count)throw Error('Submitted '+workload.submitted+' of '+count+' characters')
      pose.push(t1-t0);submit.push(t2-t1);total.push(t2-t0)
    }
    const {calls,triangles}=renderer.info.render
    const storage=visibleStorage(scene)
    if(calls!==storage.draws||triangles!==storage.triangles)throw Error('Draw accounting mismatch for '+count+' characters')
    const endHeap=heap()
    const timings=await timer.results()
    return {...meta,...timings,submitted:workload.submitted,calls,triangles,storage,startHeap,endHeap,
      resident:{...renderer.info.memory},poseMs:describe(pose),submitMs:describe(submit),
      cpuMs:describe(total),frameMs:describe(frames)}
  }finally{timer.release()}
}
