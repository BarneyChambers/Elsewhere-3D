import {AnimationMixer,DirectionalLight,Group,HemisphereLight,Matrix4,OrthographicCamera,Scene} from 'three'
import {Crowd,library} from '../../../src/crowd.js'
import {StreetActors} from '../../../src/street-actors.js'
import {loadRig} from '../../../src/survivor.js'
import {motionClips} from '../../../src/stride.js'
import {uploadInstances} from '../../../src/instance-upload.js'
import {crowdFrame} from '../../../src/wardrobe/physique.js'
import {generateOutfit} from '../../../src/wardrobe/population.js'
import {attireCode,infectionStage} from '../../../src/wardrobe/encounters.js'
import {proxyPortrait} from '../../../src/wardrobe/portrait.js'
import {clothingKey} from '../../../src/wardrobe/distributions.js'
import {crowdRow} from '../../../src/infected-costumes.js'
import {infectedFemale} from '../../../src/infected-identity.js'
import {fittings} from '../../../src/infected-body.js'
import {headContact} from '../../../src/ragdoll-pose.js'
import {HumanAvatar} from '../../../src/human/avatar.js'
import {crowdPerson} from '../../../src/human/crowd.js'
import {CrowdPose} from '../../../src/human/crowd-pose.js'
import {starter} from '../inspect/catalogue.js'
import {loadView} from './material.js'
import {phaseAt,plan,seed} from './plan.js'

const regions=['residential','hospital','construction','financial','industrial','residential','retail']
const context=(id,infected)=>({infected,environment:regions[id%regions.length],days:4})
const keyBody=(id,model)=>crowdFrame(clothingKey(seed,id),infectedFemale(model),
  fittings[model].waist+fittings[model].rise)

function dressInstance(actor,band,infected){
  const {id,model,phase}=actor
  const slot=actor.slot=band.count++
  if(slot>=band.instanceMatrix.count)throw Error('Instance storage exceeded for rig '+model)
  const attributes=band.geometry.attributes
  if(infected){
    const key=clothingKey(seed,id),attire=attireCode(seed,id,context(id,true))
    const row=crowdRow({id,attire},model,seed,key)
    const look=proxyPortrait(key,infectionStage(key,4),attire&1023,infectedFemale(model))
    band.instanceColor.setXYZ(slot,look.skin,look.hair,look.shape)
    attributes.crossPose.setXYZW(slot,0,0,.149,row)
    attributes.bodyFrame.setXYZW(slot,...keyBody(id,model))
  }else{
    band.instanceColor.setXYZ(slot,.84+.16*phase,.89+.08*(1-phase),.9+.1*phase)
    attributes.crossPose.setXY(slot,0,0)
  }
  band.visible=true
  actor.band=band
}

function disposeTree(root){
  root.traverse(mesh=>{
    mesh.geometry?.dispose()
    mesh.material?.dispose()
    if(mesh.isInstancedMesh)mesh.dispose()
  })
}

