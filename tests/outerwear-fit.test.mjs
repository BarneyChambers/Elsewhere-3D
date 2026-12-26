import test from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {AnimationMixer,ShaderMaterial,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {hash} from '../src/geo.js'
import {selectGun} from '../src/field-state.js'
import {Survivor} from '../src/survivor.js'
import {changeBuild} from '../src/wardrobe/dna.js'
import {features} from '../src/wardrobe/portrait.js'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {armPanels} from '../src/wardrobe/limbs.js'
import {headgear} from '../src/wardrobe/headgear.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {leg,torso} from '../src/wardrobe/patterns.js'
import {Tailor} from '../src/wardrobe/tailor.js'
import {equip,remove,damage} from '../src/wardrobe/wardrobe.js'
import {world} from './fixture.mjs'

async function load(name,model){
  const io=new NodeIO(),doc=await io.read('assets/characters/'+name+'.glb')
  for(const image of doc.getRoot().listTextures())image.dispose()
  const {scene:root,animations}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return {name,model,root,animations,mesh,sk:mesh.skeleton,...identity(starterDNA(name))}
}
const rigs=await Promise.all(['hiker','female-mechanic','fisherman'].map(load))

function outfit(state,pieces){
  for(const id of pieces){
    if(id==='hoodie'||id==='fleece')state=remove(remove(state,'jacket'),'coat')
    if(id==='skiJacket')state=remove(state,'coat')
    state=equip(state,id)
  }
  return state
}

test('the folded knit cap clears the eyebrows, covers the nape and keeps its ribs at both detail levels',()=>{
  for(const {state,traits,sk,model} of rigs)for(const hero of [false,true]){
    const wear=equip(state,'beanie'),cap=wear.items.find(g=>g.id==='beanie')
    const b=new Tailor(sk,model,0,wear.seed,true,features(wear,model===1,traits))
    b.hero=hero
    b.performance=!hero
    b.start(cap)
    headgear.beanie(b,cap)
    const eye=b.fit('Head',0,1640,0)
    let brow=Infinity,nape=Infinity
    for(const [i,p] of b.points.entries()){
      if(p.z>eye.z+85)brow=Math.min(brow,p.y-eye.y)
      if(p.z<eye.z-85)nape=Math.min(nape,p.y-eye.y)
      assert.equal(b.rig[4*i],b.joints.Head)
      assert(b.texels[2*i]>0&&b.texels[2*i+1]>0)
      assert(b.normals[i].lengthSq()>.99)
    }
    assert(brow>23&&brow<44&&nape<8&&nape>-15)
    assert(b.points.length<=(hero?540:230))
  }
})

test('loaded outdoor clothing keeps the starter budgets, one draw and usable normals',()=>{
  const kits=[['daypack'],['fieldPack'],['rucksack'],['assaultPack'],['expeditionPack'],
    ['vest','expeditionPack'],['vest','rucksack'],['parka','rucksack'],['parka','mittens'],
    ['heavyPlate','rucksack'],['plateCarrier','expeditionPack'],
    ['raincoat','expeditionPack'],['raincoat','rucksack'],['parka','toolRig'],
    ['parka','daypack','toolRig'],['hoodie','daypack','toolRig'],['parka','expeditionPack','toolRig'],
    ['hoodie','rucksack'],['fleece','rucksack'],['skiJacket','rucksack']]
  for(const {name,model,sk,state,traits} of rigs)for(const pieces of kits){
    const label=[name,...pieces].join('/'),wear=outfit(state,pieces)
    const geo=outfitMesh(sk,model,wear,{skinned:true,hero:true,traits})
    const {position,normal,skinWeight}=geo.attributes
    assert.equal(geo.groups.length,0)
    assert(geo.index.array instanceof Uint16Array)
    assert(geo.index.count/3<=30000&&position.count<=17000,label)
    for(const attr of Object.values(geo.attributes))assert(attr.array.every(Number.isFinite),label)
    for(let i=0;i<position.count;i++){
      const len=normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2
      assert(len>.94&&len<1.06,label+' normal '+i)
      assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6,label)
    }
    geo.dispose()
  }
})

test('a loaded, torn winter coat keeps its underlying arm and fits within the hero cut',()=>{
  const {sk,model,state,traits}=rigs[0]
  const winter=outfit(state,['toolRig','rucksack'])
  const key=Math.fround((hash('skin',state.seed)>>>0)/4294967296)
  for(const fit of [.8,1.25]){
    const coat=equip(winter,'parka',{sleeve:1,fit})
    const meshes=[coat,damage(coat,'coat','torn',.89,'rightShoulder')].map(wear=>
      outfitMesh(sk,model,wear,{skinned:true,hero:true,traits}))
    const [whole,torn]=meshes.map(geo=>{
      const {uv,position}=geo.attributes
      assert(geo.index.count/3<=30000&&position.count<=17000)
      let count=0
      for(let i=0;i<uv.count;i++)if(uv.getY(i)===key&&position.getY(i)>1&&position.getY(i)<1.4)count++
      geo.dispose()
      return count
    })
    assert(torn>whole+100)
  }
})

