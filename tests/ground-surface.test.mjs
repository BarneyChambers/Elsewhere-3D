import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {finishJoints,groundInk,mats,resolveSurface} from '../src/ground.js'
import {roadMaterials} from '../src/road-profile.js'
import {vegetation,fruitStems} from '../src/flora.js'
import {Batch} from '../src/mesh.js'
import {bounds,centerBox,HALF,lerp} from '../src/geo.js'

test('slanted dry lots retain both real surfaces without inventing a third ink',()=>{
  const size=32
  // At one-third coverage the numeric mix of lawn and concrete is
  // exactly the water code. Its neighbours must not adopt that code.
  for(const [earth,lot] of [[mats.grass,mats.concrete],[mats.blend,mats.concrete],
    [mats.grass,mats.asphalt],[mats.soil,mats.paving],[roadMaterials.sand,roadMaterials.brick]]){
    for(const vertical of [true,false])for(const reverse of [true,false]){
      const data=new Uint8Array(size*size*4),tile={}
      const index=(i,j)=>4*(vertical?i+j*size:j+i*size)
      for(let j=0;j<size;j++)for(let i=0;i<size;i++){
        const x=reverse?size-1-i:i
        const t=Math.max(0,Math.min(1,x-11-j/9))
        // A clipped parking stripe can reach the outside of a bay.
        const paint=lot===mats.asphalt&&j%2?86:128
        data.set([Math.round(groundInk(earth)*(1-t)+groundInk(lot)*t),181+j,paint,255],index(i,j))
      }
      resolveSurface(data,size,tile)
      assert.equal(tile.terrainMaterials,(1<<earth)|(1<<lot))
      for(let j=1;j<size-1;j++)for(let i=1;i<size-1;i++){
        const x=reverse?size-1-i:i,k=index(i,j)
        assert.equal(data[k]>>3,x-11-j/9>.5?lot:earth)
        assert.equal(data[k+1],181+j)
        assert.equal(data[k+2],lot===mats.asphalt&&j%2?86:128)
        assert.equal(data[k+3],255)
      }
    }
  }
})

test('a dry joint keeps fractional coverage without overwriting a later bank, marking or gravel shoulder',()=>{
  const size=13,mask=new Uint8Array(4*size*size),joints=[]
  const left=groundInk(mats.grass),right=groundInk(mats.concrete)
  const at=j=>(j*size+6)*4
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const r=i<6?left:i>6?right:left+(right-left)*j/12
    mask.set([r,191,128,255],(j*size+i)*4)
  }
  resolveSurface(mask,size,{},null,false,joints)
  const encoded=mask.slice()
  finishJoints(encoded,joints)
  for(let j=0;j<size;j++){
    const k=at(j),code=encoded[k],low=code&7
    const part=encoded[k+2]===127?(low<3?low+1:low-1):0
    assert.equal(code>>3,mask[k]>>3)
    assert.equal((code>>3)===mats.grass?part:12-part,j)
    assert.equal(encoded[k+1],191)
    assert.equal(encoded[k+3],255)
  }
  mask[at(2)+3]=57
  mask[at(4)+2]=71
  mask[at(9)]=groundInk(roadMaterials.gravel)
  mask[at(10)+2]=129
  const protectedMask=mask.slice()
  finishJoints(mask,joints)
  for(const j of [2,4,9,10])
    assert.deepEqual(mask.slice(at(j),at(j)+4),protectedMask.slice(at(j),at(j)+4))
})

test('terrain edge repair preserves the original tie order, row boundaries and other channels',()=>{
  const hash=createHash('sha256')
  for(const res of [1,2,3,4,5,17,42,63,128,257]){
    const buffer=new Uint8Array(4*res*res+2).fill(91),mask=buffer.subarray(1,-1)
    for(let y=0,k=0;y<res;y++)for(let x=0;x<res;x++,k+=4){
      const n=x*31+y*17
      mask[k]=n%7===0?n&255:4+8*((x>>3)+(y>>2))%256
      mask[k+1]=n;mask[k+2]=255-n;mask[k+3]=x*y
    }
    const original=mask.slice()
    assert.equal(resolveSurface(mask,res),mask)
    assert.equal(buffer[0],91)
    assert.equal(buffer.at(-1),91)
    for(let i=0;i<mask.length;i++)if(i%4)assert.equal(mask[i],original[i])
    hash.update(mask)
  }
  // Scalar reference with all 32 terrain inks and partially covered cells.
  assert.equal(hash.digest('hex'),'87c539d920ae0373d12e03bd9732168b8a97d5d3e23bb62544d490399f75b785')
})

