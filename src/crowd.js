import * as THREE from 'three'
import {loadRig} from './survivor.js'
import {MAX_INFECTED} from './horde.js'
import {TAU,clamp,dist2,facing} from './geo.js'

const FRAMES=36
const clips=['Zombie_Idle_Loop','Zombie_Walk_Fwd_Loop','Jog_Fwd_Loop','Sprint_Loop','Zombie_Scratch','Hit_Chest','Death01']
const library=['man-in-t-shirt','woman-in-sweater','construction-worker','mechanic']
const rows=clips.length*(FRAMES+1)
// A compact palette of joint matrices per model. Only four rigs are sampled,
// once at load time. Up to 250 independent phases use a single GPU texture.
function bake(rig,model,data){
  const {mesh,root,animations}=rig,sk=mesh.skeleton,mixer=new THREE.AnimationMixer(root)
  const offsets=sk.bones.length*16
  const arm=n=>/Arm|Shoulder|Hand|neck|Head/.test(n)
  const spine=root.getObjectByName('Spine01'),head=root.getObjectByName('Head')
  const grab=animations.find(a=>a.name===clips[1]).clone()
  grab.tracks=grab.tracks.filter(t=>arm(t.name))
  const reach=mixer.clipAction(grab)
  for(let i=0;i<clips.length;i++){
    const clip=animations.find(a=>a.name===clips[i])
    const action=mixer.clipAction(clip)
    action.reset().play();action.paused=true
    const pursuing=i===2||i===3
    if(pursuing){reach.reset().play();reach.paused=true;reach.weight=3.6}
    for(let j=0;j<=FRAMES;j++){
      const phase=i<4?j%FRAMES/FRAMES:j/FRAMES
      const f=i===6?phase*.84:phase
      action.time=f*clip.duration
      if(pursuing)reach.time=f*grab.duration
      mixer.update(0)
      if(pursuing){
        spine.rotateX(.28+.077*Math.sin(Math.PI*4*f))
        head.rotateX(-.24);head.rotateZ((model%2?.21:-.235)+.12*Math.sin(TAU*f))
      }
      root.updateMatrixWorld(true);sk.update()
      data.set(sk.boneMatrices,(model*rows+i*(FRAMES+1)+j)*offsets)
    }
    action.stop();reach.stop()
  }
  mixer.uncacheRoot(root);sk.dispose()
}
// Two strongest weights are sufficient on ensemble models. Renormalise
// after selection to avoid shrinking limbs at the elbow and knee.
function group(source,view,map,lod,head){
  const geo=source.geometry,attributes=geo.attributes
  const j=attributes.skinIndex,w=attributes.skinWeight
  const weights=new Float32Array(j.count*3)
  for(let i=0;i<j.count;i++){
    let a=0,b=1
    if(w.getComponent(i,a)<w.getComponent(i,b)){a=1;b=0}
    for(let k=2;k<4;k++){
      if(w.getComponent(i,k)>w.getComponent(i,a)){b=a;a=k}
      else if(w.getComponent(i,k)>w.getComponent(i,b))b=k
    }
    const x=w.getComponent(i,a),y=w.getComponent(i,b)
    weights[3*i]=j.getComponent(i,a);weights[3*i+1]=j.getComponent(i,b)
    weights[3*i+2]=y/(x+y||1)
  }
  geo.setAttribute('rigJoints',new THREE.BufferAttribute(weights,3))
  geo.deleteAttribute('skinIndex');geo.deleteAttribute('skinWeight')
  if(attributes.color){geo.setAttribute('dyed',attributes.color);geo.deleteAttribute('color')}
  const mat=view.material({sickCloth:{value:map},headBase:{value:head}})
  mat.defines.INFECTED=1
  if(lod>0)mat.defines.DISTANT=1
  const mesh=new THREE.InstancedMesh(geo,mat,MAX_INFECTED)
  mesh.frustumCulled=false;mesh.count=0
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  if(lod<2)mesh.layers.enable(1)
  if(lod===0)mesh.layers.enable(2)
  mesh.setColorAt(0,new THREE.Color(1,1,1))
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  view.scene.add(mesh)
  return mesh
}
export class Crowd{
  async init(view){
    if(this.bands)return
    const rigs=await Promise.all(library.map(loadRig))
    const joints=rigs[0].mesh.skeleton.bones.length
    const data=new Float32Array(joints*16*rows*rigs.length)
    for(const [i,rig] of rigs.entries()){
      if(rig.mesh.skeleton.bones.length!==joints)throw Error('Mismatched crowd bones')
      bake(rig,i,data)
    }
    const poses=new THREE.DataTexture(data,joints*4,rows*rigs.length,THREE.RGBAFormat,THREE.FloatType)
    poses.needsUpdate=true
    view.uniforms.poses={value:poses}
    view.depthMat.uniforms.poses=view.uniforms.poses
    this.bands=rigs.flatMap(rig=>{
      const head=rig.root.getObjectByName('Head').getWorldPosition(new THREE.Vector3())
      return rig.meshes.map((m,i)=>group(m,view,rig.mesh.material.map,i,head))
    })
    this.tint=[new THREE.Color(.94,.89,.81),new THREE.Color(.88,.82,.86),new THREE.Color(.81,.82,.8),new THREE.Color(.88,.89,.8),
      new THREE.Color(.59,.79,.77),new THREE.Color(.53,.58,.63),new THREE.Color(.81,.61,.53),new THREE.Color(.92,.66,.48)]
    this.m=new THREE.Matrix4();this.visible=[]
  }
  sync(view,g){
    const q=view.quality,origin=view.origin
    for(const m of this.bands)m.count=0
    const near=[8,12,18][q]**2,mid=[21,35,50][q]**2,limit=[74,94,118][q]**2
    const ahead=facing(g.camYaw),buffer=this.visible
    const cx=view.cam.position.x+origin[0],cz=view.cam.position.z+origin[1]
    buffer.length=0
    for(const z of g.enemies){
      const d=dist2(z.p,g.p)
      if(d>limit||!g.space.get(z.p))continue
      const depth=(z.p[0]-g.p[0])*ahead[0]+(z.p[1]-g.p[1])*ahead[1]
      if(depth< -10&&d>32**2)continue
      const dx=z.p[0]-cx,dz=z.p[1]-cz
      const cameraDistance=dx*dx+dz*dz
      const inView=dx*ahead[0]+dz*ahead[1]>=-.55
      buffer.push({z,d,depth,cameraDistance,priority:cameraDistance+(inView?0:450)+.23*d})
    }
    buffer.sort((a,b)=>a.priority-b.priority)
    this.visibleCount=0
    let detailed=0,hits=1
    for(const {z,d,cameraDistance} of buffer){
      const model=(z.model-1)%4
      const lod=cameraDistance<near&&detailed++<[15,32,54][q]?0:d<mid?1:2
      const b=this.bands[model*3+lod],i=b.count++
      this.visibleCount++
      let clip=z.speed>3.4?3:z.speed>1.45?2:z.speed>.12?1:0, f=z.phase/TAU
      if(clip===0)f+=g.time*.26
      if(z.attack>0){clip=4;f=1-z.attack}
      if(z.stagger>.02){clip=5;f=1-clamp(z.stagger/.63)}
      if(z.hp<=0){clip=6;f=z.fall}
      const frame=clamp((clip<4?f%1:f)*FRAMES,0,FRAMES-.0001)
      const row=model*rows+clip*(FRAMES+1)+Math.floor(frame)
      const scale=z.scale,y=g.space.ground(z.p),m=this.m
      m.makeRotationY(Math.PI-z.yaw)
      const a=m.elements
      a[0]*=scale;a[2]*=scale;a[5]*=scale;a[8]*=scale;a[10]*=scale
      // Two otherwise unused homogeneous matrix elements carry the pose.
      a[3]=row;a[7]=lod===0?frame%1:0
      a[12]=z.p[0]-origin[0];a[13]=y;a[14]=z.p[1]-origin[1]
      b.setMatrixAt(i,m)
      b.setColorAt(i,this.tint[z.model-1])
      if(d<144&&hits<10)view.uniforms.soles.value[hits++].set(a[12],y,a[14],1)
    }
    for(const b of this.bands){
      b.visible=b.count>0
      if(!b.count)continue
      b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true
    }
  }
}

