import {Mesh,Vector3 as V} from 'three'
import {Batch} from './mesh.js'
import {geometry} from './actors.js'
import {pieces} from './item-models/shapes.js'
import {supplies} from './item-models/supplies.js'

const steel=0x97a4a9,chrome=0xc1c8ce,iron=0x40454b,rubber=0x232632
const orange=0xe57821,red=0xbb3d2e,brass=0xdaa948
const forward=new V(0,0,1),axis=new V()

function handle(kind){
  const m=new Batch(),k=pieces(m),{box,rod}=k
  if(kind==='draw'){
    // Hang the inventory tin by its bail. Keep the hose below the
    // knuckles and turn the label towards the open side of the work.
    const a=-.86,c=Math.cos(a),s=Math.sin(a)
    supplies(m,{...k,box:(x,y,z,w,h,d,t)=>box(209+c*x-s*z,y-261,s*x+c*z,w,h,d,t,a)},'roadTin')
    for(const side of [-1,1]){
      const x=209+side*67
      rod([209+side*43,-109,0],[x,-78,0],7,steel)
      rod([x,-80,0],[x,0,0],7,chrome)
    }
    rod([137,0,0],[281,0,0],12,steel)
    rod([149,0,0],[269,0,0],19,rubber)
    rod([223,-88,-16],[223,-67,-16],13,brass)
    rod([223,-67,-16],[136,-66,-26],9,rubber)
    rod([138,-66,-26],[59,-77,-9],9,rubber)
    rod([57,-77,-9],[0,-37,0],9,rubber)
    rod([0,-44,0],[0,46,0],27,brass)
    rod([-197,16,0],[19,16,0],13,steel)
    rod([-193,16,0],[-69,16,0],19,rubber)
    for(const x of [-197,-74])rod([x,16,0],[x+8,16,0],23,orange)
    rod([0,0,-26],[0,0,31],32,iron)
    rod([0,0,-27],[0,0,-24],24,chrome)
  }else{
    const patch=kind==='patch',colour=patch?orange:red
    rod([-199,0,0],[199,0,0],13,steel)
    for(const side of [-1,1]){
      const span=(x,y,r,c)=>rod([side*x,0,0],[side*y,0,0],r,c)
      span(64,189,19,colour)
      span(187,202,21,rubber)
      span(63,73,23,rubber)
      for(let x=78;x<185;x+=17)span(x,x+4,20,iron)
      if(!patch)rod([side*73,0,0],[0,0,60],12,steel)
    }
    if(patch){
      rod([0,0,-35],[0,0,36],48,iron,48,8)
      rod([0,0,-39],[0,0,-35],39,steel)
      rod([0,0,-46],[0,0,-39],20,rubber,20,6)
      box(0,1,-49,9,21,7,orange)
    }else{
      box(0,-32,0,79,64,78,iron)
      box(0,-19,-43,42,38,10,steel)
    }
  }
  return m.bake()
}
function shaft(kind){
  const m=new Batch(),{rod,box}=pieces(m)
  const pump=kind==='draw',lever=kind==='strip'
  rod([0,0,0],[0,0,973],pump?16:19,pump?brass:steel,17,8)
  rod([0,0,30],[0,0,318],23,pump?iron:chrome,23,8)
  if(lever){
    rod([0,0,832],[0,0,964],24,iron,28,7)
    box(0,-34,965,64,68,70,steel)
  }else{
    rod([0,0,819],[0,0,957],28,pump?rubber:chrome,32,8)
    rod([0,0,951],[0,0,1000],33,pump?orange:iron,33,6)
  }
  return m.bake()
}

// Two session meshes per job, shared across avatars. The shaft pivots
// at the handle and varies in length with the panel and the pump stroke.
export class ServiceTools{
  cache=new Map()
  sync(view,pose){
    if(this.last)for(const m of this.last)m.visible=false
    if(!pose?.visible){this.last=null;return}
    const {kind,position,rotation,scale,socket}=pose
    if(!this.cache.has(kind)){
      const pair=[handle(kind),shaft(kind)].map(batch=>{
        const m=new Mesh(geometry(batch),view.mat)
        m.layers.enable(1);m.layers.enable(3)
        view.scene.add(m)
        return m
      })
      this.cache.set(kind,pair)
    }
    const [grip,bar]=this.last=this.cache.get(kind)
    grip.visible=bar.visible=true
    grip.position.copy(position)
    grip.quaternion.copy(rotation)
    grip.scale.set(1,scale,scale)
    axis.subVectors(socket,position)
    bar.position.copy(position)
    bar.scale.set(scale,scale,axis.length()*scale)
    bar.quaternion.setFromUnitVectors(forward,axis.normalize())
  }
}
