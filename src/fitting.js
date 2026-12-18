import {editorHTML,mountEditor} from './wardrobe/editor.js'
import {identity} from './wardrobe/identity.js'
import {outfitMesh} from './wardrobe/outfit-mesh.js'
import {skinAtlas,fabricAtlas,clothVertex,clothFragment} from './wardrobe/weave.js'
import * as THREE from 'three'
import {Expression,deformFace,facialDetail,jacketMask} from './expression.js'
import {fingers} from './shaders.js'
import {fitWorkwear,workcloth} from './workwear.js'
import {fingerArcs} from './grip.js'
import {sprintClip} from './stride.js'
import {loadRig,outfits} from './survivor.js'
import {esc,icon} from './icons.js'

// Both view buttons select stops on the same continuous zoom range.
const faceZoom=6.5,minZoom=.72
const options=['Idle_Loop','walk','Sprint_Loop','Idle_Talking_Loop']
const labels=['Idle','Walk','Sprint','Talk']
const $=id=>document.getElementById(id)
export function fittingHTML(app){
  return `<aside class="fitting">
    <div id="stand" role="img" aria-label="Draggable 3D survivor preview">
      <span class="turnHint">${icon('rotate',15)} Drag to turn · Scroll to zoom</span><span id="stageStatus"></span>
    </div>
    <nav class="poses" aria-label="Preview animation">${labels.map((name,i)=>`<button data-pose="${i}">${name}</button>`).join('')}</nav>
    <div class="changeOutfit"><button id="previousRig" aria-label="Previous survivor">${icon('back')}</button>
      <select id="outfit" aria-label="Survivor">${Object.entries(outfits).map(([k,v])=>`<option value="${k}" ${k===app.outfit?'selected':''}>${esc(v)}</option>`).join('')}</select>
      <button id="nextRig" aria-label="Next survivor">${icon('arrow')}</button>
    </div>
    <button id="editBody">Customise survivor</button>
    <div class="dnaBar"><button id="bodyView">Full body</button><button id="faceView">Face</button>
      <input type="range" id="studioLight" aria-label="Key light" min=".25" max="2" step=".05" value="1"></div>
  </aside>${editorHTML}`
}
function discard(rig){
  if(!rig)return
  rig.custom?.geometry.dispose()
  rig.custom?.material.dispose()
  rig.patch?.dispose()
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
    this.setView(false)
    this.pose=0;this.ticket=0
  }
  setView(close){
    this.zoom=close?faceZoom:1
    this.pan=0
    this.yaw=close?-.12:-.32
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
    this.sky=new THREE.HemisphereLight(0xe2eeff,0x855f46,1.81)
    this.fill=new THREE.DirectionalLight(0xfff1e1,0)
    this.fill.position.set(-1,1,4)
    this.scene.add(this.sky,this.fill)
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
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(8,8),new THREE.ShadowMaterial({opacity:.42}))
    plane.rotation.x=-Math.PI/2;plane.position.y=-.006;plane.receiveShadow=true;this.scene.add(plane)
    this.bindControls(gl.domElement)
  }
  get framing(){return this.zoom<=1?'body':this.zoom>=faceZoom?'face':''}
  zoomBy(factor){
    const zoom=THREE.MathUtils.clamp(this.zoom*factor,minZoom,faceZoom*3)
    // Re-centre a panned portrait as the frame widens.
    if(zoom<this.zoom)this.pan*=(zoom-minZoom)/(this.zoom-minZoom)
    this.zoom=zoom
    this.cameraChanged?.()
    this.force=true
  }
  turn(angle){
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
        this.pan=THREE.MathUtils.clamp(this.pan+dy*.002/this.zoom,-1,1)
      }
    }
    c.onwheel=e=>{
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
    const choose=i=>{
      const names=Object.keys(outfits)
      app.outfit=names[(names.indexOf(app.outfit)+names.length+i)%names.length]
      $('outfit').value=app.outfit
      this.load(app.outfit)
    }
    $('previousRig').onclick=()=>choose(-1)
    $('nextRig').onclick=()=>choose(1)
    for(const b of stand.parentElement.querySelectorAll('[data-pose]')){
      b.onclick=()=>{
        this.pose=Number(b.dataset.pose)
        this.transition()
      }
    }
    try{
      if(!this.gl)this.create()
      this.setView(false)
      this.app=app
      stand.append(this.gl.domElement)
      mountEditor(this,app,stand)
      $('studioLight').value=this.key.intensity/2.45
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
  async load(name){
    this.refreshEditor?.()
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
      mesh.castShadow=mesh.receiveShadow=true
      mesh.material.map.colorSpace=THREE.SRGBColorSpace
      mesh.material.map.needsUpdate=true
      mesh.material.metalness=0;mesh.material.roughness=.72
      const head=mesh.skeleton.getBoneByName('Head')
      const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(head)]
      // Follow the centre of the skull, including animation and yaw.
      this.rig.head=head
      this.rig.focus=new THREE.Vector3(0,.104,.066).applyMatrix3(new THREE.Matrix3().setFromMatrix4(inverse))
      this.face=new Expression(name,rig.patch)
      const bend=this.bend=new THREE.Vector2(.34,.36)
      const palmAxis=fingerArcs(mesh,name)
      fitWorkwear(mesh,name)(true)
      mesh.material.customProgramCacheKey=()=>name
      mesh.material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{...this.face.uniforms,palmAxis:{value:palmAxis},fingerBend:{value:bend},gripStrength:{value:0}})
        const marker='varying vec3 restSkin; varying vec4 tailor;\n'
        shader.vertexShader='attribute vec4 wearRegion;\n'+marker+deformFace+fingers+shader.vertexShader.replace('#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nrestSkin=position;tailor=vec4(wearRegion.rgb,step(7.,-uv.x));vec3 handPosition=position;\nexpressions(handPosition);bendFingers(handPosition,objectNormal);')
          .replace('#include <begin_vertex>','vec3 transformed=handPosition;')
        shader.fragmentShader=marker+facialDetail+jacketMask+workcloth+shader.fragmentShader.replace('#include <map_fragment>',`
           #include <map_fragment>
           vec3 paint=pow(max(diffuseColor.rgb,vec3(0.)),vec3(.45455));
           diffuseColor.rgb=pow(max(vec3(0.),mix(workCloth(expressionColor(paint,restSkin,3.),restSkin,${name==='hiker'?'1.':name==='fisherman'?'-1.':'0.'},false),tailor.rgb,tailor.w)),vec3(2.2));`)
        if(name==='hiker')shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec3 r=diffuseColor.rgb;
            float orange=shellZone(restSkin)*smoothstep(.076,.256,r.r-r.g)*smoothstep(.13,.33,r.r-r.b);
            diffuseColor.rgb=mix(r,vec3(r.r*.81,r.r*.169+r.g*.67,r.b*.61+r.r*.01),orange);
          `)
      }
      this.dirty=true
      this.scene.add(root)
      this.mixer=new THREE.AnimationMixer(root)
      const clip=key=>animations.find(a=>a.name===key)
      const sprint=sprintClip(clip('Sprint_Loop'),clip('run'))
      this.actions=options.map(key=>this.mixer.clipAction(key==='Sprint_Loop'?sprint:clip(key)))
      this.active=null;this.transition()
    }catch(err){
      if(ticket===this.ticket&&$('stageStatus'))$('stageStatus').textContent='Preview unavailable'
      console.error(err)
    }
  }
  sculpt(){
    const rig=this.rig,{mesh,name}=rig
    this.dirty=false
    const code=this.app.dna
    this.sky.intensity=code?1.32:1.81
    this.fill.intensity=code?.89:0
    mesh.visible=!code
    if(rig.custom)rig.custom.visible=!!code
    if(!code||rig.code===code&&rig.stage===this.stage)return
    const {state,traits}=identity(code,this.stage)
    const model=name==='female-mechanic'?1:name==='fisherman'?2:0
    const geo=outfitMesh(mesh.skeleton,model,state,{skinned:true,traits})
    if(!rig.custom){
      const material=new THREE.MeshStandardMaterial({roughness:.76,side:THREE.DoubleSide})
      rig.clock={value:0}
      material.onBeforeCompile=shader=>{
        shader.uniforms.dermis=skinAtlas()
        shader.uniforms.fabric=fabricAtlas()
        shader.uniforms.studioTime=rig.clock
        shader.uniforms.speechPose={value:this.face.state}
        shader.vertexShader=clothVertex+'uniform float studioTime; varying vec3 paint;\n'+
          shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n tailor(transformed,studioTime);paint=dye;')
        shader.fragmentShader=clothFragment+'varying vec3 paint;\n'+
          shader.fragmentShader.replace('#include <normal_fragment_begin>',
            '#include <normal_fragment_begin>\n normal*=faceDirection; normal=fabricNormal(normal,-vViewPosition);')
            .replace('#include <roughnessmap_fragment>',
              '#include <roughnessmap_fragment>\n if(surfaceFinish.x> -1.35)roughnessFactor=clamp(.94-surfaceFinish.y*1.1,.27,.91);').replace('#include <color_fragment>','diffuseColor.rgb=.81*pow(max(printCloth(paint),vec3(0.)),vec3(2.2));')
      }
      const skin=rig.custom=new THREE.SkinnedMesh(geo,material)
      skin.bind(mesh.skeleton,mesh.bindMatrix)
      skin.position.copy(mesh.position);skin.quaternion.copy(mesh.quaternion);skin.scale.copy(mesh.scale)
      skin.frustumCulled=false
      skin.castShadow=skin.receiveShadow=true
      mesh.parent.add(skin)
    }else{
      rig.custom.geometry.dispose()
      rig.custom.geometry=geo
    }
    rig.code=code;rig.stage=this.stage
  }
  transition(){
    this.refresh()
    if(!this.actions)return
    const old=this.active
    this.active=this.actions[this.pose]
    if(old===this.active)return
    old?.fadeOut(.22)
    this.active.reset().play()
    this.force=this.poseChanged=true
    if(old){this.active.fadeIn(.22);this.blendingUntil=performance.now()+260}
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
    }
    if(this.dirty)this.sculpt()
    this.rig.root.rotation.y=this.yaw
    // Sample one complete pose and settle crossfades in the still preview.
    // Dragging or resizing must not advance a paused animation.
    const dt=motion?Math.min(.08,(t-(this.last||t-16))*.001):this.poseChanged?.31:0
    this.poseChanged=false
    this.mixer.update(dt);this.face.animate(this.mixer.time,dt,{talking:this.pose===3})
    const bend=this.pose===2?.78:.34
    this.bend.lerp(new THREE.Vector2(bend,bend+.019),motion?1-Math.exp(-dt*14):1)
    if(this.rig.clock)this.rig.clock.value=this.mixer.time
    // Blend in camera distance so the head stays in shot through the transition.
    const follow=1-THREE.MathUtils.smoothstep(1/this.zoom,1/faceZoom,1)
    const target=(this.target??=new THREE.Vector3()).set(0,.94,0)
    if(follow){
      const head=this.rig.head.localToWorld((this.headPoint??=new THREE.Vector3()).copy(this.rig.focus))
      target.lerp(head,follow)
    }
    target.y+=this.pan
    const distance=Math.max(.66*faceZoom,3.19/this.cam.aspect)/this.zoom
    this.cam.position.copy(target)
    this.cam.position.y+=THREE.MathUtils.lerp(.216,-.012,follow)
    this.cam.position.z+=distance
    this.cam.lookAt(target)
    this.gl.render(this.scene,this.cam)
    this.last=t;this.force=false
  }
  clear(){
    this.ticket++
    this.refreshEditor=null
    this.mixer?.stopAllAction()
    discard(this.rig)
    this.gl?.domElement.remove()
    this.gl?.renderLists.dispose()
    this.rig=this.mixer=this.actions=this.active=this.pending=null
  }
}

