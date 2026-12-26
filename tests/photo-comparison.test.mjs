import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {Photo} from '../src/photo.js'
import {comparisonGate} from '../src/photo-split.js'
import {validPhotoFrame} from '../src/photo-stamp.js'

const thumbnail='data:image/jpeg;base64,/9j/'+'XYZ0'.repeat(64)
function desk(t,{camera=true,online=false,flight=false,mode='survival'}={}){
  t.mock.timers.enable({apis:['setTimeout']})
  const nodes={},callbacks=[],revoked=[],issued=[]
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document={
    createElement:()=>({getContext:()=>({drawImage(){}}),toDataURL:()=>thumbnail}),
    getElementById(id){
      if(!camera&&(id==='print'||id==='photoName'))return null
      return nodes[id]??={
        value:'',label:{},hidden:true,parentElement:{parentElement:{}},querySelector(){return this.label},querySelectorAll:()=>[],
        style:{setProperty(k,v){this[k]=v}},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},
        removeAttribute(k){delete this[k]},hasAttribute(k){return Object.hasOwn(this,k)},focus(){document.activeElement=this},
        getBoundingClientRect(){return {left:50,width:800}},setPointerCapture(i){this.pointer=i},hasPointerCapture(i){return this.pointer===i}
      }
    }
  }
  t.mock.method(URL,'createObjectURL',()=>{const url='blob:view-'+issued.length;issued.push(url);return url})
  t.mock.method(URL,'revokeObjectURL',url=>revoked.push(url))
  const game=world({mode})
  if(flight)game.flight={y:72}
  game.bag=camera?{camera:1,lens:1}:{}
  game.onSave=()=>true
  const view={draws:0,draw(){this.draws++},camDistance:4,lastHeight:1.3,origin:[0,0],screen:{focus:{value:2}},
    cam:{fov:40,aspect:16/9,position:{x:0,y:1,z:0},matrixWorld:{elements:[0,0,0,0,0,0,0,0,0,0,1]}},
    canvas:{width:1920,height:1080,toBlob:cb=>callbacks.push(cb)}}
  const open=reference=>new Photo(game,view,false,0,online,reference)
  const photo=open()
  function ready(q=photo){
    t.mock.timers.tick(130);q.render()
    const finish=callbacks.at(-1)
    finish({type:'image/jpeg',size:32509})
    return q.url
  }
  const pose=()=>[photo.scene.camYaw,photo.scene.pitch,photo.fov,photo.scene.clock,photo.scene.weather,nodes.photoName?.value]
  const clean=()=>{
    assert.equal(revoked.length,issued.length)
    assert.deepEqual(new Set(revoked),new Set(issued))
  }
  return {nodes,game,photo,view,ready,open,pose,revoked,callbacks,issued,clean}
}

test('the two temporary angles retain their own light, lens and title without editing the survivor',t=>{
  const {nodes:n,game:g,photo:q,ready,pose,view,clean}=desk(t)
  const live=()=>[g.p.slice(),g.camYaw,g.pitch,g.clock,g.weather,g.weatherFlow.slice(),g.prints.length]
  const start=live()
  n.photoName.value='Dawn'
  q.sky.change({minute:407,sky:'Rain'})
  const a=pose(),url=ready()
  n.photoHold.onclick();assert(!n.photoPeek.disabled)
  n.photoName.value='Ice'
  q.sky.change({minute:720,sky:'Snow'});q.key('ArrowRight');q.key('Equal')
  const b=pose()
  assert.notDeepEqual(a,b)
  ready()
  n.photoPeek.onclick()
  assert.equal(n.photoReference.src,url)
  assert.equal(n.photoLeft.textContent,'A')
  assert.equal(n.photoRight.textContent,'B')
  n.photoSwap.onclick();assert.deepEqual(pose(),a)
  assert.equal(n.photoLeft.textContent,'B')
  assert.equal(n.photoRight.textContent,'A')
  ready()
  n.photoSwap.onclick();assert.deepEqual(pose(),b)
  assert.deepEqual(live(),start)
  assert.equal(q.sky.apply(),false)
  n.photoHold.onclick();assert(n.photoWipe.hidden)
  q.dispose();clean()
  assert.equal(view.cam.fov,40);assert.equal(view.screen.focus.value,2)
})

test('split previews reuse a prepared file without camera gear, drawing, recording a print or orbiting on drag',t=>{
  const {nodes:n,game:g,photo:q,view,ready,pose,clean}=desk(t,{camera:false,online:true})
  ready()
  n.photoHold.onclick()
  q.key('Minus');ready()
  const before=pose(),draws=view.draws,ticket=q.ticket,href=n.photoDownload.href
  n.photoPeek.onclick()
  n.guideType.onchange({target:{value:'scope'}})
  assert(!n.photoWipe.hidden&&!n.photoGuide.hidden)
  n.photoCut.onpointerdown({button:0,pointerId:17})
  n.photoCut.onpointermove({pointerId:17,clientX:650})
  assert.equal(n.photoDivider.value,'75')
  assert.equal(n.photoWipe.style['--split'],'75%')
  n.photoCut.onpointermove({pointerId:21,clientX:0})
  assert.equal(n.photoDivider.value,'75')
  n.photoDivider.value='12';n.photoDivider.oninput()
  assert.equal(n.photoWipe.style['--split'],'12%')
  assert.deepEqual(pose(),before);assert.equal(view.draws,draws)
  assert.equal(q.ticket,ticket);assert.equal(n.photoDownload.href,href)
  assert.deepEqual(g.prints,[]);assert.deepEqual(g.bag,{})
  q.dispose();clean()
})

