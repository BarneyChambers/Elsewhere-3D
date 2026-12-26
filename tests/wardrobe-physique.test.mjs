import test from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {changeBuild,decodeDNA,encodeDNA,generateDNA,fields} from '../src/wardrobe/dna.js'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {hash} from '../src/geo.js'
import {AnimationMixer,DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {bodyTypes,buildFor,physique,crowdFrame} from '../src/wardrobe/physique.js'
import {features} from '../src/wardrobe/portrait.js'
import {Tailor} from '../src/wardrobe/tailor.js'
import {armPanels} from '../src/wardrobe/limbs.js'
import {torso,sleeve} from '../src/wardrobe/patterns.js'
import {luggage} from '../src/wardrobe/luggage.js'
import {accessories,hand} from '../src/wardrobe/equipment.js'
import {dress,infect,edit,equip,remove,serialize} from '../src/wardrobe/wardrobe.js'
import {actorOutfit,generateOutfit} from '../src/wardrobe/population.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {fittings} from '../src/infected-body.js'

const builds=Object.keys(bodyTypes)
const io=new NodeIO()
async function rig(name){
  const doc=await io.read('assets/characters/'+name+'.glb')
  for(const im of doc.getRoot().listTextures())im.dispose()
  const {scene,animations}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
  return {scene,animations,sk:scene.getObjectByProperty('isSkinnedMesh',true).skeleton}
}
const man=await rig('man-in-t-shirt'),woman=await rig('mechanic')

test('all ten frames occur naturally, with stable residuals and signed-byte distant proportions',()=>{
  const measurements=new Map(builds.map(name=>[name,new Set()]))
  assert.equal(measurements.size,10)
  for(let seed=0;seed<6000;seed++){
    const f=fittings[seed%4],p=physique(seed,f.female)
    const values=crowdFrame(seed,f.female,f.waist+f.rise)
    measurements.get(buildFor(seed)).add(p.waist)
    assert(values.every(v=>Number.isFinite(v)&&Math.abs(v)<=1))
    const [torso,middle,seat,level]=values.map(x=>Math.round(x*127)/127)
    assert(Math.abs((1+torso)*(f.female?.907:.993)-p.chest)<.005)
    assert(Math.abs((1+middle)*(f.female?.876:.984)-p.waist)<.005)
    assert(Math.abs((1+seat)*(f.female?1.042:.941)-p.hip)<.005)
    assert(Math.abs(level*(f.waist+f.rise)/1250-1)<.006)
    if(seed<100){
      const fresh=features(dress(1,seed,-1),f.female)
      const late=features(dress(16,seed,5),f.female)
      assert.deepEqual(fresh.physique,p)
      assert.deepEqual(late.physique,p)
    }
  }
  for(const [name,set] of measurements)assert(set.size>90,name)
})

test('body shape changes actual cloth, limbs and depth while preserving grip, sole and face anchors',()=>{
  for(const [female,model,{sk}] of [[true,3,woman],[false,0,man]]){
    const state=dress(1,61,2)
    const sample=name=>{
      const b=new Tailor(sk,model,0,state.seed,true,features(state,female,null,name))
      const fit=(x,y,z)=>b.fit('Spine02',x,y,z)
      const limb=(name,x,y,z,span)=>b.fit(name,x+span,y,z).distanceTo(b.fit(name,x-span,y,z))
      const g=outfitMesh(sk,model,state,{female,build:name,single:'tee'})
      const pos=g.attributes.position,waistY=fit(0,1084,0).y*.001
      let width=0,protrusion=-Infinity
      for(let i=0;i<pos.count;i++)if(Math.abs(pos.getY(i)-waistY)<.004&&Math.abs(pos.getX(i))<.267){
        width=Math.max(width,pos.getX(i))
        protrusion=Math.max(protrusion,pos.getZ(i))
      }
      g.dispose()
      return {width,protrusion,hip:fit(170,924,0).x,back:fit(63,891,-133).z,
        arm:limb('LeftArm',241,1232,-17,47),leg:limb('RightUpLeg',-96,702,12,70),
        hand:b.fit('LeftHand',362,860,20),foot:b.fit('RightFoot',-99,1,75),face:b.fit('Head',73,1616,48)}
    }
    const [thin,muscular,fit,curved,soft,large]=['Skinny','Powerful','Athletic','Hourglass','Chubby','Heavy'].map(sample)
    assert(thin.width>.06)
    assert(soft.width>thin.width+.061)
    assert(large.width>soft.width&&large.protrusion>soft.protrusion)
    assert(soft.protrusion>thin.protrusion+.066)
    assert(muscular.arm>fit.arm&&fit.arm>thin.arm*1.37)
    assert(curved.hip/curved.width>fit.hip/fit.width)
    assert(large.back<thin.back-41)
    assert(soft.leg>thin.leg*1.41)
    for(const other of [muscular,fit,curved,soft,large]){
      for(const key of ['hand','foot','face'])assert.deepEqual(other[key],thin[key])
    }
  }
})

test('the bra and G-string keep their opaque panels and slim straps at every detail level',()=>{
  const material=new MeshBasicMaterial({side:DoubleSide})
  try{
    for(const [female,model,{sk}] of [[true,3,woman],[false,0,man]])for(const lod of [0,1,2]){
      for(const [build,size] of [['Skinny',0],['Hourglass',32],['Heavy',63]]){
        const data=decodeDNA(changeBuild(generateDNA(71),build))
        data.values[fields.indexOf('Breast')]=size
        data.values[fields.indexOf('Underwear')]=1
        const {state,traits}=identity(encodeDNA(data),lod===1?5:-1)
        const geo=outfitMesh(sk,model,state,{female,lod,traits,skinned:true})
        const mesh=new Mesh(geo,material)
        const b=new Tailor(sk,model,lod,state.seed,true,features(state,female,traits))
        const {finish,dye,skinWeight}=geo.attributes
        const probe=(x,y,back=false)=>{
          const origin=b.fit('Spine02',x,y,0).multiplyScalar(.001)
          origin.z=back?-1:1
          const [hit]=new Raycaster(origin,new Vector3(0,0,back?1:-1)).intersectObject(mesh)
          const name=[build,lod,x,y,back].join('/')
          assert.ok(hit,name)
          const {a,b:second,c}=hit.face
          const fabric=finish.getX(a)>=0
          for(const i of [a,second,c]){
            assert.equal(finish.getX(i)>=0,fabric,name)
            assert.equal(dye.getW(i),1,name)
            assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-5,name)
          }
          return fabric
        }
        assert(probe(-72,1260)&&probe(72,1260),'both cups')
        assert(!probe(0,1110),'abdomen')
        assert(probe(12,858),'front panel')
        assert(!probe(118,868),'high leg opening')
        assert(probe(2,874,true)&&!probe(70,874,true),'narrow back strap')
        assert(geo.attributes.position.array.every(Number.isFinite))
        assert(geo.index.array.every(i=>i<geo.attributes.position.count))
        geo.dispose()
      }
    }
  }finally{material.dispose()}
})

