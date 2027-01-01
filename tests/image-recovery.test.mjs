import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import {TextureLoader} from 'three'
import {drawSheets,plainSheet,menuImages,optionalTexture} from '../src/image-recovery.js'
import {loadTextures} from '../src/textures.js'
import {View} from '../src/renderer.js'

function globals(t,items){
  for(const [key,value] of Object.entries(items)){
    const prev=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,writable:true,configurable:true})
    t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key]})
  }
}
const data=n=>'data:image/webp;base64,'+btoa(String(n))
function sheets(t,pool=false){
  t.mock.timers.enable({apis:['setTimeout']})
  const decoded=[],workers=[],closed=[],revoked=[],written=new Map(),images={brick:data(1),roof:data(2),metal:data(3)}
  const size=8
  const flags={}
  globals(t,{
    navigator:{hardwareConcurrency:pool?4:2},
    GAME_FILES:{images,raster:'test'},
    Image:class{
      decode(){
        decoded.push(this.src)
        if(this.src===flags.invalid)return Promise.reject(Error('bad WebP'))
        if(this.src===flags.stalled)return new Promise(()=>{})
        return Promise.resolve()
      }
    },
    document:{createElement:()=>({getContext:()=>flags.noCanvas?null:{
      setTransform(){},clearRect(){},drawImage(img){this.selected=img.src},
      getImageData:()=>({data:new Uint8ClampedArray(size*size*4).fill(29)})
    }})},
    createImageBitmap:async()=>({close:()=>closed.push('bitmap')}),
    OffscreenCanvas:class{},
    Worker:class{
      constructor(){workers.push(this)}
      postMessage({sheets}){this.names=sheets.map(([name])=>name)}
      terminate(){closed.push('worker')}
      send(data){this.onmessage({data})}
    }
  })
  const url=t.mock.method(URL,'createObjectURL',()=>('blob:raster'))
  t.mock.method(URL,'revokeObjectURL',id=>revoked.push(id))
  const draw=(names=Object.keys(images))=>drawSheets(names,size,(name,value)=>{
    if(written.has(name))throw Error('duplicate sheet')
    written.set(name,value)
  })
  return {draw,images,decoded,workers,closed,revoked,url,written,size,flags}
}

test('an undecodable or missing surface cannot turn valid textures into placeholders',async t=>{
  const {draw,images,written,flags,size}=sheets(t)
  flags.invalid=images.roof
  const missing=await draw(['brick','roof','metal','branch'])
  assert.deepEqual(missing,['roof','branch'])
  assert.equal(written.size,4)
  for(const key of ['brick','metal'])assert(written.get(key).every(v=>v===29))
  assert.deepEqual(written.get('roof'),plainSheet('roof',size))
  const alpha=written.get('branch').filter((v,i)=>i%4===3)
  assert(alpha.includes(255)&&alpha.includes(0))
})

test('fallback layers retain the shared window sheet and transparent foliage masks when all canvas reads fail',async t=>{
  const {flags,size}=sheets(t)
  flags.noCanvas=true
  const texture=await loadTextures(size)
  const {data,depth,width,height}=texture.image
  assert.deepEqual([width,height,depth],[size,size,32])
  const bytes=size*size*4
  const layer=i=>data.subarray(i*bytes,(i+1)*bytes)
  assert(texture.userData.missing.includes(23))
  assert(layer(15).some(Boolean))
  for(const i of [16,17,18,23,24])assert(layer(i).every(v=>v===0))
  assert(texture.userData.missing.includes('windows'))
  assert(texture.userData.missing.includes(16))
  texture.dispose()
})

test('a hung HTML image is bounded independently of other sheets',async t=>{
  const {draw,flags,images,written}=sheets(t)
  flags.stalled=images.metal
  const pending=draw()
  await flush()
  assert.equal(written.size,2)
  t.mock.timers.tick(12000)
  assert.deepEqual(await pending,['metal'])
  assert.equal(written.size,3)
})

test('worker failure preserves successful sheets, retries only unfinished images, and ignores late packets',async t=>{
  const {draw,decoded,images,closed,workers,revoked,written,size}=sheets(t,true)
  const pending=draw()
  await flush()
  assert.equal(workers.length,2)
  const bytes=new Uint8ClampedArray(size*size*4).fill(73)
  workers[0].send({name:'brick',data:bytes})
  workers[0].send({name:'extra',data:bytes})
  workers[0].send({name:'roof',data:new Uint8Array(1)})
  workers[0].send({name:'metal',data:new Float32Array(size*size*4)})
  workers[1].onmessageerror({})
  assert.deepEqual(await pending,[])
  assert.deepEqual(closed,['bitmap','worker','worker'])
  assert.deepEqual(revoked,['blob:raster'])
  assert.deepEqual(decoded,[images.brick,images.roof,images.metal])
  assert.equal(written.get('brick'),bytes)
  workers[0].send({name:'roof',data:bytes})
  assert.equal(written.get('roof')[0],29)
  assert.equal(written.size,3)
})

test('a worker pool with no reply releases all leases and falls back to the local decoder',async t=>{
  const {draw,workers,closed,revoked,written}=sheets(t,true)
  const pending=draw()
  await flush()
  assert.equal(workers.length,2)
  t.mock.timers.tick(12000)
  assert.deepEqual(await pending,[])
  assert.equal(written.size,3)
  assert.deepEqual(closed,['bitmap','worker','worker'])
  assert.deepEqual(revoked,['blob:raster'])
})