// Read the actual cut edges before the two UV islands are packed. Exact
// equality of the bind positions and both influences is necessary for
// these seams to stay closed under arbitrary arm and shoulder rotations.
function fittedCoat({name,model,sk},id,build,performance=false){
  const code=starterDNA(name)
  const {state,traits}=identity(build?changeBuild(code,build):code)
  const wear=outfit(state,[id]),item=wear.items.find(g=>g.id===id)
  const b=new Tailor(sk,model,0,wear.seed,true,features(wear,model===1,traits))
  b.hero=!performance
  b.performance=performance
  b.hasPack=!!build
  b.sleeveSides=[-1,1]
  b.sleeveTop=id
  const skin={color:b.person.skin,condition:{}}
  b.start(skin)
  b.base=torso(b,skin,null,true,1466)
  b.start(item)
  torso(b,item,skin.color)
  const body=b.outer.grid.flat(2)
  for(const s of b.sleeveSides){
    const arms=armPanels(b,item,s===1?'LeftArm':'RightArm',s,false,859,0,11,false)
    for(const panel of arms)for(const i of panel.at(-1)){
      const match=body.find(j=>b.points[i].distanceToSquared(b.points[j])<1e-8)
      assert.notEqual(match,undefined,[name,id,build].join('/'))
      assert.deepEqual(b.rig.slice(4*i,4*i+4),b.rig.slice(4*match,4*match+4))
      assert(b.normals[i].dot(b.normals[match])>.9999)
    }
  }
  return b
}

test('the parka opens along the thighs and the shaped shoulders stay sewn on narrow and heavy builds',()=>{
  for(const rig of rigs)for(const build of ['Skinny','Heavy']){
    for(const id of ['fieldJacket','hoodie','skiJacket','fleece'])fittedCoat(rig,id,build)
    const b=fittedCoat(rig,'parka',build)
    const [front]=b.outer.grid,mid=(front[0].length-1)/2
    const opening=row=>b.points[row[mid+1]].x-b.points[row[mid-1]].x
    assert(opening(front[0])>30&&opening(front[0])<=55)
    assert(opening(front[b.outer.ys.indexOf(895)])<=10)
    for(const s of [-1,1]){
      const edge=front[0][mid+s]
      assert.equal(b.rig[edge*4+1],b.joints[s<0?'RightUpLeg':'LeftUpLeg'])
      assert.equal(b.rig[edge*4+2],1)
    }
  }
})

test('Performance coats overlap at rest and open along a single thigh on a split stride',()=>{
  for(const rig of rigs)for(const id of ['raincoat','parka']){
    const b=fittedCoat(rig,id,undefined,true)
    const [front]=b.outer.grid,mid=(front[0].length-1)/2
    const used=new Set(b.triangles)
    for(const [r,row] of front.entries()){
      if(b.outer.ys[r]>=895)break
      const i=row[mid],edge=row[mid+1]
      assert(used.has(i),id+' missing front overlap')
      assert(b.points[i].x<0&&b.points[edge].x>0)
      assert(b.points[i].z<b.points[edge].z)
      assert.deepEqual(b.rig.slice(i*4,i*4+4),b.rig.slice(edge*4,edge*4+4))
      assert.notEqual(b.rig[i*4+1],b.rig[row[mid-1]*4+1])
    }
  }
})

