import {Mesh,Scene,OrthographicCamera,WebGLRenderTarget,Vector3} from 'three'
import {clamp} from './geo.js'
import {looseGeometry,looseMaterial} from './drop-models.js'
import {fabricAt} from './stock/workwear.js'
import {guns} from './field-kit.js'
import {inventoryGear} from './wardrobe/ratings.js'
import {garmentFabric} from './wardrobe/wardrobe.js'
import {survivorIdentity} from './wardrobe/gameplay.js'

export function studyFabric(g,id,source){
  const cut=inventoryGear[id]
  if(!cut)return
  return (source?fabricAt(g,source,id):g.fabrics?.[id])??garmentFabric(g.wardrobe??survivorIdentity(g).state,cut)
}

export function startingAngle(bounds,id){
  if(guns[id])return {yaw:.08,pitch:-1.38,zoom:1}
  const v=bounds.getSize(new Vector3())
  const flat=v.y<.54*Math.max(v.x,v.z)
  return {yaw:flat?-.14:-.47,pitch:flat?1.07:.33,zoom:1}
}

export function orbit(pose,dx,dy,factor=1){
  pose.yaw=(pose.yaw+dx)%(Math.PI*2)
  pose.pitch=(pose.pitch+dy)%(Math.PI*2)
  pose.zoom=clamp(pose.zoom*factor,.6,4)
}

// Orthographic projection keeps the same scale while the object turns.
// At 1× even a corner of the box fits in either screen direction.
export function frameItem(camera,item,pose,aspect){
  const box=item.geometry.boundingBox,centre=box.getCenter(new Vector3())
  const radius=box.getSize(new Vector3()).length()*.5
  item.rotation.set(pose.pitch,pose.yaw,0,'XYZ')
  item.position.copy(centre).negate().applyQuaternion(item.quaternion)
  item.updateMatrixWorld()
  const half=radius*1.15/Math.min(1,aspect)/pose.zoom
  camera.left=-half*aspect;camera.right=half*aspect
  camera.bottom=-half;camera.top=half
  camera.position.z=radius*2+.1
  camera.far=radius*4+.2
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return 2*half*aspect
}

export function ruler(width,metres){
  const px=width/metres
  const cm=[100,50,20,10,5,2,1,.5,.2,.1].find(n=>n*px/100<=Math.min(132,width*.28))??.1
  return {length:cm*px/100,label:cm===100?'1 m':cm<1?cm*10+' mm':cm+' cm'}
}

// One temporary geometry. Inherit the world's materials and the same GL
// context as the backpack, with an isolated camera and render target.
// No animation loop, extra browser contexts or changes to a held item.
export class ItemPreview{
  constructor(){
    this.scene=new Scene()
    this.camera=new OrthographicCamera(-1,1,1,-1,.01,10)
    this.target=new WebGLRenderTarget(1,1,{samples:4})
  }
  load(view,g,id,source,chosen){
    const geometry=looseGeometry(id,view.player.mesh.skeleton,chosen??studyFabric(g,id,source))
    if(!geometry)throw Error('Missing inventory model '+id)
    this.release()
    this.id=id
    try{this.item=new Mesh(geometry,looseMaterial(id,view))}
    catch(error){geometry.dispose();throw error}
    this.scene.add(this.item)
    this.reset()
  }
  reset(){
    this.pose=startingAngle(this.item.geometry.boundingBox,this.id)
  }
  paint(view,canvas){
    const {gl,uniforms}=view,{camera,scene,item,target,pose}=this
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!canvas.isConnected||!item||!w||!h)return
    const scale=Math.min(1.6,1536/w,1160/h)
    const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
    if(canvas.width!==width||canvas.height!==height) {canvas.width=width;canvas.height=height}
    target.setSize(width,height)
    if(this.image?.width!==width||this.image?.height!==height){
      this.image=new ImageData(width,height)
      this.buffer=new Uint8Array(this.image.data.buffer)
    }
    const range=frameItem(camera,item,pose,w/h)
    const previous=gl.getRenderTarget(),alpha=gl.getClearAlpha(),light=uniforms.inPack.value
    try{
      uniforms.inPack.value=1
      gl.setClearAlpha(0);gl.setRenderTarget(target)
      gl.render(scene,camera)
      gl.readRenderTargetPixels(target,0,0,width,height,this.buffer)
      canvas.getContext('2d').putImageData(this.image,0,0)
    }finally{
      gl.setRenderTarget(previous);gl.setClearAlpha(alpha)
      uniforms.inPack.value=light
    }
    return ruler(w,range)
  }
  release(){
    if(!this.item)return
    this.item.removeFromParent()
    this.item.geometry.dispose()
    this.item=null
  }
  dispose(){
    this.release()
    this.target.dispose()
    this.image=this.buffer=null
  }
}
