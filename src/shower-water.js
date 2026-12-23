import * as THREE from 'three'
import {random,hash} from './geo.js'
import {unitAt,switchedOff,poweredFloor} from './room-power.js'
import {showerRunning,sprayDuration,nozzles} from './shower.js'

// Keep drops in local metres. The only change on crossing a sector
// boundary is the translation of the one reusable line batch.
const capacity=384,gravity=9.81
function makeSpray(view){
  const shape=new THREE.BufferGeometry()
  const points=new THREE.BufferAttribute(new Float32Array(capacity*6),3)
  points.setUsage(THREE.DynamicDrawUsage)
  shape.setAttribute('position',points)
  shape.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1.1,0),1.34)
  const material=new THREE.LineBasicMaterial({color:0xd1edff,transparent:true,depthWrite:false})
  const mesh=new THREE.LineSegments(shape,material)
  mesh.renderOrder=3
  view.scene.add(mesh)
  return {mesh,points,jets:[]}
}

function fit(spray,tap){
  const r=random(hash(tap.id,237)),drop=tap.height-tap.drain-.012
  spray.tap=tap
  spray.jets.length=0
  spray.mesh.rotation.y=-Math.atan2(tap.u[1],tap.u[0])
  for(let i=0;i<capacity;i++){
    // Concentric rows of holes in the head. Faster drops cover a longer
    // streak in one exposure. At impact a short bounce replaces the jet.
    const [x,z]=nozzles[i%nozzles.length]
    const speed=r(1.72,2.83)
    const time=(Math.sqrt(speed*speed+2*gravity*drop)-speed)/gravity
    const period=time+r(.091,.182),spread=tap.bath?r(1.35,2.12):r(2.5,3.49)
    spray.jets.push({x,z,vx:x*spread,vz:z*spread+(tap.levelEntry?0:.196),
      speed,time,period,phase:r()*period,shutter:r(.012,.037),kick:r(.36,.724),side:r(-.32,.32)})
  }
}

export function syncShower(view,g){
  let spray=view.spray
  if(!showerRunning(g)){
    if(spray)spray.mesh.visible=false
    return
  }
  const {id,until}=g.shower
  if(spray?.tap?.id!==id){
    const tap=g.space.nearby(g.p,'fixtures',12,g.room).find(f=>f.type==='shower'&&f.id===id)
    if(!tap){
      if(spray)spray.mesh.visible=false
      return
    }
    spray??=view.spray=makeSpray(view)
    fit(spray,tap)
  }
  const {tap,mesh,points,jets}=spray,arr=points.array
  mesh.position.set(tap.head[0]-view.origin[0],tap.floor,tap.head[1]-view.origin[1])
  const age=sprayDuration+g.time-until
  const unit=unitAt(g.room,tap.p)
  const off=unit?g.unlit?.[unit.unit]||!poweredFloor(g,g.room.id):switchedOff(g,g.room)
  mesh.material.opacity=(off&&!g.torch?.164:.564)*Math.min(1,(until-g.time)*5)
  const count=view.quality===2?capacity:view.quality?264:144
  let k=0
  for(let i=0;i<count;i++){
    const {x,z,vx,vz,speed,time,period,phase,shutter,kick,side}=jets[i]
    const t=(age+phase)%period
    if(t>age)continue
    const after=t-time
    if(after>0){
      if(after>=2*kick/gravity)continue
      for(let j=0;j<2;j++){
        const u=j?after:Math.max(0,after-shutter*.54)
        arr[k++]=x+vx*time+side*u
        arr[k++]=tap.drain+.012+u*(kick-gravity*.5*u)
        arr[k++]=z+vz*time+u*vx
      }
    }else{
      for(let j=0;j<2;j++){
        const u=j?t:Math.max(0,t-shutter)
        arr[k++]=x+vx*u
        arr[k++]=tap.height-u*(speed+gravity*.5*u)
        arr[k++]=z+vz*u
      }
    }
  }
  mesh.visible=k>0
  mesh.geometry.setDrawRange(0,k/3)
  points.needsUpdate=true
}
export function clearShower(view){
  if(!view.spray)return
  const {mesh}=view.spray
  mesh.removeFromParent()
  mesh.geometry.dispose()
  mesh.material.dispose()
  view.spray=null
}
