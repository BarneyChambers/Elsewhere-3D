import {DoubleSide} from 'three'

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

// Visible triangle meshes in one colour pass. The scene and each tier have
// independent sets because the same bind attributes and maps span tiers.
function counters(){
  const arrays=new Set(),textures=new Set(),meshes=new Set()
  let draws=0,triangles=0,bodySourceTriangles=0,bodyTriangles=0
  function buffer(attribute){
    const view=attribute?.array??attribute?.data?.array
    if(view)arrays.add(view)
  }
  function texture(value){
    if(value?.isTexture)textures.add(value)
  }
  function add(mesh,material,passes,active,source){
    const {geometry:g}=mesh
    draws+=passes
    triangles+=active
    if(mesh.name==='HM08 body'){
      bodyTriangles+=active
      bodySourceTriangles+=source
    }
    if(!meshes.has(mesh)){
      meshes.add(mesh)
      buffer(g.index)
      for(const a of Object.values(g.attributes))buffer(a)
      buffer(mesh.instanceMatrix);buffer(mesh.instanceColor)
      texture(mesh.skeleton?.boneTexture)
    }
    for(const value of Object.values(material))texture(value)
    // onBeforeCompile binds the skin relief tile through userData.
    for(const set of [material.uniforms,material.userData])if(set)
      for(const u of Object.values(set))texture(u?.value??u)
  }
  function result(){
    let geometryBytes=0,baseTextureBytes=0,unknownTextures=0
    for(const view of arrays)geometryBytes+=view.byteLength
    for(const {image} of textures){
      const size=image?.data?.byteLength??image?.width*image?.height*4
      if(size>0)baseTextureBytes+=size
      else unknownTextures++
    }
    const maskedBodyTriangles=bodySourceTriangles-bodyTriangles
    return {meshes:meshes.size,draws,triangles,bodyTriangles,bodySourceTriangles,maskedBodyTriangles,
      unmaskedTriangles:triangles+maskedBodyTriangles,geometryBytes,textures:textures.size,unknownTextures,baseTextureBytes}
  }
  return {add,result}
}

// Masked bodies still allocate their whole index array. Count only the
// intersection of the active range and each visible material group for GPU
// submission. The caller handles frustum culling and shadow passes.
export function visibleStorage(scene,{camera,tier=mesh=>mesh.userData.loadTier}={}){
  const all=counters(),groups=new Map()
  scene.traverseVisible(mesh=>{
    if(!mesh.isMesh||camera&&!mesh.layers.test(camera.layers))return
    const {geometry:g,material}=mesh
    const instances=mesh.isInstancedMesh?mesh.count:1
    if(!instances)return
    const length=(g.index??g.attributes.position).count,range=g.drawRange
    function submit(m,start=0,count=length){
      if(!m?.visible)return
      const end=Math.min(start+count,length)
      const active=Math.min(end,range.start+range.count)-Math.max(start,range.start)
      if(active<3)return
      const passes=m.transparent&&m.side===DoubleSide&&!m.forceSinglePass?2:1
      const multiplier=passes*instances
      const submitted=Math.floor(active/3)*multiplier,source=Math.floor((end-start)/3)*multiplier
      all.add(mesh,m,passes,submitted,source)
      const key=tier(mesh)
      if(key!=null){
        if(!groups.has(key))groups.set(key,counters())
        groups.get(key).add(mesh,m,passes,submitted,source)
      }
    }
    if(Array.isArray(material)){
      for(const group of g.groups)submit(material[group.materialIndex],group.start,group.count)
    }else submit(material)
  })
  return {...all.result(),tiers:Object.fromEntries([...groups].map(([key,c])=>[key,c.result()]))}
}

// Compare with the renderer after the last frame, outside the timing window.
export function drawStats(renderer,workload,count){
  const {calls,triangles}=renderer.info.render
  const storage=visibleStorage(workload.scene,{camera:workload.camera})
  if(workload.submitted!==count)throw Error('Submitted '+workload.submitted+' of '+count+' characters')
  if(calls!==storage.draws||triangles!==storage.triangles)throw Error('Draw accounting mismatch for '+count+' characters')
  return {submitted:workload.submitted,calls,triangles,storage,resident:{...renderer.info.memory}}
}

export async function sampleWorkload(renderer,workload,count){
  const startHeap=heap()
  const meta=workload.setup(count)
  const {scene,camera}=workload
  const pose=[],submit=[],total=[],frames=[],submissions=[]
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
      const {calls,triangles}=renderer.info.render
      submissions.push({calls,triangles})
      pose.push(t1-t0);submit.push(t2-t1);total.push(t2-t0)
    }
    const endHeap=heap()
    const stats=drawStats(renderer,workload,count)
    const timings=await timer.results()
    return {...meta,...timings,...stats,submissions,startHeap,endHeap,poseMs:describe(pose),submitMs:describe(submit),
      cpuMs:describe(total),frameMs:describe(frames)}
  }finally{timer.release()}
}
