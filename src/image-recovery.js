import {DataTexture,TextureLoader} from 'three'
import {decodeBytes} from './files.js'

// The page owns these short URLs. A bad decorative image must not prevent
// opening the menu or reaching the storage and diagnostic tools.
export function menuImages(files,style){
  for(const [key,body] of Object.entries(files.art||{})){
    let url
    try{
      url=URL.createObjectURL(new Blob([decodeBytes(body)],{type:'image/webp'}))
      style.setProperty('--'+key,'url("'+url+'")')
    }catch{if(url)URL.revokeObjectURL(url)}
  }
  delete files.art
  if(files.images?.murals)style.setProperty('--murals','url("'+files.images.murals+'")')
}

// A stalled optional decode cannot keep an arrival or its retry waiting
// indefinitely. Dispose resources that finish after a fallback has won.
export function decodeWithin(task,release){
  let expired=false,timer
  const limit=new Promise((_,reject)=>{
    timer=setTimeout(()=>{expired=true;reject(Error('Image timed out'))},12000)
  })
  const value=Promise.resolve(task).then(result=>{
    if(expired)release?.(result)
    return result
  })
  return Promise.race([value,limit]).finally(()=>clearTimeout(timer))
}

export function plainTexture(rgb){
  const texture=new DataTexture(Uint8Array.of(...rgb,255),1,1)
  texture.needsUpdate=true
  texture.userData.simplified=true
  return texture
}

export async function optionalTexture(source,rgb){
  let url
  try{
    if(source instanceof Blob)source=url=URL.createObjectURL(source)
    if(!source)throw Error('Missing image')
    return await decodeWithin(new TextureLoader().loadAsync(source),texture=>texture.dispose())
  }catch{return plainTexture(rgb)}
  finally{if(url)URL.revokeObjectURL(url)}
}

export function sheetCanvas(size){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d',{willReadFrequently:true})
  c.setTransform(1,0,0,-1,0,size)
  c.imageSmoothingQuality='high'
  return c
}

async function sheetImage(source){
  if(!source)throw Error('Missing sheet')
  const img=new Image()
  img.src=source
  await img.decode()
  return img
}
// Browsers can apply different filters to an HTMLImageElement and an
// ImageBitmap even on the same canvas. Match the original sampler using a
// small patch of an actual surface at its real scale.
async function bitmapFilter(size){
  const img=await sheetImage(GAME_FILES.images?.brick)
  const c=sheetCanvas(24)
  function sample(image){
    c.clearRect(0,0,24,24)
    c.drawImage(image,-143,-365,size,size)
    return c.getImageData(0,0,24,24).data
  }
  const expected=sample(img)
  const map=await createImageBitmap(img)
  try{
    for(const quality of ['high','medium','low']){
      c.imageSmoothingQuality=quality
      if(sample(map).every((v,i)=>v===expected[i]))return quality
    }
    return 'high'
  }finally{map.close()}
}

async function drawPool(names,count,size,write){
  const pool=[]
  let url,live=true
  try{
    url=URL.createObjectURL(new Blob([GAME_FILES.raster],{type:'application/javascript'}))
    const filter=await decodeWithin(bitmapFilter(size))
    const chunks=Array.from({length:count},()=>[])
    for(const [i,name] of names.entries()){
      const source=GAME_FILES.images?.[name]
      if(!source)continue
      const bytes=decodeBytes(source.slice(source.indexOf(',')+1))
      chunks[i%count].push([name,new Blob([bytes],{type:'image/webp'})])
    }
    await decodeWithin(Promise.all(chunks.filter(a=>a.length).map(sheets=>new Promise((resolve,reject)=>{
      const worker=new Worker(url)
      pool.push(worker)
      worker.onmessage=({data:m})=>{
        if(!live)return
        try{
          if(m.error)reject(Error('Sheet failed'))
          else if(m.done)resolve()
          else write(m.name,m.data)
        }catch(e){reject(e)}
      }
      worker.onerror=worker.onmessageerror=event=>{event.preventDefault?.();reject(Error('Raster worker failed'))}
      worker.postMessage({size,sheets,filter})
    }))))
  }finally{
    live=false
    for(const w of pool)w.terminate()
    if(url)URL.revokeObjectURL(url)
  }
}

// Keep stable albedo even if WebP support or a canvas readback is missing.
// Foliage needs cut-outs for both its colour and its shadow. Other optional
// masks can be transparent, otherwise they would cover whole streets.
const albedo={brick:0xb9907e,wood:0xb19979,roof:0x8f7870,bark:0x77604f,
  grass:0x8e9f6b,tarmac:0x46392f,gravel:0x655534,clay:0xbd826b,windows:0x688396,tar:0x656565}
export function plainSheet(name,size,transparent=false){
  const data=new Uint8Array(size*size*4)
  if(transparent)return data
  const rgb=albedo[name]||0xa5a29a,r=rgb>>16,g=rgb>>8&255,b=rgb&255
  const twig=name==='branch',brick=name==='brick'
  let seed=27
  for(let y=0,i=0;y<size;y++){
    const v=y*16/size
    for(let x=0;x<size;x++,i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      let shade=(seed>>>28)-8
      if(brick&&(v%1<.08||(x*6/size+(Math.floor(v)%2)*.5)%1<.04))shade+=38
      data[i]=r+shade;data[i+1]=g+shade;data[i+2]=b+shade;data[i+3]=255
      if(twig){
        const u=Math.abs(x*2/size-1),frond=v-u*4
        if(u>.018&&(frond<0||u>.82-frond*.04||frond%2>1.2))data[i+3]=0
      }
    }
  }
  return data
}

export async function drawSheets(names,size,write){
  const remaining=new Set(names)
  const accept=(name,bytes)=>{
    if(!remaining.has(name)||!ArrayBuffer.isView(bytes)||bytes.BYTES_PER_ELEMENT!==1||bytes.length!==size*size*4)return
    write(name,bytes)
    remaining.delete(name)
  }
  const count=Math.min(4,Math.floor((navigator.hardwareConcurrency||2)/2))
  if(count>1&&typeof OffscreenCanvas!=='undefined'&&typeof createImageBitmap==='function'){
    try{await drawPool(names,count,size,accept)}catch{/* Retry only unfinished sheets below. */}
  }
  if(remaining.size){
    let c
    try{c=sheetCanvas(size)}catch{}
    if(c)await Promise.allSettled([...remaining].map(async name=>{
      const img=await decodeWithin(sheetImage(GAME_FILES.images?.[name]))
      c.clearRect(0,0,size,size)
      c.drawImage(img,0,0,size,size)
      accept(name,c.getImageData(0,0,size,size).data)
    }))
  }
  for(const name of remaining)write(name,plainSheet(name,size))
  return [...remaining]
}
