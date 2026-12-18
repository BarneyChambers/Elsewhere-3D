import {viewSeed} from '../Elsewhere/app/view-link.js'

// The menu must remain usable when a device cannot run the 3D world.
// Only check the resources the game uses. Missing shortcuts are warnings.
export function inspectRuntime(env,canvas){
  const blocks=[],warnings=[],limits={}
  try{
    // Reuse the actual game canvas. A disposable context can displace
    // an existing scene on devices with a low context count.
    const gl=canvas.getContext('webgl2',{powerPreference:'high-performance',antialias:false,
      alpha:false,depth:true,stencil:false})
    if(!gl||gl.isContextLost())throw Error()
    limits.texture=gl.getParameter(gl.MAX_TEXTURE_SIZE)
    limits.renderbuffer=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
    limits.array=gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)
    limits.vertex=gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)
    if(!(limits.texture>=2048&&limits.renderbuffer>=2048&&limits.array>=256&&limits.vertex>=16))
      blocks.push('The graphics device is below the WebGL 2 texture or render limits. Try another graphics device.')
  }catch{blocks.push('WebGL 2 is unavailable. Enable hardware acceleration or try another browser.')}
  try{
    if(env.structuredClone({a:1}).a!==1)throw Error()
  }catch{blocks.push('This browser cannot copy game state. Update it to use structured clone.')}
  try{new env.DecompressionStream('gzip')}
  catch{blocks.push('This browser cannot unpack the game. Use a browser with gzip decompression.')}
  if(typeof env.Worker!=='function')blocks.push('World workers are unavailable. Allow local workers or try another browser.')
  if(!env.crypto?.subtle?.digest)warnings.push('File verification is unavailable. Open the offline HTML or use HTTPS for imports and exports.')
  if(!env.CompressionStream)warnings.push('This browser can export only ordinary backups up to 8 MiB.')
  return {blocks,warnings,limits}
}

// Verify actual blob worker policy, transfer and canvas support without
// preparing the world or loading any external resource.
export function checkWorker(env,timeout=5000){
  return new Promise(resolve=>{
    let url,worker,timer,done=false
    const finish=value=>{
      if(done)return
      done=true
      clearTimeout(timer)
      worker?.terminate()
      if(url)env.URL.revokeObjectURL(url)
      resolve(value)
    }
    try{
      url=env.URL.createObjectURL(new Blob([
        'onmessage=({data})=>{let canvas=false;try{canvas=!!new OffscreenCanvas(1,1).getContext("2d")}catch{}',
        'postMessage({data,canvas},[data])}'
      ],{type:'application/javascript'}))
      worker=new env.Worker(url)
      worker.onmessage=({data})=>finish(data?.data?.byteLength===1?{canvas:!!data.canvas}:null)
      worker.onerror=e=>{e.preventDefault();finish(null)}
      worker.onmessageerror=()=>finish(null)
      timer=setTimeout(()=>finish(null),timeout)
      const probe=new ArrayBuffer(1)
      worker.postMessage(probe,[probe])
    }catch{finish(null)}
  })
}

export async function checkRuntime(env,canvas,records,result=inspectRuntime(env,canvas)){
  if(!result.blocks.length){
    const worker=await checkWorker(env)
    if(!worker)result.blocks.push('The world worker could not start. Reopen the downloaded game or allow local workers.')
    else if(!worker.canvas)result.warnings.push('Worker canvas is unavailable. Textures use the local decoder and distant terrain detail is reduced.')
  }
  let local=false,catalogue=false
  try{
    const key='elsewhere-3d.storage-check.'+Date.now()
    if(records.storage.getItem(key)==null){
      records.storage.setItem(key,'1')
      local=records.storage.getItem(key)==='1'
      records.storage.removeItem(key)
    }
  }catch{}
  try{catalogue=!!await records.store.db}catch{}
  if(!local||!catalogue)result.warnings.push(local||catalogue?
    'One save location is unavailable. Keep exported backups.':
    'Browser storage is unavailable. Export a backup before closing the game.')
  result.local=local
  result.catalogue=catalogue
  return result
}

// Support codes describe the stage and a broad class of failure. They are
// safe to copy without exposing exception text, links, paths or save data.
export function failureCode(app,error,manifest=globalThis.GAME_FILES?.release){
  const stage=app.loading?'LOAD':app.playing?'PLAY':app.panelId?'MENU':'START'
  const message=typeof error?.message==='string'?error.message:''
  let kind='OTHER',problem='The game stopped after an unexpected error.'
  if(/webgl|graphics|shader|drawing buffer|renderer/i.test(message)){
    kind='GFX';problem='The graphics system could not continue. Close other busy tabs and try a lower graphics setting.'
  }else if(/generator|worker|terrain|map sector/i.test(message)){
    kind='MAP';problem='The game could not load part of the map. Reopen the matching game file.'
  }else if(error?.name==='QuotaExceededError'||/storage|indexeddb/i.test(message)){
    kind='SAVE';problem='The browser could not access local storage. Check free space and browser permissions.'
  }else if(app.online){
    kind='ROOM';problem='The multiplayer session ended unexpectedly.'
  }
  const ref=manifest?.build
  const build=typeof ref==='string'&&/^[a-f0-9]{40,64}(?:-modified)?$/.test(ref)?ref.slice(0,12):'dev'
  return {code:'E3D-'+stage+'-'+kind+'-'+build,problem}
}

export const symptoms=['Startup','Graphics','Saved games','Controls','Audio','Performance','Travel','Other']
export function diagnosticReport({manifest={},agent='',quality,runtime,category,seed,timings}){
  // Explicit allowlist. No spread of settings, exceptions, URLs or saves.
  const id=value=>typeof value==='string'&&/^[0-9a-f]{40,64}(-modified)?$/.test(value)?value:'development'
  const browser=/Edg\//.test(agent)?'Edge':/Firefox\//.test(agent)?'Firefox':
    /Chrome\//.test(agent)?'Chromium':/Safari\//.test(agent)?'Safari':'Other'
  const data={format:'elsewhere.support/1',build:id(manifest.build),game:id(manifest.source),
    atlas:id(manifest.atlas),generator:id(manifest.generator),browser,
    preset:['Performance','Balanced','High'].at(Number.isInteger(quality)&&quality>=0?quality:2)||'Unknown',
    symptom:symptoms.includes(category)?category:'Other',
    runtime:{canStart:!runtime.blocks.length,notices:runtime.warnings.length,
      localStorage:!!runtime.local,catalogue:!!runtime.catalogue}}
  if(typeof seed==='string'&&seed.trim())data.seed=viewSeed(seed)
  if(timings){
    data.metrics={}
    for(const key of ['fps','ready','first']){
      const v=timings[key]
      if(Number.isFinite(v)&&v>=0&&v<3600000)data.metrics[key==='fps'?key:key+'Ms']=Math.round(v)
    }
  }
  return JSON.stringify(data,null,2)
}