test('armpit and shoulder loops stay welded through a reaching pose',()=>{
  const {sk,scene,animations}=man
  const mixer=new AnimationMixer(scene)
  const clip=animations.find(c=>c.name==='Zombie_Scratch')
  assert(clip)
  const action=mixer.clipAction(clip).play()
  try{
    const pairs=[]
    for(const name of builds){
      const b=new Tailor(sk,0,0,42,true,features(dress(8,42,2),false,null,name))
      const skin={condition:{},loss:.4,color:0x9e877e,fit:1}
      b.start(skin)
      b.armholes=[-1,1]
      b.base=torso(b,skin,0,true,1265)
      const body=b.base.grid.flat(2)
      for(const sign of [-1,1]){
        const arm=armPanels(b,skin,sign===1?'LeftArm':'RightArm',sign,true,859,0,-9,false)
        for(const panel of arm)for(const i of panel.at(-1)){
          const j=body.find(j=>b.points[j].distanceToSquared(b.points[i])<1e-8)
          assert.notEqual(j,undefined,name)
          const weights=k=>b.rig.slice(4*k,4*k+4)
          assert.deepEqual(weights(i),weights(j))
          assert(b.normals[i].dot(b.normals[j])>.9999)
          pairs.push([[b.points[i],weights(i)],[b.points[j],weights(j)]])
        }
      }
    }
    const skin=([point,[i,j,t]])=>{
      const pose=k=>new Vector3().copy(point).multiplyScalar(.001).applyMatrix4(sk.boneInverses[k]).applyMatrix4(sk.bones[k].matrixWorld)
      return pose(i).lerp(pose(j),t)
    }
    for(const f of [.01,.3,.55,.93]){
      mixer.setTime(f*clip.duration)
      scene.updateMatrixWorld(true)
      for(const [a,d] of pairs)assert(skin(a).distanceTo(skin(d))<1e-6)
    }
  }finally{action.stop();mixer.uncacheRoot(scene)}
})

