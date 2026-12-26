import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Triangle,Vector3} from 'three'
import {library} from '../src/crowd.js'
import {panel} from '../src/infected-form.js'
import {heads} from '../src/infected-head.js'
import {trunk} from '../src/injury.js'
import {bodyGeometry} from '../src/infected-body.js'
import {seamLayout} from '../src/skin-seams.js'
import {costumeTexture,costumeRow,fitCostumes} from '../src/infected-costumes.js'
import {loadRig} from '../src/survivor.js'

// Inspect the indexed geometry supplied to the crowd shader, using
// the real animation skeletons from the four game files.
const rigs=[]
test.before(async()=>{
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
  globalThis.GAME_FILES={rigs:Object.fromEntries(library.map(name=>[
    name,gzipSync(readFileSync('assets/characters/'+name+'.glb'),{level:1}).toString('base64')]))}
  try{rigs.push(...await Promise.all(library.map(loadRig)))}finally{
    delete globalThis.GAME_FILES;delete globalThis.createImageBitmap;delete globalThis.self
  }
})

// Cut through the fingers in their natural spread. A mitten with painted
// lines will yield only one silhouette on this section.
function fingers(geo,hand,height){
  const {position:p,rigJoints:j}=geo.attributes,index=geo.index.array,arcs=[]
  for(let i=0;i<index.length;i+=3){
    if(j.getX(index[i])!==hand)continue
    const cut=[]
    for(let k=0;k<3;k++){
      const a=index[i+k],b=index[i+(k+1)%3]
      if((p.getY(a)<height)===(p.getY(b)<height))continue
      const t=(height-p.getY(a))/(p.getY(b)-p.getY(a))
      cut.push(p.getZ(a)*(1-t)+p.getZ(b)*t)
    }
    if(cut.length===2)arcs.push([Math.min(...cut),Math.max(...cut)])
  }
  const parts=[]
  for(const [lo,hi] of arcs.sort((a,b)=>a[0]-b[0])){
    const end=parts.at(-1)
    if(end&&lo<=end[1]+.002)end[1]=Math.max(end[1],hi)
    else parts.push([lo,hi])
  }
  return parts.filter(([a,b])=>b-a>.008).length
}
test('at arm’s length all four fittings show separate fingers on both hands',()=>{
  for(const [i,name] of library.entries())for(const side of ['Left','Right']){
    const sk=rigs[i].mesh.skeleton,hand=sk.bones.findIndex(j=>j.name===side+'Hand')
    const height=sk.boneInverses[hand].clone().invert().elements[13]
    const geometry=bodyGeometry(sk,i,0)
    const max=Math.max(...Array.from({length:40},(_,q)=>fingers(geometry,hand,height-.105-.0018*q)))
    assert.ok(max>=4,name+' '+side+' hand has only '+max+' independent contours')
  }
})

test('each cuff shares a closed contour with the palm at every distance',()=>{
  for(const [i,{mesh}] of rigs.entries())for(const lod of [0,1,2]){
    const g=bodyGeometry(mesh.skeleton,i,lod),index=g.index.array
    const {position:p,dyed:d,rigJoints:j}=g.attributes
    for(const side of [-1,1]){
      const label=library[i]+' '+lod+' '+side
      const cuff=[panel.cuffTurn,panel.cuff,panel.arm][lod]
      const cloth=new Set(),skin=new Set(),joint=side>0?'LeftHand':'RightHand'
      const rim=k=>d.getX(k)===cuff&&mesh.skeleton.bones[j.getY(k)].name===joint&&g.attributes.uv.getY(k)>.966
      for(let n=0;n<index.length;n+=3){
        const [a,b,c]=index.subarray(n,n+3)
        if(p.getX(a)*side<=0)continue
        if(rim(b)&&rim(c))cloth.add(b+' '+c)
        if(rim(a)&&rim(b)&&d.getX(c)===panel.palm)skin.add(b+' '+a)
      }
      assert.equal(cloth.size,[12,8,6][lod],label+' cuff rim')
      assert.deepEqual(skin,cloth,label+' wrist contour')
    }
  }
})

