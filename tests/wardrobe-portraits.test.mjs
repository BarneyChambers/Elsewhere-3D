import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Ray,Vector3} from 'three'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {features,face} from '../src/wardrobe/portrait.js'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {Tailor} from '../src/wardrobe/tailor.js'
import {leg,torso} from '../src/wardrobe/patterns.js'
import {bodice} from '../src/wardrobe/bodice.js'
import {accessories,hand} from '../src/wardrobe/equipment.js'
import {headgear} from '../src/wardrobe/headgear.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {presets} from '../src/wardrobe/catalogue.js'

async function skeleton(name){
  const io=new NodeIO(),doc=await io.read('assets/characters/'+name+'.glb')
  for(const image of doc.getRoot().listTextures())image.dispose()
  const bytes=await io.writeBinary(doc)
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  return scene.getObjectByProperty('isSkinnedMesh',true).skeleton
}
const tall=await skeleton('mechanic')
const signature=geo=>createHash('sha256').update(geo.attributes.position.array).update(geo.index.array).digest('hex')
function inspect(geo){
  for(const key of ['position','normal','dye','finish','uv','rigJoints']){
    const a=geo.attributes[key]
    assert.equal(a.count,geo.attributes.position.count)
    assert(a.array.every(Number.isFinite),key)
  }
  assert(geo.index.array.every(i=>i<geo.attributes.position.count))
  assert(geo.boundingSphere.radius<3)
  const result=signature(geo)
  geo.dispose()
  return result
}

test('portrait atlas stays in its assigned column at every mapped distance',()=>{
  for(const female of [false,true])for(const value of [0,31,63])for(const stage of [-1,5]){
    const traits=Array(44).fill(value)
    for(const lod of [0,1,2]){
      const geo=outfitMesh(tall,3,dress(1,12,stage),{female,lod,traits})
      const finish=geo.attributes.finish
      let pixels=0
      for(let i=0;i<finish.count;i++){
        if(finish.getX(i)>-3.5)continue
        const a=finish.getY(i),u=-finish.getZ(i),v=finish.getW(i)
        assert(a>=0&&a<=1&&v>=0&&v<=1)
        assert(female?u>0&&u<.5:u>.5&&u<1)
        if(a>.5)pixels++
      }
      assert.equal(pixels>0,lod===0||stage>=0&&lod===1)
      inspect(geo)
    }
  }
})

const portraitModes=['standard','performance','hero']
function portrait(name,lod=0,gear={},changes={},mode='standard'){
  const {state,traits}=identity(starterDNA(name))
  const person={...features(state,name==='female-mechanic',traits),...changes}
  const b=new Tailor(tall,3,lod,state.seed,false,person)
  b.hero=mode==='hero'
  b.performance=mode==='performance'
  face(b,person,gear)
  return b
}

test('starter hair and skin fit the original vertex and triangle budgets at every detail',()=>{
  const men=[[3207,5276],[675,1121],[130,212]]
  const women=[[3083,5083],[640,1068],[158,260]]
  for(const name of ['hiker','female-mechanic','fisherman'])for(const lod of [0,1,2]){
    const [vertices,triangles]=(name==='female-mechanic'?women:men)[lod]
    const b=portrait(name,lod)
    assert(b.points.length<=vertices&&b.triangles.length<=triangles*3,name+' detail '+lod)
    inspect(b.finish())
  }
})

test('hero faces keep a shared skin surface, animated lids and the original neck opening',()=>{
  const boundary=b=>{
    const counts=new Map()
    // The ear has its own opening. Count edges on the fitted face alone.
    const end=b.points.findIndex((_,i)=>b.finishData[4*i]===-4)
    for(let i=0;i<b.triangles.length;i+=3){
      if(b.triangles[i]>=end)continue
      for(let j=0;j<3;j++){
        const a=b.triangles[i+j],d=b.triangles[i+(j+1)%3]
        const key=Math.min(a,d)*65536+Math.max(a,d)
        counts.set(key,(counts.get(key)||0)+1)
      }
    }
    assert.equal(Math.max(...counts.values()),2)
    return new Set([...counts].filter(([,n])=>n===1).map(([edge])=>edge))
  }
  const rim=b=>b.neckRim.map(i=>[...b.points[i].toArray(),...b.normals[i].toArray(),b.uv[2*i+1]])
  for(const name of ['hiker','female-mechanic','fisherman']){
    const base=portrait(name),hero=portrait(name,0,{},{},'hero')
    assert.deepEqual(boundary(hero),boundary(base))
    assert.deepEqual(rim(hero),rim(base))
    const count=(b,select)=>b.points.filter((_,i)=>b.finishData[4*i]<-3.5&&select(b.lids[2*i],b.lids[2*i+1])).length
    for(const select of [lid=>lid>.003,lid=>lid<-.002,(_,jaw)=>jaw>.1]){
      assert(count(hero,select)>count(base,select),name+' additional skin has no motion')
    }
    // Negative skin offsets identify the close expression surface.
    // Whisker coverage must stay off the moving eyelids.
    for(let i=0;i<hero.points.length;i++){
      if(hero.lids[2*i]!==0)assert.equal(hero.uv[2*i+1],-1)
      if(hero.uv[2*i+1]<-1)assert(hero.person.stubble&&hero.finishData[4*i]<-3.5)
    }
    for(const gear of [{},{hat:'beanie'},{helmet:'combatHelmet'},{mask:'balaclava'},{respirator:true}]){
      const a=portrait(name,0,gear),b=portrait(name,0,gear,{},'hero')
      assert(b.points.length>a.points.length&&b.points.length<=a.points.length+2450)
      assert(b.triangles.length>a.triangles.length&&b.triangles.length<=a.triangles.length+3400*3)
      const beard=b.points.some((_,i)=>b.finishData[4*i]===-3&&b.uv[2*i+1]<0)
      assert.equal(beard,name!=='female-mechanic'&&!gear.mask&&!gear.respirator)
      inspect(b.finish())
    }
  }
})