test('the fitted oilskin returns to each moving trouser leg across walk, run, sprint and strafe',()=>{
  const rig=rigs.find(r=>r.name==='fisherman')
  const {root,animations,mesh,state}=rig
  const b=fittedCoat(rig,'raincoat')
  const [front]=b.outer.grid[0],mid=(front.length-1)/2
  const start=b.triangles.length,pants=state.items.find(g=>g.id==='workPants')
  b.start(pants)
  for(const s of [-1,1])leg(b,pants,s)
  const original=mesh.geometry,geo=mesh.geometry=b.finish(true)
  const mixer=new AnimationMixer(root),nearest=new Vector3()
  const points=new Map(),surface=[]
  const edges=[front[mid-1],front[mid+1]]
  for(const i of edges)points.set(i,new Vector3())
  for(let k=start;k<b.triangles.length;k+=3){
    const tri=b.triangles.slice(k,k+3)
    for(const i of tri)if(!points.has(i))points.set(i,new Vector3())
    surface.push(new Triangle(...tri.map(i=>points.get(i))))
  }
  try{
    for(const name of ['walk','run','Sprint_Loop','Running_Strafe_Left','Running_Strafe_Right']){
      const clip=animations.find(c=>c.name===name)
      const action=mixer.clipAction(clip).play()
      for(let frame=0;frame<8;frame++){
        mixer.setTime(frame*clip.duration/8)
        root.updateMatrixWorld(true)
        for(const [i,p] of points)mesh.applyBoneTransform(i,p.fromBufferAttribute(geo.attributes.position,i))
        for(const i of edges){
          const p=points.get(i)
          let gap=Infinity
          for(const tri of surface)gap=Math.min(gap,tri.closestPointToPoint(p,nearest).distanceTo(p))
          assert(gap>.005&&gap<.035,name+' frame '+frame+' vent clearance '+gap)
        }
      }
      action.stop()
    }
  }finally{
    mesh.geometry=original
    mixer.uncacheRoot(root)
    geo.dispose()
  }
})

test('a ripped or missing sleeve keeps the backing and a complete arm',()=>{
  for(const {model,sk,state,traits} of rigs){
    const intact=equip(state,'parka')
    const whole=outfitMesh(sk,model,intact,{skinned:true,hero:true,traits})
    for(const zone of ['torso','leftSleeve']){
      const worn=damage(intact,'coat','torn',.91,zone)
      const geo=outfitMesh(sk,model,worn,{skinned:true,hero:true,traits})
      const tag=id=>Math.fround((hash(id,state.seed)>>>0)/4294967296)
      const count=(g,id)=>{
        const {uv}=g.attributes
        let n=0
        for(let i=0;i<uv.count;i++)if(uv.getY(i)===tag(id))n++
        return n
      }
      assert(count(geo,'parka')<count(whole,'parka'))
      assert(count(geo,'skin')>count(whole,'skin'))
      assert(geo.attributes.position.array.every(Number.isFinite))
      geo.dispose()
    }
    whole.dispose()
  }
})

// Deform the load and the dressed body independently. Only the frame
// and attachment points should be rigid. Pinning a rear shoulder to the
// frame instead opens a gap when the character leans over the stock.
function checkHarness(actor){
  const mesh=actor.clothes,{attributes,index}=mesh.geometry
  const {uv,position,skinIndex,skinWeight}=attributes
  const tag=id=>Math.fround((hash(id,actor.fitted.seed)>>>0)/4294967296)
  const pack=tag('rucksack'),vest=tag('vest')
  const joints=mesh.skeleton.bones.map(b=>b.name)
  const points=[],samples=[],shell=[]
  const h=new Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[joints.indexOf('Hips')].clone().invert())
  for(let i=0;i<position.count;i++){
    const id=uv.getY(i)
    if(id!==pack&&id!==vest)continue
    if(id===pack){
      const rigid=joints[skinIndex.getX(i)]==='Spine02'&&joints[skinIndex.getY(i)]==='Spine01'&&
        Math.abs(skinWeight.getY(i)-.78)<1e-5
      if(rigid||position.getY(i)<h.y+.17)continue
      samples.push(i)
    }
    points[i]=mesh.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i))
  }
  for(let t=0;t<index.count;t+=3){
    const a=index.getX(t),b=index.getX(t+1),c=index.getX(t+2)
    if(uv.getY(a)===vest)shell.push(new Triangle(points[a],points[b],points[c]))
  }
  assert(samples.length>125&&shell.length>0)
  const nearest=new Vector3()
  for(const i of samples){
    const p=points[i]
    assert(shell.some(tri=>tri.closestPointToPoint(p,nearest).distanceToSquared(p)<.035**2),
      actor.name+' shoulder webbing '+i)
  }
}

test('the vest and rucksack stay fitted at rest and at rifle aim in either order',()=>{
  for(const rig of rigs){
    const actor=new Survivor({settings:{quality:2},material:uniforms=>new ShaderMaterial({uniforms})},rig.name,rig)
    actor.view.player=actor
    const g=world({mode:'explore',outfit:rig.name})
    Object.defineProperty(g,'degrees',{value:18})
    g.wardrobe=outfit(rig.state,rig.model?['vest','rucksack']:['rucksack','vest'])
    for(const aiming of [false,true]){
      if(aiming)assert(selectGun(g,'warden'))
      g.focus=aiming
      for(let i=0;i<72;i++){
        g.time+=1/60
        actor.pose(g,g.time,1/60)
        actor.root.updateMatrixWorld(true)
      }
      assert(actor.fittedHero)
      checkHarness(actor)
    }
    actor.dispose()
  }
})
