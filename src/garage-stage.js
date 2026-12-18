import {bindings} from './key-bindings.js'
import {coachPlan} from './coach/plan.js'
import {PerspectiveCamera,WebGLRenderTarget,Vector3} from 'three'
import {garageVisit} from './garage.js'

import {camper,linked,makeCaravan,hitchLength} from './caravan.js'

const initialAngle=.503
function groundShadow(ctx,camera,fit,xCar,xTrailer){
  // The readback is upside down until CSS flips the whole canvas. Project
  // tangents along the chassis to keep the shadow attached as it rotates.
  const {width:w,height:h}=ctx.canvas
  const project=(x,z)=>{
    const p=new Vector3(x,.019,z).project(camera)
    return [w*(1+p.x)*.5,h*(1+p.y)*.5]
  }
  ctx.save()
  ctx.globalCompositeOperation='destination-over'
  function stamp(x,z,r,s,a){
    const [px,py]=project(x,z),u=project(x+r,z),v=project(x,z+s)
    ctx.setTransform(u[0]-px,u[1]-py,v[0]-px,v[1]-py,px,py)
    const brush=ctx.createRadialGradient(0,0,0,0,0,1)
    brush.addColorStop(0,'#21171a');brush.addColorStop(.48,'#281718b2');brush.addColorStop(1,'#40221300')
    ctx.globalAlpha=a;ctx.fillStyle=brush;ctx.fillRect(-1,-1,2,2)
  }
  if(fit.cycle){
    stamp(xCar,0,fit.L*.687,.572,.45)
    if(fit.sidecar)stamp(xCar-.19,1.014,1.1,.597,.62)
    for(const x of fit.axle)stamp(x+xCar,0,.338,.147,.847)
    return
  }
  for(const x of [-1,0,1])stamp(x*fit.L*.25+xCar,0,fit.L*.417,fit.z*1.53,.51)
  for(const x of fit.axle)for(const s of fit.centreWheel&&x>0?[0]:[-1,1])stamp(x+xCar,s*(fit.z-.08),.505,.34,.91)
  if(xTrailer!==undefined){
    for(const x of [-.89,0,.89])stamp(xTrailer+x,0,1.86,1.43,.51)
    for(const s of [-1,1])stamp(xTrailer,s*camper.track,.511,.348,.9)
  }
  ctx.restore()
}

// The garage is paused. Draw a copy of the selected car under inventory
// lighting on a vehicle-only layer, using its real body, damage and trim.
// No new WebGL context, second asset load or continuous background draw.
class GarageStage{
  constructor(){
    this.camera=new PerspectiveCamera(28,1,.1,46)
    this.camera.layers.set(5)
    this.target=new WebGLRenderTarget(2,2)
  }
  paint(app,canvas,v){
    const {view,game:g}=app,{camera,target}=this
    const data=app.panelId==='journal'?app.motors:app.data
    const {uniforms,gl,scene,fleet}=view
    const h=Math.min(544,Math.round(canvas.clientHeight*1.65))
    const w=Math.round(canvas.clientWidth*h/canvas.clientHeight)
    if(!w||!h)return
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    target.setSize(w,h)
    if(this.pixels?.length!==w*h*4)this.pixels=new Uint8Array(w*h*4)
    camera.aspect=w/h;camera.updateProjectionMatrix()
    const tow=linked(g,v)
    const rig=tow&&data.rig!==false
    const plan=coachPlan(v)
    const xCar=rig?(hitchLength(v)+camper.arm+camper.x-plan.F)*.5:0
    const roof=plan.payload.top
    const aim=Math.max(rig?1.049:0,roof*.495)+(v.rack?.174:0)
    const angle=data.angle??(rig?.311:initialAngle)
    const depth=plan.L*.5*Math.abs(Math.sin(angle))+plan.w*Math.abs(Math.cos(angle))
    const vertical=Math.max(aim,roof-aim+.137)+.169*depth
    const radius=rig?Math.max(11.78,21.82/camera.aspect)*(plan.L+5.59)/10.05:
      Math.max(vertical*4.67+depth,plan.L*1.286,plan.L*2.46/camera.aspect)*(plan.cycle?.844:1)
    camera.position.set(radius*Math.sin(angle),aim+radius*.169,radius*Math.cos(angle)+(plan.offset||0))
    camera.lookAt(0,aim,plan.offset||0);camera.updateMatrixWorld()
    const sample={...v,p:[xCar,0],y:0,ride:0,pitch:0,bank:0,u:[1,0],yaw:Math.PI/2}
    if(v.tumble){sample.bank=v.tumble.angle;sample.ride=v.tumble.rise}
    else if(v.flats)delete sample.ride
    if(data.finish!=null){
      if(v.finish!==data.finish||v.livery!==data.livery)delete sample.dirt
      sample.finish=data.finish;sample.livery=data.livery
    }
    const coach=rig?{...makeCaravan(sample,tow.id),paint:tow.paint}:null
    const previous=gl.getRenderTarget(),alpha=gl.getClearAlpha()
    try{
      fleet.sync({origin:[0,0],quality:2,uniforms},{
        space:{sectors:new Map(),get:()=>undefined},p:sample.p,vehicles:{[v.id]:sample},caravans:coach?{[coach.id]:coach}:{},cache:g.cache,driving:null,weather:g.weather,
        time:g.time,wreckage:{}
      })
      uniforms.inPack.value=1
      gl.setClearAlpha(0)
      gl.setRenderTarget(target);gl.render(scene,camera)
      gl.readRenderTargetPixels(target,0,0,w,h,this.pixels)
      const image=new ImageData(new Uint8ClampedArray(this.pixels.buffer),w,h)
      const ctx=canvas.getContext('2d')
      ctx.putImageData(image,0,0)
      groundShadow(ctx,camera,{cycle:plan.cycle,sidecar:plan.sidecar,axle:plan.axles,z:plan.cycle?.203:plan.track+.08,L:plan.L,centreWheel:plan.key==='trike'},xCar,coach?.p[0])
    }finally{
      uniforms.inPack.value=0
      gl.setRenderTarget(previous);gl.setClearAlpha(alpha)
      fleet.sync(view,g)
    }
  }
}
export function showGarageStage(app){
  const canvas=document.getElementById('bayCar')
  if(!canvas||!app.view?.fleet?.bands)return
  const {game:g,panelId}=app
  const journal=panelId==='journal'
  const data=journal?app.motors:app.data
  const v=journal?data.preview:garageVisit(g,data.pump)?.v
  if(!v)return
  const stage=app.garageStage??=new GarageStage()
  const draw=()=>{
    if(stage.frame)return
    stage.frame=requestAnimationFrame(()=>{
      stage.frame=0
      if(canvas.isConnected&&app.panelId===panelId)stage.paint(app,canvas,v)
    })
  }
  if(stage.frame){cancelAnimationFrame(stage.frame);stage.frame=0}
  draw()
  const start=linked(g,v)&&data.rig!==false?.311:initialAngle
  let from
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);from=[e.clientX,data.angle??start]}
  canvas.onpointerup=canvas.onlostpointercapture=()=>{from=null}
  canvas.onpointermove=e=>{if(from){data.angle=from[1]-(e.clientX-from[0])*.018;draw()}}
  canvas.onkeydown=e=>{
    const key=bindings.resolve('garageModel',e)?.code
    if(!['ArrowLeft','ArrowRight'].includes(key))return
    e.preventDefault()
    data.angle=(data.angle??start)+(key==='ArrowLeft'?.36:-.36)
    draw()
  }
}