test('set-in sleeves share the fitted coat edge on both sides and follow its joints',()=>{
  for(const [id,len] of [['raincoat',1],['fieldJacket',1],['rolledShirt',.63],['tee',.28]]){
    for(const name of builds){
      const state=equip({...dress(1,42,-1),items:[]},id)
      const item={...state.items[0],sleeve:len}
      const b=new Tailor(man.sk,0,0,state.seed,true,features(state,false,null,name))
      b.sleeveTop=id
      b.sleeveSides=[-1,1]
      b.start(item)
      torso(b,item,0)
      const {ys,grid}=b.outer
      const r=ys.indexOf(1353)
      for(const sign of b.sleeveSides){
        const arm=armPanels(b,item,sign===1?'LeftArm':'RightArm',sign,false,1405-546*len,0,11,false)
        for(const side of [0,1]){
          const edge=arm[side].at(-1),front=grid[side],k=sign>0?front[r].length-1:0
          const seam=[front[r][k],front[r][k-sign],...front.slice(r,r+5).map(row=>row[k-2*sign]),
            front[r+4][k-sign],front[r+4][k]]
          assert.equal(edge.length,seam.length)
          for(const [col,i] of edge.entries()){
            const j=seam[col]
            assert(b.points[i].distanceToSquared(b.points[j])<1e-8,id+' / '+name)
            assert.deepEqual(b.rig.slice(i*4,i*4+4),b.rig.slice(j*4,j*4+4))
            assert(b.normals[i].dot(b.normals[j])>.9999)
          }
        }
      }
    }
  }
})

test('a cropped outfit survives all LODs and decay stages without mutating its source',()=>{
  const base=edit(dress(15,99,-1),'shirt',{length:.68})
  const saved=serialize(base)
  for(const [i,build] of builds.entries())for(const lod of [0,1,2]){
    const state=infect(base,i%7-1)
    const geo=outfitMesh(woman.sk,3,state,{female:true,build,lod})
    const {fabricUV,position,normal,dye,rigJoints,finish}=geo.attributes
    assert(normal.array instanceof Int16Array&&normal.normalized)
    assert(dye.array instanceof Uint8Array&&dye.normalized)
    assert.equal(dye.itemSize,4)
    assert.equal(normal.itemSize,4)
    assert(fabricUV.array instanceof Uint16Array&&fabricUV.normalized)
    assert.equal(fabricUV.count,position.count)
    assert.equal(fabricUV.array.byteLength,position.count*4)
    assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
    assert(geo.index.array.every(k=>k<position.count))
    let panels=0,skin=0
    for(let k=0;k<position.count;k++){
      assert.equal(dye.getW(k),1)
      assert.equal(normal.getW(k),0)
      const x=fabricUV.getX(k)
      if(x&&finish.getX(k)>=0)panels++
      if(x>.5&&finish.getX(k)<-.5)skin++
      assert(rigJoints.getZ(k)>=0&&rigJoints.getZ(k)<=1)
      assert(rigJoints.getX(k)<woman.sk.bones.length&&rigJoints.getY(k)<woman.sk.bones.length)
    }
    if(lod<2)assert(panels>100)
    if(!lod)assert(skin>90)
    assert.equal(!!geo.attributes.faceMotion,!lod)
    geo.dispose()
  }
  assert.equal(serialize(base),saved)
})

test('fitted looks spawn on the street without changing the clothing key or cold weather layers',()=>{
  const found=new Set()
  for(let i=0;i<800;i++){
    const sample=degrees=>generateOutfit(9123,'case/'+i,{degrees,stage:1})
    const mild=sample(21),cold=sample(-14)
    assert.equal(mild.seed,cold.seed)
    const crop=state=>state.items.some(g=>['tee','blouse','satinShirt','tank','stringer'].includes(g.id)&&g.length<.9)
    if(crop(mild))found.add(buildFor(mild.seed))
    assert(!crop(cold))
  }
  assert(found.size>=7)
})

