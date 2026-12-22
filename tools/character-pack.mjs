import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {pack} from './offline-pack.mjs'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Quaternion} from 'three'
import {outfits} from '../src/survivor.js'
import {closeLoop,travelLoops} from '../src/stride.js'
import {reachMarkers} from '../src/interaction.js'
import {steps} from '../src/ground-motion.js'
import {bake,library,FRAMES,stanceKeys,rows,slotStart} from '../src/crowd.js'
import {contact} from '../src/infected-motion.js'
import {bodyGeometry} from '../src/infected-body.js'
import {panel} from '../src/infected-form.js'
import {designs} from '../src/infected-designs.js'
import {costumeRow,costumeRows,costumeTexture} from '../src/infected-costumes.js'
import {RagdollAtlas} from '../src/ragdoll-pose.js'
import {bakeInjuries,injuredRows} from '../src/injured-motion.js'
import {unshuffle} from '../src/pose-bank.js'
import {seamLayout} from '../src/skin-seams.js'

const folder=new URL('../assets/characters/',import.meta.url)
const digest=a=>createHash('sha256').update(a).digest('hex')
const joints=('Hips LeftUpLeg LeftLeg LeftFoot LeftToeBase RightUpLeg RightLeg RightFoot RightToeBase '+
  'Spine02 Spine01 Spine LeftShoulder LeftArm LeftForeArm LeftHand neck Head head_end headfront '+
  'RightShoulder RightArm RightForeArm RightHand').split(' ')
const crowdClips=['Zombie_Idle_Loop','Zombie_Walk_Fwd_Loop','Jog_Fwd_Loop','Sprint_Loop','Zombie_Scratch','Hit_Chest','Death01','ClimbUp_1m']
const heroClips=[...travelLoops,'Idle_Loop','Swim_Fwd_Loop','Swim_Idle_Loop','Sitting_Enter','Sitting_Exit','ClimbUp_1m',
  'Fixing_Kneeling','Chest_Open','PickUp_Table','Interact']
const check=(ok,why)=>{if(!ok)throw Error('Character pack · '+why)}

// Trigonometry can leave different low bits near zero on ARM and x64.
// Round only the finished transforms, after all poses have been sampled.
// Canonical positive zero also keeps the byte planes and their digest stable.
export function stabilizePoses(data){
  for(let i=0;i<data.length;i++){
    const v=data[i]
    check(Number.isFinite(v),'non-finite pose')
    const units=Math.round(v*1e9)
    data[i]=units===0?0:units/1e9
  }
}

export function shuffle(data,n){
  const stride=n*16,count=data.length/stride
  check(Number.isInteger(count)&&count>0,'frame length')
  const words=new Uint32Array(data.buffer,data.byteOffset,data.length)
  const plane=n*12*count,bytes=new Uint8Array(plane*4)
  let k=0
  for(let c=0;c<stride;c++){
    if(c%4===3){
      const constant=c%16===15?1:0
      for(let i=c;i<data.length;i+=stride)check(data[i]===constant,'non-affine transform')
      continue
    }
    for(let i=c;i<data.length;i+=stride,k++){
      const w=words[i]
      bytes[k]=w;bytes[plane+k]=w>>>8;bytes[plane*2+k]=w>>>16;bytes[plane*3+k]=w>>>24
    }
  }
  return bytes
}

export function checkContacts(reach,step,keys,infected){
  for(const name of ['Fixing_Kneeling','Chest_Open','PickUp_Table','Interact']){
    const m=reach[name]
    check(m?.length>0&&m.approach>=0&&m.approach<m.contact&&m.contact<m.hold&&m.hold<m.release&&m.release<=1,
      name+' contact markers')
  }
  for(const k of ['push','brake']){
    const m=step[k]
    check(m?.hold>0&&m.hold<m.release&&m.release<m.end,k+' plant markers')
  }
  check(step.contact?.otherFoot===.5&&step.contact.lead>step.contact.sprintDelay&&step.contact.lead<.5,'step contact')
  check(keys?.length===2&&keys[0]>=0&&keys[1]-keys[0]===FRAMES/2&&keys[1]<FRAMES&&infected>0&&infected<1,'crowd contact')
}

export function loopGap(clip){
  let radians=0,metres=0
  const a=new Quaternion(),b=new Quaternion()
  for(const track of clip.tracks){
    const v=track.values,d=track.getValueSize(),k=v.length-d
    if(d===4)radians=Math.max(radians,a.fromArray(v).normalize().angleTo(b.fromArray(v,k).normalize()))
    else for(let j=0;j<d;j++)metres=Math.max(metres,Math.abs(v[j]-v[k+j]))
  }
  return {radians,metres}
}

