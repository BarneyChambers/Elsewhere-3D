import {test} from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {Photo} from '../src/photo.js'
import {album} from '../src/journal-panel.js'

const jpeg='data:image/jpeg;base64,/9j/'+('ABCD'.repeat(45))
const image={type:'image/jpeg',size:31848}
function camera(t,online=false,mode){
  t.mock.timers.enable({apis:['setTimeout']})
  const nodes={},callbacks=[],revoked=[]
  let serial=0
  const read={getContext:()=>({drawImage(){}}),toDataURL:()=>jpeg}
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document={
    createElement:()=>read,
    getElementById(id){
      return nodes[id]??={
        label:{},querySelector(){return this.label},querySelectorAll:()=>[],
        setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},
        hasAttribute(k){return Object.hasOwn(this,k)},focus(){document.activeElement=this}
      }
    }
  }
  const create=t.mock.method(URL,'createObjectURL',()=>('blob:test-'+(++serial)))
  t.mock.method(URL,'revokeObjectURL',url=>revoked.push(url))
  const g=world({mode})
  g.bag={camera:1}
  g.onSave=()=>true
  const view={draw(){},camDistance:4,lastHeight:1.3,origin:[0,0],screen:{focus:{value:2}},
    cam:{fov:51,position:{x:0,y:1,z:0},matrixWorld:{elements:[0,0,0,0,0,0,0,0,0,0,1]}},
    canvas:{width:1920,height:1080,toBlob:cb=>callbacks.push(cb)}}
  const photo=new Photo(g,view,false,0,online)
  const frame=()=>{t.mock.timers.tick(130);photo.render();return callbacks.at(-1)}
  const retry=()=>{nodes.retryPhoto.onclick();photo.render();return callbacks.at(-1)}
  return {g,view,photo,nodes,frame,retry,callbacks,revoked,read,create}
}

test('failed downloads preserve the prior URL, framing and keyboard focus through retry',t=>{
  const {photo,nodes,frame,retry,g,revoked}=camera(t)
  const link=nodes.photoDownload,previous=nodes.photoPrevious
  assert.match(photo.el.innerHTML,/id="photoStatus" role="status"/)
  frame()(image)
  assert.equal(link.href,'blob:test-1')
  const original=g.camYaw
  photo.key('ArrowRight')
  const yaw=photo.scene.camYaw
  frame()(null)
  assert.match(nodes.photoStatus.textContent,/JPEG.*Retry.*leave/)
  assert.equal(link.href,undefined)
  assert.equal(previous.href,'blob:test-1')
  assert.equal(previous.hidden,false)
  assert.deepEqual(revoked,[])
  nodes.retryPhoto.focus()
  retry()(image)
  assert.equal(document.activeElement,link)
  assert.equal(link.href,'blob:test-2')
  assert.equal(previous.href,undefined)
  assert.equal(nodes.photoStatus.textContent,'')
  assert.deepEqual(revoked,['blob:test-1'])
  assert.equal(photo.scene.camYaw,yaw)
  assert.equal(g.camYaw,original)
  photo.dispose()
  assert.deepEqual(revoked,['blob:test-1','blob:test-2'])
})

test('a stalled encoder times out once, ignores duplicate retries, stale callbacks and late completion after exit',t=>{
  const {nodes,frame,retry,callbacks,photo,view,create}=camera(t)
  const first=frame()
  t.mock.timers.tick(12000)
  assert.match(nodes.photoStatus.textContent,/too long/)
  const second=retry()
  retry()
  assert.equal(callbacks.length,2)
  first(image)
  photo.key('Minus')
  const last=frame()
  second(image)
  assert.equal(create.mock.callCount(),0)
  view.camDistance=20;view.lastHeight=3;view.cam.fov=80;view.screen.focus.value=3
  photo.dispose()
  last(image)
  t.mock.timers.tick(30000)
  assert.equal(create.mock.callCount(),0)
  assert.equal(photo.el.hidden,true)
  assert.deepEqual([view.camDistance,view.lastHeight,view.cam.fov,view.screen.focus.value],[4,1.3,51,2])
})

test('draw, readback, malformed JPEG and download failures stay local to the camera',t=>{
  const {nodes,frame,retry,photo,view,create}=camera(t)
  const denied=()=>{throw Error('disabled')}
  t.mock.method(view,'draw',denied,{times:1})
  frame()
  assert.match(nodes.photoStatus.textContent,/draw/)
  t.mock.method(view.canvas,'toBlob',denied,{times:1})
  retry()
  assert.match(nodes.photoStatus.textContent,/read/)
  retry()({size:0,type:'image/jpeg'})
  assert.match(nodes.photoStatus.textContent,/JPEG/)
  retry()({size:20,type:'image/png'})
  assert.match(nodes.photoStatus.textContent,/JPEG/)
  create.mock.mockImplementationOnce(denied)
  retry()(image)
  assert.match(nodes.photoStatus.textContent,/downloads unavailable/)
  const ok=retry()
  ok(image)
  ok(null)
  assert.equal(nodes.photoDownload.href,'blob:test-1')
  assert.equal(nodes.retryPhoto.hidden,true)
  assert.equal(photo.el.hidden,false)
})