test('Performance keeps the starter budget, animated lids, jaw and neck under face coverings',()=>{
  for(const name of ['hiker','female-mechanic','fisherman']){
    for(const gear of [{},{hat:'beanie'},{helmet:'combatHelmet'},{mask:'balaclava'},{respirator:true}]){
      const base=portrait(name,0,gear),fit=portrait(name,0,gear,{},'performance')
      assert(fit.points.length<=base.points.length)
      assert.equal(fit.triangles.length,base.triangles.length)
      const rim=b=>b.neckRim.map(i=>[...b.points[i].toArray(),...b.normals[i].toArray(),b.uv[2*i+1]])
      assert.deepEqual(rim(fit),rim(base))
      let upper=0,lower=0,speech=0,stubble=0,beard=0
      for(let i=0;i<fit.points.length;i++){
        const finish=fit.finishData[4*i],offset=fit.uv[2*i+1],lid=fit.lids[2*i]
        if(finish===-3&&offset<0)beard++
        if(finish>=-3.5)continue
        if(lid!==0)assert.equal(offset,-1)
        if(lid>.003)upper++
        if(lid<-.002)lower++
        if(offset<0&&fit.lids[2*i+1]>.1)speech++
        if(offset<-1)stubble++
      }
      assert(upper&&lower&&speech,name+' expression surface')
      const moving=b=>b.points.filter((_,i)=>b.lids[2*i]!==0).length
      assert(moving(fit)>moving(base),name+' denser lids')
      assert.equal(stubble>0,fit.person.stubble)
      assert.equal(beard>0,fit.person.beard&&!gear.mask&&!gear.respirator)
      inspect(fit.finish())
    }
  }
})

test('only close skinned survivors use the requested player head',()=>{
  const {state,traits}=identity(starterDNA('hiker'))
  function samples(settings,outfit=state){
    const g=outfitMesh(tall,3,outfit,{traits,...settings})
    const {finish,uv}=g.attributes
    let skin=0,active=0
    for(let i=0;i<finish.count;i++)if(finish.getX(i)<-3.5){
      skin++
      if(uv.getY(i)<0)active++
    }
    g.dispose()
    return {skin,active}
  }
  const local={skinned:true},base=samples(local)
  const hero=samples({...local,hero:true}),light=samples({...local,performance:true})
  assert(hero.skin>base.skin&&light.skin<=base.skin)
  assert.equal(base.active,0)
  assert(hero.active>light.active&&light.active>0)
  assert.deepEqual(samples({...local,performance:true,hero:true}),hero)
  for(const mode of ['hero','performance']){
    for(const settings of [{},{crowd:true},{...local,lod:1},{...local,helmet:'closed'}]){
      assert.deepEqual(samples({...settings,[mode]:true}),samples(settings))
    }
    const infected=dress(1,12,2)
    assert.deepEqual(samples({...local,[mode]:true},infected),samples(local,infected))
  }
})

test('fitted eyes, nostrils and lips keep their depth after smoothing the cheeks',()=>{
  const ray=new Ray(),hit=new Vector3()
  ray.direction.set(0,0,-1)
  for(const name of ['hiker','female-mechanic','fisherman'])for(const mode of portraitModes){
    const b=portrait(name,0,{},{},mode),f=b.person
    const eye=b.fit('Head',0,1640,0),size=.57+.43*b.scale
    // Sample the actual triangles in the eye-line frame. Ignore a beard,
    // including the moustache crossing over the philtrum.
    function depth(x,y){
      ray.origin.copy(b.fit('Head',x,1640+y,150))
      let front=-Infinity
      for(let k=0;k<b.triangles.length;k+=3){
        const a=b.triangles[k],c=b.triangles[k+1],d=b.triangles[k+2]
        if(b.finishData[4*a]>-3.5)continue
        if(ray.intersectTriangle(b.points[a],b.points[c],b.points[d],false,hit))
          front=Math.max(front,(hit.z-eye.z)/size)
      }
      assert(Number.isFinite(front))
      return front
    }
    const lower=(x,y)=>depth(x,-y*f.length)
    for(const s of [-1,1]){
      const x=s*f.eyesApart,globe=depth(x,0)
      const orbital=(depth(x,-10)+depth(x,8))*.5
      assert(globe>orbital+1.8&&globe<orbital+5,name+' eyelid profile')
      assert(depth(x,16)>depth(x,8.5)+2,name+' brow ridge')
      assert(lower(s*12*f.nose,40)>lower(s*17*f.nose,40)+8,name+' nose wing')
      assert(lower(s*4,51)>lower(0,51)+.4,name+' philtrum')
      assert(lower(s*4,58)>lower(s*4,63)+.8,name+' upper lip')
      assert(lower(s*4,68)>lower(s*4,63)+.5,name+' lower lip')
    }
  }
})

test('the brow follows the chosen hair pigment independently of eye colour and motion',()=>{
  for(const name of ['hiker','female-mechanic','fisherman']){
    const before=portrait(name),b=portrait(name,0,{},{hair:0xb69f75}),f=b.person
    const eye=b.fit('Head',0,1640,0),size=.57+.43*b.scale
    const sides=new Set()
    for(const [i,p] of b.points.entries()){
      if(b.finishData[4*i]>-3.5||p.z<eye.z+65*size)continue
      const dx=Math.abs(p.x-eye.x)/size-f.eyesApart
      const dy=(p.y-eye.y)/size-f.brow
      if(Math.abs(dx)>f.eyeSpan||Math.abs(dy)>6)continue
      assert.equal(b.texels[2*i],0xb6*257)
      assert.equal(b.texels[2*i+1],0x9f*257)
      assert.equal(b.finishData[4*i],before.finishData[4*i])
      assert.equal(b.lids[2*i],before.lids[2*i])
      sides.add(Math.sign(p.x-eye.x))
    }
    assert.equal(sides.size,2)
  }
})

