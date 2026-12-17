// Test bundle only. Reuse the real shader, streamed sector and scene
// state. Never run these extra draws or readbacks during normal play.
import {View,shadowTarget} from '../../src/renderer.js'
import {compareLight} from './light-compare.js'
import '../../src/main.js'

const query=new URLSearchParams(location.search)
const visit=query.get('interior')||'stair-timber'
if(query.get('benchmark')!=='interior'||!query.get('interior')||query.get('capture')!=='off'){
  location.replace('?benchmark=interior&capture=off&interior='+encodeURIComponent(visit))
}
const output=document.createElement('pre')
output.id='light-report'
output.style.cssText='position:fixed;top:0;left:0;z-index:999999;background:#14272e;color:#fff4de;padding:12px;'+
  'font:14px/1.4 monospace;white-space:pre-wrap;max-width:76ch;max-height:88vh;overflow:auto'
document.body.append(output)
const checks=[],count=10
let reference,camera,seconds,frames
function complete(reason){
  const rows=checks.filter(t=>!t.stable||!t.matched)
  const sampled=checks.length
  const ok=!reason&&!rows.length&&sampled===count
  output.dataset.result=ok?'pass':'fail'
  const saving=checks.reduce((n,t)=>n+t.full-t.cut,0)
  const total=checks.reduce((n,t)=>n+t.full,0)
  output.textContent=JSON.stringify({visit,ok,reason,sampled,
    reduction:total?+(saving/total).toFixed(4):null,checks},null,2)
  reference?.dispose()
  reference=null
  frames=null
  clearTimeout(timeout)
}
function status(){
  output.textContent=visit+' · '+checks.length+' / '+count+' lighting checks · timing disabled for this test'
}
status()
const timeout=setTimeout(()=>complete('Did not receive enough lit frames. Use High quality.'),120000)
const draw=View.prototype.draw
View.prototype.draw=function(g,dt){
  // Wait for the normal benchmark warmup to finish streaming. Each read
  // stalls the GPU, so compare only once per odd second of the sweep.
  if(output.dataset.result||!g.interiorTest||!g.benchSeconds||
     !(g.benchSeconds%2)||seconds===g.benchSeconds||g.benchSeconds>19)return draw.call(this,g,dt)
  const gl=this.gl,render=gl.render,view=this
  const {width,height}=view.frame
  let full=0
  function read(i){
    if(!frames||frames[0].length!==width*height*4)
      frames=Array.from({length:4},()=>new Uint8Array(width*height*4))
    gl.readRenderTargetPixels(view.frame,0,0,width,height,frames[i])
  }
  gl.render=function(scene,cam){
    render.call(this,scene,cam)
    if(scene!==view.scene)return
    if(cam===view.roomLight){
      // An identical camera has the same frustum but does not opt into
      // the local lamp's smaller caster bounds.
      camera??=cam.clone()
      camera.copy(cam,false)
      reference??=shadowTarget(view.roomDepth.width)
      const target=gl.getRenderTarget(),before=gl.info.render.triangles
      gl.setRenderTarget(reference)
      try{render.call(gl,scene,camera)}finally{gl.setRenderTarget(target)}
      full=gl.info.render.triangles-before
      return
    }
    if(!full||cam!==view.cam||gl.getRenderTarget()!==view.frame)return
    seconds=g.benchSeconds
    const depth=view.uniforms.roomDepth
    read(0)
    render.call(gl,scene,cam)
    read(1)
    depth.value=reference.depthTexture
    try{
      render.call(gl,scene,cam)
      read(2)
    }finally{depth.value=view.roomDepth.depthTexture}
    render.call(gl,scene,cam)
    read(3)
    const cut=view.roomTriangles-full
    const measurement=compareLight({seconds,width,height,full,cut},...frames)
    checks.push(measurement)
    full=0
    if(cut<=0||cut>measurement.full||!frames[0].some((v,i)=>i%4!==3&&v))complete('Missing shadow map or empty frame')
    else if(checks.length===count)complete()
    else status()
  }
  try{return draw.call(this,g,dt)}finally{gl.render=render}
}
