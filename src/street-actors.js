import {selectedQuality} from './display-options.js'
import {identity} from './wardrobe/identity.js'
import {FittingRoom} from './wardrobe/live.js'
import * as THREE from 'three'
import {uploadInstances} from './instance-upload.js'
import {carRotation} from './driver.js'
import {coachPlan} from './coach/plan.js'
import {dist2,hash,roll,clamp} from './geo.js'

// Reuse the four town outfits, their three detail meshes and the survivor's
// healthy locomotion. Retarget rotations only so each body's proportions
// survive. A seated pose is relative to the hips, not the floor.
const frames=24,stride=frames+1,seat=stride*2
const samples=[['Driving_Loop',0],['Jump_Loop',.2],['Crouch_Fwd_Loop',.2],['Death01',.999],
  ['Pistol_Aim_Neutral',.1],['Pistol_Shoot',.16],['Interact',.42],['Punch_Jab',.41],['Hit_Chest',.23],
  ['OverhandThrow',.34],['Sword_Regular_A',.55],['Pistol_Idle_Loop',.33]]
// A few keys interpolated in the existing pose texture keep distant vaults
// and chair transfers legible without a per-character skeleton or draw.
const keys=7,climb=seat+samples.length,enter=climb+keys,leave=enter+keys,rest=leave+keys,rows=rest+1
const clipsToBake=[['walk',0,stride],['Idle_Loop',0,stride],...samples,
  ['ClimbUp_1m',0,keys],['Sitting_Enter',0,keys],['Sitting_Exit',0,keys],['Sitting_Idle_Loop',.33]]
const capacity=256
function townPoses({root,mesh},clips){
  const sk=mesh.skeleton,mixer=new THREE.AnimationMixer(root)
  const hips=root.getObjectByName('Hips'),anchor=new THREE.Vector3()
  const data=new Float32Array(sk.bones.length*16*rows)
  const standing=hips.position.clone()
  let neutral,row=0
  for(const [name,phase,count=1] of clipsToBake){
    const clip=clips[name].clone()
    clip.tracks=clip.tracks.filter(t=>t.name.endsWith('.quaternion')||t.name==='Hips.position')
    const action=mixer.clipAction(clip)
    const driver=row===seat
    action.play();action.paused=true
    let base
    for(let i=0;i<count;i++,row++){
      action.time=clip.duration*(count===1?phase:row<seat?(i%frames)/frames:Math.min(.999,i/(count-1)))
      mixer.update(0)
      // Cancel forward drift while keeping the vertical gait and sway.
      base??=hips.position.clone()
      if(row===stride)neutral=hips.position.y
      const old=hips.position.clone()
      hips.position.sub(base).add(standing)
      // A single sampled crouch or death still needs its pelvis drop.
      if(row>seat)hips.position.set(standing.x,standing.y+old.y-neutral,standing.z)
      root.updateMatrixWorld(true)
      sk.update()
      const at=row*sk.boneMatrices.length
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
  sync(view,g,n,peers){
    this.omitted=this.peersOmitted=0
    this.fittings?.begin()
    for(const b of this.bands)b.count=b.fittedCount=0
    const q=view.quality,traffic=g.traffic
    const near=[13,19,24][q]**2,mid=[25,42,56][q]**2
    const far=[54,84,118][selectedQuality(view)]**2
    const m=this.frame,origin=view.origin
    const show=(body,driver)=>{
      const d=dist2(g.p,body.p)
      if(d>far||driver&&(body.parked||d>mid))return
      const v=traffic.pose(body),seed=hash(v.id,g.seedInt)
      const model=seed%4,lod=d<near?0:d<mid?1:2
      const b=this.bands[model*3+lod]
      if(!b||b.count>=capacity){this.omitted++;return}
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
      b.geometry.attributes.crossPose.setXY(i,0,0)
      if(!driver)this.fittings?.show(g,body,model,lod,b,i,m)
      const light=driver?.76:1
      b.setColorAt(i,this.colour.setRGB(light*(.84+.26*roll(seed,21)),light*(.87+.2*roll(seed,22)),light*(.84+.25*roll(seed,23))))
    }
    // Distant teammates share the healthy skinning palette with traffic.
    // Stable stride and identity survive a quality change or origin shift.
    if(peers)for(const entry of peers){
      const a=entry.sample
      const model=a.outfit==='female-mechanic'?1:a.outfit==='fisherman'?3:0
      const lod=entry.distance<mid?1:2,b=this.bands[model*3+lod]
      if(!b||b.count>=capacity){this.peersOmitted++;continue}
      const s=a.seat
      const frame=a.dead?seat+3:a.vault?climb+clamp(a.vault.progress)*(keys-1):
        s?.phase==='enter'?enter+clamp(s.time)*(keys-1):s?.phase==='exit'?leave+clamp(s.time/.84)*(keys-1):
        s?.phase==='idle'?rest:a.air?seat+1:a.crouch?seat+2:a.speed>.1?entry.phase*frames:
        stride+g.time*.31%1*frames
      m.makeRotationY(Math.PI-a.yaw)
      m.setPosition(a.p[0]-origin[0],a.y,a.p[1]-origin[1])
      if(s?.weight){
        // The authoritative feet stay in the aisle while the pelvis moves
        // back onto the cushion. Match the detailed rig's local axes.
        this.point.set(s.across,s.seat.y-a.y-.46,s.seat.depth*.5-.13-s.depth)
          .multiplyScalar(s.weight).applyMatrix4(m)
        m.setPosition(this.point)
      }
      const e=m.elements,i=b.count++
      e[3]=Math.floor(frame);e[7]=frame-e[3];e[11]=0;e[15]=1
      b.setMatrixAt(i,m);b.setColorAt(i,this.colour.setRGB(.86,1,1))
      const phase=a.kit?.[3]
      const overlay=a.dead||a.air||a.vault||s?0:a.stagger?8:a.reach?6:a.fist?7:
        phase==='toss'?9:phase==='shot'&&a.kit[4]<.15?5:phase==='load'?11:
        phase&&phase!=='idle'&&phase!=='shot'?10:a.focus&&a.kit?4:0
      b.geometry.attributes.crossPose.setXY(i,seat+overlay,!overlay?0:a.crouch?.24:a.speed>.1?.43:.93)
      if(entry.dna!==a.dna){
        entry.dna=a.dna
        entry.identity=a.dna?identity(a.dna):null
      }
      const clothes=a.wardrobe??entry.identity?.state
      if(clothes)this.fittings.show(g,a,model,lod,b,i,m,clothes,entry.identity?.traits)
    }
    if(traffic){
      if(traffic.people.size+traffic.cars.size<=capacity){
        for(const car of traffic.cars.values())show(car,true)
        for(const person of traffic.people.values())show(person,false)
      }else{
        const list=this.candidates??=[]
        for(const person of traffic.people.values())list.push({body:person,d:dist2(g.p,person.p)})
        for(const car of traffic.cars.values())list.push({body:car,d:dist2(g.p,car.p),driver:true})
        list.sort((a,b)=>a.d-b.d)
        for(const entry of list)show(entry.body,!!entry.driver)
        list.length=0
      }
    }
    for(const b of this.bands){
      b.visible=b.count>b.fittedCount
      if(!b.count)continue
      uploadInstances(b.instanceMatrix,b.count)
      uploadInstances(b.instanceColor,b.count)
      uploadInstances(b.geometry.attributes.crossPose,b.count)
    }
    return n
  }
}