test('late blobs cannot replace a held angle. At most three prepared files remain reachable, all released on exit',t=>{
  const {nodes:n,photo:q,ready,revoked,callbacks,issued,clean}=desk(t)
  q.print()
  assert.equal(q.game.prints[0].jpeg,thumbnail)
  const print=ready()
  n.photoCompare.onclick();assert.equal(n.photoReference.src,print)
  q.key('ArrowLeft')
  t.mock.timers.tick(130);q.render()
  const late=callbacks.at(-1)
  q.key('ArrowRight');late({type:'image/jpeg',size:1000})
  assert.equal(issued.length,1)
  const angle=ready()
  n.photoHold.onclick();n.photoPeek.onclick()
  assert.equal(n.photoReference.src,angle)
  for(let i=0;i<9;i++){
    q.key('Minus');ready()
    assert(issued.length-revoked.length<=3)
    n.photoSwap.onclick();ready()
    assert(issued.length-revoked.length<=3)
    assert(!revoked.includes(print))
  }
  n.photoCompare.onclick();assert.equal(n.photoReference.src,print)
  q.dispose();clean()
})

test('flight angles work from Compose at the original height and do not move the takeoff point',t=>{
  const {game:g,nodes:n,photo:q,ready,open,clean}=desk(t,{flight:true,mode:'explore'})
  n.photoName.value='Water tower'
  q.key('ArrowRight');q.key('ArrowUp')
  q.sky.change({minute:413,sky:'Rain'})
  ready();q.print()
  const print=g.prints[0],p=print.p.slice(),angle=print.frame
  assert(validPhotoFrame(angle)&&angle.rig==='flight')
  assert.equal(print.time,'06:53')
  q.dispose()
  g.p=[p[0]+7,p[1]]
  let other=open()
  assert(n.photoSaved.hidden);other.desk.load(print)
  assert.equal(other.scene.camYaw,g.camYaw)
  other.dispose()
  g.p=p.slice();g.flight.y+=4
  other=open()
  assert(n.photoSaved.hidden)
  other.dispose()
  g.flight.y=angle.y
  other=open()
  assert(!n.photoSaved.hidden)
  n.photoRecall.value='0';n.photoLoad.onclick()
  assert.equal(other.scene.camYaw,angle.yaw)
  assert.equal(other.scene.pitch,angle.pitch)
  assert.equal(other.scene.clock,g.clock)
  n.photoLight.onclick()
  assert.equal(other.scene.clock%1440,413)
  assert.notEqual(other.scene.clock,g.clock)
  assert.deepEqual(g.p,p);assert.equal(g.flight.y,72)
  assert.equal(g.prints.length,1)
  other.dispose();clean()
})

test('a print stays registered across a narrow or wide current screen including the 89 degree lens stop',t=>{
  const {nodes:n,photo:q,game:g,ready,open,view,clean}=desk(t)
  ready();q.print();q.dispose()
  const print=g.prints[0],restored=open(print)
  n.photoCompare.onclick()
  assert.equal(n.photoReference.src,thumbnail)
  const tangent=f=>Math.tan(f*Math.PI/360)
  for(const aspect of [320/664,1,21/9,16/9]){
    view.cam.aspect=aspect
    restored.change()
    const gate=comparisonGate(print.frame,aspect,12)
    assert(Math.abs(gate.height*tangent(restored.fov)-tangent(print.frame.fov))<1e-8)
    assert(Math.abs(gate.width*aspect/gate.height-print.frame.aspect)<1e-8)
    assert.equal(parseFloat(n.photoWipe.style['--picture-h']),gate.height*100)
    if(aspect<.5)assert(gate.width>1&&restored.fov===89&&restored.cropped)
  }
  assert.equal(restored.fov,40)
  restored.dispose();clean()
})

test('if a co-op subject leaves during the preview, printing safely returns to the local camera',t=>{
  const {nodes:n,photo:q,game:g,ready,clean}=desk(t,{online:true})
  g.partner={name:'Koa',p:[1.4,0],y:g.y,yaw:0}
  q.frame('pair');ready()
  g.partner=null
  q.print()
  assert.equal(q.subject,'free')
  assert.equal(g.prints.length,0)
  assert.match(n.albumStatus.textContent,/Subject moved/)
  ready();q.dispose();clean()
})

test('local print selection changes only the reference until the camera or sky is explicitly loaded',t=>{
  const {nodes:n,photo:q,game:g,ready,open,clean}=desk(t)
  n.photoName.value='First';q.key('ArrowRight');q.sky.change({minute:510,sky:'Rain'})
  ready();q.print()
  n.photoName.value='Second';q.key('ArrowLeft');q.sky.change({minute:720,sky:'Clear'})
  ready();q.print();q.dispose()
  const r=open(),{camYaw,clock}=r.scene
  assert.equal(n.photoToolsChoice.hidden,false)
  n.photoChooseFrame.onclick();assert(n.photoPrints.hidden&&!n.photoComposition.hidden)
  n.photoChoosePrint.onclick();assert(!n.photoPrints.hidden&&n.photoComposition.hidden)
  n.photoRecall.value='0';n.photoRecall.onchange()
  assert.match(n.photoCaption.textContent,/First/)
  n.photoCompare.onclick()
  assert.equal(r.scene.camYaw,camYaw);assert.equal(r.scene.clock,clock)
  n.photoLoad.onclick()
  assert.equal(r.scene.camYaw,g.prints[0].frame.yaw)
  assert.equal(r.scene.clock,clock)
  n.photoLight.onclick()
  assert.equal(r.scene.clock%1440,510)
  assert.equal(g.clock,clock)
  r.dispose();clean()
})
