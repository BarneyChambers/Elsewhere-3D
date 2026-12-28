import * as T from 'three'
import {humanLights} from './human/lighting.js'
import {clamp,decay,turn} from './geo.js'
import {stance} from './field-motion.js'
import {weaponFit} from './weapon-design.js'
import {visibleProp} from './field-pose.js'

// Share the survivor's posed skeleton, skin, clothing and gloves. Exclude
// the shoulders, head and torso. In the eye pass the entire arm moves
// with the weapon, which would otherwise expose the open shoulder seam
// when the player rolls a piece onto its side.
export function sleeveGeometry(mesh,eye=false){
  const src=mesh.geometry,geo=new T.BufferGeometry()
  for(const [k,attr] of Object.entries(src.attributes))geo.setAttribute(k,attr)
  const bones=mesh.skeleton.bones.map(b=>/Arm|Hand|Finger|Thumb|Index|Pinky|^hm_(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_/.test(b.name))
  const {skinIndex,skinWeight}=src.attributes
  const mask=new Uint8Array(skinIndex.count)
  for(let i=0;i<mask.length;i++){
    let w=0
    for(let k=0;k<4;k++)if(bones[skinIndex.getComponent(i,k)])w+=skinWeight.getComponent(i,k)
    mask[i]=Number(w>.58)
  }
  const rows=src.index.array,indices=[]
  const end=Math.min(rows.length,src.drawRange.start+src.drawRange.count)
  for(let i=src.drawRange.start;i<end;i+=3){
    const a=rows[i],b=rows[i+1],c=rows[i+2]
    if(mask[a]&&mask[b]&&mask[c])indices.push(a,b,c)
  }
  if(eye){
    // The eye pass alone pulls the upper sleeve out of frame. Measure
    // each side in bind space without changing the fitted body or hands.
    const drop=new T.BufferAttribute(new Float32Array(mask.length*2),2)
    const point=new T.Vector3()
    const rest=name=>{
      const prefix=name.endsWith('Hand')?'hm_hand_':'hm_lowerarm_'
      const target=prefix+(name.startsWith('Left')?'l':'r')
      const i=mesh.skeleton.bones.findIndex(b=>b.name===name||b.name===target)
      return new T.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert())
    }
    for(const side of ['Left','Right']){
      const wrist=rest(side+'Hand'),axis=rest(side+'ForeArm').sub(wrist)
      const length=axis.length()
      axis.normalize()
      for(let i=0;i<mask.length;i++){
        if(!mask[i])continue
        point.fromBufferAttribute(src.attributes.position,i)
        if(point.x*wrist.x<=0)continue
        const t=point.sub(wrist).dot(axis)/length
        const w=T.MathUtils.smoothstep(t,.29,1.17)
        if(w>0)drop.setXY(i,w,side==='Left'?1:-1)
      }
    }
    geo.setAttribute('sleeveDrop',drop)
  }
  geo.setIndex(indices)
  return geo
}

