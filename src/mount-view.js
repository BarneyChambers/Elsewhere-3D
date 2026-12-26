import {Group,Mesh,Quaternion,Vector3} from 'three'
import {geometry} from './actors.js'
import {flashesAllowed} from './display-options.js'
import {Batch,T} from './mesh.js'
import {mountLayout} from './mount-layout.js'

const iron=0x393e3b,blued=0x242a2b,steel=0x838d88,olive=0x616851,amber=0xe8ac43
const pair=[-1,1]
const box=(m,x,y,z,w,h,d,c,t=T.metal)=>m.box([x,z],y,w,h,d,c,t,[1,0],true)
const tube=(m,a,b,r,c,s=8,y=0,z=0)=>m.beam([a,y,z],[b,y,z],r,c,T.metal,s,r,'both')

// The shield, sights and feed box turn on the bearing. The inner cradle
// pitches separately, keeping the supply box out of the barrel's path.
function bearing(air){
  const m=new Batch(),h=air?.13:-.24
  m.pole([0,0],h,.105,air?.2:.35,iron,T.metal,12,air?.23:.386,'both')
  for(const s of pair){
    const z=s*(air?.179:.215)
    box(m,0,air?-.021:-.17,z,.22,.19,.075,olive)
    m.beam([0,0,z],[0,0,z+.074*s],.116,iron,T.metal,8,.082,'both')
    box(m,0,-.02,z+.082*s,.093,.04,.019,steel)
  }
  if(!air){
    // Two cheek plates leave a slot down the centre for full depression.
    for(const s of pair){
      const z=s*.35
      box(m,.145,-.151,z,.084,.398,.409,olive)
      box(m,.145,.247,z,.095,.025,.421,steel)
      box(m,.19,-.14,z,.012,.038,.361,iron)
      for(const b of pair)box(m,.19,.177,z+b*.14,.021,.034,.034,steel)
    }
    box(m,-.139,-.16,-.382,.387,.29,.264,0x515641)
    box(m,-.139,.13,-.382,.408,.037,.283,iron)
    box(m,-.34,-.037,-.382,.017,.068,.146,amber)
    box(m,-.026,-.047,.382,.443,.256,.25,iron)
    tube(m,.182,.226,.109,blued,9,.081,.382)
    tube(m,.224,.236,.081,0x417883,8,.081,.382)
    box(m,-.19,.211,.382,.086,.047,.097,blued)
  }
  return geometry(m.bake())
}

function cannon({barrel:end,pod},detail){
  const m=new Batch()
  if(!detail){
    box(m,0,-.146,0,.56,.31,pod?.414:.877,olive)
    tube(m,.24,end,pod?.087:.065,iron,5)
  }else if(pod){
    tube(m,-.173,.217,.147,iron,10)
    tube(m,.134,.282,.129,steel,9)
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3
      tube(m,.248,end,.036,blued,6,.061*Math.sin(a),.061*Math.cos(a))
    }
    for(const x of [.326,.749,.942])tube(m,x,x+.053,.111,iron,9)
    tube(m,.737,.761,.112,amber,9)
  }else{
    box(m,-.059,-.112,0,.704,.237,.229,blued)
    box(m,-.029,.125,0,.547,.035,.167,steel)
    box(m,-.167,.16,0,.168,.05,.103,iron)
    box(m,-.421,-.059,0,.056,.12,.203,olive)
    tube(m,.281,end-.188,.049,blued)
    tube(m,.297,.863,.089,iron,9)
    for(const x of [.33,.731,.863,1.301])tube(m,x,x+.053,.094,steel)
    for(let i=0;i<5;i++)for(const s of pair)box(m,.413+i*.062,-.03,s*.088,.035,.06,.013,0x151918)
    tube(m,end-.218,end-.052,.078,iron)
    tube(m,end-.084,end,.088,steel)
    tube(m,end-.012,end+.002,.061,0x151918)
  }
  return geometry(m.bake())
}