test('swept locks leave no strip of sky across the crown as the head turns',()=>{
  for(const name of ['hiker','female-mechanic','fisherman'])for(const mode of portraitModes){
    const b=portrait(name,0,{},{},mode),origin=b.fit('Head',0,1640,0)
    const points=b.points.map((p,i)=>b.finishData[4*i]===-3&&p.clone().sub(origin))
    for(let n=0;n<8;n++){
      const angle=n*Math.PI/4
      const projected=points.map(p=>p&&({x:p.x*Math.cos(angle)+p.z*Math.sin(angle),y:p.y}))
      // Intersect the projected triangle edges with vertical scan lines.
      // A loose strip over the forehead creates a gap between intervals.
      const spans=Array.from({length:31},()=>[])
      for(let i=0;i<b.triangles.length;i+=3){
        const a=projected[b.triangles[i]]
        if(!a)continue
        const c=projected[b.triangles[i+1]],d=projected[b.triangles[i+2]]
        if(Math.max(a.y,c.y,d.y)<72)continue
        const left=Math.max(-60,Math.min(a.x,c.x,d.x))
        const right=Math.min(61,Math.max(a.x,c.x,d.x))
        for(let x=Math.ceil(left/4)*4;x<right;x+=4){
          const edge=(p,q)=>p.y+(q.y-p.y)*(x-p.x)/(q.x-p.x)
          const y=(a.x>x)===(c.x>x)?edge(c,d):edge(a,c)
          const z=(d.x>x)===(a.x>x)?edge(c,d):edge(d,a)
          spans[15+x/4].push([Math.min(y,z),Math.max(y,z)])
        }
      }
      for(const span of spans){
        let top=72
        for(const [start,end] of span.sort((a,c)=>a[0]-c[0])){
          assert(start<top+.5,name+' visible gap '+(start-top)+' mm')
          top=Math.max(end,top)
        }
        assert(top>72,name+' empty crown projection')
      }
    }
  }
})

test('compact crowd cheeks retain the neck rim and profile across both throat widths',()=>{
  for(const female of [false,true])for(const stage of [0,5])for(const wide of [false,true]){
    const f=features(dress(15,713,stage),female)
    const make=crowd=>{
      const b=new Tailor(tall,3,0,713,true,f)
      b.crowd=crowd
      b.stringBottom=wide
      face(b,f,{})
      return b
    }
    const full=make(false),light=make(true)
    assert(light.points.length<full.points.length)
    assert(light.triangles.length<full.triangles.length)
    const rim=b=>b.neckRim.map(i=>b.points[i].toArray())
    assert.deepEqual(rim(light),rim(full))
    // Bind-space outline in millimetres. Sample oblique angles as well
    // as a front and side profile. Hair and ears retain their own meshes.
    const axis=new Vector3()
    const edge=b=>{
      let high=-Infinity
      for(const p of b.points)high=Math.max(high,p.dot(axis))
      return high
    }
    for(let j=0;j<32;j++){
      const angle=j*Math.PI/16
      axis.set(Math.sin(angle),0,Math.cos(angle))
      assert(Math.abs(edge(full)-edge(light))<1)
    }
  }
})

test('beard length moves a broad chin, and face coverings suppress the beard',()=>{
  for(const name of ['hiker','fisherman']){
    const beard=(length,gear)=>{
      const b=portrait(name,0,gear,{beardLength:length})
      const eye=b.fit('Head',0,1640,0)
      return b.points.filter((p,i)=>b.finishData[4*i]===-3&&p.z>eye.z&&p.y<eye.y-70)
        .map(p=>p.clone().sub(eye))
    }
    const chin=length=>{
      const hair=beard(length)
      const low=Math.min(...hair.map(p=>p.y))
      // Both sides should reach the bottom six millimetres of the
      // beard. A pointed wedge on the centreline fails at either end.
      for(const side of [-1,1])assert(hair.some(p=>p.y<=low+6&&side*p.x>15))
      return low
    }
    assert(chin(29)<chin(8)-14)
    assert.equal(beard(29,{respirator:true}).length,0)
    assert.equal(beard(29,{mask:'balaclava'}).length,0)
  }
})

test('chin hairs share the beard grain and the rear edges follow the cheek below both ears',()=>{
  const ray=new Ray(),hit=new Vector3()
  for(const name of ['hiker','fisherman'])for(const hat of [null,'beanie'])for(const wide of [false,true]){
    const jaw=wide?1.126:.938,width=wide?1.056:.955
    const b=portrait(name,0,{hat},{jaw,width,beardLength:wide?29:8})
    const eye=b.fit('Head',0,1640,0),size=.57+.43*b.scale
    const firstEar=b.points.findIndex((_,i)=>b.finishData[4*i]===-4)
    const samples=[0,0]
    for(const [i,p] of b.points.entries()){
      if(b.finishData[4*i]!==-3)continue
      const {x,y,z}=p.clone().sub(eye).multiplyScalar(1/size)
      if(y< -85&&z>0)assert(b.texels[2*i],name+' unshaded triangle at the chin')
      if(y> -25||y< -55||z<12||z>14||Math.abs(x)<55)continue
      // Cast inwards from both sides. Ignore the ear and hair itself.
      const sign=Math.sign(x)
      ray.direction.set(-sign,0,0)
      ray.origin.copy(p).addScaledVector(ray.direction,-10*size)
      let gap=Infinity
      for(let j=0;j<b.triangles.length;j+=3){
        const a=b.triangles[j],c=b.triangles[j+1],d=b.triangles[j+2]
        if(a>=firstEar)break
        if(ray.intersectTriangle(b.points[a],b.points[c],b.points[d],false,hit))
          gap=Math.min(gap,sign*(p.x-hit.x)/size)
      }
      assert(gap>0&&gap<1.3,name+' cheek gap '+gap+' mm')
      samples[+(sign>0)]++
    }
    assert(samples.every(n=>n>=3),name+' sample both sideburns')
  }
})