test('print errors preserve every earlier print, followed by a successful retry of the same frame',async t=>{
  const {nodes,photo,g,read}=camera(t)
  const original={jpeg,p:[10,20]}
  g.prints.push(original)
  t.mock.method(read,'getContext',()=>null,{times:1})
  nodes.print.onclick()
  assert.match(nodes.albumStatus.textContent,/read.*Keep print/)
  t.mock.method(read,'toDataURL',()=>jpeg.repeat(160),{times:2})
  photo.print()
  assert.match(nodes.albumStatus.textContent,/too large/)
  t.mock.method(read,'toDataURL',()=>('data:,'),{times:1})
  photo.print()
  assert.match(nodes.albumStatus.textContent,/No print added/)
  assert.deepEqual(g.prints,[original])
  photo.print()
  await Promise.resolve()
  assert.equal(nodes.albumStatus.textContent,'')
  assert.equal(g.prints[1].jpeg,jpeg)
  assert.deepEqual([read.width,read.height],[360,203])
  assert.equal(nodes.print.label.textContent,'In album')
})

test('a rejected checkpoint preserves the in-memory print and retrying JPEG does not create another',async t=>{
  const {g,nodes,photo,frame,retry}=camera(t)
  g.onSave=()=>Promise.reject(Error('quota'))
  photo.print()
  await Promise.resolve()
  assert.equal(g.prints.length,1)
  assert.match(nodes.albumStatus.textContent,/in memory.*export a backup/)
  frame()(null)
  retry()(image)
  photo.print()
  assert.equal(g.prints.length,1)
  assert.equal(nodes.print.disabled,true)
  g.onSave=()=>{throw Error('unavailable')}
  photo.change()
  photo.print()
  await Promise.resolve()
  assert.equal(g.prints.length,2)
  assert.match(nodes.albumStatus.textContent,/in memory/)
})

test('older print receipts, including late failures after exit, cannot overwrite current feedback',async t=>{
  const {g,photo,nodes}=camera(t)
  const wait=[]
  g.onSave=()=>new Promise(resolve=>wait.push(resolve))
  photo.print()
  photo.change()
  photo.print()
  wait[0](false)
  await Promise.resolve()
  assert.match(nodes.albumStatus.textContent,/Saving/)
  photo.dispose()
  nodes.albumStatus.textContent='Other panel'
  wait[1](false)
  await Promise.resolve()
  assert.equal(nodes.albumStatus.textContent,'Other panel')
})

test('temporary multiplayer prints never claim a host save and point to a lasting download',async t=>{
  const {g,photo,nodes}=camera(t,true)
  photo.print()
  await Promise.resolve()
  assert.match(nodes.albumStatus.textContent,/this visit only.*Save photo/)
  assert.match(album(g,null,true),/this visit only.*Save photo/)
  assert.doesNotMatch(album(g,null),/this visit only/)
})

test('the weather list keeps reset and Apply outside its scroll area and previews until applied',t=>{
  const {photo,nodes,g}=camera(t,false,'explore')
  const html=photo.el.innerHTML
  assert.match(html,/id="skyReset"[\s\S]+class="skyOptions"[\s\S]+id="skyRate"[\s\S]+<\/label>\s*<\/div>\s*<button[^>]+data-do="use-sky"/)
  const now=g.clock,tide=g.space.waterClock
  photo.sky.show(true)
  photo.sky.change({minute:720,sky:'Snow'})
  assert.equal(g.clock,now)
  assert.equal(g.space.waterClock,tide)
  assert(photo.sky.dismiss())
  assert.equal(document.activeElement,nodes.skyToggle)
  assert.equal(nodes.skyToggle['aria-expanded'],'false')
  assert(nodes.skyForm.hidden)
  assert(!photo.sky.dismiss())
  photo.sky.show(true)
  assert.equal(photo.scene.clock%1440,720)
  assert.equal(photo.scene.climateControl.sky,'Snow')
  nodes.skyReset.onclick()
  assert.equal(photo.scene.clock,now)
  photo.sky.change({minute:720,sky:'Rain'})
  nodes.skyRate.value='0'
  assert(photo.sky.apply())
  assert.equal(g.clock%1440,720)
  assert.equal(g.space.waterClock,g.clock)
  assert.deepEqual(g.climateControl,{sky:'Rain',rate:0})
  photo.dispose()
})

test('Survival keeps its live clock and cannot apply photo weather',t=>{
  const {photo,g}=camera(t,false,'survival')
  assert.doesNotMatch(photo.el.innerHTML,/id="skyRate"|data-do="use-sky"/)
  assert.match(photo.el.innerHTML,/only affect your photo/)
  const now=g.clock
  photo.sky.change({minute:0,sky:'Snow'})
  assert.equal(photo.sky.apply(),false)
  assert.equal(g.clock,now)
  photo.dispose()
})