test('an offscreen drawing failure closes its bitmap before reporting the error',async t=>{
  const posts=[]
  let closed=false
  globals(t,{
    self:{postMessage:value=>posts.push([value,closed])},
    OffscreenCanvas:class{
      getContext(){return {setTransform(){},clearRect(){},drawImage(){throw Error('draw rejected')}}}
    },
    createImageBitmap:async()=>({close(){closed=true}})
  })
  await import('../src/textures-worker.js')
  await self.onmessage({data:{size:8,sheets:[['brick',new Blob(['image'])]],filter:'medium'}})
  assert.deepEqual(posts,[[{error:'draw rejected'},true]])
})

test('the healthy worker route closes its calibration bitmap without decoding every layer twice',async t=>{
  const {draw,workers,size,closed,decoded,written}=sheets(t,true)
  const pending=draw()
  await flush()
  for(const worker of workers){
    for(const name of worker.names)worker.send({name,data:new Uint8ClampedArray(size*size*4).fill(82)})
    worker.send({done:true})
  }
  assert.deepEqual(await pending,[])
  assert.equal(decoded.length,1)
  assert.equal(written.size,3)
  assert.equal(written.get('metal')[0],82)
  assert.deepEqual(closed,['bitmap','worker','worker'])
})

test('disabled blob URLs never block reaching the menu or rendering locally',async t=>{
  const {draw,url,written}=sheets(t,true)
  url.mock.mockImplementation(()=>{throw Error('unsupported')})
  const files={art:{dusk:btoa('x')},images:{murals:data(5)}}
  const installed=[]
  menuImages(files,{setProperty:k=>installed.push(k)})
  assert.deepEqual(installed,['--murals'])
  assert.equal(files.art,undefined)
  assert.deepEqual(await draw(),[])
  assert.equal(written.size,3)
  const coat=await optionalTexture(new Blob(['jpeg']),[12,34,56])
  assert.deepEqual([...coat.image.data],[12,34,56,255])
  coat.dispose()
})

test('a rejected face or stalled wildlife image uses one texel and disposes any late texture',async t=>{
  const {revoked}=sheets(t)
  let resolve,disposed=0
  const loader=t.mock.method(TextureLoader.prototype,'loadAsync',()=>Promise.reject(Error('bad')))
  const face=await optionalTexture(data(7),[154,126,108])
  assert.equal(face.image.width,1)
  assert.equal(face.userData.simplified,true)
  loader.mock.mockImplementation(()=>new Promise(r=>{resolve=r}))
  const pending=optionalTexture(new Blob(['jpeg']),[135,107,89])
  t.mock.timers.tick(12000)
  const coat=await pending
  assert.equal(coat.image.height,1)
  assert.deepEqual(revoked,['blob:raster'])
  resolve({dispose(){disposed++}})
  await flush()
  assert.equal(disposed,1)
  face.dispose()
  coat.dispose()
})

test('a required model failure is observed immediately but cannot race the next view installation',async()=>{
  const done={init:()=>{}}
  let finish,ended=false
  const view=Object.assign(Object.create(View.prototype),{
    uniforms:{book:{value:{userData:{missing:['wood']}}}},
    gear:done,scenery:done,fleet:done,crowd:{init(){throw Error('required rig failed')}},
    initActors:()=>new Promise(resolve=>{finish=resolve})
  })
  const loading=view.init('hiker',null,false).finally(()=>{ended=true})
  const check=assert.rejects(loading,/required rig failed/)
  await flush()
  assert.equal(ended,false)
  finish()
  await check
  assert.equal(view.simplifiedImages,true)
  view.uniforms.book.value.userData.missing=[]
  view.crowd=done
  view.initActors=()=>{}
  await view.init('hiker',null,false)
  assert.equal(view.simplifiedImages,false)
})

test('recovery sheets preserve the detail normal centre of gravel and tarmac',()=>{
  for(const [name,r,b] of [['gravel',.396,.2],['tarmac',.274,.182]]){
    const pixels=plainSheet(name,128)
    let x=0,z=0
    for(let i=0;i<pixels.length;i+=4){x+=pixels[i];z+=pixels[i+2]}
    const scale=4/(255*pixels.length)
    assert.ok(Math.hypot(x*scale-r,z*scale-b)<.005,name)
  }
})

test('asphalt has repeatable hairlines and intact aggregate even without downloaded colour sheets',async t=>{
  const {flags}=sheets(t)
  flags.noCanvas=true
  const n=256,bytes=4*n*n
  const take=async()=>{
    const tex=await loadTextures(n)
    const surface=tex.image.data.slice(11*bytes,12*bytes)
    tex.dispose()
    return surface
  }
  const a=await take()
  assert.deepEqual(a,await take())
  const alpha=a.filter((_,i)=>i%4===3)
  const broken=alpha.filter(x=>x>48).length/alpha.length
  assert.ok(broken>.008&&broken<.24,'fracture coverage '+broken)
  assert.ok(new Set(alpha).size>35,'graded fissure widths')
  assert.deepEqual(a.filter((_,i)=>i%4!==3),plainSheet('road',n).filter((_,i)=>i%4!==3))
})

test('gravel retains its colour while relief packs both the raised stones and their contact shadows',async t=>{
  const {flags}=sheets(t)
  flags.noCanvas=true
  const n=256,bytes=4*n*n,tex=await loadTextures(n)
  const a=tex.image.data.slice(4*bytes,5*bytes)
  tex.dispose()
  assert.deepEqual(a.filter((_,i)=>i%4!==3),plainSheet('gravel',n).filter((_,i)=>i%4!==3))
  const relief=a.filter((_,i)=>i%4===3)
  const exposed=relief.filter(x=>x>116).length/relief.length
  assert.ok(exposed>.07&&exposed<.41,'proportion of pebble faces: '+exposed)
  assert.ok(relief.some(x=>x<42)&&relief.some(x=>x>203))
  assert.ok(new Set(relief).size>116)
})
