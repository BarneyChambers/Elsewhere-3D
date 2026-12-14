// Produce in-game equipment in metres, with a centred pivot at ground level.
// Each source is a CC0 Mint model. See docs/Art.md for source links.
import {NodeIO} from '@gltf-transform/core'
import {prune,simplify} from '@gltf-transform/functions'
import {MeshoptSimplifier} from 'meshoptimizer'
import sharp from 'sharp'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'

const assets=[
 ['hiking-backpack','pack',.604,768],
 ['rolled-sleeping-bag','roll',.454,512],
 ['rugged-camping-flashlight','lamp',.179,384],
 ['unlit-campfire-log-pile','fire',.878,512],
 ['wooden-camp-chuck-box','stash',.891,768]
]
const io=new NodeIO()
const dir=process.argv[2]
if(!dir)throw Error('Supply the source GLB directory (see docs/Art.md)')
await MeshoptSimplifier.ready
mkdirSync('assets/gear',{recursive:true})
for(const [file,key,size,res] of assets){
  const doc=await io.read(resolve(dir,file+'.glb')),root=doc.getRoot()
  const prim=root.listMeshes()[0].listPrimitives()[0],mat=prim.getMaterial()
  const tex=mat.getBaseColorTexture()
  tex.setImage(new Uint8Array(await sharp(tex.getImage()).resize(res,res).jpeg({quality:87}).toBuffer())).setMimeType('image/jpeg')
  mat.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(.16).setRoughnessFactor(.65)
  const pos=prim.getAttribute('POSITION'),lo=pos.getMin([]),hi=pos.getMax([])
  const extent=hi.map((x,i)=>x-lo[i])
  const scale=size/Math.max(...extent)
  for(let i=0;i<pos.getCount();i++){
    pos.setElement(i,pos.getElement(i,[]).map((x,k)=>(x-lo[k]-(k===1?0:extent[k]/2))*scale))
  }
  await doc.transform(simplify({simplifier:MeshoptSimplifier,ratio:key==='lamp'?.16:.32,error:.006}),prune())
  root.getAsset().copyright='CC0 · Mint · Elsewhere 3D adaptation'
  await io.write('assets/gear/'+key+'.glb',doc)
  console.log(key,extent.map(x=>(x*scale).toFixed(3)),prim.getIndices()?.getCount()/3)
}