export function checkMotion(name,clips,player){
  const keys=new Set(clips.map(a=>a.name)),loops={}
  check(keys.size===clips.length,name+' duplicate clip name')
  for(const key of player?heroClips:crowdClips)check(keys.has(key),name+' missing '+key)
  for(const clip of clips){
    const id=name+'/'+clip.name
    check(clip.duration>0&&clip.tracks.length>0,id+' duration')
    for(const t of clip.tracks){
      check(t.times.length>0&&Number.isFinite(t.getValueSize())&&t.times.every((v,i)=>Number.isFinite(v)&&(!i||v>t.times[i-1]))&&
        t.values.every(Number.isFinite),id+' invalid keys '+t.name)
    }
    const native=player&&travelLoops.includes(clip.name)
    if(!native&&!clip.name.endsWith('_Loop'))continue
    const source=loopGap(clip)
    const captured=player&&(clip.name==='walk'||clip.name==='run')
    check(source.radians<(captured?.22:.03)&&source.metres<(captured?.016:.002),id+' source seam')
    if(native)closeLoop(clip)
    const end=loopGap(clip)
    if(native)check(end.radians<.00001&&end.metres<.00001,id+' playback seam')
    loops[clip.name]={source,playback:end}
  }
  return loops
}

export function checkSkin(name,root,player){
  const skins=root.listSkins(),meshes=root.listMeshes()
  check(skins.length===1&&meshes.length===1,name+' needs one skinned mesh')
  const bones=skins[0].listJoints(),bind=skins[0].getInverseBindMatrices()
  check(bones.length===joints.length&&bones.every((b,j)=>b.getName()===joints[j]),name+' joint order')
  check(bind?.getCount()===bones.length&&bind.getArray().every(Number.isFinite),name+' inverse binds')
  const materials=root.listMaterials(),parts=meshes[0].listPrimitives()
  check(materials.length===1&&materials[0].getBaseColorTexture()?.getImage()?.length&&parts[0].getMaterial()===materials[0],
    name+' material or albedo')
  check(parts.length===(player?1:3),name+' source detail bands')
  const bands=[]
  for(const [i,p] of parts.entries()){
    const id=name+' LOD '+i,pos=p.getAttribute('POSITION'),index=p.getIndices(),weights=p.getAttribute('WEIGHTS_0')
    check(p.getMode()===4&&pos?.getType()==='VEC3'&&index&&index.getCount()%3===0,id+' topology')
    const count=pos.getCount(),triangles=index.getCount()/3
    check(count>0&&triangles>0&&triangles<=(player?41500:20000)&&(!i||triangles<bands[i-1].triangles),id+' triangle count')
    check(index.getArray().every(k=>k>=0&&k<count),id+' index')
    for(const key of ['POSITION','NORMAL','WEIGHTS_0','JOINTS_0',i?'COLOR_0':'TEXCOORD_0']){
      const a=p.getAttribute(key)
      check(a?.getCount()===count&&a.getArray().every(Number.isFinite),id+' '+key)
    }
    check(p.getAttribute('JOINTS_0').getArray().every(k=>k<joints.length&&k>=0),id+' joint id')
    const w=[]
    for(let k=0;k<count;k++){
      weights.getElement(k,w)
      if(w.length!==4||w.some(x=>x<0||x>1.001)||Math.abs(w[0]+w[1]+w[2]+w[3]-1)>.001)throw Error(id+' skin weights '+k)
    }
    const min=pos.getMin([]),max=pos.getMax([])
    check(Math.abs(min[1])<.05&&max[1]>1.43&&max[1]<2.15&&Math.max(-min[0],max[0],-min[2],max[2])<1.1,id+' metre scale or boot pivot')
    if(i)check(!p.getMaterial()&&p.getAttribute('COLOR_0').getArray().every(x=>x>=0&&x<=1),id+' palette')
    bands.push({count,triangles,min,max})
  }
  return bands
}

export function checkBody(name,sk,model){
  const bands=[],known=new Set(Object.values(panel))
  for(let lod=0;lod<3;lod++){
    const geo=bodyGeometry(sk,model,lod)
    const id=name+' body '+lod,{position,dyed,rigJoints}=geo.attributes
    const triangles=geo.index.count/3,panels=new Set()
    check(triangles<=[7900,1792,482][lod]&&triangles>0&&geo.index.array.every(i=>i<position.count),id+' indices')
    for(const key of ['position','normal','dyed','rigJoints','uv']){
      const a=geo.attributes[key]
      check(a?.count===position.count&&a.array.every(Number.isFinite),id+' '+key)
    }
    let sum=0
    for(let i=0;i<position.count;i++){
      const part=dyed.getX(i),light=dyed.getY(i)
      check(known.has(part)&&light>=.45&&light<=1.15&&Math.abs(dyed.getZ(i))<1.31,id+' dye')
      panels.add(part);sum+=light
      check(joints[rigJoints.getX(i)]&&joints[rigJoints.getY(i)]&&rigJoints.getZ(i)>=0&&rigJoints.getZ(i)<=1,id+' joint')
    }
    const shade=sum/position.count
    check([panel.skin,panel.tunic,panel.leg,panel.shoe,panel.hair,panel.palm].every(p=>panels.has(p))&&
      (!lod||Math.abs(shade-bands[0].shade)<.08),id+' colour drift')
    check(Object.values(seamLayout(geo)).every(s=>s.list.length>=12),id+' open edge')
    geo.computeBoundingBox()
    const min=geo.boundingBox.min.toArray(),max=geo.boundingBox.max.toArray()
    check(Math.abs(min[1])<.065&&max[1]>1.43&&max[1]<2.15&&Math.max(-min[0],max[0],-min[2],max[2])<1.1,id+' bounds')
    bands.push({triangles,min,max,shade,panels:[...panels]})
    geo.dispose()
  }
  return bands
}