test('front and back panels meet at each side of a shirt and the neck down to the last millimetre',()=>{
  const state=dress(1,89,1)
  for(const build of builds)for(const level of [0,1,2]){
    const b=new Tailor(woman.sk,3,level,state.seed,true,features(state,true,null,build))
    const skin={condition:{},color:b.person.skin}
    const tee=state.items.find(x=>x.id==='tee')
    b.start(skin)
    const body=torso(b,skin,null,true,1243)
    b.start(tee)
    torso(b,tee,skin.color)
    for(const {grid:[front,rear]} of [body,b.outer]){
      for(let r=0;r<front.length;r++)for(const k of [0,-1]){
        const a=front[r].at(k),d=rear[r].at(k)
        assert(b.points[a].distanceTo(b.points[d])<.001,build+' '+level+' '+r)
        assert.deepEqual(b.rig.slice(4*a,4*a+4),b.rig.slice(4*d,4*d+4))
      }
    }
  }
})

test('finger motion stays on the hands of a skinned survivor and shares the portrait buffer',async()=>{
  for(const name of ['hiker','female-mechanic','fisherman']){
    const {sk}=await rig(name)
    const {state,traits}=identity(starterDNA(name))
    for(const outfit of [state,equip(state,'workGloves')]){
      const live=outfitMesh(sk,0,outfit,{traits,skinned:true})
      const still=outfitMesh(sk,0,outfit,{traits})
      const {position,skinIndex,uv,faceMotion}=live.attributes
      assert.equal(position.count,still.attributes.position.count)
      assert.equal(live.index.count,still.index.count)
      assert.equal(faceMotion.array.byteLength,position.count*2)
      const tips={LeftHand:0,RightHand:0},moving={LeftHand:0,RightHand:0}
      for(let i=0;i<position.count;i++){
        assert(still.attributes.uv.getX(i)>=0)
        if(uv.getX(i)>=0)continue
        const hand=sk.bones[skinIndex.getX(i)].name
        const side=hand==='LeftHand'?1:-1
        assert(Object.hasOwn(tips,hand))
        assert(side*position.getX(i)>0)
        moving[hand]++
        // At full bend the fingertips turn in towards each palm.
        const a=side*uv.getX(i),x=faceMotion.getX(i)*96,y=faceMotion.getY(i)*96
        const dx=(Math.cos(a)-1)*x-Math.sin(a)*y
        const dy=Math.sin(a)*x+(Math.cos(a)-1)*y
        if(side*dx< -24&&dy>22)tips[hand]++
      }
      assert.equal(moving.LeftHand,moving.RightHand)
      assert(moving.LeftHand>0)
      for(const key of Object.keys(tips))assert(tips[key]>=.2*moving[key],name)
      live.dispose()
      still.dispose()
    }
    const infected=outfitMesh(sk,0,infect(state,4),{traits,skinned:true})
    assert(infected.attributes.uv.array.every((x,i)=>i%2||x>=0))
    infected.dispose()
  }
})

test('glove fingers curl progressively from the knuckles and taper to staggered tips',()=>{
  for(const {sk} of [man,woman])for(const side of [-1,1]){
    const state=dress(1,42,-1)
    const b=new Tailor(sk,0,0,42,true,features(state,sk===woman.sk))
    b.flexHands=true
    hand(b,{id:'workGloves',color:0x654321},side)
    // Preserve the original close glove budget including its separate cuff.
    assert(b.points.length<=20+84+54+4*18)
    const flex=b.points.flatMap((p,i)=>b.uv[2*i]<0?[{angle:-b.uv[2*i],p}]:[])
    const bends=[...new Set(flex.map(v=>v.angle))]
    assert(bends.length>=4)
    for(let n=1;n<bends.length;n++)assert(bends[n]>bends[n-1]&&bends[n]-bends[n-1]<.8)
    const rings=bends.map(a=>flex.filter(v=>v.angle===a).map(v=>v.p))
    const width=points=>Math.max(...points.map(p=>p.z))-Math.min(...points.map(p=>p.z))
    // Each level emits the four digits from index to little finger.
    const tips=Array.from({length:4},(_,k)=>{
      const section=row=>row.slice(k*row.length/4,(k+1)*row.length/4)
      const root=section(rings[0]),tip=section(rings.at(-1))
      assert(tip.length>=4&&width(tip)<width(root)*.65)
      return tip.reduce((y,p)=>y+p.y,0)/tip.length
    })
    assert(tips[1]<tips[0]&&tips[2]<tips[3]&&tips[3]-tips[1]>16)
  }
})

