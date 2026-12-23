import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {centerBox,dist,HALF,SIZE,add,basis,normal,stripeSpan} from '../src/geo.js'
import {streetFeatures} from '../src/street-lots.js'
import {planJunctions} from '../src/junctions.js'
import {blendApproaches,refuge} from '../src/roundabout-paving.js'
import {roadMaterials} from '../src/road-profile.js'
import {urbanRoundabout} from '../src/urban-roundabout.js'
import {Batch,T} from '../src/mesh.js'

test('高湾 keeps one short connection and matches the four other approach surfaces at their actual ends',()=>{
  const w=new World('Salt-1XQQGTC'),box=centerBox([3725677.6,-4977954.5],172)
  const fs=streetFeatures(w,box,19,w.query(box,19))
  const ring=fs.find(f=>f.circle)
  const j=planJunctions(fs,box).find(j=>j.circle)
  assert.deepEqual(j.arms.map(a=>a.surface),['fresh_asphalt','worn_asphalt','patched_asphalt','asphalt','worn_asphalt'])
  assert.equal(j.arms.length,5)
  for(const [i,a] of j.arms.entries()){
    const road=fs.find(f=>f.kind==='line'&&!f.rotary&&f.tags.highway&&
      (dist(f.p[0],a.join)<.01||dist(f.p.at(-1),a.join)<.01))
    assert.ok(road)
    assert.equal(a.marked,[1,2,4].includes(i))
    if(a.marked)assert.ok(Math.abs(2*(a.w-a.inset+.09)-stripeSpan(road.tags,2*a.w))<.00001)
    const {front,back,raised,crossing}=refuge(a)
    assert.equal(raised,i!==0)
    assert.equal(crossing,i>2)
    if(raised)assert.ok(back-front>=2.1&&back<a.crossing-1.11)
    assert.equal(ring.circle.arms[i].surface,undefined)
  }
  // Move sector ownership through the island. The two sides of each
  // crossing still get one plate each, even on different tiles.
  const landings=[]
  for(const sign of [-1,1]){
    const base=new Batch()
    base.drape=(_t,p,u,y,w,d,c,tex)=>{
      if(c===0xd1a961&&tex===T.slab)landings.push(p)
    }
    const tile={owns:p=>Math.sign(p[0]-j.centre[0])===sign,base,near:new Batch(),h:()=>1,fs,blocks:[],solids:[],solid(a,b,y,h,model,r){this.solids.push({a,b,y,h,r})},seed:1}
    urbanRoundabout(tile,ring)
  }
  assert.equal(landings.length,4)
  for(const a of j.arms.filter(a=>refuge(a).crossing)){
    const q=basis(a.origin,a.u)
    for(const side of [-1,1]){
      const p=add(q(a.crossing,side*a.w),normal(a.u),side*.36)
      assert.equal(landings.filter(l=>dist(p,l)<.001).length,1)
    }
  }
})

test('the bitumen wears into the same aggregate on both sides of a sector seam, without changing the surface or lane paint',()=>{
  const res=SIZE*2
  const arm={u:[1,0],origin:[HALF-21,0],depth:21,line:15,limit:27,w:3.55}
  const y=res/2,at=(x,z=y)=>(z*res+x)*4
  function side(east,surface){
    const mask=new Uint8ClampedArray(res*res*4),ink=roadMaterials[east?surface:'fresh_asphalt']*8+4
    for(let j=0;j<mask.length;j+=4)mask.set([ink,197,26,255],j)
    const edge=east?0:res-1
    mask[at(edge,y-1)+3]=102
    mask[at(edge,y+2)]=28
    const before=mask.slice()
    const junctions=[{circle:true,arms:[{...arm,surface}]}]
    blendApproaches(mask,res,{origin:[east?SIZE:0,0],junctions})
    for(let k=0;k<mask.length;k+=4){
      assert.equal(mask[k]>>3,before[k]>>3)
      if(mask[k]!==before[k])assert.deepEqual(mask.subarray(k+1,k+4),before.subarray(k+1,k+4))
    }
    assert.equal(mask[at(edge,y-1)],ink)
    assert.equal(mask[at(edge,y+2)],28)
    assert.equal(mask[at(edge,y+9)],ink)
    assert.equal(mask[at(east?13:res-14)],ink)
    return mask[at(edge)]&7
  }
  for(const s of ['patched_asphalt','worn_asphalt','chipseal']){
    assert.equal(side(false,s),2)
    assert.equal(side(true,s),2)
  }
  assert.equal(side(false,'asphalt'),2)
  assert.equal(side(true,'asphalt'),4)
  for(const s of ['brick','cobblestone','concrete','fresh_asphalt']){
    assert.equal(side(false,s),4)
    assert.equal(side(true,s),4)
  }
})
