import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Matrix4,SkinnedMesh,Vector3} from 'three'
import {createMorph,createSurface,decodeCore,surfacePositions} from './core.js'
import {inWorld} from './lighting.js'
import {humanStyle} from './wardrobe.js'
import {fitGear,gearCover} from './gear.js'
import {decodeRig} from './rig.js'
import {AdaptiveSkeleton} from './pose.js'
import {fittedSoles} from './soles.js'
import {fitTissue} from './tissue.js'
import {FacialPose} from './face.js'
import {decodeOutfit,fitOutfit} from './outfit.js'
import {skinMaterial,skinAppearance,exposeSkin} from './skin.js'
import {infectedFace} from './humanoit/face.js'

export async function createLibrary(read,decodeTexture,adult=null){
  const [data,rigBytes,clothes]=await Promise.all(['core','rig','outfit'].map(id=>read(id)))
  const core=decodeCore(data,adult),rig=decodeRig(rigBytes)
  if(core.revision!==rig.revision||core.base.length!==rig.count*3)throw Error('Incompatible human asset revisions')
  const outfit=await decodeOutfit(clothes,decodeTexture)
  return {core,rig,outfit,attributes:bindAttributes(core,rig),dispose:outfit.dispose}
}

function bindAttributes(core,rig){
  const size=core.vertex.length
  const ids=new Uint8Array(size*4),weights=new Uint16Array(size*4)
  for(let i=0;i<size;i++)for(let c=0;c<4;c++){
    const k=core.vertex[i]*4+c
    ids[i*4+c]=rig.indices[k]
    weights[i*4+c]=Math.round(65535*rig.weights[k])
  }
  return {skinIndex:new BufferAttribute(ids,4),skinWeight:new BufferAttribute(weights,4,true),
    uv:new BufferAttribute(core.uv,2),hmRest:new BufferAttribute(surfacePositions(core,core.base),3)}
}

// Instanced legacy bodies take over at level four. Promote through a wider
// band than the demotion threshold to avoid thrashing at the boundary.
export function selectHumanLOD({pixels,visible=true,hero=false,quality=2,count=1,frameMs=16,previous}){
  if(!visible)return 4
  const priority=hero?1:1/Math.max(1,Math.sqrt(count/10))
  const size=pixels*priority*(quality===0?.5:quality===1?.82:1)*Math.min(1,24/Math.max(1,frameMs))
  if(hero&&size>=230)return 0
  const edge=(x,lod)=>x*(previous===lod?.87:1)
  return size>=edge(175,1)?1:size>=edge(87,2)?2:size>=edge(34,3)?3:4
}

const identity=new Matrix4()
function updateSurface(avatar,expression){
  const {surface,body,morph}=avatar
  surface.update(morph,expression)
  if(!surface.dirty.length)return
  const {attributes}=body.geometry
  for(const attr of [attributes.position,attributes.normal]){
    // Several input events can arrive before a draw. Preserve earlier
    // edits until Three acknowledges the upload, then let it clear ranges.
    if(attr.updateRanges.length>20){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,attr.array.length)
    }else for(const r of surface.dirty)attr.addUpdateRange(r.start,r.count)
    attr.needsUpdate=true
  }
}
function maskBody(avatar){
  const {body,library,surface,outfit}=avatar
  const {index}=surface,{vertex}=library.core
  const target=body.geometry.index,hidden=outfit.hidden
  let n=0
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    if(hidden[vertex[a]]&&hidden[vertex[b]]&&hidden[vertex[c]])continue
    target.array[n++]=a;target.array[n++]=b;target.array[n++]=c
  }
  body.geometry.setDrawRange(0,n)
  target.needsUpdate=true
}

