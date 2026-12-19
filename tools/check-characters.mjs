import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {generateDNA,decodeDNA,encodeDNA} from '../src/wardrobe/dna.js'
import {underwearField} from '../src/wardrobe/physique.js'
import {identity} from '../src/wardrobe/identity.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'

const count=Number(process.argv[2]||1000)
assert(Number.isSafeInteger(count)&&count>=10)
const io=new NodeIO()
const rigs=[]
for(const name of ['hiker','female-mechanic','fisherman','man-in-t-shirt','woman-in-sweater','construction-worker','mechanic']){
  const doc=await io.read('assets/characters/'+name+'.glb')
  for(const image of doc.getRoot().listTextures())image.dispose()
  const bytes=await io.writeBinary(doc)
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  rigs.push(scene.getObjectByProperty('isSkinnedMesh',true).skeleton)
}
function build(i,infected,custom){
  const rig=i%7,model=rig<3?rig:rig-3,lod=Math.floor(i/7)%3
  const sk=rigs[rig]
  let code=generateDNA(i)
  if(custom&&i<4){
    const data=decodeDNA(code)
    data.values=data.values.map((_,j)=>j===underwearField?i%2:i<2?63*i:63*((i+j)%2))
    code=encodeDNA(data)
  }
  const {state,traits}=identity(code,infected?Math.floor(i/3)%6:-1)
  const start=performance.now()
  const geo=outfitMesh(sk,model,state,{lod,skinned:true,traits:custom?traits:undefined,female:model%2===1})
  const duration=performance.now()-start
  const {position,skinWeight,skinIndex,faceMotion}=geo.attributes
  if(lod===0){
    assert(faceMotion.normalized&&faceMotion.array instanceof Int8Array)
    assert.equal(faceMotion.itemSize,2)
  }else assert.equal(faceMotion,undefined)
  for(const attr of Object.values(geo.attributes)){
    assert.equal(attr.count,position.count)
    for(const x of attr.array)if(!Number.isFinite(x))throw Error('Nonfinite attribute at '+i)
  }
  for(const index of geo.index.array)assert(index<position.count)
  for(let j=0;j<skinWeight.array.length;j+=4){
    let total=0
    for(let k=j;k<j+4;k++){
      assert(skinIndex.array[k]<sk.bones.length)
      assert(skinWeight.array[k]>=0)
      total+=skinWeight.array[k]
    }
    assert(Math.abs(total-1)<1e-5)
  }
  assert(geo.boundingSphere.radius<3)
  const triangles=geo.index.count/3
  geo.dispose()
  return {duration,triangles,lod}
}
for(let i=0;i<63;i++)build(i,i%2,false)
for(const custom of [false,true]){
  const rows=[[],[],[]]
  for(let i=0;i<count;i++)for(const infected of [false,true]){
    const sample=build(i,infected,custom)
    rows[sample.lod].push(sample)
  }
  console.log(JSON.stringify({custom,count,levels:rows.map(samples=>{
    samples.sort((a,b)=>a.duration-b.duration)
    const ms=p=>+samples[Math.ceil(samples.length*p)-1].duration.toFixed(3)
    return {n:samples.length,median:ms(.5),p95:ms(.95),p99:ms(.99),
      meanTriangles:Math.round(samples.reduce((s,r)=>s+r.triangles,0)/samples.length)}
  })}))
}