test('a profile shows fibres descending over the cheek and a rounded turn under the chin',()=>{
  for(const name of ['hiker','fisherman'])for(const jaw of [.938,1.126])for(const beardLength of [8,29]){
    const b=portrait(name,0,{},{jaw,beardLength})
    const eye=b.fit('Head',0,1640,0),size=.57+.43*b.scale
    // Decode strand distance from the angle and radius, as in printCloth.
    // Exclude individual flyaways and the narrow moustache.
    const hair=b.points.map((p,i)=>{
      const r=1000*b.uv[2*i+1]
      if(b.finishData[4*i]!==-3||!b.texels[2*i]||r<65||r>100)return
      const u=r*Math.atan2(b.finishData[4*i+2]+2,b.finishData[4*i+3])
      return {x:(p.x-eye.x)/size,y:(p.y-eye.y)/size,z:(p.z-eye.z)/size,u}
    })
    const chin=hair.filter(p=>p&&p.y< -90&&p.z>0)
    const line=Math.min(...chin.map(p=>p.y))+1
    let near=Infinity,far=-Infinity,cheek=0,across=0
    for(let i=0;i<b.triangles.length;i+=3){
      const tr=b.triangles.slice(i,i+3).map(k=>hair[k])
      if(!tr.every(Boolean))continue
      for(let k=0;k<3;k++){
        const a=tr[k],d=tr[(k+1)%3]
        if((a.y<line)===(d.y<line)||a.z<=0||d.z<=0)continue
        const z=a.z+(d.z-a.z)*(line-a.y)/(d.y-a.y)
        near=Math.min(near,z)
        far=Math.max(far,z)
      }
      if(!tr.every(p=>Math.abs(p.x)>32&&p.y< -26&&p.z>1&&p.z<90))continue
      // A strand follows a line of constant u. Count the projected
      // area where it runs more horizontally than vertically.
      const [a,c,d]=tr
      const area=Math.abs((a.z-c.z)*(d.y-c.y)-(a.y-c.y)*(d.z-c.z))
      if(area<1)continue
      cheek+=area
      const dy=(a.u-c.u)*(d.z-c.z)-(d.u-c.u)*(a.z-c.z)
      const dz=(a.u-c.u)*(d.y-c.y)-(d.u-c.u)*(a.y-c.y)
      if(Math.abs(dy)>Math.abs(dz))across+=area
    }
    assert(far-near>8,name+' chin depth one millimetre above the tip '+(far-near))
    assert(cheek>1000&&across<cheek*.1,name+' crosswise beard grain '+across/cheek)
  }
})

test('side skin keeps cheek detail behind both ears without beard dye on the nape',()=>{
  for(const name of ['hiker','female-mechanic','fisherman']){
    const b=portrait(name),shaved=portrait(name,0,{},{beard:false,stubble:false})
    const eye=b.fit('Head',0,1640,0)
    const sides=new Set()
    for(const [i,p] of b.points.entries()){
      const x=p.x-eye.x,z=p.z-eye.z
      if(b.finishData[4*i]>-3.5||p.y>eye.y||z>=-20||z< -60||Math.abs(x)<55)continue
      assert(b.finishData[4*i+1]>.3)
      const y=887*b.finishData[4*i+3]
      assert(y>350&&y<630)
      for(let k=3*i;k<3*i+3;k++)assert.equal(b.color[k],shaved.color[k])
      sides.add(Math.sign(x))
    }
    assert.equal(sides.size,2)
  }
})

test('a wide jaw stays inside the portrait crop and clear of the inner ear',()=>{
  const ray=new Ray(),hit=new Vector3()
  for(const name of ['hiker','female-mechanic','fisherman'])for(const ear of [.82,1.1]){
    const female=name==='female-mechanic'
    const b=portrait(name,0,{},{width:female?1.015:1.056,jaw:female?.985:1.126,ear})
    const {points,triangles,finishData:f}=b
    const first=points.findIndex((_,i)=>f[4*i]===-4)
    assert(first>0)
    let checks=0,crop=0
    for(let i=0;i<points.length;i++){
      if(i<first&&f[4*i]<-3.5&&f[4*i+1]>.4&&887*f[4*i+3]>730){
        const x=Math.abs(-1774*f[4*i+2]-(female?450:1342))
        assert(x<(female?260:325),name+' samples the jaw background at '+x)
        crop++
      }
      if(f[4*i]!==-4||Math.abs(f[4*i+1]-.41)>.001)continue
      ray.origin.copy(points[i])
      ray.direction.set(Math.sign(ray.origin.x),0,0)
      for(let k=0;k<triangles.length;k+=3){
        if(triangles[k]>=first)continue
        const a=points[triangles[k]],d=points[triangles[k+1]],c=points[triangles[k+2]]
        assert(!ray.intersectTriangle(a,d,c,false,hit),name+' cheek crosses ear at '+i)
      }
      checks++
    }
    assert(crop>10&&checks===30,[name,crop,checks].join(' '))
  }
})