test('boot soles preserve the stance, toe and heel contacts in all three detail bands',()=>{
  for(const [i,{mesh}] of rigs.entries())for(const lod of [0,1,2]){
    const geo=bodyGeometry(mesh.skeleton,i,lod)
    for(const s of [-1,1]){
      function patch(g){
        const p=g.attributes.position,points=[]
        for(let k=0;k<p.count;k++)if(p.getY(k)<.063&&s*p.getX(k)>0)points.push(k)
        assert.ok(points.length>=4)
        const min=Math.min(...points.map(k=>p.getY(k)))
        const z=points.map(k=>p.getZ(k)),x=points.map(k=>p.getX(k))
        return [min,Math.min(...z),Math.max(...z),(Math.min(...x)+Math.max(...x))/2]
      }
      const prev=patch(mesh.geometry),now=patch(geo)
      for(let n=0;n<4;n++)assert.ok(Math.abs(now[n]-prev[n])<[.005,.021,.021,.019][n],
        library[i]+' LOD '+lod+' contact '+now+' expected '+prev)
    }
  }
})

test('every anatomical join survives the distance changes within the four original mesh budgets',()=>{
  for(const [model,{mesh}] of rigs.entries())for(let lod=0;lod<3;lod++){
    const geo=bodyGeometry(mesh.skeleton,model,lod)
    const {position:p,rigJoints:j,normal:n}=geo.attributes
    for(const [region,{list}] of Object.entries(seamLayout(geo)))assert.ok(list.length>=12,'open join '+region)
    assert.ok(geo.index.count/3<=[7900,1792,482][lod])
    assert.equal(j.count,n.count)
    for(let i=0;i<p.count;i++){
      assert.ok(j.getX(i)>=0&&j.getX(i)<mesh.skeleton.bones.length)
      assert.ok(j.getY(i)>=0&&j.getY(i)<mesh.skeleton.bones.length)
      assert.ok(j.getZ(i)>=0&&j.getZ(i)<=1)
      assert.ok(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))>.99)
    }
  }
})

test('a sculpted brow, recessed eyes, projected nose and chin land on the four head pivots',()=>{
  for(const [model,{mesh}] of rigs.entries()){
    const sk=mesh.skeleton,head=sk.bones.findIndex(j=>j.name==='Head')
    const eye=[1.64,1.443,1.643,1.68][model]
    const {position:p,rigJoints:j}=bodyGeometry(sk,model,0).attributes
    const depth=(x,y,r=.013)=>{
      let z=-Infinity
      for(let i=0;i<p.count;i++)if(j.getX(i)===head&&Math.abs(p.getY(i)-y)<r&&Math.abs(p.getX(i)-x)<.011)
        z=Math.max(z,p.getZ(i))
      assert.ok(Number.isFinite(z),'missing landmark at '+[x,y])
      return z
    }
    const nose=depth(0,eye-.038),chin=depth(0,eye-.093)
    assert.ok(nose-chin>.017&&nose-chin<.072)
    for(const side of [-1,1]){
      const socket=depth(.034*side,eye,.0078)
      assert.ok(depth(.034*side,eye+.021)>socket+.003)
      assert.ok(nose>socket+.024)
    }
  }
})

test('both cloudy eyes and the hollow jaw stay in front of the skull through both crowd transitions',()=>{
  const ray=new Raycaster(),material=new MeshBasicMaterial({side:DoubleSide})
  for(const [model,{mesh}] of rigs.entries())for(let lod=0;lod<3;lod++){
    const [x0,y0,,xs,ys]=heads[model]
    const geo=bodyGeometry(mesh.skeleton,model,lod),body=new Mesh(geo,material)
    const label=library[model]+' LOD '+lod
    assert.ok(geo.attributes.position.array.every(Number.isFinite),label)
    const {dyed,rigJoints}=geo.attributes,head=mesh.skeleton.bones.findIndex(b=>b.name==='Head')
    for(let i=0;i<dyed.count;i++)if(rigJoints.getX(i)===head){
      const shade=dyed.getY(i)
      assert.ok(shade>=.45&&shade<=1.15,label+' head panel '+dyed.getX(i)+' light '+shade)
      assert.ok(Math.abs(dyed.getZ(i))<1.31,label+' head depth outside the packed dye range')
      if(dyed.getX(i)===panel.eye)assert.ok(shade>1,label+' cloudy cornea')
    }
    const visible=(x,y)=>{
      ray.ray.origin.set((x0+x*xs)*.001,(y0+y*ys)*.001,.3)
      const hit=ray.intersectObject(body,false)[0]
      return hit&&geo.attributes.dyed.getX(hit.face.c)
    }
    for(const s of [-1,1]){
      const eye=[-4,0,4].map(y=>visible(33*s,y))
      assert.ok(eye.some(part=>part===panel.eye||part===panel.iris),label+' eye '+s)
    }
    assert.equal(visible(0,-76),panel.line,label+' mouth')
    if(lod!==2)assert.ok([-2,0,2].some(x=>visible(x,-60)===panel.tooth),label+' teeth')
    geo.dispose()
  }
  material.dispose()
})

