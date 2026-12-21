import * as T from 'three'
import {bindings} from './key-bindings.js'
import {Survivor} from './survivor.js'

// The inventory is paused. Reuse the body-only render layer, gear and GPU
// context, with a separate skeleton so a mid-action save or pose is untouched.
// Redraw only on an equipment change, resize or manual turn.
export class PackStage{
  constructor(){
    this.angle=-.46
    this.camera=new T.PerspectiveCamera(30,1,.1,15)
    this.center=new T.Vector3()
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
      p:[0,0],y:0,room:null,velocity:[0,0],yaw:Math.PI,camYaw:Math.PI,pitch:.147,speed:0,
      crouch:false,air:false,sprint:false,stagger:0,health:100,driving:null,seat:null,board:null,flight:null,
      gesture:null,interaction:null,melee:{active:null,readyUntil:0},swimming:false,immersion:0,attack:0,focus:false,dead:false,
      effects:null,reload:null,dryAt:-1,cooldown:0,shotFX:null,prompt:null,evading:null,vault:null,damage:0,torch:false,
      horde:{nearest:100},space:{get:()=>null,height:()=>0,stepAt:()=>null,ground:()=>0},footfall:()=>{}
    })
    Object.defineProperty(pose,'degrees',{value:18})
    actor.root.position.set(0,0,0)
    actor.reset()
    actor.pose(pose,0,.32)
    actor.pose(pose,.32,.1)
    actor.root.updateMatrixWorld()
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
    canvas.onkeydown=e=>{
      const key=bindings.resolve('model',e)?.code
      if(!['ArrowLeft','ArrowRight'].includes(key))return
      e.preventDefault();this.angle+=key==='ArrowLeft'?.32:-.32;update()
    }
  }
  frame(item){
    // Fit the full orbit, so a long item never clips or pumps the zoom as
    // the player turns. Leave the survivor centred whenever it already fits.
    const {camera,center,actor,angle}=this
    const near=actor.blade?4.34:4.1
    const scale=3.9/camera.aspect // 30° vertical field with a little margin
    let width=.55
    center.set(0,0,0)
    if(item){
      const bounds=item.geometry.boundingSphere
      center.copy(bounds.center).applyMatrix4(item.matrixWorld).setY(0)
      const end=center.length()+bounds.radius
      width=Math.max(width,(width+end)*.5)
      center.setLength(Math.max(0,end-Math.max(width,near/scale)))
    }
    const reach=Math.max(near,width*scale)
    const height=.94*reach/near // keep the boots on the shadow as the camera backs up
    camera.position.set(center.x+reach*Math.sin(angle),height+.24,center.z+reach*Math.cos(angle))
    camera.lookAt(center.setY(height))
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
    const visible=view.player.root.visible,alpha=gl.getClearAlpha(),previous=gl.getRenderTarget()
    try{
      const preview=Object.create(view)
      preview.player=actor
      view.player.root.visible=false
      scene.add(actor.root)
      view.gear.sync(preview,g);view.props.update(preview,g)
      // The world scene disables automatic matrix updates. Only refresh the
      // preview attachments to keep their transforms in step with this pose.
      if(view.gear.root.visible)view.gear.root.updateMatrixWorld()
      if(view.props.last)view.props.last.updateMatrixWorld()
      this.frame(view.props.last)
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