test('the bare palm shares its wrist boundary with the forearm on both sides',()=>{
  const state=dress(8,132,2)
  for(const name of ['Skinny','Athletic','Chubby','Heavy'])for(const side of [-1,1]){
    const b=new Tailor(man.sk,0,0,state.seed,true,features(state,false,null,name))
    const skin={condition:{},color:b.person.skin,loss:b.person.loss}
    b.start(skin)
    sleeve(b,skin,side,true,.33)
    const [front,rear]=b.wrists[side]
    const boundary=front.concat(rear.slice(1,-1))
    const start=b.triangles.length
    hand(b,skin,side,true)
    const palm=new Set(b.triangles.slice(start))
    assert(boundary.every(i=>palm.has(i)))
    assert(boundary.every(i=>b.normals[i].lengthSq()>.99))
  }
})

// Compare actual triangle edges, including both joint weights.
// A cap across a joined cuff would introduce extra diagonal edges.
function rimEdges(geo,ids,y){
  const {position,skinIndex,skinWeight}=geo.attributes
  const loop=new Map(),edges=new Set(),tri=geo.index.array
  for(const i of ids)if(y===undefined||position.getY(i)===y)loop.set(i,
    [position.getX(i),position.getY(i),position.getZ(i),skinIndex.getX(i),skinIndex.getY(i),
      skinWeight.getX(i),skinWeight.getY(i)].join('/'))
  for(let i=0;i<tri.length;i++){
    const a=loop.get(tri[i])
    if(!a)continue
    const b=loop.get(tri[i%3===2?i-2:i+1])
    if(b)edges.add(a<b?a+' '+b:b+' '+a)
  }
  return edges
}

test('work gloves join long sleeves and bare forearms without a hidden second cuff',()=>{
  for(const [id,glove,sleeve] of [[16,'workGloves','workShirt'],[26,'rubberGloves','coveralls'],[1,'leatherGloves','skin']]){
    const state=dress(id,114,-1)
    const offset=id=>Math.fround((hash(id,state.seed)>>>0)/4294967296)
    const outfit=id===1?equip({...state,items:[]},glove,{side:'left'}):state
    for(const lod of [0,1,2]){
      const geo=outfitMesh(woman.sk,3,outfit,{lod,skinned:true,female:true})
      const {position,skinIndex,uv}=geo.attributes
      for(const side of ['Right','Left']){
        const hand=[],arm=[]
        for(let i=0;i<position.count;i++){
          const bone=woman.sk.bones[skinIndex.getX(i)].name
          if(!bone.startsWith(side)||!/(Arm|Hand)$/.test(bone))continue
          if(uv.getY(i)===offset(glove))hand.push(i)
          if(uv.getY(i)===offset(sleeve))arm.push(i)
        }
        const label=[glove,lod,side].join('/')
        if(id===1&&side==='Right'){
          assert.equal(hand.length,0,label)
          assert(arm.length>0)
          continue
        }
        // Unlike a boot, this boundary tilts across the wrist. Compare
        // coincident edges with both joint indices and skin weights.
        const cuff=rimEdges(geo,hand),sleeveEdges=rimEdges(geo,arm)
        const seam=[...cuff].filter(edge=>sleeveEdges.has(edge))
        assert.equal(seam.length,lod===0&&sleeve==='skin'?18:[16,10,6][lod],label)
      }
      geo.dispose()
    }
  }
})

