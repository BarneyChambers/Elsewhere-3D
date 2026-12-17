import {FittingRoom} from './wardrobe/live.js'
import * as THREE from 'three'
import {uploadInstances} from './instance-upload.js'
import {carRotation} from './driver.js'
import {coachPlan} from './coach/plan.js'
import {dist2,hash,roll} from './geo.js'

// Reuse the four town outfits, their three detail meshes and the survivor's
// healthy locomotion. Retarget rotations only so each body's proportions
// survive. A seated pose is relative to the hips, not the floor.
const frames=24,stride=frames+1,seat=stride*2,rows=seat+1
const capacity=100
function townPoses({root,mesh},clips){
  const sk=mesh.skeleton,mixer=new THREE.AnimationMixer(root)
  const hips=root.getObjectByName('Hips'),anchor=new THREE.Vector3()
  const data=new Float32Array(sk.bones.length*16*rows)
  const standing=hips.position.clone()
  for(const [index,name] of ['walk','Idle_Loop','Driving_Loop'].entries()){
    const clip=clips[name].clone()
    clip.tracks=clip.tracks.filter(t=>t.name.endsWith('.quaternion')||t.name==='Hips.position')
    const action=mixer.clipAction(clip)
    const driver=index===2
    action.play();action.paused=true
    let base
    for(let i=0;i<(driver?1:stride);i++){
      action.time=clip.duration*(i%frames)/frames
      mixer.update(0)
      // Cancel forward drift while keeping the vertical gait and sway.
      base??=hips.position.clone()
      const old=hips.position.clone()
      hips.position.sub(base).add(standing)
      root.updateMatrixWorld(true)
      sk.update()
      const at=(index*stride+i)*sk.boneMatrices.length
      data.set(sk.boneMatrices,at)
      if(driver){
        anchor.setFromMatrixPosition(hips.matrixWorld)
        for(let j=at;j<at+sk.boneMatrices.length;j+=16){
          data[j+12]-=anchor.x;data[j+13]-=anchor.y;data[j+14]-=anchor.z
        }
      }
      hips.position.copy(old)
    }
    action.stop()
  }
  mixer.uncacheRoot(root)
  const poses=new THREE.DataTexture(data,sk.bones.length*4,rows,THREE.RGBAFormat,THREE.FloatType)
  poses.needsUpdate=true
  return poses
}

function citizens(view,source,poses,lod){
  const geometry=new THREE.BufferGeometry(),attrs=source.geometry.attributes
  // The clean meshes have no garment overlays. Re-normalise the two
  // strongest influences so elbows and knees do not shrink on a bend.
  const {skinIndex:j,skinWeight:w}=attrs
  const pair=new Float32Array(j.count*4)
  for(let i=0;i<j.count;i++){
    let a=0,b=1
    if(w.getComponent(i,a)<w.getComponent(i,b)){a=1;b=0}
    for(let k=2;k<4;k++){
      if(w.getComponent(i,k)>w.getComponent(i,a)){b=a;a=k}
      else if(w.getComponent(i,k)>w.getComponent(i,b))b=k
    }
    const x=w.getComponent(i,a),y=w.getComponent(i,b)
    pair[i*4]=j.getComponent(i,a);pair[i*4+1]=j.getComponent(i,b)
    pair[i*4+2]=y/(x+y||1)
  }
  for(const name of ['position','normal','uv'])if(attrs[name])geometry.setAttribute(name,attrs[name])
  if(attrs.color)geometry.setAttribute('dyed',attrs.color)
  geometry.setIndex(source.geometry.index)
  geometry.setAttribute('rigJoints',new THREE.BufferAttribute(pair,4))
  geometry.setAttribute('crossPose',new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2))
  const material=view.material({poses:{value:poses},coat:{value:source.material.map}})
  material.defines.CITIZEN=1
  if(lod&&geometry.attributes.dyed)material.defines.DISTANT=1
  const batch=new THREE.InstancedMesh(geometry,material,capacity)
  batch.count=0;batch.frustumCulled=false
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  batch.setColorAt(0,new THREE.Color(1,1,1))
  batch.instanceColor.setUsage(THREE.DynamicDrawUsage)
  if(!lod)batch.layers.enable(1)
  view.scene.add(batch)
  return batch
}

export class StreetActors{
  constructor(view,rigs){
    this.fittings=new FittingRoom(view,rigs,false)
    this.bands=rigs.flatMap(rig=>{
      const poses=townPoses(rig,view.player.clips)
      return rig.meshes.map((mesh,j)=>citizens(view,mesh,poses,j))
    })
    this.frame=new THREE.Matrix4()
    this.seated=new THREE.Matrix4().makeRotationY(Math.PI/2)
    this.euler=new THREE.Euler()
    this.scale=new THREE.Vector3()
    this.point=new THREE.Vector3()
    this.colour=new THREE.Color()
  }
  sync(view,g,n){
    this.fittings?.begin()
    for(const b of this.bands)b.count=b.fittedCount=0
    const q=view.quality,traffic=g.traffic
    const near=[13,19,24][q]**2,mid=[25,42,56][q]**2,far=[54,84,118][q]**2
    const m=this.frame,origin=view.origin
    const show=(body,driver)=>{
      const d=dist2(g.p,body.p)
      if(d>far||driver&&(body.parked||d>mid))return
      const v=traffic.pose(body),seed=hash(v.id,g.seedInt)
      const model=seed%4,lod=d<near?0:d<mid?1:2
      const b=this.bands[model*3+lod]
      if(!b||b.count>=capacity)return
      let frame
      if(driver){
        const cabin=coachPlan(v)
        m.makeRotationFromEuler(carRotation(v,this.euler))
        this.point.fromArray(cabin.hip).applyMatrix4(m)
        this.point.x+=v.p[0]-origin[0]
        this.point.y+=v.y+(v.ride||0)
        this.point.z+=v.p[1]-origin[1]
        const fit=Math.min(1,(cabin.roof-cabin.hip[1]-.04)/.88)
        m.multiply(this.seated).scale(this.scale.set(.96,fit,.96)).setPosition(this.point)
        frame=seat
      }else{
        const scale=.954+roll(seed,52)*.09
        m.makeRotationY(Math.PI-v.yaw).scale(this.scale.setScalar(scale))
        m.setPosition(v.p[0]-origin[0],v.y,v.p[1]-origin[1])
        const phase=roll(seed,57)
        frame=v.v>.09?(phase+v.travel/(1.46*scale))%1*frames:stride+(phase+g.time*.31)%1*frames
        if(n<10&&d<15**2)view.uniforms.soles.value[n++].set(m.elements[12],v.y,m.elements[14],1)
      }
      const a=m.elements,i=b.count++
      a[3]=Math.floor(frame);a[7]=frame-a[3];a[11]=0;a[15]=1
      b.setMatrixAt(i,m)
      if(!driver)this.fittings?.show(g,body,model,lod,b,i,m)
      const light=driver?.76:1
      b.setColorAt(i,this.colour.setRGB(light*(.84+.26*roll(seed,21)),light*(.87+.2*roll(seed,22)),light*(.84+.25*roll(seed,23))))
    }
    if(traffic){
      for(const car of traffic.cars.values())show(car,true)
      for(const person of traffic.people.values())show(person,false)
    }
    for(const b of this.bands){
      b.visible=b.count>b.fittedCount
      if(!b.count)continue
      uploadInstances(b.instanceMatrix,b.count)
      uploadInstances(b.instanceColor,b.count)
    }
    return n
  }
}