// Never edit the source person during infection preview or gameplay.
export function shapeFor(person,state){
  const delta=state.weightDelta-.25*(state.infection+1)/6
  if(!delta&&state.infection<0)return person.morphs
  const weight=Math.max(0,Math.min(1,(person.morphs.weight??.5)+delta))
  return infectedFace({...person.morphs,weight},state.infection)
}
export class HumanAvatar{
  constructor(library,reference,lod=0,bakedShape=null){
    this.library=library
    this.lod=lod
    this.pose=new AdaptiveSkeleton(library.rig,reference)
    this.root=this.pose.root
    this.morph=bakedShape??createMorph(library.core)
    this.surface=createSurface(library.core,lod)
    this.face=new FacialPose()
    this.head=new Vector3()
    const geometry=new BufferGeometry()
    for(const [key,attr] of Object.entries(library.attributes))geometry.setAttribute(key,attr)
    for(const key of ['position','normal'])
      geometry.setAttribute(key,new BufferAttribute(this.surface[key],3).setUsage(DynamicDrawUsage))
    geometry.setIndex(new BufferAttribute(new Uint16Array(this.surface.index.length),1))
    const skin=skinMaterial(library.outfit.skin,lod<2)
    this.body=new SkinnedMesh(geometry,skin)
    this.body.name='HM08 body'
    this.body.frustumCulled=false
    this.body.castShadow=this.body.receiveShadow=true
    this.body.bind(this.pose.skeleton,identity)
    this.root.add(this.body)
  }
  fit(person,{state=person.state,helmet=false,blood=true,layers=1,wardrobe,world,sight}={}){
    const {library,morph,pose,body,lod}=this
    this.person=person
    this.fitRevision=(this.fitRevision||0)+1
    this.face.phase=(person.seed%1301)/97
    const positions=morph.set(shapeFor(person,state))
    if(!this.outfit||morph.changedCount)pose.fit(positions)
    updateSurface(this)
    const {indices,weights}=library.rig
    const style=humanStyle(person.style,wardrobe,blood)
    const cover=wardrobe?gearCover(wardrobe,helmet):{helmet}
    this.outfit=fitOutfit(library.outfit,{positions,indices,weights,morph},{style,state},this.outfit,{lod,...cover})
    if(wardrobe||this.gear){
      this.gear=fitGear(pose,wardrobe,this.gear,{core:library.core,rig:library.rig,outfit:this.outfit,helmet,blood,lod})
      if(!this.gear.group.parent)this.root.add(this.gear.group)
      for(const m of this.gear.group.children){
        m.layers.mask=layers
        inWorld(m,world,sight)
      }
      const {hidden}=this.gear
      for(let i=0;i<hidden.length;i++)if(hidden[i])this.outfit.hidden[i]=1
    }
    if(!this.outfit.group.parent)this.root.add(this.outfit.group)
    for(const m of this.outfit.group.children){
      if(m.skeleton!==pose.skeleton)m.bind(pose.skeleton,identity)
      inWorld(m,world,sight)
      m.layers.mask=layers
    }
    this.clearance=Math.max(0,pose.minY-this.outfit.soleY)
    if(this.outfit.maskChanged||this.gear)maskBody(this)
    if(lod<2&&(!this.soles||this.outfit.clothFitted||this.outfit.maskChanged||morph.changedCount))
      this.soles=fittedSoles(this)
    body.layers.mask=layers
    inWorld(body,world,sight)
    skinAppearance(body.material,person,!cover.faceCover,library.outfit.maps)
    this.weather(state,blood)
    this.head.fromArray(positions,3*6785)
    this.head.x=0
    this.head.sub(pose.at.head.bind)
    this.tissue=fitTissue(this)
    return this
  }
  weather(state,blood=true){
    this.infection=state.infection
    exposeSkin(this.body.material,state,blood)
    this.gear?.weather?.(state,blood)
    this.outfit.weather(!blood&&state.blood?{...state,blood:0}:state)
  }
  update(time,input={}){
    const {face,pose,infection}=this
    if(this.lod<2){
      const frame=this.frame??={}
      Object.assign(frame,input)
      frame.infection=infection
      const weights=face.sample(time,frame)
      updateSurface(this,weights)
      this.outfit.gaze(face.x,face.y,face.blink,face.jaw,face,this.surface.points)
      for(const k in input)frame[k]=undefined
    }
    const motion=this.motion??={}
    motion.posture=Math.min(1,this.person.style.posture+(infection+1)*.061)
    motion.clearance=this.clearance
    motion.soles=this.soles
    motion.seat=input.seat
    motion.terrain=input.terrain
    motion.grasp=input.grasp
    motion.curl=input.curl
    motion.rightCurl=input.rightCurl
    motion.carry=input.carry
    motion.grip=input.grip
    motion.neutral=input.neutral
    motion.ground=input.ground
    pose.follow(motion)
    this.tissue?.update(time,input)
  }
  focus(target){
    return this.pose.at.head.bone.localToWorld(target.copy(this.head))
  }
  dispose(){
    this.gear?.dispose()
    this.outfit?.dispose()
    this.body.geometry.dispose()
    this.body.material.dispose()
    this.pose.dispose()
  }
}
