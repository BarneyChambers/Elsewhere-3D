// Build the two render bands for each CC0 vehicle. Source cars face +Z.
// The shared simulation uses +X as local forward and metre dimensions.
import {classics} from '../src/classics.js'
import {NodeIO} from '@gltf-transform/core'
import {prune} from '@gltf-transform/functions'
import {MeshoptSimplifier as simplify} from 'meshoptimizer'
import sharp from 'sharp'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'

const vehicles={
 'rusty-abandoned-car':1.57,'rusty-abandoned-suv':1.79,'rusty-old-pickup-truck':1.79,'rusty-old-van':2.11,
 '1990s-family-sedan':1.43,'1980s-boxy-station-wagon':1.52,'compact-cargo-van':1.98,'compact-pickup-truck':1.89,
 ...Object.fromEntries(classics.map(v=>[v.file,v.height]))
}
const io=new NodeIO()
const dir=process.argv[2]
if(!dir)throw Error('Supply the source GLB directory (see docs/Art.md)')
await simplify.ready
mkdirSync('assets/vehicles',{recursive:true})
for(const [file,height] of Object.entries(vehicles)){
  if(process.argv.length>3&&!process.argv.slice(3).includes(file))continue
  const doc=await io.read(resolve(dir,file+'.glb')),root=doc.getRoot()
  const mesh=root.listMeshes()[0],src=mesh.listPrimitives()[0],mat=src.getMaterial()
  const tex=mat.getBaseColorTexture()
  const {data,info:{width:w,height:h}}=await sharp(tex.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true})
  const a=src.getAttribute('POSITION'),lo=a.getMin([]),hi=a.getMax([])
  const uv=src.getAttribute('TEXCOORD_0').getArray(),color=new Float32Array(a.getCount()*3)
  const norm=src.getAttribute('NORMAL')
  const dims=[1.9,height,4.45]
  for(let i=0;i<a.getCount();i++){
    const v=a.getElement(i,[]).map((x,i)=>((x-lo[i])/(hi[i]-lo[i])-(i===1?0:.5))*dims[i])
    a.setElement(i,[v[2],v[1]-.016,-v[0]])
    const n=norm.getElement(i,[]).map((x,i)=>x*(hi[i]-lo[i])/dims[i])
    const l=Math.hypot(...n)||1
    norm.setElement(i,[n[2]/l,n[1]/l,-n[0]/l])
    const x=Math.max(0,Math.min(w-1,Math.floor(uv[i*2]*w)))
    const y=Math.max(0,Math.min(h-1,Math.floor(uv[i*2+1]*h)))
    for(let k=0;k<3;k++)color[3*i+k]=data[(y*w+x)*3+k]/255
  }
  mat.setMetallicRoughnessTexture(null).setNormalTexture(null).setOcclusionTexture(null).setMetallicFactor(.12).setRoughnessFactor(.44)
  tex.setImage(new Uint8Array(await sharp(tex.getImage()).resize(1024,1024).jpeg({quality:82}).toBuffer()))
  const indices=Uint32Array.from(src.getIndices().getArray())
  const acc=(type,data)=>doc.createAccessor().setType(type).setArray(data).setBuffer(root.listBuffers()[0])
  const stats=[]
  for(const far of [false,true]){
    const target=far?1050:10500
    const [idx]=far?simplify.simplifyWithAttributes(indices,a.getArray(),3,color,3,[.007,.008,.006],null,3*target,.11,['Permissive','Prune']):simplify.simplify(indices,a.getArray(),3,3*target,.004,['RegularizeLight','Prune'])
    const [remap,count]=simplify.compactMesh(idx),prim=doc.createPrimitive()
    stats.push(idx.length/3)
    mesh.addPrimitive(prim)
    prim.setIndices(acc('SCALAR',Uint16Array.from(idx)))
    if(!far)prim.setMaterial(mat)
    for(const sem of ['POSITION','NORMAL',far?'COLOR_0':'TEXCOORD_0']){
      const attr=src.getAttribute(sem),source=attr?attr.getArray():color,dim=attr?attr.getElementSize():3
      const out=new source.constructor(count*dim)
      for(let i=0;i<remap.length;i++)if(remap[i]<count)out.set(source.subarray(i*dim,(i+1)*dim),remap[i]*dim)
      prim.setAttribute(sem,acc('VEC'+dim,out))
    }
  }
  src.dispose()
  await doc.transform(prune())
  root.getAsset().copyright='CC0 · Mint · Elsewhere 3D adaptation'
  await io.write('assets/vehicles/'+file+'.glb',doc)
  console.log(file,stats)
}

