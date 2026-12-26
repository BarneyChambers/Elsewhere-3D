import {Matrix4,OrthographicCamera,Scene,WebGLRenderTarget} from 'three'
import {carRotation} from '../driver.js'
import {MotorBand} from '../coach/pool.js'
import {coachSheet} from '../coach/finish.js'
import {CarrierMounts} from '../mount-view.js'
import {coats,depotCoats} from '../garage.js'
import {frameCamera} from './camera.js'
import {ground} from './floor.js'
import {lineCamera,lineGround} from './lineup.js'
import {pathCamera,pathGround} from './paths.js'

// Three queues the copy and binds the same buffer again after its fence.
// The motor book can open its ordinary, synchronous preview in between.
// WebGL rejects a typed-array readPixels while the pack buffer is bound.
export function readReplay(gl,target,w,h,pixels){
  const context=gl.getContext()
  try{
    return gl.readRenderTargetPixelsAsync(target,0,0,w,h,pixels)
  }finally{
    context.bindBuffer(context.PIXEL_PACK_BUFFER,null)
  }
}

// Up to three pairs or a single pile-up. Share the game's GL context,
// shader and trim textures. Leave the live fleet, LOD slots and cameras
// alone, even if the driver scrolls through every sample of a collision.
export class CrashStage{
  camera=new OrthographicCamera(-1,1,1,-1,.1,1280)
  scene=new Scene()
  matrix=new Matrix4()
  mounts=new CarrierMounts()
  target=new WebGLRenderTarget(2,2)
  constructor(view,slots=2){
    const {coachPatina,coachTransfers}=view.fleet.bands[0].solid.mesh.material.uniforms
    this.view=view
    this.band=new MotorBand({scene:this.scene,material:view.material.bind(view)},{coachPatina,coachTransfers},slots,0)
  }
  dispose(){
    this.target.dispose()
    for(const bin of [this.band.solid,this.band.glass]){
      bin.mesh.dispose()
      bin.mesh.material.dispose()
      bin.states.dispose()
    }
    this.scene.clear()
  }
  vehicle(cut,v,car,origin,slot=0){
    const {matrix,band,view}=this
    matrix.makeRotationFromEuler(carRotation(v))
    if(origin)matrix.setPosition(origin.x,origin.y+v.ride,origin.z)
    else matrix.setPosition(v.x-cut.point[0]-v.u[1]*v.offset,v.y-cut.contact.bike.y+v.ride,v.z-cut.point[1]+v.u[0]*v.offset)
    const finish=coats[v.finish]?v.finish:depotCoats[v.operator]
    // Repeated runs of the same design must occupy different slots.
    const key=band.key(v,false)+(slot?'|run'+slot:'')
    band.add(key,v,false,matrix,{coat:coats[finish]?.[1],sheet:coachSheet(cut.language),
      running:car,still:true,steady:true,time:v.t,loaded:v.loaded})
    if(v.military==='carrier')this.mounts.add({scene:this.scene,mat:view.mat,settings:view.settings},v,matrix,true)
  }
  async render(canvas,cut,pose,opts,rows){
    const {gl,uniforms}=this.view
    const {camera,target,band}=this
    const ratio=Math.min(1.65,1050/canvas.clientWidth,530/canvas.clientHeight)
    const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
    if(!w||!h||gl.getContext().isContextLost())return
    if(canvas.width!==w||canvas.height!==h){
      canvas.width=w;canvas.height=h
    }
    if(this.pixels?.length!==w*h*4)this.pixels=new Uint8Array(w*h*4)
    target.setSize(w,h)
    const {mode}=opts
    const lanes=rows&&mode==='Paths'
    const projection=lanes?pathCamera(camera,rows,w,h,ratio,opts.follow):
      rows?lineCamera(camera,rows,w,h,opts.angle-rows[opts.index].heading,opts.pitch,opts.stacked):
      frameCamera(camera,cut,pose,w,h,opts)
    band.begin()
    if(lanes){
      for(const [i,{row,bike,car}] of projection.lanes.entries()){
        this.vehicle(row.cut,bike.body,false,bike.origin,i+1)
        this.vehicle(row.cut,car.body,true,car.origin,i+1+rows.length)
      }
    }else if(rows){
      for(const [i,row] of rows.entries())this.vehicle(row.cut,row.bike,false,row.origin,i+1)
    }else{
      if(mode!=='Bike')this.vehicle(cut,pose.car,true)
      if(pose.chain){
        for(const [i,row] of pose.chain.entries())this.vehicle(cut,row.pose.bike,false,null,i+1)
      }else if(mode!=='Car')this.vehicle(cut,pose.bike,false)
    }
    band.flush();this.mounts.finish()
    const previous=gl.getRenderTarget(),alpha=gl.getClearAlpha(),pack=uniforms.inPack.value
    const fade=uniforms.detailFade.value
    let read
    try{
      uniforms.inPack.value=1
      // The orthographic distance has no relation to street streaming.
      // World-sector coverage would otherwise discard the whole model.
      uniforms.detailFade.value=0
      gl.setClearAlpha(0)
      gl.setRenderTarget(target)
      gl.render(this.scene,camera)
      read=readReplay(gl,target,w,h,this.pixels)
    }finally{
      uniforms.inPack.value=pack
      uniforms.detailFade.value=fade
      gl.setRenderTarget(previous);gl.setClearAlpha(alpha)
    }
    await read
    if(!canvas.isConnected)return
    const ctx=canvas.getContext('2d')
    ctx.putImageData(new ImageData(new Uint8ClampedArray(this.pixels.buffer),w,h),0,0)
    if(lanes)return pathGround(ctx,projection)
    if(rows){
      lineGround(ctx,rows,projection)
      return {group:true}
    }
    return ground(ctx,cut,pose,projection,mode)
  }
}
