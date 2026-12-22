import {Box3,PerspectiveCamera,Scene,Vector3,WebGLRenderTarget} from 'three'
import {bindings} from '../key-bindings.js'
import {boatPlan} from './plan.js'
import {buildBoat,disposeBoat} from './build.js'

// Include all eight corners, especially the near bow and the top of any
// mast. A fixed distance clips large boats when the sheet changes width.
export function framePreview(camera,bounds,angle,aspect){
  const centre=bounds.getCenter(new Vector3())
  const back=new Vector3(Math.sin(angle),.31,Math.cos(angle)).normalize()
  const side=new Vector3().crossVectors(camera.up,back).normalize()
  const top=new Vector3().crossVectors(back,side)
  const scale=Math.tan(camera.fov*Math.PI/360)*.9,p=new Vector3()
  const {min,max}=bounds
  let distance=1
  for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
    p.set(x,y,z).sub(centre)
    distance=Math.max(distance,p.dot(back)+Math.max(Math.abs(p.dot(side))/aspect,Math.abs(p.dot(top)))/scale)
  }
  camera.aspect=aspect;camera.far=distance+max.distanceTo(min)+2
  camera.updateProjectionMatrix()
  camera.position.copy(centre).addScaledVector(back,distance)
  camera.lookAt(centre);camera.updateMatrixWorld()
}

// Only scroll the catalogue, never the journal around it. Preserve the
// player's exact place when the selected row already fits in the list.
export function restoreBoatList(list,top=0){
  list.scrollTop=top
  const row=list.querySelector('[aria-pressed=true]')
  if(!row)return
  const y=row.offsetTop,h=row.offsetHeight
  if(y<list.scrollTop||y+h>list.scrollTop+list.clientHeight)
    list.scrollTop=Math.max(0,y-(list.clientHeight-h)/2)
}

export function hideBoatStage(app){
  app.yardPreview?.close()
  app.yardPreview=null
}

// Borrow the world renderer and materials. No parallel WebGL context,
// unbounded animation loop or changes to the boats out in the world.
export function showBoatStage(app){
  const canvas=document.getElementById('boatPreview'),view=app.view
  if(!canvas||!view?.gl)return
  const book=app.boatBook,sheet=canvas.closest('.boatBook'),saved=app.yardScroll
  const same=saved?.search===book.search&&saved.tier===book.tier
  restoreBoatList(sheet.querySelector('.boatModels'),same?saved.top:0)
  const {gl,uniforms}=view,scene=new Scene()
  const camera=new PerspectiveCamera(26,1,.04,160)
  const target=new WebGLRenderTarget(2,2)
  const root=buildBoat(boatPlan(book.order),0,view)
  const bounds=new Box3().setFromObject(root)
  scene.add(root)
  let frame,grab,pixels
  book.angle??=-2.13

  function draw(){
    frame=0
    if(!canvas.isConnected||app.boatBook!==book||app.group!=='Boats'||app.graphicsLost)return
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    const scale=Math.min(2,1280/w,680/h)
    const width=Math.round(w*scale),height=Math.round(h*scale)
    if(width!==canvas.width||height!==canvas.height){
      canvas.width=width;canvas.height=height
    }
    target.setSize(width,height)
    if(pixels?.length!==width*height*4)pixels=new Uint8Array(width*height*4)
    framePreview(camera,bounds,book.angle,width/height)
    const previous=gl.getRenderTarget(),alpha=gl.getClearAlpha(),light=uniforms.inPack.value
    try{
      uniforms.inPack.value=1
      gl.setClearAlpha(0);gl.setRenderTarget(target)
      gl.render(scene,camera)
      gl.readRenderTargetPixels(target,0,0,width,height,pixels)
      canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),width,height),0,0)
    }finally{
      gl.setRenderTarget(previous);gl.setClearAlpha(alpha)
      uniforms.inPack.value=light
    }
  }
  function schedule(){
    if(!frame)frame=requestAnimationFrame(draw)
  }
  const resize=new ResizeObserver(schedule)
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    grab=[e.clientX,book.angle]
  }
  canvas.onpointerup=canvas.onlostpointercapture=()=>{grab=null}
  canvas.onpointermove=e=>{
    if(grab){book.angle=grab[1]-(e.clientX-grab[0])*.014;schedule()}
  }
  canvas.onkeydown=e=>{
    const id=bindings.resolve('carModel',e)?.id
    if(id!=='modelLeft'&&id!=='modelRight')return
    e.preventDefault()
    book.angle+=id==='modelLeft'?.28:-.28
    schedule()
  }
  app.yardPreview={scene,target,close(){
    // Search replaces the list without replacing the preview.
    app.yardScroll={top:sheet.querySelector('.boatModels').scrollTop,
      search:sheet.querySelector('#boatSearch').value,tier:sheet.querySelector('#boatTier').value}
    resize.disconnect()
    cancelAnimationFrame(frame)
    disposeBoat(root)
    target.dispose()
    canvas.onpointerdown=canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointermove=canvas.onkeydown=null
  }}
  resize.observe(canvas)
  schedule()
}