test('skin coordinates keep their spacing around the neck and never collapse on the flanks',()=>{
  const person=features(dress(1,42))
  const b=new Tailor(tall,3,0,42,false,person)
  const {grid,ys}=bodice(b,{color:person.skin},997,0,null,true)
  for(const side of grid)for(const [r,row] of side.entries()){
    const steps=row.slice(1).map((i,k)=>b.texels[2*i]-b.texels[2*row[k]])
    assert(Math.min(...steps)>0)
    if(ys[r]>=1512)assert(Math.max(...steps)<1.25*Math.min(...steps))
  }
})

test('throat and jaw share an open rim with identical pigment, normals and motion',()=>{
  for(const female of [false,true])for(const stage of [-1,5])for(const stringBottom of [false,true]){
    const person=features(dress(1,42,stage),female,Array(44).fill(stringBottom?63:0))
    const b=new Tailor(tall,3,0,42,true,person)
    const skin={color:person.skin,loss:person.loss,condition:{blood:.35}}
    b.stringBottom=stringBottom
    b.start(skin)
    b.stain=0
    face(b,person,{})
    const head=new Map()
    for(const [i,p] of b.points.entries()){
      if(b.finishData[4*i]<-3.5)head.set(p.toArray().join(','),i)
    }
    b.start(skin)
    const {grid}=bodice(b,skin,1342,0,null,true)
    const edge=(i,j)=>Math.min(i,j)*b.points.length+Math.max(i,j)
    const uses=new Map()
    for(let i=0;i<b.triangles.length;i+=3)for(let k=0;k<3;k++){
      const e=edge(b.triangles[i+k],b.triangles[i+(k+1)%3])
      uses.set(e,(uses.get(e)||0)+1)
    }
    const shared=new Set()
    for(const panel of grid){
      const throat=panel.at(-1)
      const skull=throat.map(i=>{
        const j=head.get(b.points[i].toArray().join(','))
        assert.notEqual(j,undefined)
        assert(b.normals[i].equals(b.normals[j]))
        for(const [data,n] of [[b.color,3],[b.rig,4],[b.uv,2],[b.lids,2]]){
          assert.deepEqual(data.slice(n*i,n*i+n),data.slice(n*j,n*j+n))
        }
        assert.equal(b.finishData[4*j+1],0)
        assert.equal(b.finishData[4*i+2],0)
        assert.equal(b.finishData[4*i+3],-1)
        shared.add(j)
        return j
      })
      // A hidden cap or a crossing neck cylinder would introduce
      // additional triangles incident on one side of the join.
      for(const row of [throat,skull])for(let i=1;i<row.length;i++){
        assert.equal(uses.get(edge(row[i-1],row[i])),1)
      }
    }
    assert.equal(shared.size,stringBottom?32:28)
  }
})

test('fitted chains round the sternum, hug the nape and keep pearl spacing through neck changes',async()=>{
  const name='female-mechanic',sk=await skeleton(name)
  const {state,traits}=identity(starterDNA(name))
  const shirt=dress(15,42).items.find(g=>g.id==='satinShirt')
  for(const build of ['Skinny','Heavy']){
    const f=features(state,true,traits,build)
    const b=new Tailor(sk,1,0,state.seed,false,f)
    face(b,f,{})
    const skin={color:f.skin,condition:{}}
    b.start(skin)
    b.base=torso(b,skin,null,true,1265)
    b.start(shirt)
    torso(b,shirt,skin.color)
    const average=ids=>ids.reduce((p,i)=>p.add(b.points[i]),new Vector3()).divideScalar(ids.length)
    const tube=b.tube.bind(b),ball=b.ball.bind(b)
    const beads=[]
    let rings
    b.tube=(...args)=>{
      rings=tube(...args)
      return rings
    }
    b.ball=(...args)=>{
      const start=b.points.length
      ball(...args)
      beads.push(Array.from({length:b.points.length-start},(_,i)=>i+start))
    }
    for(const id of ['silverChain','pearls']){
      const item={id,color:0xe1dfdc,condition:{}}
      b.start(item)
      accessories(b,item)
      const arc=rings.map(average)
      assert(arc[0].distanceTo(arc.pop())<.01)
      const lowest=arc.indexOf(arc.reduce((a,p)=>a.y<p.y?a:p))
      const point=arc[lowest]
      const angle=arc[lowest-1].clone().sub(point).angleTo(arc[lowest+1].clone().sub(point))
      assert(angle>2.2,id+' has a sharp crease at the front')
      const back=arc.indexOf(arc.reduce((a,p)=>a.z<p.z?a:p))
      const nape=b.base.grid[1][b.base.ys.indexOf(1486)]
      const anchor=nape[nape.length>>1]
      const gap=b.points[anchor].distanceTo(arc[back])
      assert(gap>2&&gap<9,id+' nape clearance '+gap)
      const weights=i=>b.rig.slice(4*i,4*i+4)
      for(const i of rings[back])assert.deepEqual(weights(i),weights(anchor))
    }
    const centres=beads.map(average)
    const gaps=centres.map((p,i)=>p.distanceTo(centres.at(i-1)))
    assert(gaps.length>24)
    assert(Math.max(...gaps)<1.17*Math.min(...gaps),build+' pearls bunch on the cord')
  }
})

