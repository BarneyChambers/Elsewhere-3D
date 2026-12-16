import {DynamicDrawUsage,InstancedMesh,Matrix4,Vector3} from 'three'
import {uploadInstances} from './instance-upload.js'
import {geometry} from './actors.js'
import {Batch,T} from './mesh.js'
import {fittings} from './infected-body.js'
import {bags} from './infected-gear.js'

// The two anchor points lie on the same shirt sections as the straps.
// The case itself stays rigid while the woven harness follows the cloth.
const mounts=fittings.map(({sx:width,sz:depth,z0,waist,rise})=>{
  const lower=new Vector3(0,waist+rise*.156,z0-depth*126).multiplyScalar(.001)
  const upper=new Vector3(0,waist+rise*.8+36,z0-depth*141).multiplyScalar(.001)
  return {lower,upper,width,depth,height:lower.distanceTo(upper)/.354}
})

// A tucked messenger flap or a canvas shell, two pockets, leather pulls
// and a rolled bed. Seat the canvas at z = -.113 in the fitting frame.
function pack(key){
  const large=key==='ruck',satchel=key==='satchel'
  const b=new Batch(),cloth=large?0x474a36:satchel?0x79502f:0x9e672d
  const flap=large?0x606141:satchel?0x98693b:0xaf7934
  const edge=0x392e24,brass=0xad864e
  const centre=satchel?.091:0
  function panel(x,z,width,depth,base,height,color){
    let last
    for(const [t,r] of [[0,0],[.022,.81],[.124,1],[.792,.97],[.963,.79],[1,0]]){
      const row=[]
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6
        const side=n=>Math.sign(n)*Math.sqrt(Math.abs(n))*r
        row.push([x+width*side(Math.cos(a)),base+t*height,z+depth*side(Math.sin(a))])
      }
      if(last)for(let j=0;j<12;j++){
        const k=(j+1)%12
        if(!r)b.tri(last[j],row[j],last[k],color,T.cloth,.13,.12)
        else if(t===.022)b.tri(last[j],row[j],row[k],color,T.cloth,.13,.12)
        else b.quad(last[j],row[j],row[k],last[k],color,T.cloth,.13,.22,null,j*.13,t)
      }
      last=row
    }
  }
  const top=large?1.336:satchel?1.166:1.277
  const width=large?.164:satchel?.148:.134
  const depth=large?.105:satchel?.062:.09
  const back=-.099-2*depth
  panel(centre,-.099-depth,width,depth,.915,top-.915,cloth)
  panel(centre,-.099-depth,width+.006,depth+.009,top-.121,.127,flap)
  if(!satchel){
    panel(0,back-.022,.099,.044,.938,.176,flap)
    b.box([0,back-.066],1.064,.158,.007,.008,edge,T.cloth)
    b.box([.053,back-.072],1.048,.009,.025,.008,brass,T.metal)
    for(const side of [-1,1])panel(side*width,-.112-depth,.026,.062,.951,.173,cloth)
  }
  for(const side of [-1,1]){
    const x=centre+side*(satchel?.084:.067)
    b.box([x,back-.009],top-.163,.018,.131,.014,edge,T.cloth)
    b.box([x,back-.019],top-.121,.034,.03,.012,brass,T.metal)
    b.box([x,back-.026],top-.115,.021,.018,.008,edge,T.cloth)
    if(satchel)b.beam([centre+side*.132,1.106,-.159],[centre+side*.141,1.149,-.149],.009,brass,T.metal,6)
    if(large){
      b.beam([side*.138,.92,-.126],[side*.138,1.376,-.126],.009,edge,T.metal,6)
      b.beam([x-.014,top+.051,-.217],[x+.014,top+.051,-.217],.075,edge,T.cloth,12)
    }
  }
  if(large)b.beam([-.208,top+.051,-.217],[.208,top+.051,-.217],.071,0x947855,T.cloth,12,.071,true)
  return geometry(b.bake())
}