test('trouser cuffs meet each boot at one closed edge with matching skin weights',async()=>{
  const {state,traits}=identity(starterDNA('hiker'))
  // The stain offset identifies pieces even when they share a dye.
  const offset=id=>Math.fround((hash(id,state.seed)>>>0)/4294967296)
  for(const [{sk},build,right] of [[await rig('hiker'),undefined,'highTops'],
    [woman,'Skinny','combatBoots'],[man,'Heavy','wellies'],[woman,'Athletic','skiBoots']]){
    for(const lod of [0,1,2]){
      const sample=cut=>{
        const outfit=equip(equip(state,cut),right,{side:'right'})
        const geo=outfitMesh(sk,sk===woman.sk?3:0,outfit,{traits,lod,build,female:sk===woman.sk,skinned:true})
        const {position,skinIndex,uv}=geo.attributes
        const edge=(side,shoe)=>{
          const leg=[],boot=[],cloth=offset(cut),leather=offset(shoe)
          for(let i=0;i<position.count;i++){
            if(!sk.bones[skinIndex.getX(i)].name.startsWith(side))continue
            if(uv.getY(i)===cloth)leg.push(i)
            if(uv.getY(i)===leather)boot.push(i)
          }
          const message=[build,cut,shoe,lod].join('/')
          const y=Math.min(...leg.map(i=>position.getY(i)))
          assert.equal(Math.max(...boot.map(i=>position.getY(i))),y,message)
          const rim=rimEdges(geo,boot,y)
          assert.equal(rim.size,[16,10,6][lod],message)
          assert.deepEqual(rim,rimEdges(geo,leg,y),message)
          const x=leg.filter(i=>position.getY(i)===y).map(i=>position.getX(i))
          return {y,width:Math.max(...x)-Math.min(...x)}
        }
        edge('Right',right)
        const left=edge('Left','workBoots')
        geo.dispose()
        return left
      }
      const narrow=sample('skinnyJeans'),regular=sample('jeans'),loose=sample('dungarees')
      assert(narrow.y>regular.y+.02,'skinny denim enters the full boot collar')
      assert(narrow.width+.01<regular.width&&regular.width+.01<loose.width,'distinct cuff widths')
    }
  }
})

test('closed heeled boots and trousers hide the inner foot and sock even after wear',()=>{
  const state=equip(dress(15,88,-1),'heels')
  const worn=equip(state,'socks')
  const heel=worn.items.find(g=>g.id==='heels')
  heel.condition.torn=.86
  heel.condition.deteriorated=.62
  heel.zone='leftFoot'
  const options={female:true,build:'Curvy'}
  for(const lod of [0,1,2]){
    const clean=outfitMesh(woman.sk,3,state,{...options,lod})
    const damaged=outfitMesh(woman.sk,3,worn,{...options,lod})
    assert.deepEqual(damaged.attributes.position.array,clean.attributes.position.array)
    assert.deepEqual(damaged.index.array,clean.index.array)
    clean.dispose()
    damaged.dispose()
  }
})

test('the neck bends through the cervical joint and the top of the nape finishes inside the skull',()=>{
  for(const [female,model,{sk}] of [[false,0,man],[true,3,woman]])for(const build of builds){
    const state=dress(15,28,2),p=features(state,female,null,build)
    const b=new Tailor(sk,model,0,state.seed,true,p)
    const skin={condition:{},color:p.skin,loss:p.loss}
    b.start(skin)
    const {grid,ys}=torso(b,skin,null,true,1265)
    for(const rows of grid){
      // The collar must start turning before it reaches the nape.
      for(const i of rows[ys.indexOf(1466)]){
        assert.equal(b.rig[4*i],b.joints.Spine)
        assert.equal(b.rig[4*i+1],b.joints.neck)
        assert(b.rig[4*i+2]>.5&&b.rig[4*i+2]<.65)
      }
      for(const i of rows[ys.indexOf(1501)]){
        assert.equal(b.rig[4*i],b.joints.Spine)
        assert.equal(b.rig[4*i+1],b.joints.neck)
        assert(b.rig[4*i+2]>.75)
      }
      for(const i of rows.at(-1)){
        assert.equal(b.rig[4*i+1],b.joints.Head)
        assert.equal(b.rig[4*i+2],1)
        const offset=b.points[i].clone().sub(b.fit('Head',0,1590,0))
        assert(Math.hypot(offset.x,offset.z)<61,build)
      }
    }
  }
})

test('same-face comparisons keep the street build including its individual variation',()=>{
  const original=dress(1,237,3)
  const alternate=dress(15,764,1)
  const p=features(alternate,true,undefined,undefined,original.seed)
  assert.deepEqual(p.physique,features(original,true).physique)
  const same=features(alternate,true)
  for(const field of Object.keys(same))if(field!=='physique')assert.deepEqual(p[field],same[field])
  assert.notDeepEqual(p.physique,physique(original.seed,true,null,buildFor(original.seed)))
})