test('the barista’s folded hat follows the actual eyes and skull on all four rigs',()=>{
  const {data,width}=costumeTexture().image
  for(const [model,{mesh}] of rigs.entries()){
    const eye=[1.64,1.443,1.643,1.68][model],row=costumeRow('KIT-07',model)
    const cap=Array.from({length:40},(_,k)=>data.subarray(4*(row*width+1+k),4*(row*width+2+k)))
    const xs=cap.map(p=>p[0]),ys=cap.map(p=>p[1])
    const span=Math.max(...xs)-Math.min(...xs)
    const shape=indices=>Math.max(...indices.map(i=>xs[i]))-Math.min(...indices.map(i=>xs[i]))
    const ring=first=>Array.from({length:8},(_,i)=>i+first)
    assert.ok(shape(ring(32))<shape(ring(8))*.75)
    assert.ok(shape(ring(8))>shape(ring(0))*.77)
    assert.ok(Math.min(...ring(32).map(i=>ys[i]))>Math.max(...ring(8).map(i=>ys[i])))
    assert.ok(span>.163&&span<.228,library[model]+' cap width '+span)
    assert.ok(Math.min(...ys)>eye+.018)
    assert.ok(Math.max(...ys)<eye+.154)
    const {position:p,rigJoints:j}=bodyGeometry(mesh.skeleton,model,0).attributes
    let crown=0
    for(let k=0;k<p.count;k++)if(j.getW(k)===16)crown=Math.max(crown,p.getY(k))
    assert.ok(Math.abs(Math.max(...ys)-crown)<.031)
  }
})

test('the barista’s mug is a small curved vessel tied to the waist on every armature',()=>{
  const {data,width}=costumeTexture().image
  for(const [model,{mesh}] of rigs.entries()){
    const sk=mesh.skeleton,geo=bodyGeometry(sk,model,0),count=geo.attributes.position.count
    fitCostumes(geo,sk.bones,0)
    const row=costumeRow('KIT-07',model),j=geo.attributes.rigJoints,mug=[]
    const waist=sk.boneInverses[sk.bones.findIndex(j=>j.name==='Hips')].clone().invert().elements[13]
    for(let i=count;i<j.count;i++){
      if(sk.bones[j.getX(i)].name!=='Hips')continue
      const start=4*(row*width-j.getZ(i))
      if(data[start+3])mug.push(data.subarray(start,start+3))
    }
    const xs=mug.map(p=>p[0]),ys=mug.map(p=>p[1])
    assert.ok(new Set(xs.map(x=>Math.round(x*1000))).size>=8)
    assert.ok(Math.max(...xs)-Math.min(...xs)<.147)
    assert.ok(Math.max(...ys)-Math.min(...ys)<.155)
    assert.ok(Math.max(...ys)>waist-.011&&Math.max(...ys)<waist+.077)
    assert.ok(Math.min(...xs)<.175&&Math.min(...xs)>.095)
  }
})

for(const [part,cloth,body] of [['shoulders',panel.arm,panel.tunic],['hips',panel.leg,panel.seat]])
test(part+' have continuous weighted seams in close and middle views',()=>{
  for(const [i,{mesh}] of rigs.entries())for(const lod of [0,1]){
    const {position:p,dyed:d,rigJoints:j}=bodyGeometry(mesh.skeleton,i,lod).attributes
    for(const side of [-1,1]){
      const sections=new Set(),matches=[],crotch=new Set()
      const key=k=>[p.getX(k),p.getY(k),p.getZ(k),j.getX(k),j.getY(k),j.getZ(k)].join(' ')
      for(let k=0;k<p.count;k++)if(side*p.getX(k)>=0&&d.getX(k)===body)sections.add(key(k))
      for(let k=0;k<p.count;k++)if(d.getX(k)===cloth){
        if(sections.has(key(k)))matches.push(k)
        else if(body===panel.seat&&p.getX(k)===0){
          if(crotch.has(key(k)))matches.push(k)
          crotch.add(key(k))
        }
      }
      assert.ok(matches.length>=8,library[i]+' '+part+' '+side+' has only '+matches.length+' joins')
    }
  }
})