// One instanced draw per bag type. Use the same frame interpolation,
// transition and orientation as the wearer, including falls and recovery.
export class InfectedPacks{
  constructor(view,live,capacity){
    this.live=live
    this.joints=live.rigs.map(r=>{
      const at=key=>r.joints.findIndex(b=>b.name===key)
      const spine=at('Spine02')<0?at('Spine01'):at('Spine02')
      return {spine:spine*16,neck:(at('neck')<0?spine:at('neck'))*16}
    })
    this.pose=new Matrix4();this.world=new Matrix4();this.mount=new Matrix4()
    this.neck=new Matrix4()
    this.axis=new Vector3();this.rise=new Vector3();this.back=new Vector3()
    this.low=new Vector3();this.high=new Vector3();this.tip=new Vector3()
    this.meshes=new Map()
    for(const key of bags){
      const geo=pack(key)
      const m=new InstancedMesh(geo,view.trimMat,capacity)
      m.instanceMatrix.setUsage(DynamicDrawUsage)
      m.layers.enable(1)
      m.count=0;m.visible=false;m.frustumCulled=false
      this.meshes.set(key,m)
      view.scene.add(m)
    }
  }
  begin(){
    for(const mesh of this.meshes.values())mesh.count=0
  }
  sample(pose,offset,a,cross,i){
    const {texture,stride}=this.live,data=texture.image.data
    const first=a[3]*stride+offset
    const source=cross.getX(i),whole=Math.floor(source),fraction=source-whole
    const other=whole*stride+offset,blend=cross.getY(i)
    pose.fromArray(data,first)
    if(a[7]>.001||blend>.001)for(let k=0;k<16;k++){
      let v=pose.elements[k]
      if(a[7]>.001)v+=(data[first+stride+k]-v)*a[7]
      if(blend>.001){
        let old=data[other+k]
        if(fraction>.001)old+=(data[other+stride+k]-old)*fraction
        v+=(old-v)*blend
      }
      pose.elements[k]=v
    }
  }
  add(key,model,m,cross,i){
    const mesh=this.meshes.get(key),a=m.elements
    if(!mesh||a[15]<=0)return
    const joints=this.joints[model],fit=mounts[model]
    const {pose,neck,axis,rise,back,low,high,tip,mount}=this
    this.sample(pose,joints.spine,a,cross,i)
    this.sample(neck,joints.neck,a,cross,i)
    low.copy(fit.lower).applyMatrix4(pose)
    high.copy(fit.upper).applyMatrix4(pose)
    tip.copy(fit.upper).applyMatrix4(neck)
    high.lerp(tip,.6543)
    rise.subVectors(high,low).normalize()
    axis.setFromMatrixColumn(pose,0).lerp(tip.setFromMatrixColumn(neck,0),.39)
    back.crossVectors(axis,rise).normalize()
    axis.crossVectors(rise,back).normalize()
    mount.makeBasis(axis.multiplyScalar(fit.width),rise.multiplyScalar(fit.height),back.multiplyScalar(fit.depth))
    low.addScaledVector(rise,-.945).addScaledVector(back,.113)
    mount.setPosition(low)
    const world=this.world.copy(m),w=world.elements
    w[3]=w[7]=w[11]=0;w[15]=1
    world.multiply(mount)
    // Collapse the bag into the torso through the same haze as the host.
    if(a[15]<1){
      const k=Math.sqrt(a[15])
      for(let j=0;j<3;j++){
        w[j+12]+=(1-k)*1.17*w[j+4]
        w[j]*=k;w[j+4]*=k;w[j+8]*=k
      }
    }
    w[15]=2 // rigid Batch instance in the shared world and depth shaders
    mesh.setMatrixAt(mesh.count++,world)
  }
  flush(){
    for(const mesh of this.meshes.values()){
      mesh.visible=mesh.count>0
      if(mesh.visible)uploadInstances(mesh.instanceMatrix,mesh.count)
    }
  }
}