test('close motion encodes lid offsets and opposing jaw channels only at face detail',()=>{
  for(const stage of [-1,5])for(const lod of [0,1,2]){
    const geo=outfitMesh(tall,3,dress(1,12,stage),{lod})
    const a=geo.attributes.faceMotion
    if(lod>0){
      assert.equal(a,undefined)
      geo.dispose()
      continue
    }
    assert(a.normalized&&a.itemSize===2&&a.array instanceof Int8Array)
    const lid=a.array.some((x,i)=>i%2===0&&x!==0)
    const jaw=a.array.some((x,i)=>i%2===1&&(stage<0?x>0:x<0))
    assert.equal(lid,stage<0)
    assert(jaw)
    geo.dispose()
  }
})

test('both appearance profiles retain seeded identity across occupations and decomposition',()=>{
  const sets=[new Set(),new Set()],bodies=[new Set(),new Set()]
  for(let seed=0;seed<256;seed++){
    const man=features(dress(1,seed)),woman=features(dress(1,seed),true)
    assert(!man.female&&woman.female&&!woman.beard&&!woman.stubble)
    assert.equal(woman.skin,man.skin)
    assert(woman.jaw<man.jaw&&woman.length<man.length)
    assert(woman.physique.waist<man.physique.waist&&woman.physique.hip>man.physique.hip)
    assert(woman.physique.shoulder<man.physique.shoulder)
    for(const f of [man,woman]){
      const changed=features(dress(41,seed,5),f.female)
      assert.equal(changed.hairstyle,f.hairstyle)
      assert.equal(changed.eyesApart,f.eyesApart)
      assert.deepEqual(changed.physique,f.physique)
      assert.deepEqual(features(dress(31,seed),f.female),f)
      sets[+f.female].add(f.hairstyle)
      bodies[+f.female].add(f.physique.waist)
    }
  }
  assert(sets[0].size>=10&&sets[1].size>=12)
  assert(bodies.every(set=>set.size===256))
})

test('newly infected have socketed eyes and bared teeth before blood or ageing',()=>{
  for(const female of [false,true])for(const seed of [3,9,44,73,118]){
    let open=0
    for(let stage=0;stage<=5;stage++){
      const state=dress(1,seed,stage),f=features(state,female)
      assert(f.open>open&&f.open>10)
      open=f.open
      const b=new Tailor(tall,3,0,seed,false,f)
      face(b,f,{})
      const eyes=b.fit('Head',0,1640,0)
      // Sample landmarks in the infected row of the atlas. The new
      // surface carries teeth and eyes directly, without overlay fans.
      const both=new Set(),orbits=new Set()
      let teeth=0
      for(const [i,p] of b.points.entries()){
        const j=i*4
        if(b.finishData[j]>-12||b.finishData[j+1]<.8)continue
        const x=-1774*b.finishData[j+2]-(female?450:1342)
        const y=887*b.finishData[j+3]
        const side=Math.sign(p.x-eyes.x)
        if(Math.abs(Math.abs(x)-180)<30&&Math.abs(y-(female?254:232))<26&&Math.abs(p.y-eyes.y)<10)both.add(side)
        if(Math.abs(Math.abs(x)-180)<70&&y>150&&y<208)orbits.add(side)
        if(Math.abs(x)<99&&y>603&&y<668&&p.y<eyes.y-40)teeth++
      }
      assert.equal(both.size,2)
      assert.equal(orbits.size,2)
      assert(teeth>=6)
      inspect(b.finish())
    }
    const state=dress(1,seed,0)
    const clean=outfitMesh(tall,3,state,{female,blood:false})
    const stained=outfitMesh(tall,3,state,{female,blood:true})
    const stains=geo=>geo.attributes.finish.array.some((v,i)=>i%4===2&&v>0)
    assert(!stains(clean)&&stains(stained))
    assert.equal(clean.attributes.finish.getX(0)>-13,true)
    assert.equal(stained.attributes.finish.getX(0)<-14,true)
    assert.equal(inspect(clean),inspect(stained))
  }
})

test('bare infected hands have curled fingers and nails while gloves cover them',()=>{
  for(const side of [-1,1]){
    const render=(stage,glove)=>{
      const person=features(dress(1,42,stage))
      const b=new Tailor(tall,3,0,42,false,person)
      hand(b,{color:person.skin,id:glove},side,!glove)
      const low=Math.min(...b.points.map(p=>p.y))
      const nails=b.color.filter((v,i)=>i%3===0&&Math.abs(v-194/255)<.00001).length
      return {key:inspect(b.finish()),nails,low}
    }
    const civilian=render(-1),recent=render(0)
    assert.equal(civilian.nails,0)
    assert(recent.nails>=12)
    assert(recent.low<civilian.low)
    assert.equal(render(0,'workGloves').nails,0)
    assert.notEqual(recent.key,render(5).key)
  }
})

test('haircuts change the mesh independently of face shape, and tuck under protective equipment',()=>{
  for(const female of [false,true]){
    const base=features(dress(3,18),female)
    const styles=new Set(),bare=new Set(),helmet=new Set()
    for(let seed=0;seed<128;seed++){
      const {hairstyle}=features(dress(3,seed),female)
      if(styles.has(hairstyle))continue
      styles.add(hairstyle)
      for(const covered of [false,true]){
        const b=new Tailor(tall,3,0,18,true,base)
        face(b,{...base,hairstyle},covered?{helmet:'combatHelmet'}:{})
        const key=inspect(b.finish())
        if(covered)helmet.add(key)
        else bare.add(key)
      }
    }
    assert.equal(helmet.size,1)
    assert.equal(bare.size,styles.size)
  }
})

