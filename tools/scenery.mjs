// Offline conversion only. Centre static objects on their ground pivots,
// fit their colliders and pack all colour maps into one GPU atlas.
import {EXTTextureWebP,KHRTextureTransform} from '@gltf-transform/extensions'
import {NodeIO,Document} from '@gltf-transform/core'
import {MeshoptSimplifier as meshopt} from 'meshoptimizer'
import {resolve} from 'node:path'
import {Vector3,Matrix4} from 'three'
import sharp from 'sharp'
import {furniture} from '../src/furnishings.js'
import {gardenProps} from '../src/garden-props.js'

const models=[
  ['wheeled-trash-bin','bin',1800,[.71,1.17,.76]],
  ['trash-bag','sack',720,[.52,.554,.497]],
  ['wooden-crate','box',1350,[.84,.65,.67]],
  ['wooden-park-bench','bench',2650,[1.84,1.08,.653]],
  ['orange-traffic-cone','cone',610,[.408,.653,.408]],
  ['striped-road-barricade','rail',1760,[2.55,1.08,.487]],
  ['wooden-pallet','pallet',1750,[1.16,.164,.986]],
  ['green-metal-dumpster','dumpster',2300,[1.854,1.33,1.17]],
  ['newspaper-vending-box','papers',1680,[.637,1.103,.618]],
  ['street-electrical-box','service',1750,[.827,1.27,.594]],
  ['city-commuter-bicycle','bike',3490,[.543,1.101,1.734]],
  ['street-fire-hydrant','hydrant',2210,[.546,.963,.52]],
  ['supermarket-shelf-unit','market',1850,furniture.market],
  ['checkout-counter','till',1520,furniture.till],
  ['industrial-metal-shelving-unit','industrial',1720,furniture.industrial],
  ['chest-of-drawers','cabinet',1380,furniture.cabinet],
  ['double-bed-with-headboard','bed',2350,furniture.bed,1],
  ['beige-three-seat-sofa','couch',2840,furniture.couch],
  ['dining-table-set','dining',3220,furniture.dining],
  ['bedroom-wardrobe','wardrobe',1580,furniture.wardrobe],
  ['reception-desk','counter',2100,furniture.counter],
  ['leather-armchair','armchair',2130,furniture.armchair],
  ['wooden-bookshelf','bookcase',1760,furniture.bookcase],
  ['barber-chair','barber',2360,furniture.barber],
  ['modern-floor-lamp','lamp',840,furniture.lamp],
  ['metal-filing-cabinet','files',1290,furniture.files],
  ['rolling-garment-rack','clothing',2140,furniture.clothing],
  ['tufted-leather-sofa','sofa',2220,furniture.sofa],
  ['weathered-wooden-picnic-table','picnic',3300,gardenProps.picnic,1],
  ['backyard-tool-shed','shed',3020,gardenProps.shed],
  ['metal-wheelbarrow','barrow',1450,gardenProps.barrow],
  ['red-push-lawn-mower','mower',1600,gardenProps.mower],
  ['wooden-swing-set','swing',2300,gardenProps.swing],
  ['wooden-window-box-planter','planter',1490,gardenProps.planter],
  ['potted-rose-bush','rose',1710,gardenProps.rose],
  ['charcoal-kettle-grill','grill',1480,gardenProps.grill],
  ['vintage-travel-suitcase','case',980,gardenProps.case],
  ['green-hiking-backpack','rucksack',1130,gardenProps.rucksack],
  ['shopping-cart','cart',2700,gardenProps.cart],
  ['dome-camping-tent','tent',2550,gardenProps.tent,1],
  ['garden-hose-reel-cart','hose',1590,gardenProps.hose],
  ['wooden-compost-bin','compost',1370,gardenProps.compost],
  ['wooden-garden-trellis','trellis',1550,gardenProps.trellis],
  ['wooden-deck-storage-box','trunk',1280,gardenProps.trunk]
]
const io=new NodeIO().registerExtensions([EXTTextureWebP,KHRTextureTransform]),dest=new Document()
const dir=process.argv[2]
if(!dir)throw Error('Supply the source GLB directory')
const grid=512,pad=5,cols=6,rows=Math.ceil(models.length/cols)
const tex=dest.createTexture().setMimeType('image/jpeg')
const mat=dest.createMaterial().setBaseColorTexture(tex).setMetallicFactor(.13).setRoughnessFactor(.65)
const scene=dest.createScene(),buffer=dest.createBuffer()
dest.getRoot().setDefaultScene(scene)
const atlas=[]
const acc=(type,data)=>dest.createAccessor().setType(type).setArray(data).setBuffer(buffer)
await meshopt.ready
for(const [k,[file,key,budget,dims,turns=0]] of models.entries()){
  const path=furniture[key]?process.argv[3]||dir:dir
  const doc=await io.read(resolve(path,file+'.glb')),root=doc.getRoot()
  const materials=root.listMaterials()
  const x=grid*(k%cols),y=grid*Math.floor(k/cols)
  const size=grid-2*pad,h=grid/materials.length-2*pad
  for(const [index,part] of materials.entries()){
    const img=part.getBaseColorTexture().getImage()
    const tile=await sharp(img).removeAlpha().resize(size,h,{fit:'fill'}).extend({top:pad,bottom:pad,left:pad,right:pad,extendWith:'copy'}).png().toBuffer()
    atlas.push({input:tile,left:x,top:y+index*(h+2*pad)})
  }
  const vertices=[],normals=[],uv=[],indices=[]
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(n=>-n)
  for(const node of root.listNodes()){
    if(!node.getMesh())continue
    const matrix=new Matrix4().makeRotationY(turns*Math.PI*.5).multiply(new Matrix4().fromArray(node.getWorldMatrix()))
    for(const prim of node.getMesh().listPrimitives()){
      const p=prim.getAttribute('POSITION'),n=prim.getAttribute('NORMAL'),t=prim.getAttribute('TEXCOORD_0')
      const offset=vertices.length/3
      const dy=materials.indexOf(prim.getMaterial())*(h+2*pad)
      for(let i=0;i<p.getCount();i++){
        const v=new Vector3(...p.getElement(i,[])).applyMatrix4(matrix).toArray()
        const d=new Vector3(...n.getElement(i,[])).transformDirection(matrix)
        for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],v[j]);hi[j]=Math.max(hi[j],v[j])}
        vertices.push(...v);normals.push(...d.toArray())
        const [u,vv]=t.getElement(i,[])
        uv.push((x+pad+size*u)/(grid*cols),(y+dy+pad+h*vv)/(grid*rows))
      }
      for(const i of prim.getIndices().getArray())indices.push(i+offset)
    }
  }
  for(let i=0;i<vertices.length;i+=3){
    for(let j=0;j<3;j++){
      const ratio=dims[j]/(hi[j]-lo[j])
      vertices[i+j]=(vertices[i+j]-lo[j])*ratio-(j===1?.012:.5*dims[j])
      normals[i+j]/=ratio
    }
    const scale=1/(Math.hypot(normals[i],normals[i+1],normals[i+2])||1)
    for(let j=0;j<3;j++)normals[i+j]*=scale
  }
  const raw=new Uint32Array(indices),p=new Float32Array(vertices),t=new Float32Array(uv)
  const room=!!furniture[key]
  const flags=['RegularizeLight','Prune']
  const garden=!!gardenProps[key]
  if(garden)flags.push('Permissive')
  const [idx]=raw.length>budget*3?meshopt.simplifyWithAttributes(raw,p,3,t,2,garden?[.21,.21]:[.38,.38],null,budget*3,garden?.036:room?.024:.017,flags):[raw]
  const [remap,count]=meshopt.compactMesh(idx)
  const prim=dest.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR',Uint16Array.from(idx)))
  for(const [sem,data,stride] of [['POSITION',p,3],['NORMAL',normals,3],['TEXCOORD_0',t,2]]){
    const dense=new Float32Array(count*stride)
    for(let i=0;i<remap.length;i++)if(remap[i]<count)for(let j=0;j<stride;j++)dense[remap[i]*stride+j]=data[i*stride+j]
    // Pruning can remove outlying pegs or loose triangles. Fit the compact
    // geometry to the gameplay footprint and ground the surviving mesh.
    if(garden&&sem==='POSITION')for(let axis=0;axis<3;axis++){
      let a=Infinity,b=-Infinity
      for(let i=axis;i<dense.length;i+=3){a=Math.min(a,dense[i]);b=Math.max(b,dense[i])}
      for(let i=axis;i<dense.length;i+=3)dense[i]=(dense[i]-a)/(b-a)*dims[axis]-(axis===1?.012:dims[axis]*.5)
    }
    // A millimetre grid keeps lossless compression efficient. Poles, battens
    // and tyre edges retain their UV splits and their small curved profiles.
    const steps=sem==='POSITION'?2048:sem==='NORMAL'?256:32768
    for(let i=0;i<dense.length;i++)dense[i]=Math.round(dense[i]*steps)/steps
    prim.setAttribute(sem,acc('VEC'+stride,dense))
  }
  scene.addChild(dest.createNode(key).setMesh(dest.createMesh(key).addPrimitive(prim)))
  console.log(key,idx.length/3,count)
}
const jpeg=await sharp({create:{width:grid*cols,height:grid*rows,channels:3,background:'#888888'}})
  .composite(atlas).jpeg({quality:85}).toBuffer()
tex.setImage(new Uint8Array(jpeg))
dest.getRoot().getAsset().copyright='CC0 · Mint · Elsewhere 3D adaptation'
await io.write('assets/scenery.glb',dest)

