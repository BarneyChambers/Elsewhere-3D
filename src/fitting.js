import {mountEditor} from './wardrobe/editor.js'
import {studioIdentity} from './wardrobe/studio-draft.js'
import {decodeAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {fromStarter} from './human/editor-model.js'
import {availableHumans,humanLibrary,retainLibrary,releaseLibrary} from './human/library.js'
import {HumanAvatar} from './human/avatar.js'
import {starterDNA} from './wardrobe/identity.js'
import {outfitMesh} from './wardrobe/outfit-mesh.js'
import {skinAtlas,fabricAtlas,clothVertex,clothFragment} from './wardrobe/weave.js'
import * as THREE from 'three'
import {Expression} from './expression.js'
import {previewFloor,switchGait} from './walk.js'
import {motionClips} from './stride.js'
import {loadRig,outfits} from './survivor.js'
import {studioHTML} from './wardrobe/studio-view.js'

// Both view buttons select stops on the same continuous zoom range.
const faceZoom=6.5,minZoom=.72
const $=id=>document.getElementById(id)
export const fittingHTML=app=>studioHTML(app,outfits)
function discard(rig){
  if(!rig)return
  rig.avatar?.dispose()
  rig.skin?.geometry.dispose()
  rig.skin?.material.dispose()
  rig.root.removeFromParent()
  for(const m of rig.meshes){
    m.geometry.dispose();m.skeleton.dispose()
    for(const t of Object.values(m.material))if(t?.isTexture)t.dispose()
    m.material.dispose()
  }
}

// Only the chosen survivor and preview clips are drawn here. The terrain,
// worker, vehicle textures and crowd poses are left unloaded until Start.
export class Fitting{
  constructor(){
    this.inspectHead=false
    this.setView(false)
    this.pose=0;this.ticket=0
  }
  setView(close,area){
    if(this.draft?.profile?.human&&this.cam&&this.target){
      this.fly={from:this.cam.position.clone(),look:this.target.clone(),angle:this.rig?.root.rotation.y??0}
    }else this.fly=null
    this.zoom=close?faceZoom*(area==='Eyes'?1.42:area==='Profile'?1.26:1):1
    this.pan=area==='Eyes'?.012:area==='Profile'?-.028:0
    this.yaw=area==='Profile'?-.53:area==='Hair'?-.69:close?-.12:-.32
    this.updateCamera()
  }
  // Preview can temporarily move from a carefully framed detail to a
  // full-body animation. Keep light and infection choices independent.
  rememberView(){
    const {zoom,yaw,pan,pose,revealHeadgear}=this
    return ()=>{
      Object.assign(this,{zoom,yaw,pan})
      this.updateCamera()
      if(this.revealHeadgear!==revealHeadgear){
        this.revealHeadgear=revealHeadgear
        this.dirty=true
      }
      if(this.pose!==pose){this.pose=pose;this.transition()}
    }
  }
  updateCamera(){
    const inspect=!!this.draft&&this.zoom>=faceZoom/2
    if(this.inspectHead!==inspect){
      this.inspectHead=inspect
      this.revealHeadgear=false
      this.dirty=true
    }
    this.floorDirty=true
    this.cameraChanged?.()
    this.force=true
  }
  create(){
    const gl=this.gl=new THREE.WebGLRenderer({alpha:true,antialias:true})
    gl.shadowMap.enabled=true
    gl.shadowMap.type=THREE.PCFSoftShadowMap
    skinAtlas()
    fabricAtlas()
    this.pixelRatio=Math.min(2,Math.max(1.5,devicePixelRatio||1))
    gl.domElement.addEventListener('webglcontextlost',event=>{
      event.preventDefault()
      this.lost=true
      if(gl.domElement.isConnected&&$('stageStatus'))$('stageStatus').textContent='Restoring preview…'
    })
    gl.domElement.addEventListener('webglcontextrestored',()=>{
      this.lost=false
      this.force=true
      if(gl.domElement.isConnected&&$('stageStatus'))$('stageStatus').textContent=this.rig?'':'Loading…'
    })
    gl.domElement.setAttribute('aria-hidden','true')
    this.scene=new THREE.Scene()
    this.cam=new THREE.PerspectiveCamera(31,1,.06,16)
    const fill=new THREE.DirectionalLight(0xfff1e1,.89)
    fill.position.set(-1,1,4)
    this.scene.add(new THREE.HemisphereLight(0xe2eeff,0x855f46,1.32),fill)
    for(const [color,power,x,y,z] of [[0xfff0df,2.45,4,5,2.9],[0xffd4ad,3.6,3,2,-3],[0xcdeeff,2.69,-4,3,-5]]){
      const l=new THREE.DirectionalLight(color,power)
      l.position.set(x,y,z);this.scene.add(l)
      if(z>0){
        this.key=l
        l.castShadow=true
        l.shadow.mapSize.set(1024,1024)
        l.shadow.normalBias=.012;l.shadow.bias=-.00031
        Object.assign(l.shadow.camera,{left:-1.8,right:1.8,top:2.2,bottom:-1.1,near:3,far:12})
        l.shadow.camera.updateProjectionMatrix()
      }
    }
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(8,8),new THREE.ShadowMaterial({opacity:.29}))
    plane.rotation.x=-Math.PI/2;plane.position.y=-.006;plane.receiveShadow=true;this.scene.add(plane)
    this.bindControls(gl.domElement)
  }
  get framing(){return this.zoom<=1?'body':this.zoom>=faceZoom?'face':''}
  zoomBy(factor){
    this.fly=null
    // Detailed inspection beyond the portrait belongs in the editor.
    const zoom=THREE.MathUtils.clamp(this.zoom*factor,minZoom,this.draft?faceZoom*3:faceZoom)
    // Re-centre a panned portrait as the frame widens.
    if(zoom<this.zoom)this.pan*=(zoom-minZoom)/(this.zoom-minZoom)
    this.zoom=zoom
    this.updateCamera()
  }
  turn(angle){
    this.fly=null
    this.yaw+=angle
    this.force=true
  }
  bindControls(c){
    const pointers=new Map()
    const span=()=>{
      const [a,b]=pointers.values()
      return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
    }
    c.onpointerdown=e=>{
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
      c.setPointerCapture(e.pointerId)
    }
    c.onpointermove=e=>{
      const p=pointers.get(e.pointerId)
      if(!p)return
      const before=pointers.size===2?span():0
      const dx=e.clientX-p.x,dy=e.clientY-p.y
      p.x=e.clientX
      p.y=e.clientY
      if(before)this.zoomBy(span()/before)
      else if(pointers.size===1){
        this.turn(dx*.014)
        // A one-finger swipe on setup scrolls the form. The studio owns
        // its whole viewport, so vertical drags can pan the portrait there.
        if(dy&&(this.draft||e.pointerType!=='touch'&&this.zoom>1)){
          this.pan=THREE.MathUtils.clamp(this.pan+dy*.002/this.zoom,-1,1)
          this.updateCamera()
        }
      }
    }
    c.onwheel=e=>{
      const sheet=c.closest?.('.sheet')
      if(!this.draft&&!e.ctrlKey&&sheet&&sheet.scrollHeight>sheet.clientHeight+1)return
      e.preventDefault()
      const unit=e.deltaMode===1?32:e.deltaMode===2?c.clientHeight:1
      this.zoomBy(Math.exp(-e.deltaY*unit*.002))
    }
    c.onlostpointercapture=c.onpointercancel=c.onpointerup=e=>{
      if(e)pointers.delete(e.pointerId)
      else pointers.clear()
    }
  }
  mount(app){
    const stand=$('stand')
    this.unmountEditor?.()
    try{
      if(!this.gl)this.create()
      this.setView(false)
      this.app=app
      if(availableHumans()&&!app.human&&!app.dna&&!app.classicLook){
        app.human=encodeAppearance(fromStarter(app.outfit,starterDNA(app.outfit)))
      }
      stand.append(this.gl.domElement)
      this.unmountEditor=mountEditor(this,app,stand)
      this.dirty=true
      this.load(app.outfit);this.refresh()
    }catch{
      $('stageStatus').textContent='WebGL 2 is required for 3D.'
    }
  }
  refresh(){
    for(const b of document.querySelectorAll('[data-pose]')){
      b.setAttribute('aria-pressed',String(Number(b.dataset.pose)===this.pose))
    }
    this.force=true
  }
  trackHead(head,inverse){
    // Both targets follow the animated head. Tailor places the eyes 101 mm
    // above the joint, with the nose tip and lips 35–65 mm below the eyes.
    const basis=new THREE.Matrix3().setFromMatrix4(inverse)
    this.rig.head=head
    this.rig.focus=new THREE.Vector3(0,.104,.066).applyMatrix3(basis)
    this.rig.profileFocus=new THREE.Vector3(0,.05,.137).applyMatrix3(basis)
  }
  async load(name){
    if(this.rig?.name===name&&this.pending===name){this.refresh();return}
    const ticket=++this.ticket
    this.pending=name
    $('stageStatus').textContent='Loading…'
    try{
      const rig=await loadRig(name)
      if(ticket!==this.ticket||!$('stand')){discard(rig);return}
      $('stageStatus').textContent=''
      discard(this.rig)
      this.rig={name,...rig}
      const {root,mesh,animations}=rig
      const head=mesh.skeleton.getBoneByName('Head')
      const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(head)]
      this.trackHead(head,inverse)
      this.face=new Expression(name)
      this.dirty=true
      this.scene.add(root)
      this.mixer=new THREE.AnimationMixer(root)
      const {clips,fit}=motionClips(animations,mesh.skeleton,name,true)
      this.rig.fitMotion=fit
      this.actions=[clips.Standing,clips.walk,clips.Sprint_Loop,clips.Idle_Talking_Loop].map(a=>this.mixer.clipAction(a))
      this.active=null;this.transition()
    }catch(err){
      if(ticket===this.ticket&&$('stageStatus'))$('stageStatus').textContent='Preview unavailable'
      console.error(err)
    }
  }
  previewHuman(code){
    const rig=this.rig
    if(!this.library){
      if(!this.awaitingHumans&&!this.humanError){
        const token=this.awaitingHumans={}
        $('stageStatus').textContent='Fitting survivor…'
        humanLibrary().then(lib=>{
          if(token!==this.awaitingHumans)return
          this.library=lib
          retainLibrary()
          this.force=this.dirty=true
          if($('stageStatus'))$('stageStatus').textContent=''
        }).catch(()=>{
          if(token!==this.awaitingHumans)return
          this.humanError=true
          if($('stageStatus'))$('stageStatus').textContent='Detailed model unavailable. Showing classic look.'
        })
      }
      return false
    }
    if(rig.avatar&&rig.avatar.morphBank!==this.library.core){
      rig.avatar.dispose()
      rig.avatar=null
    }
    if(!rig.avatar){
      rig.avatar=new HumanAvatar(this.library,rig.mesh.skeleton)
      rig.avatar.morphBank=this.library.core
      rig.root.add(rig.avatar.root)
    }
    const person=decodeAppearance(code)
    person.state.infection=this.stage??-1
    rig.hasHeadgear=person.style.hat!=='none'
    this.headgearChanged?.(this.inspectHead&&rig.hasHeadgear)
    if(this.inspectHead&&!this.revealHeadgear)person.style.hat='none'
    if(this.layerPreview)Object.assign(person.style,{top:'none',bottom:'none',outer:'none',feet:'none',hat:'none'})
    rig.avatar.fit(person)
    rig.avatar.root.visible=true
    if(rig.skin)rig.skin.visible=false
    this.floorDirty=true
    return true
  }
  sculpt(){
    const rig=this.rig,{mesh,name}=rig
    this.dirty=false
    const human=this.compareCode||(this.draft?.profile||this.app).human
    if(human&&this.previewHuman(human))return
    if(rig.avatar)rig.avatar.root.visible=false
    if(rig.skin)rig.skin.visible=true
    const code=(this.draft?.profile||this.app).dna??starterDNA(name)
    const hideGear=this.inspectHead&&!this.revealHeadgear
    if(rig.code===code&&rig.stage===this.stage&&rig.hideGear===hideGear){
      this.headgearChanged?.(this.inspectHead&&rig.hasHeadgear)
      return
    }
    const {state,traits,hasHeadgear}=studioIdentity(code,this.stage,hideGear)
    rig.fitMotion(state,traits)
    rig.hasHeadgear=hasHeadgear
    rig.hideGear=hideGear
    this.headgearChanged?.(this.inspectHead&&hasHeadgear)
    const model=name==='female-mechanic'?1:name==='fisherman'?2:0
    const geo=outfitMesh(mesh.skeleton,model,state,{skinned:true,hero:true,traits})
    if(!rig.skin){
      const material=new THREE.MeshStandardMaterial({roughness:.76,side:THREE.DoubleSide})
      material.defines.SURVIVOR_FACE=1
      rig.clock={value:0}
      rig.curl=new THREE.Vector2()
      material.onBeforeCompile=shader=>{
        shader.uniforms.dermis=skinAtlas()
        shader.uniforms.fabric=fabricAtlas()
        shader.uniforms.studioTime=rig.clock
        shader.uniforms.speechPose={value:this.face.state}
        shader.uniforms.handCurl={value:rig.curl}
        shader.vertexShader=clothVertex+'uniform float studioTime; varying vec3 paint;\n'+
          shader.vertexShader.replace('#include <beginnormal_vertex>',
            '#include <beginnormal_vertex>\n vec3 fitted=position;tailor(fitted,objectNormal,studioTime);paint=dye;')
            .replace('#include <begin_vertex>','#include <begin_vertex>\n transformed=fitted;')
        shader.fragmentShader=clothFragment+'varying vec3 paint;\n'+
          shader.fragmentShader.replace('#include <normal_fragment_begin>',
            '#include <normal_fragment_begin>\n normal*=faceDirection; normal=fabricNormal(normal,-vViewPosition);')
            .replace('#include <roughnessmap_fragment>',
              '#include <roughnessmap_fragment>\n if(surfaceFinish.x> -1.35)roughnessFactor=clamp(.94-surfaceFinish.y*1.1,.27,.91);').replace('#include <color_fragment>','diffuseColor.rgb=.81*pow(max(printCloth(paint),vec3(0.)),vec3(2.2));')
      }
      const skin=rig.skin=new THREE.SkinnedMesh(geo,material)
      skin.bind(mesh.skeleton,mesh.bindMatrix)
      skin.position.copy(mesh.position);skin.quaternion.copy(mesh.quaternion);skin.scale.copy(mesh.scale)
      skin.frustumCulled=false
      skin.castShadow=skin.receiveShadow=true
      mesh.parent.add(skin)
    }else{
      rig.skin.geometry.dispose()
      rig.skin.geometry=geo
    }
    rig.raise=null
    rig.code=code;rig.stage=this.stage
  }
  transition(){
    this.refresh()
    if(!this.actions)return
    const old=this.active
    this.active=this.actions[this.pose]
    if(old===this.active)return
    const fade=.22
    old?.fadeOut(fade)
    this.active.reset().play()
    this.force=this.poseChanged=true
    if(old){
      switchGait(old,this.active,this.actions[1],this.actions[2],fade)
      this.active.fadeIn(fade)
      this.rig.blendEnd=this.mixer.time+fade
      this.blendingUntil=performance.now()+260
    }
  }
  // Project the existing shadow plane only when the view changes. Using
  // the near and far edges accounts for perspective on tall setup sheets.
  placeFloor(el){
    const edge=new THREE.Vector3(0,-.006,.63)
    const near=edge.project(this.cam).y
    const far=edge.set(0,-.006,-.63).project(this.cam).y
    const width=edge.set(.63,-.006,0).project(this.cam).x
    el.style.setProperty('--floor-top',50-25*(near+far)+'%')
    el.style.setProperty('--floor-height',50*(far-near)+'%')
    el.style.setProperty('--floor-width',100*width+'%')
  }
  draw(t,motion){
    if(this.lost||!this.rig||!this.gl?.domElement.isConnected)return
    if(!this.force&&(!motion||t-this.last<1000/45))return
    const el=this.gl.domElement.parentElement
    const h=el.clientHeight,w=el.clientWidth
    if(!w||!h)return
    if(this.width!==w||this.height!==h){
      // Keep the full-screen studio within a single antialiased colour buffer budget.
      if(this.pixelRatio)this.gl.setPixelRatio(Math.min(this.pixelRatio,Math.sqrt(2400000/(w*h))))
      this.gl.setSize(w,h,false);this.cam.aspect=w/h
      this.cam.updateProjectionMatrix()
      this.width=w;this.height=h
      this.floorDirty=true
    }
    if(this.dirty)this.sculpt()
    const fly=motion?this.fly:null
    const progress=fly?THREE.MathUtils.smoothstep(t-(fly.start??=t),0,290):1
    if(progress===1)this.fly=null
    this.rig.root.rotation.y=fly?THREE.MathUtils.lerp(fly.angle,this.yaw,progress):this.yaw
    // Sample one complete pose and settle crossfades in the still preview.
    // Dragging or resizing must not advance a paused animation.
    const dt=motion?Math.min(.08,(t-(this.last||t-16))*.001):this.poseChanged?.31:0
    this.poseChanged=false
    this.mixer.update(dt);this.face.animate(this.mixer.time,dt,{talking:this.pose===3})
    const avatar=this.rig.avatar?.root.visible&&this.rig.avatar
    if(avatar){
      this.rig.root.position.y=0
      avatar.update(this.mixer.time,{state:this.face.state,mood:this.mood,neutral:this.neutral,
        curl:this.pose===2?.68:.12,viseme:this.viseme})
    }else if(this.rig.blendEnd){
      const rig=this.rig
      rig.root.position.y=0
      if(this.mixer.time<rig.blendEnd){
        rig.raise??=previewFloor(rig.skin)
        rig.root.position.y=rig.raise()
      }else rig.blendEnd=0
    }
    if(this.rig.clock){
      this.rig.clock.value=this.mixer.time
      // Match the open walking hand and the softer fist at a sprint.
      const sprint=this.actions[2]
      this.rig.curl.setScalar(.33+.45*(sprint.isRunning()?sprint.getEffectiveWeight():0))
    }
    // Blend in camera distance so the head stays in shot through the transition.
    const follow=1-THREE.MathUtils.smoothstep(1/this.zoom,1/faceZoom,1)
    const height=avatar?avatar.pose.height+.06:1.88
    const target=(this.target??=new THREE.Vector3()).set(0,height*.5,0)
    if(follow){
      const point=(this.headPoint??=new THREE.Vector3()).copy(this.rig.focus)
      if(!avatar&&this.draft&&this.section==='Profile'&&this.zoom>faceZoom){
        point.lerp(this.rig.profileFocus,THREE.MathUtils.smoothstep(this.zoom,faceZoom,faceZoom*2))
      }
      target.lerp(avatar?avatar.focus(point):this.rig.head.localToWorld(point),follow)
    }
    target.y+=this.pan
    const distance=Math.max(.66*faceZoom,2.95/this.cam.aspect)/this.zoom*
      THREE.MathUtils.lerp(height/1.88,1,follow)
    this.cam.position.copy(target)
    this.cam.position.y+=THREE.MathUtils.lerp(.216,-.012,follow)
    this.cam.position.z+=distance
    if(fly){
      this.cam.position.lerp(fly.from,1-progress)
      target.lerp(fly.look,1-progress)
      this.floorDirty=true
    }
    this.cam.lookAt(target)
    this.gl.render(this.scene,this.cam)
    this.projectPoints?.(avatar,this.cam,this.inspectHead,w,h)
    if(avatar&&this.takePortrait){
      const source=this.gl.domElement,thumbnail=document.createElement('canvas')
      const aspect=source.width/source.height
      thumbnail.width=Math.round(180*Math.min(1,aspect))
      thumbnail.height=Math.round(180/Math.max(1,aspect))
      thumbnail.getContext('2d').drawImage(source,0,0,thumbnail.width,thumbnail.height)
      const save=this.takePortrait
      this.takePortrait=null
      save(thumbnail.toDataURL('image/webp',.84))
    }
    if(this.floorDirty){
      if(this.framing==='body'&&el.style)this.placeFloor(el)
      this.floorDirty=false
    }
    this.last=t;this.force=!!this.fly
  }
  clear(){
    this.ticket++
    this.unmountEditor?.()
    this.unmountEditor=null
    this.mixer?.stopAllAction()
    discard(this.rig)
    this.gl?.domElement.remove()
    this.gl?.renderLists.dispose()
    if(this.library)releaseLibrary()
    this.library=this.awaitingHumans=this.humanError=this.compareCode=null
    this.mood=this.viseme=''
    this.neutral=this.layerPreview=false
    this.rig=this.mixer=this.actions=this.active=this.pending=null
  }
}

