import * as T from 'three'
import {ground,FittingLight,softLight} from './light.js'
import {fittingStance} from './stance.js'
import {physicsFrames} from './physics.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {compressed} from '../../src/files.js'
import {physique} from '../../src/wardrobe/physique.js'
import {outfitMesh} from '../../src/wardrobe/outfit-mesh.js'
import {skinAtlas,fabricAtlas,clothVertex,clothFragment} from '../../src/wardrobe/weave.js'
import {bake,FRAMES,rows,slotStart} from '../../src/crowd.js'
import {chaseBlend,gaitSlot,motionTrack,strideRate} from '../../src/infected-motion.js'
import {infectedFemale} from '../../src/infected-identity.js'

// One clip texture per active rig. Every actor supplies a stable offset and
// phase. The studio and the game share the bind-space vertex representation.
const vertexShader=clothVertex+`
attribute vec4 rigJoints;
attribute vec4 seat;
uniform highp sampler2D bank;
uniform float frames,seconds,time,angle,spread;
varying vec3 colour,plane,viewPoint;
mat4 joint(float id,int row){
  int x=4*int(id);
  return mat4(texelFetch(bank,ivec2(x,row),0),texelFetch(bank,ivec2(x+1,row),0),
    texelFetch(bank,ivec2(x+2,row),0),texelFetch(bank,ivec2(x+3,row),0));
}
mat4 pose(int row){
  mat4 first=joint(rigJoints.x,row);
  return rigJoints.z<.001?first:first*(1.-rigJoints.z)+joint(rigJoints.y,row)*rigJoints.z;
}
void main(){
  vec3 p=position,n=normal;
  tailor(p,n,time+seat.w);
  float f=fract(time/(seconds*seat.z)+seat.w)*frames;
  mat4 skin=pose(int(f));
  #ifndef DISTANT_OUTFIT
    if(frames>12.)skin=skin*(1.-fract(f))+pose(int(f)+1)*fract(f);
  #endif
  float yaw=angle+spread*sin(seat.w*6.283185);
  float c=cos(yaw),s=sin(yaw);
  mat3 turn=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
  p=turn*(skin*vec4(p,1.)).xyz*seat.z+vec3(seat.xy,0.);
  viewPoint=p;
  colour=dye;
  plane=normalMatrix*turn*mat3(skin)*n;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}
`
const fragmentShader=clothFragment+softLight+`
varying vec3 colour,plane,viewPoint;
void main(){
  vec3 n=normalize(plane);
  if(n.z<0.)n=-n;
  vec3 dyed=printCloth(colour);
  n=fabricNormal(n,viewPoint);
  gl_FragColor=vec4(illuminate(viewPoint,n,dyed),1.);
}
`
const files=JSON.parse(document.getElementById('files').textContent)
document.getElementById('files').remove()
const atlas=skinAtlas(files.dermis)
const fabric=fabricAtlas(files.fabric)
delete files.dermis
delete files.fabric
export const names=Object.keys(files)
const rigs=new Map()
function load(name){
  if(!rigs.has(name))rigs.set(name,(async()=>{
    const bytes=await compressed(files[name]).arrayBuffer()
    const {scene,animations}=await new GLTFLoader().parseAsync(bytes,'')
    const mesh=scene.getObjectByProperty('isSkinnedMesh',true)
    const sk=mesh.skeleton
    return {scene,sk,mesh,clips:Object.fromEntries(animations.map(c=>[c.name,c]))}
  })())
  return rigs.get(name)
}
// Bake once on first inspection. The four population rigs use the exact
// game poses. Survivors borrow missing source clips on their own skeletons.
async function pursuit(rig,index,style,speed){
  const {sk,scene,mesh,clips}=rig
  const stride=sk.bones.length*16
  if(!rig.pursuit){
    const source=index<4?clips:{...(await load(names[0])).clips,...clips}
    const bank=new Float32Array(rows*stride)
    bake({root:scene,mesh,animations:Object.values(source)},index%4,bank,0)
    rig.pursuit=bank
  }
  const gait=chaseBlend(speed),lo=Math.floor(gait),t=gait-lo
  const a=slotStart(gaitSlot(style,lo))*stride,b=slotStart(gaitSlot(style,Math.ceil(gait)))*stride
  const data=new Float32Array((FRAMES+1)*stride)
  for(let i=0;i<data.length;i++)data[i]=(1-t)*rig.pursuit[a+i]+t*rig.pursuit[b+i]
  const texture=new T.DataTexture(data,sk.bones.length*4,FRAMES+1,T.RGBAFormat,T.FloatType)
  texture.needsUpdate=true
  return {texture,sk,seconds:Math.PI*2/(speed*strideRate(speed))}
}
async function poseBank(index,action,frames,style,speed,frame){
  const rig=await load(names[index])
  if(action==='chase')return pursuit(rig,index,style,speed)
  const {scene,sk,clips}=rig
  if(action==='crawl'||action==='ragdoll'){
    const data=new Float32Array((frames+1)*16*sk.bones.length)
    const seconds=physicsFrames(action,sk,frames,data,index)
    const texture=new T.DataTexture(data,sk.bones.length*4,frames+1,T.RGBAFormat,T.FloatType)
    texture.needsUpdate=true
    return {texture,sk,seconds}
  }
  let clip=clips[action]
  if(!clip)clip=(await load(names[action.startsWith('Zombie')?0:4])).clips[action]
  if(!clip)throw Error('Missing motion '+action)
  const copy=clip.clone()
  copy.tracks=copy.tracks.filter(t=>t.name.endsWith('.quaternion')||t.name==='Hips.position')
  // The stock idle includes a long sideways neck stretch. Keep the
  // fittings facing the camera while retaining breathing and weight shift.
  if(action==='Idle_Loop')copy.tracks=copy.tracks.filter(t=>!/^((Head|neck)\.)/.test(t.name))
  const mixer=new T.AnimationMixer(scene),act=mixer.clipAction(copy),hips=scene.getObjectByName('Hips')
  const stride=sk.bones.length*16,matrices=new Float32Array((frames+1)*stride)
  const start=hips.position.clone()
  const head=sk.bones.findIndex(b=>b.name==='Head')
  const neutral=new T.Quaternion().setFromRotationMatrix(sk.boneInverses[head].clone().invert())
  const parentRotation=new T.Quaternion()
  const savedHead=sk.bones[head].quaternion.clone()
  const sole=[]
  for(const [i,joint] of sk.bones.entries())if(joint.name.endsWith('Foot')){
    const p=new T.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert())
    for(const dz of [-.103,.136])sole.push([i*16,p.x,p.z+dz])
  }
  const idle=action==='Idle_Loop'
  const stance=idle?fittingStance(sk,frame):null
  const rest=idle?sk.bones.filter(b=>/^(Hips|Spine|LeftShoulder|RightShoulder)/.test(b.name)).map(b=>[b,b.quaternion.clone()]):[]
  let origin
  act.play();act.paused=true
  for(let j=0;j<=frames;j++){
    act.time=copy.duration*j/frames
    mixer.update(0)
    origin??=hips.position.clone()
    const saved=hips.position.clone()
    hips.position.sub(origin).add(start)
    if(frame)hips.position.x-=.019*frame.lead
    for(const [b,q] of rest)b.quaternion.slerp(q,.77)
    scene.updateMatrixWorld(true)
    if(action==='Idle_Loop'){
      // A clavicle/spine lean otherwise pitches the face under a cap.
      // Neutralise it only in the studio's inspection stance.
      const bone=sk.bones[head]
      bone.parent.getWorldQuaternion(parentRotation)
      bone.quaternion.copy(parentRotation.invert().multiply(neutral))
      bone.updateMatrixWorld(true)
    }
    sk.update()
    stance?.()
    matrices.set(sk.boneMatrices,j*stride)
    if(/Idle|walk|Walk|Jog|Sprint|Zombie|^run|Crouch|Punch/.test(action)){
      const offset=j*stride
      const low=Math.min(...sole.map(([k,x,z])=>x*matrices[offset+k+1]+z*matrices[offset+k+9]+matrices[offset+k+13]))
      for(let k=offset+13;k<offset+stride;k+=16)matrices[k]-=low
    }
    hips.position.copy(saved)
  }
  act.stop()
  sk.bones[head].quaternion.copy(savedHead)
  mixer.uncacheRoot(scene)
  const texture=new T.DataTexture(matrices,sk.bones.length*4,frames+1,T.RGBAFormat,T.FloatType)
  texture.needsUpdate=true
  return {texture,sk,seconds:copy.duration}
}
const bytesOf=geo=>Object.values(geo.attributes).reduce((n,a)=>n+a.array.byteLength,geo.index.array.byteLength)
const wait=()=>new Promise(resolve=>requestAnimationFrame(resolve))
export class Preview{
  constructor(canvas){
    this.gl=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true})
    this.scene=new T.Scene()
    this.gl.info.autoReset=false
    this.light=new FittingLight()
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,300)
    this.camera.position.z=120
    this.generation=0
    this.time=0
    this.angle=-.26
    this.size=1
    this.pan=new T.Vector2()
    this.resize()
    this.canvas=canvas
    new ResizeObserver(()=>this.resize()).observe(canvas)
    let prev
    canvas.onpointerdown=e=>{prev=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}
    canvas.oncontextmenu=e=>e.preventDefault()
    canvas.onpointermove=e=>{
      if(!prev)return
      const dx=e.clientX-prev[0],dy=e.clientY-prev[1]
      if(e.buttons===2||e.shiftKey)this.pan.add(new T.Vector2(-dx,dy).multiplyScalar(this.span/canvas.clientHeight/this.size))
      else this.angle+=dx*.012
      prev=[e.clientX,e.clientY]
      this.resize()
    }
    canvas.onlostpointercapture=()=>{prev=null}
    canvas.onwheel=e=>{
      e.preventDefault()
      this.size=T.MathUtils.clamp(this.size*Math.exp(-e.deltaY*.001),.5,10)
      this.resize()
    }
  }
  resize(){
    const canvas=this.gl.domElement,w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    const ratio=Math.min(devicePixelRatio*(this.quality||1),1.75)
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))
      this.gl.setSize(Math.floor(w*ratio),Math.floor(h*ratio),false)
    this.span=Math.max(this.height||2.94,(this.width||1.7)*h/w)
    const sy=this.span/this.size/2,sx=sy*w/h,x=this.pan.x
    const y=this.pan.y+(this.focusY??1.01)+(this.framing?0:.038*this.span)
    this.aspect=w/h
    Object.assign(this.camera,{left:x-sx,right:x+sx,bottom:y-sy,top:y+sy})
    this.camera.updateProjectionMatrix()
    this.onProjection?.(this.camera,w/(2*sx))
  }
  reset(angle=0){
    this.size=1;this.angle=angle;this.pan.set(0,0);this.resize()
  }
  // Track the same joint and blend as the vertex shader so changing
  // clip, rig or infection never loses the face outside the close-up.
  followHead(){
    const {texture,seconds,sk,origin,frames,joint,a,b,matrix}=this.head
    const f=(this.time/seconds%1)*frames,row=Math.floor(f),stride=16*sk.bones.length
    const index=row*stride+joint*16
    a.copy(origin).applyMatrix4(matrix.fromArray(texture.image.data,index))
    b.copy(origin).applyMatrix4(matrix.fromArray(texture.image.data,index+stride))
    a.lerp(b,f-row)
    const x=this.pan.x+Math.cos(this.angle)*a.x+Math.sin(this.angle)*a.z
    const y=this.pan.y+a.y+.035
    const dy=.238/this.size,dx=dy*this.aspect
    Object.assign(this.camera,{left:x-dx,right:x+dx,bottom:y-dy,top:y+dy})
    this.camera.updateProjectionMatrix()
  }
  hit(x,y){
    if(!this.grid)return
    const {left,right,top,bottom}=this.camera
    const row=Math.round((1-top+(top-bottom)*y)/this.dy+(this.rows-1)/2)
    const count=this.rowCount(row)
    const col=Math.round((left+(right-left)*x)/this.dx+(count-1)/2)
    if(row>=0&&col>=0&&col<count)return this.grid[row*this.cols+col]
  }
  rowCount(row){
    return this.centerTail&&row===this.rows-1?this.grid.length-row*this.cols:this.cols
  }
  clear(){
    for(const obj of [...this.scene.children]){
      this.scene.remove(obj)
      obj.geometry.dispose()
      obj.material.uniforms?.bank?.value.dispose()
      obj.shadow?.dispose()
      obj.material.dispose()
      obj.dispose?.()
    }
  }
  async show(grid,mode,action,progress){
    const version=++this.generation
    this.clear()
    this.grid=grid
    const group=mode==='crowd',gallery=mode==='gallery'
    this.centerTail=group
    const n=grid.length,lod=gallery?1:group?n<=10?0:n<=100?1:2:0
    const chase=action==='chase',frames=chase?FRAMES:lod===2?12:36
    this.cols=gallery?(n>60?12:Math.ceil(Math.sqrt(n*1.25))):group?Math.ceil(Math.sqrt(n*1.56)):n
    this.rows=Math.ceil(n/this.cols)
    const prone=!gallery&&!group&&(action==='crawl'||action==='ragdoll')
    this.focusY=prone&&action==='crawl'?.48:1.01
    this.dx=gallery?1.45:group?1.32:prone?2.35:this.spacing??(action==='Idle_Loop'?.83:1.08)
    this.dy=gallery?2.42:group?2.08:2.24
    this.height=prone?3.65:gallery||group?this.rows*this.dy*1.28:2.57
    this.width=this.cols*this.dx*1.08
    if(this.framing)Object.assign(this,this.framing(this,action))
    this.resize()
    this.bytes=0
    this.head=null
    const poses=new Map()
    const buckets=new Map()
    this.light.frame(mode,this.width)
    const disks=this.floor=ground(n)
    const matrix=new T.Matrix4()
    this.scene.add(disks)
    let start=performance.now()
    for(let i=0;i<n;i++){
      const {state,rig,single,id,traits,build,bodySeed=state.seed,scale=1}=grid[i]
      const style=chase?(this.gait<0?motionTrack({id:id??'studio/'+state.seed}).style:this.gait):0
      // Per-subject arm clearance and stance are for the fitting rail.
      // Crowd and gallery views share the same animation bank per rig.
      const fitting=!group&&!gallery&&action==='Idle_Loop'
      const key=fitting?i:rig*3+style
      if(!poses.has(key)){
        const frame=fitting?physique(bodySeed,infectedFemale(rig%4),traits,build):null
        if(frame){
          frame.lead=state.seed&1?-1:1
          frame.utility=state.items.some(g=>['dutyBelt','toolBelt','satchel','pouches'].includes(g.id))
        }
        const bank=await poseBank(rig,action,frames,style,this.speed,frame)
        if(version!==this.generation){bank.texture.dispose();return}
        poses.set(key,bank)
        this.bytes+=bank.texture.image.data.byteLength
      }
      const {sk}=poses.get(key)
      if(mode==='inspect'&&!single){
        const joint=sk.bones.findIndex(b=>b.name==='Head')
        const origin=new T.Vector3().setFromMatrixPosition(sk.boneInverses[joint].clone().invert())
        origin.add(new T.Vector3(0,.101,.054))
        this.head={...poses.get(key),frames,joint,origin,a:new T.Vector3(),b:new T.Vector3(),matrix:new T.Matrix4()}
      }
      const row=Math.floor(i/this.cols)
      const x=(i%this.cols-(this.rowCount(row)-1)/2)*this.dx,y=((this.rows-1)/2-row)*this.dy
      disks.setMatrixAt(i,matrix.makeScale(.553*scale,.101*scale,1).setPosition(x,y,-1.08))
      const geometry=outfitMesh(sk,rig%4,state,{lod,single,traits,build,bodySeed,female:infectedFemale(rig%4)})
      const seat=new Float32Array(geometry.attributes.position.count*4)
      const phase=grid[i].phase??(group?(i*.618)%1:0)
      for(let j=0;j<seat.length;j+=4){seat[j]=x;seat[j+1]=y;seat[j+2]=scale;seat[j+3]=phase}
      geometry.setAttribute('seat',new T.BufferAttribute(seat,4))
      if(!buckets.has(key))buckets.set(key,[])
      const bucket=buckets.get(key)
      bucket.push(geometry)
      // Limit scratch memory by flushing clusters as they fill.
      if(bucket.length===64||i===n-1){
        for(const [key,pieces] of buckets){
          if(!pieces.length||pieces.length<64&&i<n-1)continue
          const {texture,seconds}=poses.get(key)
          const defines=lod>0?{STATIC_PORTRAIT:1}:this.light.target?{INSPECTION:1}:{}
          if(lod===2)defines.DISTANT_OUTFIT=1
          const material=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,defines,
            uniforms:{shadowDepth:this.light.depth,lightSpace:this.light.transform,
              dermis:atlas,fabric,bank:{value:texture},seconds:{value:seconds},frames:{value:frames},spread:{value:0},angle:{value:this.angle},time:{value:this.time}}})
          const merged=pieces.length===1?pieces[0]:mergeGeometries(pieces)
          this.bytes+=bytesOf(merged)
          const mesh=new T.Mesh(merged,material)
          mesh.frustumCulled=false
          this.scene.add(mesh)
          pieces.length=0
        }
      }
      if(performance.now()-start>65){
        progress(i+1,n)
        await wait()
        if(version!==this.generation)return false
        start=performance.now()
      }
    }
    disks.instanceMatrix.needsUpdate=true
    this.bytes+=bytesOf(disks.geometry)+disks.instanceMatrix.array.byteLength
    this.lod=lod
    return true
  }
  render(dt){
    if(!this.paused)this.time+=dt
    if(this.spin)this.angle+=dt*.58
    if(this.portrait&&this.head)this.followHead()
    for(const obj of this.scene.children){
      const u=obj.material.uniforms
      if(u?.time){u.time.value=this.time;u.angle.value=this.angle;u.spread.value=this.spread||0}
    }
    this.gl.info.reset()
    this.light.render(this.gl,this.scene,this.floor)
    this.gl.render(this.scene,this.camera)
    return this.gl.info.render
  }
}