function flare(){
  const m=new Batch()
  m.beam([-.051,0,0],[.544,0,0],.141,0xffefba,T.light,7,.012,'both')
  for(const s of pair){
    m.beam([0,0,0],[.26,.264*s,0],.089,0xffb04a,T.light,4,.012)
    m.beam([0,0,0],[.35,0,.279*s],.082,0xffcd68,T.light,4,.012)
  }
  return geometry(m.bake())
}

// Geometry is immutable and shared by every instance of each fitting.
const models=new Map()
let burst
export class MountView{
  roll=0
  speed=0
  constructor(parent,v,material){
    const layout=mountLayout(v),air=!!layout.pod
    if(!models.has(air))models.set(air,{bearing:bearing(air),fine:cannon(layout,true),far:cannon(layout,false)})
    this.model=models.get(air)
    const mesh=geo=>{
      const part=new Mesh(geo,material)
      part.layers.enable(1);part.layers.enable(2)
      parent.add(part)
      return part
    }
    this.parent=parent
    this.axis=new Vector3()
    this.inverse=new Quaternion()
    this.base=mesh(this.model.bearing)
    this.barrel=mesh(this.model.fine)
    this.flash=new Mesh(burst??=flare(),material)
    this.flash.visible=false
    parent.add(this.flash)
  }
  hide(){
    this.base.visible=this.barrel.visible=this.flash.visible=false
  }
  sync(v,settings,detail,pose=v,dt=0){
    const {pivot,barrel,pod}=mountLayout(v),aim=pose.mount??v.mount
    const yaw=aim?.yaw??pose.yaw,pitch=aim?.pitch??0,c=Math.cos(pitch)
    // Aim is world-space, even while the suspension tilts or the pilot banks.
    const axis=this.axis.set(Math.sin(yaw)*c,-Math.sin(pitch),-Math.cos(yaw)*c)
    axis.applyQuaternion(this.inverse.copy(this.parent.quaternion).invert())
    const az=Math.atan2(-axis.z,axis.x),el=Math.atan2(axis.y,Math.hypot(axis.x,axis.z))
    const pulse=Math.min(1,(aim?.flash||0)/.07),rocket=pod&&aim?.heavy
    const kick=rocket||settings?.motion===false?0:pulse*(pod?.056:.092)
    // Let the three rotary tubes coast briefly after the trigger lifts.
    // Rolling around the bore leaves the stabilised firing axis unchanged.
    if(pod&&settings?.motion!==false){
      this.speed=pulse>0&&!rocket?19:Math.max(0,this.speed-82*dt)
      this.roll=(this.roll+Math.min(.77,this.speed*dt))%(Math.PI*2)
    }
    this.base.visible=detail
    this.base.position.fromArray(pivot)
    this.base.rotation.y=az
    this.barrel.visible=true
    this.barrel.geometry=detail?this.model.fine:this.model.far
    this.barrel.rotation.set(this.roll,az,el,'YZX')
    this.barrel.position.fromArray(pivot).addScaledVector(axis,-kick)
    const flash=this.flash
    flash.visible=pulse>0&&flashesAllowed(settings)
    if(!flash.visible)return
    flash.scale.setScalar((rocket?1.85:1)*(.61+.39*pulse))
    if(rocket){
      flash.position.set(pod[0],pod[1],aim.side<0?-pod[2]:pod[2])
      flash.quaternion.identity()
    }else{
      flash.position.copy(this.barrel.position).addScaledVector(axis,barrel)
      flash.quaternion.copy(this.barrel.quaternion)
    }
  }
}

// Cars are batched. Keep just the independently articulated parts in a
// small pool whose transforms follow the same floating origin and LOD.
export class CarrierMounts{
  slots=[]
  count=0
  add(view,v,matrix,detail,pose=v){
    const i=this.count++
    let slot=this.slots[i]
    if(!slot){
      const root=new Group()
      slot=this.slots[i]=new MountView(root,v,view.mat)
      view.scene.add(root)
    }
    const root=slot.parent
    root.visible=true
    root.position.setFromMatrixPosition(matrix)
    root.quaternion.setFromRotationMatrix(matrix)
    slot.sync(v,view.settings,detail,pose)
  }
  finish(){
    for(let i=this.count;i<this.slots.length;i++)this.slots[i].parent.visible=false
    this.count=0
  }
}
