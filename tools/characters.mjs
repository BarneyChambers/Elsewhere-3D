import {NodeIO} from '@gltf-transform/core'
import {resample,prune,dedup} from '@gltf-transform/functions'
import {MeshoptSimplifier} from 'meshoptimizer'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {normalizeRig,retarget} from './retarget.mjs'

const io=new NodeIO()
await MeshoptSimplifier.ready
const dir=process.argv[2]
if(!dir)throw Error('Supply the directory of original rigged GLBs (see docs/Art.md)')
const source=name=>resolve(dir,name+'.glb')
const dst='assets/characters/'
mkdirSync(dst,{recursive:true})
const clips=await Promise.all(['UAL1','UAL2_Standard'].map(name=>io.read(source(name))))
const player=['Idle_Loop','Jog_Fwd_Loop','Sprint_Loop','Walk_Loop','Crouch_Idle_Loop','Crouch_Fwd_Loop','Jump_Start','Jump_Loop','Jump_Land','Swim_Fwd_Loop','Swim_Idle_Loop',
  'Interact','PickUp_Table','Punch_Cross','Punch_Jab','Hit_Chest','Death01','Driving_Loop','Consume','OverhandThrow','Fixing_Kneeling','Spell_Simple_Shoot','Spell_Simple_Idle_Loop']
const zombie=['Zombie_Idle_Loop','Zombie_Scratch','Zombie_Walk_Fwd_Loop','Jog_Fwd_Loop','Sprint_Loop','Death01','Hit_Chest','Hit_Knockback']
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
for(const name of [...survivors,...crowd]){
  if(process.argv[3]&&process.argv[3]!==name)continue
  const hero=survivors.includes(name)
  console.log(name,createHash('sha256').update(readFileSync(source(name))).digest('hex'))
  const doc=await io.read(source(name))
  const root=doc.getRoot()
  reduce(doc,hero?41000:7900)
  normalizeRig(doc)
  if(!hero)for(const clip of root.listAnimations())clip.dispose()
  for(const library of clips)retarget(doc,library,hero?player:zombie)
  for(const mat of root.listMaterials()){
    mat.setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(.78)
    if(!hero)mat.setNormalTexture(null)
  }
  await doc.transform(resample({tolerance:.00015}),dedup(),prune())
  root.getAsset().copyright='CC0 · Grab3D / Quaternius · Elsewhere 3D adaptation'
  await io.write(dst+name+'.glb',doc)
}