test('a torn knee cannot reveal an ankle sock inside a heeled boot',()=>{
  const key={seedInt:2824128498,day:5}
  const actor={id:'cast/4/252',attire:132096+15}
  const state=actorOutfit(key,actor,true)
  const bare=remove(state,'socks')
  assert.equal(buildFor(state.seed),'Curvy')
  assert.equal(state.items.find(g=>g.id==='tightPants').zone,'rightKnee')
  assert(state.items.some(g=>g.id==='heels'))
  assert(state.items.some(g=>g.id==='socks'))
  for(const lod of [0,1,2]){
    const options={female:true,lod}
    const worn=outfitMesh(woman.sk,3,state,options)
    const plain=outfitMesh(woman.sk,3,bare,options)
    assert.equal(worn.index.count,plain.index.count)
    assert.deepEqual(worn.attributes.position.array,plain.attributes.position.array)
    assert.deepEqual(worn.attributes.dye.array,plain.attributes.dye.array)
    plain.dispose()
    worn.dispose()
  }
})

test('the two shoulder straps have width and a shared animated seam from front to back',()=>{
  for(const [preset,item] of [[8,'stringer'],[15,'satinShirt']])for(const lod of [0,1,2]){
    const state=dress(preset,28,2),g=state.items.find(g=>g.id===item)
    assert(g)
    const f=features(state,true,null,'Athletic')
    const b=new Tailor(woman.sk,3,lod,state.seed,true,f)
    b.start(g)
    torso(b,g,f.skin)
    const [front,back]=b.outer.grid.map(rows=>rows.at(-1))
    const width=lod===0?2:1
    for(const sign of [-1,1]){
      const col=k=>sign===1?k:front.length-1-k
      assert(b.points[front[col(0)]].distanceTo(b.points[front[col(width)]])>29)
      if(item==='satinShirt')for(let k=1;k<=Math.floor((front.length-1)/2);k++){
        const a=b.points[front[col(k-1)]],d=b.points[front[col(k)]]
        assert(Math.abs(d.x)<Math.abs(a.x),'V-neck must narrow towards the sternum')
      }
      for(let k=0;k<=width;k++){
        const a=front[col(k)],d=back[col(k)]
        assert(b.points[a].distanceTo(b.points[d])<.001)
        assert(b.normals[a].dot(b.normals[d])>.999)
        assert.deepEqual(b.rig.slice(4*a,4*a+4),b.rig.slice(4*d,4*d+4))
      }
    }
  }
})

test('chains, pearls and lanyards return behind the neck instead of ending in mid-air',()=>{
  const state=dress(15,7,1)
  for(const id of ['silverChain','pearls','lanyard','cross'])for(const name of ['Skinny','Powerful']){
    const b=new Tailor(man.sk,0,0,state.seed,true,features(state,false,null,name))
    const skin={color:b.person.skin,condition:{}}
    b.start(skin)
    b.base=torso(b,skin,null,true,1063)
    const shirt=state.items.find(g=>g.id==='satinShirt')
    b.start(shirt)
    torso(b,shirt,skin.color)
    const g={id,condition:{},color:0xeeeedd}
    b.start(g)
    let cord
    b.tube=(joint,color,path)=>{cord=path}
    accessories(b,g)
    assert.deepEqual(cord[0],cord.at(-1))
    assert(cord.some(([x,y,z])=>Math.abs(x)<1&&y>1466&&z<-65))
    assert(cord.every((v,i)=>!i||new Vector3(...v).distanceTo(new Vector3(...cord[i-1]))<95))
  }
})

test('an intact high collar covers the chest but an opened sleeve keeps the skin underneath',()=>{
  const {state,traits}=identity(changeBuild(starterDNA('female-mechanic'),'Heavy'))
  for(const id of ['rolledShirt','dressShirt','raincoat','fieldJacket']){
    const base=equip({...state,items:[]},id)
    const slot=id==='raincoat'?'coat':id==='fieldJacket'?'jacket':'shirt'
    for(const changes of [{},{sleeve:0},{zone:'rightSleeve',condition:{torn:.98}},{zone:'torso',condition:{torn:.98}}]){
      const item=edit(base,slot,changes)
      const geo=outfitMesh(woman.sk,3,item,{female:true,traits})
      const {finish,fabricUV}=geo.attributes
      let low=Infinity
      for(let i=0;i<finish.count;i++){
        // The fifth skin panel covers the front of the torso.
        if(finish.getX(i)<-.5&&fabricUV.getX(i)>.9)low=Math.min(low,Math.round(fabricUV.getY(i)*1600))
      }
      const hem=slot==='shirt'?1384:1466
      assert(Object.keys(changes).length?low<=1265:low===hem,id+' '+JSON.stringify(changes)+' '+low)
      geo.dispose()
    }
  }
})