function checkCostumes(sources){
  const texture=costumeTexture(sources),{width,height,data}=texture.image
  check(height===costumeRows&&data.byteLength<=2*1024*1024&&data.every(Number.isFinite)&&
    new Set(designs.map(d=>d.id)).size===200,'costume table')
  for(const d of designs)for(let i=0;i<sources.length;i++){
    const offset=costumeRow(d.id,i)*width*4
    check(d.palette.every((p,j)=>p===data[offset+j]&&Number.isInteger(p)&&p>=0&&p<=0xffffff),d.id+' palette')
  }
  texture.dispose()
  return {designs:designs.length,width,height,sha256:digest(data)}
}

export async function packCharacters({retain=false}={}){
  const rigs={},townspeople={},sources=[],io=new NodeIO(),loader=new GLTFLoader()
  const names=[...library,...Object.keys(outfits)]
  const files=readdirSync(folder).filter(n=>n.endsWith('.glb'))
  check(files.length===names.length&&names.every(n=>files.includes(n+'.glb')),'unexpected character inventory')
  checkContacts(reachMarkers,steps,stanceKeys,contact)
  const report={
    units:'metres',pivot:'ground between feet, Y up',colour:'display RGB',
    sources:'CC0 Grab3D rigs, Quaternius and KayKit motion. See docs/Art.md for provenance.',
    joints,characters:[],contacts:{reach:reachMarkers,steps,stanceKeys,contact}
  }
  for(const name of names){
    const player=Object.hasOwn(outfits,name)
    const bytes=readFileSync(new URL(name+'.glb',folder))
    const doc=await io.readBinary(bytes),source=doc.getRoot()
    const bands=checkSkin(name,source,player)
    // Player rigs supply joint bindings, contact measurements and
    // motion. The visible body and clothing come from the wardrobe.
    for(const texture of source.listTextures())texture.dispose()
    const packed=await io.writeBinary(doc)
    const {scene:root,animations}=await loader.parseAsync(new Uint8Array(packed).buffer,'')
    const mesh=root.getObjectByProperty('isSkinnedMesh',true)
    const loops=checkMotion(name,animations,player)
    const item={name,sha256:digest(bytes),bands,clips:animations.length,loops}
    if(player){
      rigs[name]=pack(packed)
    }else{
      // Drivers and pedestrians use the clean source clothing at three
      // detail levels. They play survivor clips, never the infected bank.
      const town=await io.readBinary(bytes),skin=town.getRoot()
      for(const clip of skin.listAnimations())clip.dispose()
      const keep=new Set([skin.listSkins()[0].getInverseBindMatrices()])
      for(const part of skin.listMeshes()[0].listPrimitives()){
        keep.add(part.getIndices())
        for(const attr of part.listAttributes())keep.add(attr)
      }
      for(const a of skin.listAccessors())if(!keep.has(a))a.dispose()
      const clean=await io.writeBinary(town)
      townspeople[name]=pack(clean)
      item.citizen={sha256:digest(clean),encoded:townspeople[name].length}
      item.body=checkBody(name,mesh.skeleton,sources.length)
      sources.push({root,mesh,animations})
    }
    report.characters.push(item)
  }
  report.costumes=checkCostumes(sources)
  const count=(rows+injuredRows)*library.length,stride=joints.length*16
  const reference=new Float32Array(count*stride)
  for(const [i,rig] of sources.entries()){
    bake(rig,i,reference)
    for(const slot of [0,1,2,3,7,8,9,10,11,12]){
      const start=(i*rows+slotStart(slot))*stride
      for(let j=start;j<start+stride;j++)check(Math.abs(reference[j]-reference[j+FRAMES*stride])<.00001,
        library[i]+' baked seam '+slot)
    }
  }
  const atlas=new RagdollAtlas({image:{data:reference}},sources,rows,new WeakMap(),injuredRows*sources.length)
  bakeInjuries(atlas,rows*sources.length,FRAMES+1)
  stabilizePoses(reference)
  const bytes=shuffle(reference,joints.length),decoded=new Float32Array(reference.length)
  unshuffle(bytes,joints.length,count,decoded)
  const sha256=digest(reference)
  check(sha256===digest(decoded),'pose round trip')
  const crowd={version:1,count,names:joints,
    bind:sources.map(r=>r.mesh.skeleton.boneInverses.flatMap(m=>m.toArray())),frames:pack(bytes)}
  report.crowd={count,sha256,bytes:reference.byteLength,encoded:JSON.stringify(crowd).length}
  report.sha256=digest(JSON.stringify(report))
  return {rigs,townspeople,crowd,report,reference:retain?reference:null}
}