// The world skin also supplies dirt, lighting and fabric uniforms to
// the eye pass. Only this small material wrapper owns a different vertex
// program. Keep the source textures and the animated palette shared.
function eyeMaterial(source,sleeve){
  const {name,map,roughness,side,vertexColors}=source
  const mat=new T.MeshStandardMaterial({name,map,roughness,side,vertexColors})
  mat.color=source.color
  mat.defines={...source.defines}
  mat.customProgramCacheKey=()=>source.customProgramCacheKey()+'-sleeves-v1'
  mat.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer)
    shader.uniforms.hmSleeve=sleeve
    shader.vertexShader='attribute vec2 sleeveDrop; uniform float hmSleeve;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        mvPosition.xyz+=vec3(-.105*sleeveDrop.y,-.574,.037)*sleeveDrop.x*hmSleeve;
        gl_Position=projectionMatrix*mvPosition;`)
  }
  return mat
}

export class EyeView {
  constructor(){
    this.scene=new T.Scene()
    this.cam=new T.PerspectiveCamera(49,1,.045,3)
    this.matrix=new T.Matrix4()
    this.probe=[0,0]
    this.sleeve={value:1}
    this.sway=this.dip=this.obstructed=0
    this.active=false
  }
  detach(actor){
    if(this.owner!==actor)return
    if(this.human){
      for(const obj of this.scene.children)if(obj.isSkinnedMesh){
        obj.geometry.dispose()
        obj.material.dispose()
      }
      this.lights=null
    }else{
      this.arms?.geometry.dispose()
      this.material?.dispose()
    }
    this.scene.clear()
    this.skin=this.arms=this.material=this.prop=this.human=this.owner=null
  }
  attachHuman(actor,source){
    const avatar=actor.humanAvatar
    if(this.human===avatar&&this.revision===avatar.fitRevision)return
    this.detach(this.owner)
    this.owner=actor
    this.human=avatar
    this.revision=avatar.fitRevision
    const cloth=avatar.outfit.group.getObjectByName('HM08 cloth')
    const equipment=avatar.gear?.group.children[0]
    const shared=new T.Matrix4()
    for(const mesh of [avatar.body,cloth,equipment]){
      if(!mesh)continue
      const slice=sleeveGeometry(mesh,true)
      if(!slice.index.count){slice.dispose();continue}
      const arms=new T.SkinnedMesh(slice,eyeMaterial(mesh.material,this.sleeve))
      arms.name=mesh.name
      arms.bindMode=T.DetachedBindMode
      arms.bind(mesh.skeleton,mesh.bindMatrix)
      arms.frustumCulled=false
      arms.matrixAutoUpdate=false
      arms.matrix=shared
      this.arms??=arms
      this.scene.add(arms)
    }
    this.lights=humanLights(this.scene)
    const prop=this.prop=new T.Mesh(source?.geometry||avatar.body.geometry,source?.material||avatar.body.material)
    prop.frustumCulled=false
    this.scene.add(prop)
  }
  attach(actor,source){
    if(actor.humanAvatar?.root.visible)return this.attachHuman(actor,source)
    if(this.human)this.detach(this.owner)
    this.owner=actor
    const mesh=actor.clothes
    if(this.skin===mesh)return
    this.arms?.geometry.dispose()
    this.scene.clear()
    if(this.skin?.material!==mesh.material){
      this.arms?.material.dispose()
      this.material=actor.view.material(mesh.material.uniforms)
      this.material.defines={...mesh.material.defines,EYE_SLEEVE:1}
    }
    this.skin=mesh
    const arms=this.arms=new T.SkinnedMesh(sleeveGeometry(mesh,true),this.material)
    arms.bindMode=T.DetachedBindMode
    arms.bind(mesh.skeleton,mesh.bindMatrix)
    arms.frustumCulled=false;arms.matrixAutoUpdate=false
    const prop=this.prop=new T.Mesh(source?.geometry||mesh.geometry,source?.material||mesh.material)
    prop.frustumCulled=false
    this.scene.add(arms,prop)
  }
  sync(view,g,dt){
    const {player,cam:eye,settings}=view
    const pose=player.fieldPose,id=g.equip.gun
    const service=player.service?.active&&!g.flight&&!g.glasses&&!g.board&&!g.driving&&!g.dead&&
      !g.pilot&&!g.helm&&!g.trainTrip&&!g.passenger
    this.active=!!(player.clothes&&!g.photo&&!g.talking&&!player.root.visible&&(service||visibleProp(g)&&pose.show))
    this.scoped=this.active&&!service&&view.lensPower>1
    if(!this.active){
      this.sway=this.dip=this.obstructed=0
      this.lastYaw=g.camYaw;this.lastPitch=g.pitch
      return
    }
    // Keep the real survivor for shadows. Hide this version in just the
    // colour and silhouette passes and draw the sleeves at the eye instead.
    player.root.visible=true
    if(service){
      // These tools touch the world. Keep its real depth and projection
      // so the sleeves and socket always agree with the vehicle panel.
      this.attach(player)
      this.sleeve.value=0
      if(view.uniforms?.day)this.lights?.(view.uniforms,g.room)
      this.prop.visible=false
      this.arms.matrix.copy(this.arms.bindMatrix)
      this.arms.matrixWorldNeedsUpdate=true
      this.cam.position.copy(eye.position)
      this.cam.quaternion.copy(eye.quaternion)
      this.cam.projectionMatrix.copy(eye.projectionMatrix)
      this.cam.updateMatrixWorld()
      this.sway=this.dip=this.obstructed=0
      this.lastYaw=g.camYaw;this.lastPitch=g.pitch
      return
    }
    const optic=g.gunOptics?.[id],source=view.props.get(id,optic)
    this.attach(player,source)
    this.sleeve.value=1
    if(view.uniforms?.day)this.lights?.(view.uniforms,g.room)
    const {arms,prop,cam}=this
    prop.visible=true
    prop.geometry=source.geometry
    prop.material=source.material
    cam.position.copy(eye.position);cam.quaternion.copy(eye.quaternion)
    cam.aspect=eye.aspect
    cam.fov=clamp(49+(eye.fov-37)*.28,46,60)
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    // Compress only the near pass into a shallow depth interval, retaining
    // correct overlaps between arms and prop and the world's depth texture.
    const v=cam.projectionMatrix.elements
    v[10]=v[10]*.29+.71;v[14]*=.29

    const {axis,p,y}=g.aim
    const fit=weaponFit(id,optic),hold=stance(fit)
    const length=hold.eye+fit.muzzle[2]+.105
    this.probe[0]=p[0]+axis[0]*length
    this.probe[1]=p[1]+axis[2]*length
    const bound=g.space.project(p,y,this.probe,y+axis[1]*length,.059)
    this.obstructed=decay(this.obstructed,clamp((1-bound)*length/.39),18,dt)
    const enter=clamp((1-view.eyeBlend)*1.74)
    const lower=Math.max(this.obstructed,g.firstPerson?enter:g.focus?.34:.84)
    const {cycle:r,mechanics:m}=pose
    const motion=settings.motion!==false
    const lag=hold.short?17:fit.tube?9:13
    this.sway=decay(this.sway,clamp(turn(g.camYaw,this.lastYaw??g.camYaw)/Math.max(.001,dt),-3,3),lag,dt)
    this.dip=decay(this.dip,clamp((g.pitch-(this.lastPitch??g.pitch))/Math.max(.001,dt),-2,2),lag,dt)
    this.lastYaw=g.camYaw;this.lastPitch=g.pitch
    // Line up open optics down their own axis. With irons, put the front
    // post just below the centre so the target remains visible. The tube
    // lives beside the eye, leaving a clear field above the shoulder.
    const glass=fit.optic!=='iron',a=fit.action
    const drift=motion&&!g.holdingBreath?(glass?.33:1)*(g.crouch?.68:1):0
    const x=(this.sway*.004+Math.sin(player.phase)*player.move*.005)*drift
    const breath=g.focus?0:Math.sin(player.breath)*(.0014+player.exertion*.002)
    const bob=(this.dip*.004+Math.sin(player.phase*2-.43)*player.move*.004+breath)*drift
    const lean=motion?pose.sway:0,kick=pose.lift*(motion?1:.44)
    const rotary=id==='fw100'
    const yaw=rotary?.241:fit.tube?.204:0
    const tilt=rotary?.073:fit.tube?.069:glass?0:.005
    const side=rotary?.206:fit.tube?.174:0
    const rise=rotary?.203:fit.tube?.18:fit.sight+(glass?0:.005+tilt*fit.muzzle[2])
    const withdraw=Math.max(lower,pose.draw)
    const work=Math.max(m.cycle,m.cock)
    const stroke=a==='lever'||a==='pump'||a==='bolt'?work:0
    const hinge=a==='break'?m.open:0
    const magazine=a==='slide'||a==='auto'
    const cant=magazine?.94:a==='cylinder'?.84:fit.tube?.27:.48
    const sweep=fit.tube?.27:fit.short?.44:.52
    // Move the entire fitted rig away from the lens as the forearm comes
    // across the receiver. Keep both hands attached and the centre clear
    // even during the high part of the working hand's arc.
    const returnHand=a==='break'||id==='fw189'?r.lower*(1-r.turn):0
    const carry=id==='fw030'||id==='fw186'?1:fit.tube?.26:magazine?0:.43
    // Hold the piece to the side until the returning hand has cleared
    // the line of sight. The last part of a rack crosses it on the way down.
    const cross=Math.max(r.work*(2-r.work),a==='bolt'?work:returnHand,r.clasp*carry)
    const reveal=Math.max(r.lower,cross)
    const lift=magazine?.041:-.018
    const seat=r.clasp*(1-m.feed)*r.lower
    const feedHeight=id==='fw030'?.069:magazine?.103:.029
    // A sidearm lifts with the hands. A stock pivots higher up at the
    // shoulder, keeping the support fingers below the target as it rises.
    const pivot=hold.short?.032:-.021
    prop.position.set(side+x+.092*withdraw+.113*r.turn+.132*cross+.048*m.open,
      -rise+bob+pivot*kick-.087*withdraw+lift*r.lower-.016*r.bounce-.109*cross-.035*m.open-.019*stroke-feedHeight*seat,
      -hold.eye+hold.drive*pose.pull+.046*withdraw-.123*reveal-.052*cross+.012*stroke)
    prop.rotation.set(-tilt-hold.rise*kick+.243*withdraw-.026*r.lower-.062*r.bounce+.056*stroke-.064*hinge,
      Math.PI+yaw+x*.62+.327*withdraw+sweep*r.turn-lean+.044*stroke,
      cant*r.turn-.094*withdraw+lean-.082*stroke+x*.44,'YXZ')
    prop.position.applyQuaternion(cam.quaternion).add(cam.position)
    prop.quaternion.premultiply(cam.quaternion)
    prop.updateMatrix()
    // Apply the same rigid transform to every sleeve vertex, preserving
    // both palm contacts from the world pose through the entire animation.
    const inverse=this.matrix.makeRotationFromQuaternion(pose.rotation).setPosition(pose.position)
    if(this.human&&player.humanPropOffset){
      const p=player.humanPropOffset,e=inverse.elements
      e[12]+=p.x;e[13]+=p.y;e[14]+=p.z
    }
    inverse.invert()
    arms.matrix.multiplyMatrices(prop.matrix,inverse).multiply(arms.bindMatrix)
    arms.matrixWorldNeedsUpdate=true
  }
  hideBody(view){
    if(!this.active)return
    view.player.root.visible=view.gear.root.visible=false
    if(view.props.last)view.props.last.visible=false
  }
  draw(gl){
    if(!this.active||this.scoped)return
    const previous=gl.autoClear
    try{
      gl.autoClear=false
      gl.render(this.scene,this.cam)
    }finally{gl.autoClear=previous}
  }
}
