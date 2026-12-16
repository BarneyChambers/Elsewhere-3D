import {DynamicDrawUsage,InstancedMesh,Matrix4} from 'three'
import {uploadInstances} from './instance-upload.js'
import {geometry} from './actors.js'
import {Batch,T} from './mesh.js'
import {satchelMesh} from './outerwear.js'
import {bags} from './infected-gear.js'

// Fit the same straps to the four source bodies, in crowd.library order.
// Width, height, depth, shoulder line and the offset of the spine.
const fittings=[
  [.99,1,1.035,1.44,-.034],[.89,.903,1.08,1.281,-.007],
  [1.08,1.071,1.23,1.444,-.05],[1.06,1.034,1.095,1.474,-.004]
].map(([x,y,z,h,d])=>new Matrix4().makeScale(x,y,z).setPosition(0,h-1.365*y,d)
  // Angle the harness into the lumbar curve while the shoulders hunch.
  .multiply(new Matrix4().makeTranslation(0,1.3,-.113))
  .multiply(new Matrix4().makeRotationX(-.193))
  .multiply(new Matrix4().makeTranslation(0,-1.3,.113)))

// The player's packs have over six thousand triangles each. A cloth shell,
// pocket, folded webbing and roll keep the silhouette at crowd scale.
function pack(large){
  const b=new Batch(),cloth=large?0x626443:0xce8325,flap=large?0x868357:0xe8a436
  const edge=0x352d24,brass=0xc79b5a
  function panel(z,width,depth,base,height,color){
    let last
    for(const [t,r] of [[0,0],[.022,.81],[.124,1],[.792,.97],[.963,.79],[1,0]]){
      const row=[]
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6
        const side=n=>Math.sign(n)*Math.sqrt(Math.abs(n))*r
        row.push([width*side(Math.cos(a)),base+t*height,z+depth*side(Math.sin(a))])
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
  const top=large?1.406:1.313
  panel(-.222,large?.184:.157,.121,.88,top-.88,cloth)
  panel(-.235,large?.193:.162,.128,top-.146,.151,flap)
  panel(-.357,.12,.041,.923,.207,flap)
  b.box([0,-.399],1.063,.214,.009,.009,edge,T.cloth)
  b.box([.073,-.405],1.037,.013,.034,.008,brass,T.metal)
  for(const side of [-1,1]){
    const x=side*.084
    // Load-bearing straps wrap over the shoulder, down the chest, then
    // back under the arms. Two narrow leather pulls cinch the lid.
    let prev
    for(const [u,y,z] of [[.092,1.23,-.178],[.1,1.335,-.115],[.103,1.374,-.047],
      [.114,1.372,.048],[.116,1.304,.113],[.109,1.224,.157],[.111,1.18,.161],
      [.124,1.113,.145],[.168,1.054,.077],[.175,1.004,-.049],[.112,.959,-.194]]){
      const w=y>1.114?.021:.015
      const row=[[side*(u-w),y,z],[side*(u+w),y,z]]
      if(prev)b.quad(...prev,row[1],row[0],y===1.18?brass:edge,T.cloth,.08,.18)
      prev=row
    }
    b.box([x,-.361],top-.18,.024,.153,.014,edge,T.cloth)
    b.box([x,-.375],top-.121,.042,.035,.014,brass,T.metal)
    b.box([x,-.384],top-.114,.027,.021,.009,edge,T.cloth)
    if(large){
      b.beam([side*.164,.9,-.125],[side*.164,1.489,-.125],.012,edge,T.metal,6)
      b.beam([x-.017,top+.073,-.243],[x+.017,top+.073,-.243],.105,edge,T.cloth,12)
    }
  }
  if(large)b.beam([-.235,top+.073,-.243],[.235,top+.073,-.243],.102,0xb69a69,T.cloth,12,.102,true)
  return geometry(b.bake())
}

// One instanced draw per bag type. Read just Spine01 from the same atlas
// and frame blend as the skinned body, including falls and recovery poses.
export class InfectedPacks{
  constructor(view,live,capacity){
    this.live=live
    this.joints=live.rigs.map(r=>16*r.joints.findIndex(b=>b.name==='Spine01'))
    this.pose=new Matrix4();this.world=new Matrix4()
    this.meshes=new Map()
    for(const key of bags){
      const geo=key==='satchel'?satchelMesh('infected'):pack(key==='ruck')
      if(key==='satchel')geo.translate(0,.028,-.009)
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
  add(key,model,m,cross,i){
    const mesh=this.meshes.get(key),a=m.elements
    if(!mesh||a[15]<=0)return
    const {texture,stride}=this.live,data=texture.image.data
    const offset=this.joints[model],first=a[3]*stride+offset
    const source=cross.getX(i),whole=Math.floor(source),fraction=source-whole
    const other=whole*stride+offset,blend=cross.getY(i)
    const pose=this.pose.fromArray(data,first)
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
    const world=this.world.copy(m),w=world.elements
    w[3]=w[7]=w[11]=0;w[15]=1
    world.multiply(pose).multiply(fittings[model])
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
