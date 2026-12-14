import * as T from 'three'
import {Survivor} from './survivor.js'

// The inventory is paused. Reuse the body-only render layer, gear and GPU
// context, with a separate skeleton so a mid-action save or pose is untouched.
// Redraw only on an equipment change, resize or manual turn.
class PackStage{
  constructor(){
    this.angle=-.46
    this.camera=new T.PerspectiveCamera(30,1,.1,10)
    this.camera.layers.set(3)
    this.target=new T.WebGLRenderTarget(2,2)
  }
  async draw(app,canvas){
    const view=app.view,g=app.game,name=view.player.name
    if(!canvas.isConnected||!canvas.clientWidth)return
    if(this.name!==name){
      this.name=name
      this.actor?.dispose()
      this.actor=null
      this.pending=Survivor.create(view,name)
    }
    const pending=this.pending
    const actor=await pending
    if(pending!==this.pending){actor.dispose();return}
    this.actor=actor
    if(!canvas.isConnected||g!==app.game||!canvas.clientWidth)return
    const pose=Object.assign(Object.create(g),{
      p:[0,0],y:0,room:null,velocity:[0,0],yaw:Math.PI,camYaw:Math.PI,pitch:0,speed:0,
      crouch:false,air:false,sprint:false,stagger:0,health:100,driving:null,seat:null,board:null,flight:null,
      gesture:null,interaction:null,melee:null,swimming:false,immersion:0,attack:0,focus:false,dead:false,
      cooldown:0,shotFX:null,prompt:null,evading:null,vault:null,climbing:null,damage:0,torch:false,
      horde:{nearest:100},space:{height:()=>0,stepAt:()=>null,ground:()=>0},footfall:()=>{}
    })
    Object.defineProperty(pose,'degrees',{value:18})
    actor.root.position.set(0,0,0)
    actor.reset()
    actor.pose(pose,0,.32)
    actor.pose(pose,.32,.1)
    this.paint(view,pose,canvas)
    let from
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);from=[e.clientX,this.angle]}
    canvas.onlostpointercapture=canvas.onpointerup=()=>{from=null}
    const update=()=>{
      if(this.task)return
      this.task=requestAnimationFrame(()=>{
        this.task=0
        if(canvas.isConnected&&app.panelId==='pack')this.paint(view,pose,canvas)
      })
    }
    canvas.onpointermove=e=>{if(from){this.angle=from[1]-(e.clientX-from[0])*.018;update()}}
    canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();this.angle+=e.key==='ArrowLeft'?.32:-.32;update()}}
  }
  paint(view,g,canvas){
    const {gl,scene,uniforms}=view,{target,camera,actor}=this
    const h=Math.min(896,Math.round(canvas.clientHeight*1.6)),w=Math.round(canvas.clientWidth*h/canvas.clientHeight)
    if(!w||!h)return
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    target.setSize(w,h)
    this.data??=new Uint8Array()
    if(this.data.length!==w*h*4)this.data=new Uint8Array(w*h*4)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    const reach=Math.max(3.88,1.95/camera.aspect)
    camera.position.set(reach*Math.sin(this.angle),1.18,reach*Math.cos(this.angle))
    camera.lookAt(0,.94,0)
    const visible=view.player.root.visible,alpha=gl.getClearAlpha(),previous=gl.getRenderTarget()
    try{
      const preview=Object.create(view)
      preview.player=actor
      view.player.root.visible=false
      scene.add(actor.root)
      view.gear.sync(preview,g);view.props.update(preview,g)
      uniforms.inPack.value=1
      gl.setClearAlpha(0)
      gl.setRenderTarget(target)
      gl.render(scene,camera)
      gl.readRenderTargetPixels(target,0,0,w,h,this.data)
      const image=new ImageData(new Uint8ClampedArray(this.data.buffer),w,h)
      canvas.getContext('2d').putImageData(image,0,0)
    }finally{
      uniforms.inPack.value=0
      gl.setRenderTarget(previous);gl.setClearAlpha(alpha)
      scene.remove(actor.root)
      view.player.root.visible=visible
    }
  }
}
export function showPackStage(app){
  const canvas=document.getElementById('packActor')
  if(!canvas||!app.view?.player)return
  const stage=app.packStage??=new PackStage()
  stage.draw(app,canvas).catch(e=>{
    console.error('Inventory preview',e)
    canvas.hidden=true
  })
}
