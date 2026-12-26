import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {features} from '../src/wardrobe/portrait.js'
import {equip,infect} from '../src/wardrobe/wardrobe.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {Tailor} from '../src/wardrobe/tailor.js'
import {sleeve,torso} from '../src/wardrobe/patterns.js'
import {hand,gloves} from '../src/wardrobe/equipment.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
async function rig(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  return scene.getObjectByProperty('isSkinnedMesh',true).skeleton
}

// Count connected patches, including fingers that share only the palm.
function components(neighbours,keep=()=>true){
  const open=new Set([...neighbours.keys()].filter(keep))
  let count=0
  while(open.size){
    const todo=[open.values().next().value]
    count++
    while(todo.length){
      const i=todo.pop()
      if(open.delete(i))for(const j of neighbours.get(i))if(open.has(j))todo.push(j)
    }
  }
  return count
}
function inspect(b,first,start,cuff,id){
  const edges=new Map(),links=new Map(),n=b.points.length
  const tri=b.triangles.slice(first)
  for(let k=0;k<tri.length;k++){
    const i=tri[k],j=tri[k%3===2?k-2:k+1]
    const key=Math.min(i,j)*n+Math.max(i,j)
    if(!links.has(i))links.set(i,[])
    links.get(i).push(j)
    if(!edges.has(key))edges.set(key,i)
    else{
      assert.equal(edges.get(key),j,'duplicate face or inconsistent winding')
      edges.set(key,null)
    }
  }
  // One disk from the sleeve edge to all fingertips. Include the
  // integrated nail beds, wrist snaps and knuckle protection.
  assert.equal(components(links),1,id)
  assert.equal(links.size-edges.size+tri.length/3,1,id)
  const moving=components(links,i=>b.uv[2*i]<0)
  const padded=id==='mittens'||id==='boxingGloves'
  assert.equal(moving,id==='dinoClaws'?0:padded?2:5,id)
  if(!id)assert.equal(components(links,i=>b.finishData[4*i+1]>.25),5,'five nail beds')

  const rim=[...edges.values()].filter(i=>i!==null)
  assert.equal(rim.length,cuff.length,id)
  for(const i of cuff){
    const j=rim.find(j=>b.points[j].equals(b.points[i]))
    assert.notEqual(j,undefined,'missing wrist vertex')
    assert.deepEqual(b.rig.slice(j*4,j*4+4),b.rig.slice(i*4,i*4+4))
    if(!id)assert(b.normals[j].dot(b.normals[i])>.999,'wrist shading')
  }
  for(let i=start;i<n;i++){
    assert(links.has(i)&&Number.isFinite(b.points[i].lengthSq()))
    assert(Math.abs(b.normals[i].lengthSq()-1)<.001)
    // Test before the signed byte conversion can clamp or wrap.
    assert(Math.abs(b.lids[2*i])<=.016&&Math.abs(b.lids[2*i+1])<=1,'hinge overflow')
  }
}

const names=['hiker','female-mechanic','fisherman']
for(const [model,name] of names.entries()){
  test(name+' has joined wrists, fingers and glove fittings on both sides within the local detail budget',async()=>{
    const sk=await rig(name)
    const {state,traits}=identity(starterDNA(name))
    for(const id of [null,...Object.keys(gloves)]){
      const item=id&&equip(state,id).items.find(g=>g.id===id)
      for(const side of [-1,1]){
        let low
        for(const hero of [false,true]){
          const person=features(state,model===1,traits,side===1?'Skinny':'Heavy')
          const b=new Tailor(sk,model,0,state.seed,true,person)
          const skin={color:person.skin,condition:{},fit:1,sleeve:1}
          b.flexHands=true
          b.hero=hero
          b.glove=id?{hem:860+gloves[id][1]}:null
          b.start(skin)
          if(model===1){
            // The bare shoulder has an 18-point wrist. A jacket has 16.
            b.armholes=[side]
            b.base=torso(b,skin,null,true)
            sleeve(b,skin,side,true)
          }else{
            const shirt=state.items.find(g=>g.id==='fieldJacket'||g.id==='raincoat')
            b.base=torso(b,skin,null,true,1466)
            b.sleeveTop=shirt.id
            b.sleeveSides=[side]
            b.start(shirt)
            torso(b,shirt,skin.color)
            b.start(shirt)
            sleeve(b,shirt,side)
          }
          const seam=b.wrists?.[side]
          const rim=id?b.glove.rim:seam[0].concat(seam[1].slice(1,-1))
          assert.equal(rim.length,model===1?18:16)
          const start=b.points.length,first=b.triangles.length
          b.start(item||skin)
          hand(b,item||skin,side,!id)
          const vertices=b.points.length-start,triangles=(b.triangles.length-first)/3
          if(!hero){low={vertices,triangles};continue}
          assert(vertices-low.vertices<=625&&triangles-low.triangles<=900,
            JSON.stringify({id,side,vertices,triangles,low}))
          inspect(b,first,start,rim,id)
        }
      }
    }
  })
}

test('local hand detail stays off the crowd, infected, previews and distant rigs',async()=>{
  const sk=await rig('hiker')
  const {state,traits}=identity(starterDNA('hiker'))
  const healthy=equip(state,'workGloves')
  for(const [outfit,options] of [[healthy,{crowd:true}],[infect(healthy,3),{skinned:true}],
    [healthy,{skinned:true,single:'workGloves'}],[healthy,{skinned:true,lod:1}]]){
    const a=outfitMesh(sk,0,outfit,{...options,traits})
    const b=outfitMesh(sk,0,outfit,{...options,traits,hero:true})
    assert.equal(a.index.count,b.index.count)
    assert.deepEqual(a.attributes.position.array,b.attributes.position.array)
    assert.deepEqual(a.attributes.uv.array,b.attributes.uv.array)
    a.dispose()
    b.dispose()
  }
})