test('both bib straps meet the upper corners, turn over the shoulders and fasten to the back',()=>{
  for(const [i,{mesh}] of rigs.entries())for(const lod of [0,1]){
    const {position:p,dyed:d}=bodyGeometry(mesh.skeleton,i,lod).attributes
    for(const s of [-1,1]){
      const strap=[],corners=[]
      for(let k=0;k<p.count;k++)if(s*p.getX(k)>.04){
        if(d.getX(k)===panel.webbing)strap.push(k)
        if(d.getX(k)===panel.apron)corners.push(k)
      }
      const top=Math.max(...corners.map(k=>p.getY(k)))
      assert.ok(strap.length>=10)
      assert.ok(Math.min(...strap.map(k=>p.getZ(k)))<-.064)
      assert.ok(Math.max(...strap.map(k=>p.getY(k)))>top+.05)
      const front=strap.filter(k=>p.getZ(k)>.03)
      assert.ok(Math.min(...front.map(k=>p.getY(k)))<top)
      assert.ok(corners.some(j=>p.getY(j)>top-.032&&strap.some(k=>Math.hypot(
        p.getX(k)-p.getX(j),p.getY(k)-p.getY(j),p.getZ(k)-p.getZ(j))<.029)))
    }
  }
})

test('bib straps lie against the fitted shirt instead of floating above it in profile',()=>{
  for(const [i,{mesh}] of rigs.entries())for(const lod of [0,1]){
    const geo=bodyGeometry(mesh.skeleton,i,lod)
    const {position:p,dyed:d}=geo.attributes,index=geo.index.array
    const point=k=>new Vector3().fromBufferAttribute(p,k)
    const cloth=[],strap=[]
    for(let k=0;k<index.length;k+=3){
      if(![panel.tunic,panel.arm,panel.apron].includes(d.getX(index[k])))continue
      cloth.push(new Triangle(point(index[k]),point(index[k+1]),point(index[k+2])))
    }
    for(let k=0;k<p.count;k++)if(d.getX(k)===panel.webbing)strap.push(point(k))
    const temp=new Vector3()
    let gap=0
    for(const p of strap)gap=Math.max(gap,Math.min(...cloth.map(t=>t.closestPointToPoint(p,temp).distanceTo(p))))
    assert.ok(gap<.013,library[i]+' LOD '+lod+' gap '+Math.round(gap*1000)+' mm')
  }
})

test('the satchel sling and rucksack straps touch the jacket on each side of the body',()=>{
  for(const [i,{mesh}] of rigs.entries())for(const lod of [0,1]){
    const geo=bodyGeometry(mesh.skeleton,i,lod)
    const {position:p,dyed:d,rigJoints:j}=geo.attributes,index=geo.index.array
    const point=k=>new Vector3().fromBufferAttribute(p,k)
    const cloth=[]
    for(let k=0;k<index.length;k+=3){
      if(![panel.tunic,panel.arm].includes(d.getX(index[k])))continue
      cloth.push(new Triangle(point(index[k]),point(index[k+1]),point(index[k+2])))
    }
    for(const panelId of [panel.harness,panel.sling]){
      const temp=new Vector3(),strap=[],joints=new Set()
      for(let k=0;k<p.count;k++)if(d.getX(k)===panelId){
        strap.push(point(k))
        joints.add(j.getX(k));joints.add(j.getY(k))
      }
      assert.ok(strap.length>=16)
      assert.ok(joints.size>=2)
      assert.ok(Math.min(...strap.map(v=>v.z))<-.094)
      assert.ok(Math.max(...strap.map(v=>v.z))>.073)
      const gap=Math.max(...strap.map(p=>Math.min(...cloth.map(t=>t.closestPointToPoint(p,temp).distanceTo(p)))))
      assert.ok(gap<.023,library[i]+' LOD '+lod+' webbing gap '+Math.round(gap*1000)+' mm')
    }
  }
})

test('each coat hangs from the same waist seam and follows both thighs',()=>{
  for(const [model,{mesh}] of rigs.entries())for(const lod of [0,1]){
    const geo=bodyGeometry(mesh.skeleton,model,lod)
    const {position:p,dyed:d,rigJoints:j,uv}=geo.attributes
    const seam=[],hem=[],thighs=new Set()
    const position=k=>new Vector3().fromBufferAttribute(p,k)
    for(let k=0;k<p.count;k++){
      if(d.getX(k)===panel.tunic)seam.push(position(k))
      if(d.getX(k)!==panel.coat)continue
      assert.equal(j.getW(k),trunk)
      const point=position(k)
      if(uv.getY(k)===0)assert.ok(seam.some(v=>v.distanceTo(point)<.0005))
      if(uv.getY(k)>.95){
        hem.push(point)
        if(j.getZ(k)>.31)thighs.add(mesh.skeleton.bones[j.getY(k)].name)
      }
    }
    assert.ok(hem.length>=10)
    assert.ok(Math.max(...hem.map(v=>v.y))<Math.min(...seam.map(v=>v.y))-.119)
    assert.deepEqual(thighs,new Set(['LeftUpLeg','RightUpLeg']))
  }
})