test('swept and cropped hairlines touch the smoothed forehead',()=>{
  for(const hairstyle of ['quiff','ponytail','pompadour','crop']){
    const b=portrait(hairstyle==='ponytail'?'female-mechanic':'fisherman',0,{},{hairstyle})
    const eye=b.fit('Head',0,1640,0)
    const centre=b.points.map((_,i)=>i).filter(i=>{
      const p=b.points[i]
      return Math.abs(p.x-eye.x)<.01&&p.y>eye.y+21&&p.z>eye.z+52
    })
    const root=centre.find(i=>b.finishData[4*i]===-3&&b.finishData[4*i+1]<0)
    assert.notEqual(root,undefined,hairstyle)
    const p=b.points[root]
    const skin=centre.filter(i=>b.finishData[4*i]<-3.5).sort((a,d)=>b.points[a].y-b.points[d].y)
    const high=skin.findIndex(i=>b.points[i].y>p.y)
    assert(high>0,hairstyle)
    const low=skin[high-1],a=b.points[low],d=b.points[skin[high]]
    const t=(p.y-a.y)/(d.y-a.y)
    assert(Math.abs(p.z-a.z-(d.z-a.z)*t)<1.5,hairstyle)
    assert(b.normals[root].dot(b.normals[low])>.93)
  }
})

test('close waves and bobs share a continuous strand surface from crown to moving ends',()=>{
  for(const hairstyle of ['waves','bob','lob','fringe','coils']){
    const b=portrait('female-mechanic',0,{},{hairstyle})
    const eye=b.fit('Head',0,1640,0)
    const parent=b.points.map((_,i)=>i)
    const root=i=>{
      while(parent[i]!==i)i=parent[i]
      return i
    }
    for(let j=0;j<b.triangles.length;j+=3){
      const a=b.triangles[j],c=b.triangles[j+1],d=b.triangles[j+2]
      parent[root(c)]=parent[root(d)]=root(a)
    }
    const hair=parent.map((_,i)=>i).filter(i=>b.finishData[4*i]===-3)
    const triangles=b.triangles.filter(i=>b.finishData[4*i]===-3).length/3
    const [points,faces]=hairstyle==='waves'?[2140,3394]:hairstyle==='coils'?[2420,3914]:[1804,2746]
    assert(hair.length<=points&&triangles<=faces)
    const crown=hair.reduce((a,i)=>b.points[a].y>b.points[i].y?a:i)
    const ends=hair.filter(i=>root(i)===root(crown)&&b.points[i].z<eye.z-62&&b.points[i].y<eye.y-84)
    for(const side of [-1,1])assert(ends.some(i=>side*(b.points[i].x-eye.x)>30))
    for(const i of ends){
      assert(b.uv[2*i]>0)
      assert.equal(b.uv[2*i+1],b.uv[2*crown+1])
      assert(b.texels[2*i]>0)
    }
  }
})

test('the Beach tourist ribbon covers the crown all the way around at each detail',()=>{
  const ray=new Ray(),hit=new Vector3()
  for(const lod of [0,1,2]){
    const b=new Tailor(tall,3,lod,42)
    headgear.sunHat(b,{color:0xd5af71})
    const low=Math.min(...b.points.map(p=>p.y))
    for(const [i,p] of b.points.entries())if(p.y===low)assert(b.normals[i].y<-.8)
    for(const y of [47,54,61])for(let k=0;k<64;k++){
      const a=(k+.5)*Math.PI/32
      ray.direction.set(Math.sin(a),0,Math.cos(a))
      ray.origin.copy(b.fit('Head',0,1640+y,-4)).addScaledVector(ray.direction,-240)
      let distance=Infinity,red=false
      for(let i=0;i<b.triangles.length;i+=3){
        const [u,v,w]=b.triangles.slice(i,i+3)
        if(!ray.intersectTriangle(b.points[u],b.points[v],b.points[w],false,hit))continue
        const d=hit.distanceToSquared(ray.origin)
        if(d>=distance)continue
        distance=d
        red=b.color[3*u]>2*b.color[3*u+1]
      }
      assert(red,'straw through ribbon at detail '+lod+' height '+y+' angle '+a)
    }
  }
})

test('ponytail binding encloses both ends of the gathered section even under a hat',()=>{
  for(const hat of [undefined,'beanie'])for(const lod of [0,1,2]){
    const b=portrait('female-mechanic',lod,{hat},{hairstyle:'ponytail'})
    const axis=hat?'y':'z'
    const rims=new Map(),tail=[]
    for(const [i,p] of b.points.entries()){
      if(b.finishData[4*i]!==-3)continue
      // The violet binding is the only part with more blue than red.
      if(b.color[3*i+2]<=b.color[3*i]){tail.push(p);continue}
      if(!rims.has(p[axis]))rims.set(p[axis],[])
      rims.get(p[axis]).push(p)
    }
    assert.equal(rims.size,2)
    for(const [station,rim] of rims){
      const centre=rim.reduce((p,q)=>p.add(q),rim[0].clone().setScalar(0)).divideScalar(rim.length)
      const radius=Math.min(...rim.map(p=>p.distanceTo(centre)))
      const enclosed=tail.filter(p=>Math.abs(p[axis]-station)<.001&&p.distanceTo(centre)<=radius+.001)
      assert(enclosed.length>=rim.length)
    }
  }
})

test('same rig and outfit yield distinct fitted body, facial and garment geometry',()=>{
  const state=dress(1,93)
  const shape=(model,female,single)=>inspect(outfitMesh(tall,model,state,{female,single}))
  assert.equal(shape(1),shape(1,true))
  assert.equal(shape(0),shape(0,false))
  for(const id of [undefined,'tee','jeans']){
    assert.notEqual(shape(3,false,id),shape(3,true,id))
  }
  const fit=female=>new Tailor(tall,3,0,state.seed,true,features(state,female))
  const f=fit(true),m=fit(false)
  assert(f.fit('Hips',170,926,0).x>m.fit('Hips',170,926,0).x)
  assert(f.fit('Spine02',156,1080,0).x<m.fit('Spine02',156,1080,0).x)
  assert(f.fit('Spine02',0,1245,130).z>m.fit('Spine02',0,1245,130).z)
  for(const [joint,x,y] of [['LeftHand',371,782],['RightFoot',-100,38]]){
    assert.deepEqual(f.fit(joint,x,y,31),m.fit(joint,x,y,31))
  }
})

