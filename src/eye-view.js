import * as T from 'three'
import {add,clamp,decay,turn} from './geo.js'
import {dryResponse,recoil} from './field-motion.js'
import {visibleProp} from './field-pose.js'

// Share the survivor's posed skeleton, skin, clothing and gloves. Only a
// different triangle list is uploaded. Exclude shoulders, head and torso so
// no part of a face or hood ever crosses the eye, even at extreme pitches.
export function sleeveGeometry(mesh){
  const src=mesh.geometry,geo=new T.BufferGeometry()
  for(const [k,attr] of Object.entries(src.attributes))geo.setAttribute(k,attr)
  const bones=mesh.skeleton.bones.map(b=>/Arm|Hand|Finger|Thumb|Index|Pinky/.test(b.name))
  const {skinIndex,skinWeight}=src.attributes
  const mask=new Uint8Array(skinIndex.count)
  for(let i=0;i<mask.length;i++){
    let w=0
    for(let k=0;k<4;k++)if(bones[skinIndex.getComponent(i,k)])w+=skinWeight.getComponent(i,k)
    mask[i]=Number(w>.58)
  }
  const rows=src.index.array,indices=[]
  for(let i=0;i<rows.length;i+=3){
    const a=rows[i],b=rows[i+1],c=rows[i+2]
    if(mask[a]&&mask[b]&&mask[c])indices.push(a,b,c)
  }
  geo.setIndex(indices)
  return geo
}

export class EyeView {
  constructor(){
    this.scene=new T.Scene()
    this.cam=new T.PerspectiveCamera(49,1,.045,3)
    this.matrix=new T.Matrix4()
    this.sway=this.dip=this.obstructed=0
    this.active=false
  }
  attach(actor,source){
    if(this.actor===actor)return
    this.arms?.geometry.dispose()
    this.scene.clear()
    this.actor=actor
    const {mesh}=actor
    const arms=this.arms=new T.SkinnedMesh(sleeveGeometry(mesh),mesh.material)
    arms.bindMode=T.DetachedBindMode
    arms.bind(mesh.skeleton,mesh.bindMatrix)
    arms.frustumCulled=false;arms.matrixAutoUpdate=false
    const prop=this.prop=new T.Mesh(source.geometry,source.material)
    prop.frustumCulled=false
    this.scene.add(arms,prop)
  }
  sync(view,g,dt){
    const {player,cam:eye,settings}=view
    const pose=player.fieldPose,id=g.equip.gun
    this.active=!!(!g.photo&&!g.talking&&visibleProp(g)&&pose.show&&!player.root.visible)
    if(!this.active){
      this.sway=this.dip=this.obstructed=0
      this.lastYaw=g.camYaw;this.lastPitch=g.pitch
      return
    }
    // Keep the real survivor for shadows. Hide this version in just the
    // colour and silhouette passes and draw the sleeves at the eye instead.
    player.root.visible=true
    const source=view.props.meshes.get(id)
    this.attach(player,source)
    const {arms,prop,cam}=this
    prop.geometry=source.geometry
    cam.position.copy(eye.position);cam.quaternion.copy(eye.quaternion)
    cam.aspect=eye.aspect
    cam.fov=clamp(49+(eye.fov-37)*.28,46,60)
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    // Compress only the near pass into a shallow depth interval, retaining
    // correct overlaps between arms and prop and the world's depth texture.
    const v=cam.projectionMatrix.elements
    v[10]=v[10]*.29+.71;v[14]*=.29

    const {axis,p,y}=g.aim
    const bound=g.space.project(p,y,add(p,[axis[0],axis[2]],1.03),y+axis[1]*1.03,.059)
    this.obstructed=decay(this.obstructed,clamp((.88-bound)/.56),18,dt)
    const enter=clamp((1-view.eyeBlend)*1.74)
    const lower=Math.max(this.obstructed,g.firstPerson?enter:g.focus?.34:.84)
    const {cycle:r}=pose,small=id==='courier'
    const motion=settings.motion!==false
    this.sway=decay(this.sway,clamp(turn(g.camYaw,this.lastYaw??g.camYaw)/Math.max(.001,dt),-3,3),13,dt)
    this.dip=decay(this.dip,clamp((g.pitch-(this.lastPitch??g.pitch))/Math.max(.001,dt),-2,2),13,dt)
    this.lastYaw=g.camYaw;this.lastPitch=g.pitch
    const x=motion?this.sway*.005+Math.sin(player.phase)*player.move*.006:0
    const yBob=motion?this.dip*.005+Math.sin(player.phase*2)*player.move*.004+Math.sin(player.breath)*.0017:0
    const response=recoil(g),kick=(response?.hand||0)+dryResponse(g)*.144
    const lean=response?.yaw||0
    const depth=small?.49:.509
    // This offset is composed in camera space before the anatomical pose
    // is remapped. A walk, a quick turn and the refill arc can all overlap.
    const bulky=id==='comet'
    prop.position.set((small?.009:bulky?.171:.047)+x+.078*lower+.063*r.turn,
      (small?-.118:bulky?-.186:-.141)+yBob+.034*kick-.074*lower+.017*r.lower-.017*r.bounce,
      -depth+.061*kick+.042*lower+.031*r.turn)
    prop.rotation.set((small?-.056:-.075)-(small?.242:.157)*kick+.243*lower-.131*r.lower-.081*r.bounce,
      Math.PI+(small?.048:bulky?.203:.077)+x*.51+.341*lower+.56*r.turn-lean,.024+.466*r.turn-.077*lower+lean,'YXZ')
    prop.position.applyQuaternion(cam.quaternion).add(cam.position)
    prop.quaternion.premultiply(cam.quaternion)
    prop.updateMatrix()
    // Apply the same rigid transform to every sleeve vertex, preserving
    // both palm contacts from the world pose through the entire animation.
    const inverse=this.matrix.makeRotationFromQuaternion(pose.rotation).setPosition(pose.position).invert()
    arms.matrix.multiplyMatrices(prop.matrix,inverse).multiply(arms.bindMatrix)
    arms.matrixWorldNeedsUpdate=true
  }
  hideBody(view){
    if(!this.active)return
    view.player.root.visible=view.gear.root.visible=false
    if(view.props.last)view.props.last.visible=false
  }
  draw(gl){
    if(!this.active)return
    const previous=gl.autoClear
    try{
      gl.autoClear=false
      gl.render(this.scene,this.cam)
    }finally{gl.autoClear=previous}
  }
}