test('the placket opens into a V and both folded edges stay on the shirt',()=>{
  for(const [model,{mesh}] of rigs.entries()){
    const g=bodyGeometry(mesh.skeleton,model,0),index=g.index.array
    const {position:p,dyed:d,uv}=g.attributes
    const pt=i=>new Vector3().fromBufferAttribute(p,i)
    const cloth=[],edge=[],tip=[]
    for(let i=0;i<index.length;i+=3)if(d.getX(index[i])===panel.tunic)
      cloth.push(new Triangle(pt(index[i]),pt(index[i+1]),pt(index[i+2])))
    const temp=new Vector3()
    for(let i=0;i<p.count;i++){
      if(d.getX(i)!==panel.placket)continue
      const list=uv.getY(i)>.9?tip:edge
      list.push(pt(i))
    }
    assert.ok(tip.length>=4&&edge.length>=8)
    assert.ok(tip.some(p=>p.x<-.043)&&tip.some(p=>p.x>.043))
    assert.ok(edge.some(p=>Math.abs(p.x)<.015))
    for(const p of [...tip,...edge])
      assert.ok(Math.min(...cloth.map(t=>t.closestPointToPoint(p,temp).distanceTo(p)))<.011)
  }
})

test('all five nail beds share the skin mesh and articulation of their digit',()=>{
  for(const [model,{mesh}] of rigs.entries()){
    const g=bodyGeometry(mesh.skeleton,model,0)
    const {dyed:d,uv,rigJoints:j}=g.attributes
    for(const side of ['Left','Right']){
      const hand=mesh.skeleton.bones.findIndex(x=>x.name===side+'Hand')
      const nail=new Set(),finger=new Set()
      for(let i=0;i<d.count;i++){
        if(j.getX(i)!==hand||uv.getY(i)<4)continue
        if(d.getX(i)===panel.nail)nail.add(uv.getX(i))
        if(d.getX(i)===panel.palm)finger.add(uv.getX(i))
      }
      assert.equal(nail.size,5)
      assert.deepEqual(nail,finger)
      const joined=new Set()
      for(let i=0;i<g.index.count;i+=3){
        const corners=g.index.array.subarray(i,i+3)
        if(!corners.some(k=>d.getX(k)===panel.palm))continue
        for(const k of corners)if(j.getX(k)===hand&&d.getX(k)===panel.nail)joined.add(uv.getX(k))
      }
      assert.deepEqual(joined,finger)
    }
  }
})

test('both ears have a projecting helix, a recessed centre and lobes below the eye line',()=>{
  for(const [model,{mesh}] of rigs.entries()){
    const {position:p,dyed:d,uv}=bodyGeometry(mesh.skeleton,model,0).attributes
    const eye=[1.64,1.443,1.643,1.68][model]
    for(const sign of [-1,1]){
      const edge=[],bowl=[],y=[]
      for(let i=0;i<p.count;i++){
        if(d.getX(i)!==panel.ear||sign*p.getX(i)<=0)continue
        y.push(p.getY(i))
        if(uv.getY(i)>.89)edge.push(p.getX(i)*sign)
        if(uv.getY(i)<.53)bowl.push(p.getX(i)*sign)
      }
      assert.ok(Math.max(...edge)>Math.min(...bowl)+.004)
      assert.ok(Math.min(...y)<eye-.032&&Math.max(...y)>eye+.005)
    }
  }
})

test('prescription frames leave the eyes clear and hug the temples on all rigs',()=>{
  const {data,width}=costumeTexture().image
  for(const [model,{mesh}] of rigs.entries()){
    const sk=mesh.skeleton,g=bodyGeometry(sk,model,0),before=g.attributes.position.count
    fitCostumes(g,sk.bones,0)
    const row=costumeRow('MED-05',model)*width
    const j=g.attributes.rigJoints,points=[]
    const eye=[1.64,1.443,1.643,1.68][model]
    for(let i=before;i<j.count;i++){
      if(sk.bones[j.getX(i)].name!=='Head')continue
      const start=(row-j.getZ(i))*4
      if(data[start+3])points.push(new Vector3().fromArray(data,start))
    }
    for(const side of [-1,1]){
      const glass=points.filter(p=>side*p.x>.006)
      assert.ok(glass.length>=18)
      assert.ok(glass.some(p=>p.y<eye-.009))
      assert.ok(glass.some(p=>side*p.x>.07&&p.z<.01))
      assert.ok(glass.every(p=>Math.abs(p.y-eye)>.004||Math.abs(p.x)>.054))
    }
  }
})