for(const [name,id,model] of [['fisherman','raincoat',2],['hiker','fieldJacket',0]]){
  test(id+' facing and both cuffs meet the full skin rings with identical moving edges',async()=>{
    const {sk}=await rig(name)
    for(const build of ['Skinny','Heavy'])for(const fine of [false,true]){
      const {state,traits}=identity(changeBuild(starterDNA(name),build))
      // With only a coat over the base layer the skin has two extra
      // columns per panel. Both cuts must meet the same outer collar.
      traits[fields.indexOf('Underwear')]=+fine
      const outfit=fine?equip({...state,items:[]},id):state
      const geo=outfitMesh(sk,model,outfit,{traits,skinned:true})
      const {position,finish,uv,skinIndex}=geo.attributes
      const coat=Math.fround((hash(id,state.seed)>>>0)/4294967296)
      const throat=[],lining=[],left=[],right=[]
      for(let i=0;i<position.count;i++){
        if(uv.getY(i)===coat)lining.push(i)
        if(finish.getX(i)!==-1)continue
        const joint=sk.bones[skinIndex.getX(i)].name
        if(joint==='LeftForeArm')left.push(i)
        else if(joint==='RightForeArm')right.push(i)
        else throat.push(i)
      }
      const edges=rimEdges(geo,lining)
      const seam=[...rimEdges(geo,throat)].filter(edge=>edges.has(edge))
      assert.equal(seam.length,fine?32:28,build)
      for(const wrist of [left,right]){
        const join=[...rimEdges(geo,wrist)].filter(edge=>edges.has(edge))
        assert.equal(join.length,16,build)
      }
      geo.dispose()
    }
  })
}

test('a rolled cuff meets the bare arm or the sleeve beneath it at any roll height',()=>{
  for(const build of ['Skinny','Heavy'])for(const length of [.39,.62,.84]){
    const {state,traits}=identity(changeBuild(starterDNA('female-mechanic'),build))
    const shirt=edit(state,'shirt',{sleeve:length})
    const key=id=>Math.fround((hash(id,state.seed)>>>0)/4294967296)
    for(const inner of ['skin','thermal']){
      const item=inner==='skin'?shirt:equip(shirt,'thermal')
      const geo=outfitMesh(woman.sk,3,item,{female:true,traits,skinned:true})
      const {position,uv}=geo.attributes
      const outerKey=key('rolledShirt'),innerKey=key(inner)
      for(const side of [-1,1]){
        const sleeve=[],lining=[]
        for(let i=0;i<position.count;i++){
          if(position.getX(i)*side<=0)continue
          if(uv.getY(i)===outerKey)sleeve.push(i)
          if(uv.getY(i)===innerKey)lining.push(i)
        }
        const edges=rimEdges(geo,sleeve)
        const join=[...rimEdges(geo,lining)].filter(edge=>edges.has(edge))
        assert.equal(join.length,16,[build,length,inner,side].join('/'))
      }
      geo.dispose()
    }
  }
})

test('changing waist size moves the belt tools without stretching either one',()=>{
  const reference=[]
  for(const build of builds){
    const {state,traits}=identity(changeBuild(starterDNA('female-mechanic'),build))
    const b=new Tailor(woman.sk,3,0,state.seed,false,features(state,true,traits))
    const belt=state.items.find(g=>g.id==='toolRig')
    b.start(belt)
    const groups=[[],[]],tube=b.tube.bind(b)
    b.tube=(...args)=>{
      const start=b.points.length
      tube(...args)
      if(!args[5])return // Skip the flexible leather tab.
      for(let i=start;i<b.points.length;i++)groups[+(b.points[i].x>0)].push(i)
    }
    luggage.toolRig(b,belt)
    for(const [side,ids] of groups.entries()){
      assert(ids.length>12)
      const first=ids[0],weights=i=>b.rig.slice(4*i,4*i+4)
      const points=ids.map(i=>b.points[i])
      for(const i of ids)assert.deepEqual(weights(i),weights(first))
      const distances=points.flatMap((p,i)=>points.slice(i+1).map(q=>p.distanceTo(q)))
      reference[side]??=distances
      assert.equal(distances.length,reference[side].length)
      assert(distances.every((d,i)=>Math.abs(d-reference[side][i])<.001),build)
    }
  }
})