// The constructors create the actual town and horde bands. The benchmark
// supplies an uncapped visibility list instead of calling either game sync.
export async function makeWorkload(lib,load=loadRig){
  const [hero,...rigs]=await Promise.all(['hiker',...library].map(load))
  const {clips}=motionClips(hero.animations,hero.mesh.skeleton,'hiker')
  const mixer=new AnimationMixer(hero.root)
  mixer.clipAction(clips.walk).play()
  const view=loadView(clips,hero.mesh)
  const town=new StreetActors(view,rigs),horde=new Crowd()
  await horde.init(view)
  const bands=[...town.bands,...horde.bands]
  const scene=new Scene(),light=new DirectionalLight(0xffebd6,2.36)
  light.position.set(-2,3,4)
  scene.add(new HemisphereLight(0xf5f7f0,0xc6ac94,1.72),light,...bands)
  const camera=new OrthographicCamera(-1,1,1,-1,.01,20)
  camera.position.set(0,0,6)
  const matrix=new Matrix4()
  let cohort,submitted=0
  for(const band of bands)band.onAfterRender=()=>{submitted+=band.count}

  function clear(){
    for(const actor of cohort?.actors??[]){
      actor.avatar?.dispose()
      actor.mount?.removeFromParent()
    }
    for(const band of bands){band.count=0;band.visible=false}
    cohort=null
  }
  function setup(count){
    clear()
    const start=performance.now()
    const next=cohort=plan(count)
    const {infected,actors,width,height}=next
    const pool=infected?horde:town
    const poses=[]
    camera.left=-width/2;camera.right=width/2
    camera.bottom=-height/2;camera.top=height/2
    camera.updateProjectionMatrix()
    let fitMs=0
    for(const actor of actors){
      const {id,model,lod}=actor
      const band=pool.bands[3*model+(actor.human?1:lod)]
      if(!actor.human){
        dressInstance(actor,band,infected)
        continue
      }
      const t=performance.now()
      let person,reference,wardrobe
      if(next.hero){
        person=starter('hiker')
        reference=hero.mesh.skeleton
      }else{
        wardrobe=generateOutfit(seed,id,context(id,infected))
        person=crowdPerson(wardrobe,model,infected)
        const sk=pool.fittings.rigs[model].mesh.skeleton
        reference=poses[model]??=new CrowdPose(sk,headContact[model])
        actor.pose=reference
        actor.data=band.material.uniforms.poses.value.image.data
      }
      const avatar=actor.avatar=new HumanAvatar(lib,reference,lod)
      avatar.fit(person,{wardrobe})
      avatar.body.onAfterRender=()=>{submitted++}
      actor.mount=new Group()
      actor.mount.position.set(actor.x,actor.y,0)
      actor.mount.add(avatar.root)
      scene.add(actor.mount)
      fitMs+=performance.now()-t
    }
    for(const band of bands)if(band.count){
      uploadInstances(band.instanceColor,band.count)
      const {crossPose,bodyFrame,facade,opening}=band.geometry.attributes
      for(const a of [crossPose,bodyFrame,facade,opening])if(a)uploadInstances(a,band.count)
    }
    const spawnMs=performance.now()-start
    return {count,label:next.label,bands:next.bands,individual:next.near,instanced:count-next.near,
      batches:bands.filter(b=>b.count).map(b=>b.count),spawnMs,fitMs,spawnsPerSecond:1000*count/Math.max(.001,spawnMs)}
  }
  function animate(time){
    const {infected,actors}=cohort
    submitted=0
    view.uniforms.time.value=time
    if(cohort.hero)mixer.setTime(time)
    for(const actor of actors){
      const frame=phaseAt(actor,time,infected),row=Math.floor(frame)
      const blend=infected&&actor.lod===2&&!actor.human?0:frame-row
      if(actor.human){
        if(actor.pose&&!actor.pose.sample(actor.data,row,blend,0,0))throw Error('Character pose outside bank')
        actor.avatar.update(time,{curl:.24,mood:infected?'Disgust':undefined,intensity:.35})
      }else{
        matrix.makeTranslation(actor.x,actor.y,0)
        const a=matrix.elements
        a[3]=row;a[7]=blend
        if(infected)a[11]=-(1+actor.phase*.99999)
        actor.band.setMatrixAt(actor.slot,matrix)
      }
    }
    for(const band of bands)if(band.count)uploadInstances(band.instanceMatrix,band.count)
  }
  function dispose(){
    clear()
    mixer.stopAllAction()
    mixer.uncacheRoot(hero.root)
    for(const rig of [hero,...rigs]){
      disposeTree(rig.root)
      rig.mesh.skeleton.dispose()
    }
    const textures=new Set()
    for(const band of bands){
      band.secondaryBody?.dispose()
      for(const u of Object.values(band.material.uniforms))if(u.value?.isTexture)textures.add(u.value)
    }
    for(const texture of textures)texture.dispose()
    disposeTree(view.scene)
    disposeTree(scene)
    view.trimMat.dispose()
    lib.dispose()
  }
  return {scene,camera,setup,animate,dispose,get submitted(){return submitted}}
}
