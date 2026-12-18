import {
  CanvasTexture,DirectionalLight,DoubleSide,HemisphereLight,Mesh,MeshBasicMaterial,PCFSoftShadowMap,PerspectiveCamera,
  PlaneGeometry,Scene,ShadowMaterial,SRGBColorSpace,WebGLRenderer,WebGLRenderTarget
} from 'three'
import {buildBoat,disposeBoat,poseBoat} from '../../src/boats/build.js'
import {boatPlan} from '../../src/boats/plan.js'
import {envelope,orbit,positionCamera,preset,zoom} from './camera.js'

function lights(){
  const scene=new Scene()
  const sky=new HemisphereLight(0xf5fbff,0xa69988,1.92)
  const key=new DirectionalLight(0xffead8,2.32)
  const rim=new DirectionalLight(0xd0e6ff,1.73)
  const fill=new DirectionalLight(0xf3f6ff,.55)
  key.position.set(4,7,-4)
  rim.position.set(-3,2,3)
  fill.position.set(-1,2,-4)
  scene.add(sky,key,rim,fill)
  return {scene,sky,key,rim,fill}
}

function plane(kind){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.translate(256,256)
  const gradient=ctx.createRadialGradient(0,0,0,0,0,249)
  if(kind==='line'){
    gradient.addColorStop(0,'#287289cc')
    gradient.addColorStop(.71,'#2b8da0a9')
    gradient.addColorStop(1,'#76d7dc3d')
    ctx.fillStyle=gradient
    ctx.beginPath();ctx.arc(0,0,249,0,2*Math.PI);ctx.fill()
    ctx.strokeStyle='#377980aa'
    ctx.lineWidth=1.4
    ctx.stroke()
    for(let i=0;i<72;i++){
      ctx.rotate(Math.PI/36)
      ctx.beginPath();ctx.moveTo(0,i%3?239:231);ctx.lineTo(0,248);ctx.stroke()
    }
  }else{
    gradient.addColorStop(0,'#112329aa')
    gradient.addColorStop(.48,'#132b354d')
    gradient.addColorStop(1,'#162e3800')
    ctx.fillStyle=gradient
    ctx.fillRect(-256,-256,512,512)
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  const mesh=new Mesh(new PlaneGeometry(),new MeshBasicMaterial({map,transparent:true,depthWrite:false,side:DoubleSide}))
  mesh.rotation.x=-Math.PI/2
  mesh.material.forceSinglePass=true
  return mesh
}

// One WebGL context serves the viewer, gallery and exports. A target is
// reusable across all cards, including after a full-resolution PNG export.
function pixels(renderer,scene,camera,target){
  const {width,height}=target
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(width,height)
  const data=new Uint8Array(image.data.length),row=width*4
  const previous=renderer.getRenderTarget()
  try{
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.readRenderTargetPixels(target,0,0,width,height,data)
    for(let y=0;y<height;y++)image.data.set(data.subarray(y*row,(y+1)*row),(height-1-y)*row)
    ctx.putImageData(image,0,0)
    return canvas
  }finally{renderer.setRenderTarget(previous)}
}
function target(width,height){
  const texture=new WebGLRenderTarget(width,height,{samples:4})
  texture.texture.colorSpace=SRGBColorSpace
  return texture
}

export class BoatStudio{
  camera=new PerspectiveCamera()
  view=preset()
  options={turn:false,lights:false,steer:false,run:false,water:false,night:false}
  frame=0
  last=0
  phase=0
  visible=true
  cardLight=lights()
  cardCamera=new PerspectiveCamera()
  cardTarget=target(416,226)
  light=lights()
  line=plane('line')
  contact=plane('shadow')
  floor=new Mesh(new PlaneGeometry(),new ShadowMaterial({opacity:.145,depthWrite:false}))

  constructor(canvas,change){
    this.canvas=canvas
    this.change=change
    this.renderer=new WebGLRenderer({canvas,alpha:true,antialias:true})
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=PCFSoftShadowMap
    const {scene,key}=this.light
    key.castShadow=true
    key.shadow.mapSize.set(1024,1024)
    key.shadow.bias=-.00029
    key.shadow.autoUpdate=false
    this.floor.rotation.x=-Math.PI/2
    this.floor.receiveShadow=true
    this.contact.renderOrder=-1
    this.line.renderOrder=2
    scene.add(this.floor,this.contact,this.line)
    this.input()
    new ResizeObserver(()=>this.redraw()).observe(canvas)
    new IntersectionObserver(entries=>{
      this.onscreen=entries.at(-1).isIntersecting
      this.redraw()
    }).observe(canvas)
    document.addEventListener('visibilitychange',()=>this.redraw())
    canvas.addEventListener('webglcontextrestored',()=>this.update())
  }
  set(order){
    if(this.root)disposeBoat(this.root)
    const p=this.plan=boatPlan(order),root=this.root=buildBoat(p)
    const {length,beam}=p
    this.bounds=envelope(root,p)
    this.light.scene.add(root)
    const {key}=this.light
    key.position.set(4,7,-4).normalize().multiplyScalar(length*1.6)
    const d=length*.91
    Object.assign(key.shadow.camera,{left:-d,right:d,top:d,bottom:-d,near:.01,far:length*4})
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias=length*.0014
    this.floor.scale.setScalar(length*4)
    this.contact.scale.set(beam*1.33,length*1.16,1)
    this.floor.position.y=this.bounds.box.min.y-.015
    this.contact.position.y=this.floor.position.y+.002
    this.line.scale.set(beam*1.758,length*1.18,1)
    this.update()
  }
  update(){
    const {sky,key,rim,fill}=this.light,{night}=this.options
    sky.intensity=night?.37:1.92
    key.intensity=night?.46:2.32
    key.color.setHex(night?0x9dc6ef:0xffead8)
    rim.intensity=night?1.64:1.73
    rim.color.setHex(night?0xffbd83:0xd0e6ff)
    fill.intensity=night?.23:.55
    key.shadow.needsUpdate=true
    this.redraw()
  }
  toggle(key,value=!this.options[key]){
    this.options[key]=value
    if(key==='night')this.options.lights=value
    if(key==='turn'&&value&&this.view.angle==='helm')this.view=preset()
    this.update()
    this.change()
  }
  look(angle){
    this.view=preset(angle)
    this.options.turn=false
    this.redraw();this.change()
  }
  move(x,y){
    orbit(this.view,x,y)
    const refresh=this.options.turn
    this.options.turn=false
    this.redraw()
    if(refresh||!this.manual)this.change()
    this.manual=true
  }
  magnify(k){
    zoom(this.view,k)
    this.redraw()
  }
  input(){
    const {canvas}=this
    let grab
    canvas.addEventListener('pointerdown',e=>{
      if(e.button===0&&e.isPrimary){
        canvas.focus({preventScroll:true})
        grab={id:e.pointerId,x:e.clientX,y:e.clientY}
        this.manual=false
      }
    })
    const up=()=>{grab=null}
    for(const name of ['pointerup','pointercancel','blur'])window.addEventListener(name,up)
    window.addEventListener('pointermove',e=>{
      if(!grab||grab.id!==e.pointerId)return
      if(!(e.buttons&1))return up()
      const k=3.8/Math.max(canvas.clientWidth,375)
      this.move((grab.x-e.clientX)*k,(e.clientY-grab.y)*k)
      grab.x=e.clientX;grab.y=e.clientY
    })
    canvas.addEventListener('wheel',e=>{
      if(e.ctrlKey||e.metaKey)return
      e.preventDefault()
      this.magnify(Math.exp(-Math.sign(e.deltaY)*.106))
    },{passive:false})
    canvas.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.metaKey||e.altKey)return
      const delta={ArrowUp:[0,.09],ArrowDown:[0,-.09],ArrowRight:[-.13,0],ArrowLeft:[.13,0]}
      if(Object.hasOwn(delta,e.key)){
        this.manual=false
        this.move(...delta[e.key])
      }else if(['+','=','-'].includes(e.key))this.magnify(e.key==='-'?1/1.15:1.15)
      else return
      e.preventDefault()
    })
  }
  redraw(){
    if(this.frame||!this.root||!this.visible||this.onscreen===false||document.hidden)return
    this.frame=requestAnimationFrame(t=>this.draw(t))
  }
  draw(time){
    this.frame=0
    const {canvas,renderer,options,light,view,plan}=this
    const ratio=Math.min(2,Math.max(1.5,window.devicePixelRatio),Math.sqrt(4600000/(canvas.clientWidth*canvas.clientHeight)))
    const width=Math.round(canvas.clientWidth*ratio),height=Math.round(canvas.clientHeight*ratio)
    if(!width||!height||!this.visible||this.onscreen===false||document.hidden)return
    if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false)
    const dt=Math.min(.065,(time-this.last)/1000)
    this.last=time
    if(options.turn)view.yaw+=dt*.337
    if(options.run)this.phase+=dt*10
    poseBoat(this.root,{steer:options.steer?.97:0,lights:options.lights,phase:this.phase,
      throttle:options.run?plan.drive==='jet'?-.89:.83:0,trim:options.steer?.78:0})
    const bench=view.pitch>.013&&view.angle!=='helm'&&view.angle!=='drive'
    this.floor.visible=this.contact.visible=bench&&!options.water
    this.line.visible=options.water
    const full=view.angle==='helm'||view.angle==='drive'||view.zoom>1.08
    canvas.parentElement.classList.toggle('full',full)
    positionCamera(this.camera,width/height,options.water?this.bounds.wet:this.bounds,plan,view)
    renderer.render(light.scene,this.camera)
    if(options.turn||options.run)this.redraw()
  }
  portrait(order){
    const plan=boatPlan(order),root=buildBoat(plan)
    const {scene}=this.cardLight
    scene.add(root)
    try{
      const {width,height}=this.cardTarget
      const view={...preset(),yaw:2.093,pitch:.355}
      positionCamera(this.cardCamera,width/height,envelope(root,plan),plan,view)
      return pixels(this.renderer,scene,this.cardCamera,this.cardTarget)
    }finally{disposeBoat(root)}
  }
  snapshot(){
    const {line,contact,floor}=this,items=[line,contact,floor],states=items.map(o=>o.visible)
    for(const mesh of items)mesh.visible=false
    const width=1920,height=Math.min(2304,Math.round(width/this.camera.aspect))
    const page=target(width,height)
    try{
      positionCamera(this.camera,width/height,this.bounds,this.plan,this.view)
      return pixels(this.renderer,this.light.scene,this.camera,page)
    }finally{
      items.forEach((o,i)=>o.visible=states[i])
      page.dispose()
      this.redraw()
    }
  }
}