test('base layers remain fitted after unequipping every garment without creating inventory',()=>{
  for(const female of [false,true]){
    const state={...dress(1,48),items:[]}
    const geo=outfitMesh(tall,3,state,{female})
    const {position,dye}=geo.attributes
    const covered=y=>{
      let count=0
      for(let i=0;i<position.count;i++){
        if(Math.abs(position.getY(i)-y)<.065&&Math.abs(position.getX(i))<.19&&dye.getX(i)<.2)count++
      }
      return count
    }
    assert(covered(.91)>10)
    if(female)assert(covered(1.28)>10)
    assert.deepEqual(state.items,[])
    inspect(geo)
  }
})

test('all presets can dress both profiles on the same infected skeleton',()=>{
  for(const {id} of presets){
    const state=dress(id,1000+id,4),before=structuredClone(state)
    const shapes=[false,true].map(female=>inspect(outfitMesh(tall,3,state,{lod:1,female})))
    assert.notEqual(...shapes)
    assert.deepEqual(state,before)
  }
})

test('torn fitted trousers stay outside the skin at both thighs and below the knee',()=>{
  for(const female of [false,true])for(const lod of [0,1,2]){
    const outfit=dress(7,71,3)
    const person=features(outfit,female)
    const base=outfit.items.find(g=>g.id==='leggings')
    // Compare the matching rings of the actual fitted meshes. The skin
    // behind a torn knee must stay hidden underneath all intact panels.
    for(const s of [-1,1]){
      const make=g=>{
        const b=new Tailor(tall,3,lod,71,true,person)
        if(g)b.start(g)
        leg(b,g||{color:person.skin},s,!g)
        return b.points
      }
      const skin=make()
      const widths=points=>{
        const rings=new Map()
        for(const {x,y} of points){
          const row=rings.get(y)??[]
          row.push(x)
          rings.set(y,row)
        }
        return [...rings].filter(([y])=>y>300&&y<910).map(([,row])=>Math.max(...row)-Math.min(...row))
      }
      const bare=widths(skin)
      assert(bare.length>=4)
      for(const id of ['leggings','tightPants','skinnyJeans','danceTrousers'])for(const fit of [.8,.95,1.03]){
        const dressed=widths(make({...base,id,fit,length:1,condition:{torn:.53}}))
        for(const [i,width] of bare.entries())assert(dressed[i]>width+3,id+' at '+fit+' ring '+i+' LOD '+lod)
      }
    }
  }
})

test('the two sideburn edges join the full beard through speech and variation in jaw size',()=>{
  for(const name of ['hiker','fisherman'])for(const hairstyle of ['crop','curls','quiff','fade','topknot']){
    for(const jaw of [.8,1.2])for(const mode of portraitModes){
      const b=portrait(name,0,{},{jaw,beard:true,hairstyle,beardLength:jaw<1?8:29},mode)
      const shared=new Map()
      for(let i=0;i<b.points.length;i++){
        const radius=b.uv[2*i+1]
        if(b.finishData[4*i]!==-3||(mode==='standard'?radius:Math.abs(radius))!==.094)continue
        const key=b.points[i].toArray().join(',')
        const other=shared.get(key)
        if(other===undefined)shared.set(key,i)
        else{
          assert(b.normals[other].equals(b.normals[i]))
          assert.deepEqual(b.finishData.slice(i*4,i*4+4),b.finishData.slice(other*4,other*4+4))
          assert.equal(b.lids[2*i+1],b.lids[2*other+1])
          shared.set(key,-1)
        }
      }
      assert.equal([...shared.values()].filter(i=>i===-1).length,4)
    }
  }
})

test('gather a ponytail above the hood without losing the tie or adding any geometry',()=>{
  for(const hat of [null,'beanie'])for(const strand of [.83,1.16]){
    const fit=hood=>portrait('female-mechanic',0,{hat,hood},{hairstyle:'ponytail',strand})
    const a=fit(false),b=fit(true)
    const locks=t=>t.points.flatMap((p,i)=>t.uv[2*i+1]===.027?[i]:[])
    const tail=locks(b)
    assert(tail.length>60)
    assert.deepEqual(tail,locks(a))
    assert.equal(a.points.length,b.points.length)
    assert.equal(a.triangles.length,b.triangles.length)
    const bottom=t=>Math.min(...tail.map(i=>t.points[i].y))
    assert(bottom(b)>bottom(a)+20)
    // Reserve the last few millimetres for the hood as the shoulders
    // rise during a sprint, including on the longest ponytail.
    assert(bottom(b)>b.fit('Head',0,1549,0).y)
    const tip=tail.at(-1)*4
    assert.equal(tall.bones[b.rig[tip+1]].name,'Spine01')
    assert(b.rig[tip+2]>.9)
  }
})

test('the hood gathers long hair without flattening the lower half of the length control',()=>{
  for(const hairstyle of ['bob','lob','coils','waves','braid','plaits']){
    const hair=strand=>portrait('female-mechanic',0,{hood:true},{hairstyle,strand}).points
    const short=hair(.83),medium=hair(1),long=hair(1.16)
    let growing=0
    for(const [i,p] of short.entries()){
      if(p.y>medium[i].y+4&&medium[i].y>long[i].y+4)growing++
    }
    assert(growing>80,hairstyle+' only moved '+growing+' points')
  }
})