function floodplain(steps){
  const origin=[-16284416,-11106432],pt=(x,z)=>[origin[0]+x,origin[1]+z]
  function ring(...corners){
    const points=corners.map(([x,z])=>pt(x,z))
    return points.flatMap((a,i)=>Array.from({length:steps},(_,j)=>lerp(a,points[(i+1)%points.length],j/steps)))
  }
  function parcel(tags,p,holes){
    return {kind:'area',tags,p,box:bounds(p),holes}
  }
  const river=parcel({natural:'water'},ring([-38,-960],[19,-960],[19,960],[-38,960]),
    [[pt(-21,-26),pt(11,-26),pt(11,26),pt(-21,26)]])
  const forest=parcel({natural:'wood'},ring([-768,-640],[488,-640],[488,640],[-768,640]))
  const garden=parcel({leisure:'park'},ring([26,-56],[62,-56],[62,12],[26,12]))
  const road={kind:'line',tags:{highway:'residential'},p:[pt(-144,-90),pt(59,55),pt(65,111)]}
  const fruit=[]
  const tile={
    seed:87114,origin,box:centerBox(origin,HALF),env:{biome:'grass'},
    fs:[river,forest,garden,road],blocks:[river],base:new Batch(origin),near:new Batch(origin),
    courts:[{area:parcel({},ring([47,26],[58,26],[58,41],[47,41]))}],
    stations:[{p:[pt(-56,-56)]}],yardSpace:[[pt(-46,30),8,10,[.6,.8]]],
    h:()=>17,solids:[],shadows:[],containers:[],
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})},
    loot(...args){
      const [id,p,y,kind,name,,detail]=args
      if(kind!=='berry')return this.containers.push(args)
      // Preserve the original five-field placement fingerprint. Check
      // species, sprays and their new geometry independently below.
      this.containers.push([id,p,y,kind,name])
      fruit.push({id,p,y,...detail})
    }
  }
  const crowns=[]
  vegetation(tile,(...args)=>crowns.push(args))
  vegetation(tile)
  const hash=createHash('sha256')
  for(const batch of [tile.base,tile.near]){
    const {data,indices}=batch.bake()
    hash.update(data).update(indices)
  }
  hash.update(JSON.stringify([crowns,tile.solids,tile.shadows,tile.containers]))
  // Falling trees carry offsets into the two render buffers. Only those
  // offsets and vertex counts should move when the branch meshes change.
  const solids=tile.solids.map(s=>s.tree?{...s,tree:{h:s.tree.h,lx:s.tree.lx,lz:s.tree.lz}}:s)
  const placement=createHash('sha256').update(JSON.stringify([crowns,solids,tile.shadows,tile.containers]))
  const stems=new Batch(origin)
  fruitStems({containers:fruit,near:stems})
  assert.ok(fruit.length>0)
  for(const f of fruit){
    assert.ok(f.gathering&&f.sprays.length&&f.sprays.every(p=>p.length===3&&p.every(Number.isFinite)))
  }
  const tips=fruit.flatMap(f=>f.sprays).length
  assert.equal(stems.n,30*tips)
  assert.equal(stems.indices.length,72*tips)
  const branches=createHash('sha256').update(stems.bake().data).digest('hex')
  return {crowns,fruit,branches,hash:hash.digest('hex'),placement:placement.digest('hex')}
}

test('long river and forest edges preserve both detailed plants and distant crowns',()=>{
  const plain=floodplain(1),subdivided=floodplain(128)
  assert.ok(plain.crowns.length>30)
  assert.deepEqual(subdivided,plain)
  // Lock clearance, forage, shadows and the aerial canopy independently
  // of the revised leaf fans and lighter branch tips.
  // The raw doubles in the placement and mesh hash differ on Apple
  // silicon. Replayed the original e9322c7 fixture and e64784a with
  // their respective atlas pins. Both produce the same 119 crowns.
  const appleSilicon=process.platform==='darwin'&&process.arch==='arm64'
  if(appleSilicon)assert.equal(plain.crowns.length,119)
  assert.equal(plain.placement,appleSilicon?
    'ce93df2b42de1fefefdde1897911d51f996128e65642b20b9d46936a57a4a5b1':
    '813991294e8fdd7a2b91b2070f49f2377bc1480a0ebf1d7b56d065e86570f0e2')
  assert.equal(plain.hash,appleSilicon?
    'c12c706717c99b9cc46102be8bd20d6304106cff45d4a1099630d370a22eb9ee':
    '2fca87e224e8b581271f4ff1c751ab6e79b2e56c766b6fede53b268324aacadd')
})
