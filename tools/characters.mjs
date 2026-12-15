import {NodeIO} from '@gltf-transform/core'
import {resample,prune,dedup} from '@gltf-transform/functions'
import {MeshoptSimplifier} from 'meshoptimizer'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {normalizeRig,retarget} from './retarget.mjs'

const io=new NodeIO()
await MeshoptSimplifier.ready
const dir=process.argv[2]
if(!dir)throw Error('Supply the directory of original rigged GLBs (see docs/Art.md)')
const source=name=>resolve(dir,name+'.glb')
const dst='assets/characters/'
mkdirSync(dst,{recursive:true})
const clips=await Promise.all(['UAL1','UAL2_Standard'].map(name=>io.read(source(name))))
const movement=process.argv[3]==='crowd'?null:await io.read(source('Rig_Medium_MovementAdvanced'))
const sidesteps=['Running_Strafe_Left','Running_Strafe_Right','Walking_Backwards','Dodge_Forward','Dodge_Backward','Dodge_Left','Dodge_Right']
const player=['Idle_Loop','Jog_Fwd_Loop','Sprint_Loop','Walk_Loop','Crouch_Idle_Loop','Crouch_Fwd_Loop','Jump_Start','Jump_Loop','Jump_Land','Swim_Fwd_Loop','Swim_Idle_Loop',
  'Idle_Talking_Loop','Sitting_Talking_Loop','Idle_No_Loop','LayToIdle','Idle_TalkingPhone_Loop',
  'Interact','PickUp_Table','Punch_Cross','Punch_Jab','Hit_Chest','Death01','Sitting_Enter','Sitting_Idle_Loop','Sitting_Exit','Idle_FoldArms_Loop','Chest_Open','Driving_Loop','Consume','OverhandThrow',
  'Sword_Idle','Sword_Block','Sword_Regular_A','Sword_Regular_A_Rec','Sword_Regular_B','Sword_Regular_B_Rec','Sword_Regular_C','Sword_Dash',
  'Fixing_Kneeling','Farm_PlantSeed','Farm_Harvest','Farm_Watering','Idle_Lantern_Loop','ClimbUp_1m','Pistol_Idle_Loop','Pistol_Aim_Neutral','Pistol_Shoot']
const zombie=['Zombie_Idle_Loop','Zombie_Scratch','Zombie_Walk_Fwd_Loop','Jog_Fwd_Loop','Sprint_Loop','Death01','Hit_Chest','Hit_Knockback','ClimbUp_1m']
// Keep the boot silhouette and UV boundaries. A triangle always retains the
// source vertex's complete four-joint skin, normal and UV during reduction.
function reduce(doc,count){
  const mesh=doc.getRoot().listMeshes()[0].listPrimitives()[0]
  const pos=mesh.getAttribute('POSITION').getArray()
  const original=Uint32Array.from(mesh.getIndices().getArray())
  const [idx,error]=MeshoptSimplifier.simplify(original,pos,3,3*count,.012,['RegularizeLight','Prune'])
  const [remap,n]=MeshoptSimplifier.compactMesh(idx)
  for(const a of mesh.listAttributes()){
    const data=a.getArray(),size=a.getElementSize(),arr=new data.constructor(n*size)
    for(let i=0;i<remap.length;i++)if(remap[i]<n){
      for(let j=0;j<size;j++)arr[remap[i]*size+j]=data[i*size+j]
    }
    a.setArray(arr)
  }
  mesh.getIndices().setArray(n<65536?Uint16Array.from(idx):idx)
  console.log(original.length/3,'→',idx.length/3,'triangles ·',n,'vertices · error',error.toFixed(5))
}
const survivors=['hiker','female-mechanic','fisherman']
const crowd=['man-in-t-shirt','woman-in-sweater','construction-worker','mechanic']
// The two cheaper crowd meshes are sampled in the original UV space, then
// simplified across seams. They retain the high-detail skin's bind pose and
// need no expensive per-fragment material lookups in the distance.
async function makeLods(doc){
  const root=doc.getRoot(),mesh=root.listMeshes()[0],geo=mesh.listPrimitives()[0]
  const base=root.listMaterials()[0].getBaseColorTexture()
  const {data,info}=await sharp(base.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true})
  const {width:w,height:h}=info
  const uv=geo.getAttribute('TEXCOORD_0').getArray()
  const indices=Uint32Array.from(geo.getIndices().getArray())
  const p=geo.getAttribute('POSITION').getArray()
  const color=new Float32Array(p.length)
  for(let i=0;i<p.length/3;i++){
    const x=Math.min(w-1,Math.max(0,Math.floor(uv[2*i]*w)))
    const y=Math.min(h-1,Math.max(0,Math.floor(uv[2*i+1]*h)))
    for(let k=0;k<3;k++)color[i*3+k]=data[(y*w+x)*3+k]/255
  }
  for(const target of [1830,486]){
    const [idx]=MeshoptSimplifier.simplifyWithAttributes(indices,p,3,color,3,[.006,.007,.005],null,3*target,.15,['Permissive','Prune','RegularizeLight'])
    const [remap,count]=MeshoptSimplifier.compactMesh(idx)
    const prim=doc.createPrimitive()
    mesh.addPrimitive(prim)
    const acc=(type,data)=>doc.createAccessor().setType(type).setArray(data).setBuffer(root.listBuffers()[0])
    prim.setIndices(acc('SCALAR',Uint16Array.from(idx)))
    for(const sem of ['POSITION','NORMAL','WEIGHTS_0','JOINTS_0','COLOR_0']){
      const a=geo.getAttribute(sem),source=a?a.getArray():color,dim=a?a.getElementSize():3
      const out=new source.constructor(count*dim)
      for(let i=0;i<remap.length;i++)if(remap[i]<count){
        for(let k=0;k<dim;k++)out[remap[i]*dim+k]=source[dim*i+k]
      }
      prim.setAttribute(sem,acc('VEC'+dim,out))
    }
    console.log('  distance mesh',idx.length/3,'triangles')
  }
  // Retain the full texture resolution for the playable character only.
  base.setImage(new Uint8Array(await sharp(base.getImage()).resize(1024,1024).jpeg({quality:84}).toBuffer()))
}
for(const name of [...survivors,...crowd]){
  const hero=survivors.includes(name)
  if(process.argv[3]&&process.argv[3]!==name&&!(process.argv[3]==='crowd'&&!hero)&&!(process.argv[3]==='players'&&hero))continue
  console.log(name,createHash('sha256').update(readFileSync(source(name))).digest('hex'))
  const doc=await io.read(source(name))
  const root=doc.getRoot()
  reduce(doc,hero?41000:7900)
  normalizeRig(doc)
  if(!hero)for(const clip of root.listAnimations())clip.dispose()
  for(const library of clips)retarget(doc,library,hero?player:zombie)
  if(hero)retarget(doc,movement,sidesteps)
  for(const mat of root.listMaterials()){
    mat.setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(.78)
    if(!hero)mat.setNormalTexture(null)
  }
  if(!hero)await makeLods(doc)
  await doc.transform(resample({tolerance:.00015}),dedup(),prune())
  root.getAsset().copyright='CC0 · Grab3D / Quaternius · Elsewhere 3D adaptation'
  await io.write(dst+name+'.glb',doc)
}
if(process.argv[3]!=='crowd')await import('./portraits.mjs')

