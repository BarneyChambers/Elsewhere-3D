import assert from 'node:assert/strict'
import test from 'node:test'
import {INSTALLATION_VERSION,installationCatalog} from '../Elsewhere/src/installation.js'
import {roomBatch} from '../src/interior.js'
import {STRIDE} from '../src/mesh.js'
import {studyRoom} from '../tools/occupied-study.js'

function capture(room,options={}){
  const installed=[]
  const batch=roomBatch(room,false,undefined,0,undefined,{...options,installed})
  const used=new Set(batch.indices),seen=new Set()
  assert(installed.length,room.id+' needs installed evidence')
  for(const {selector,id,first,count} of installed){
    const key=selector.split('.')[1]
    assert.equal(selector,'installed.'+key)
    assert.equal(id,String(installationCatalog[key]),key)
    assert(first>=0&&count>=3&&(first+count)*STRIDE<=batch.data.length,key)
    let referenced=0
    for(let j=first;j<first+count&&referenced<3;j++)if(used.has(j))referenced++
    assert(referenced>=3,key+' has no indexed geometry')
    seen.add(key)
  }
  return {batch,installed,seen}
}

test('observing fitted geometry leaves the production batch byte-identical and reports only installed pieces',()=>{
  const {room}=studyRoom(172,{use:'house',width:14,depth:15,levels:1})
  const plain=roomBatch(room)
  const {batch,installed,seen}=capture(room)
  assert.equal(INSTALLATION_VERSION,2)
  assert.deepEqual(batch,plain)
  assert.deepEqual(capture(room).installed,installed)
  for(const key of ['bed','switch','basin','kitchen','sink','faucet'])assert(seen.has(key),key)
  assert(!seen.has('gallery'))
  assert(!seen.has('locker'))
  // An intent alone never produces a positive reading.
  const bare={...room,fittings:[],zones:[],luminaires:[],primary:null,brief:{...room.brief,activity:'music'}}
  const empty=capture(bare)
  for(const key of ['guitar','speaker','desk','bed','basin','kitchen','sofa','bedroom','bathroom'])
    assert(!empty.seen.has(key),key)
})

test('every installed selector replays indexed geometry at the recorded address, floor and generation seed',async t=>{
  const {replay,examples}=await import('../tools/installed-study.mjs')
  const rooms=new Map()
  assert.deepEqual(Object.keys(examples()).sort(),Object.keys(installationCatalog).sort())
  for(const [key,ref] of Object.entries(examples())){
    const code=JSON.stringify(ref)
    if(!rooms.has(code)){
      const study=replay(ref)
      assert.equal(study.room.id,ref.room,code)
      assert.equal(study.room.level||0,ref.level)
      assert.equal(study.parcel.seed,ref.seed)
      rooms.set(code,capture(study.room))
    }
    assert(rooms.get(code).seen.has(key),key+' missing at '+code)
  }
  t.diagnostic(rooms.size+' reproduced floors with '+Object.keys(examples()).length+' installation selectors')
})

test('the mixer, hood, oven and guard components identify their own triangles',async()=>{
  const {replay,examples}=await import('../tools/installed-study.mjs')
  for(const [key,limits] of Object.entries({faucet:[.36,.48],hood:[1.55,2.1],oven:[.98,.93],
    baluster:[.11,1.11],handrail:[13,.12],stool:[.68,1.1],
    tableLamp:[.4,.49],nightTable:[.84,.56],television:[1.66,.92],toilet:[.9,.97],sink:[.81,.22]})){
    const {room}=replay(examples()[key])
    const {batch,installed}=capture(room)
    for(const {first,count} of installed.filter(i=>i.selector==='installed.'+key)){
      const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
      for(let j=first;j<first+count;j++)for(let n=0;n<3;n++){
        const p=batch.data[j*STRIDE+n]
        lo[n]=Math.min(lo[n],p);hi[n]=Math.max(hi[n],p)
      }
      assert(Math.max(hi[0]-lo[0],hi[2]-lo[2])<=limits[0]&&hi[1]-lo[1]<=limits[1],
        key+' included its parent assembly')
    }
  }
})

test('the study of a complete private room starts inside its entrance looking into the space',async()=>{
  const {examples}=await import('../tools/installed-study.mjs')
  const {installationStudy}=await import('../tools/interior-samples.js')
  const {dot,sub,normal}=await import('../src/geo.js')
  for(const key of ['suite','apartment','studioApartment','guestRoom','libraryRoom','den','privateStudy','musicRoom']){
    const {selected:{eye,target},room}=installationStudy(examples()[key],key)
    const role=['suite','apartment'].includes(key)?'studioApartment':key
    const z=room.zones.find(z=>z.wing&&z.role===role)
    const d=sub(eye,z.p),v=normal(z.u)
    assert(Math.abs(dot(d,z.u))<z.w/2-.28&&Math.abs(dot(d,v))<z.d/2-.28,key+' outside')
    assert(dot(sub(target,z.p),v)<0&&dot(d,v)>0,key+' direction')
    assert(Math.abs(dot(sub(eye,z.door),z.u))<z.opening/2,key+' door')
  }
})

test('the selected fitting remains visible through the study lens after depth testing',async t=>{
  const {examples}=await import('../tools/installed-study.mjs')
  const {installationStudy}=await import('../tools/interior-samples.js')
  const {visiblePixels}=await import('../tools/inspection-projection.js')
  const missing=[]
  let min=Infinity
  for(const [key,ref] of Object.entries(examples())){
    const study=installationStudy(ref,key),n=visiblePixels(study)
    min=Math.min(min,n)
    if(n<24)missing.push(key+' '+n)
  }
  t.diagnostic('Least visible feature occupies '+min+' pixels at 160 x 102')
  assert.deepEqual(missing,[])
})

test('the study focuses real indices and renders the room across a gallery opening',async()=>{
  const {examples}=await import('../tools/installed-study.mjs')
  const {installationStudy}=await import('../tools/interior-samples.js')
  for(const [key,ref] of Object.entries(examples())){
    const study=installationStudy(ref,key)
    assert.equal(study.parcel.seed,ref.seed)
    assert.equal(study.selected.id,String(installationCatalog[key]))
    const {outline,target,eye,height,focus}=study.selected
    assert(outline.length>=3&&outline.length%3===0,key)
    assert([...target,...eye,height,focus].every(Number.isFinite),key)
    assert(outline.every(i=>i*STRIDE<study.batches[0].data.length),key)
    if(study.room.gallery){
      const {room,adjacent}=study
      assert(adjacent&&adjacent.mesh.indices.length>0,key)
      assert(Math.abs(adjacent.room.level-room.level)===1,key)
      assert.deepEqual(adjacent.room.gallery.ring,room.gallery.ring,key)
      assert.notEqual(adjacent.room.gallery.deck,room.gallery.deck,key)
    }
  }
  assert.throws(()=>installationStudy(examples().gallery,'locker'),/missing/i)
})

test('a courtyard retains its real exterior walls in the interior viewer',async()=>{
  const {residence}=await import('../tools/interior-samples.js')
  const {room,court,parcel}=residence(6)
  assert(parcel.f.holes.length>0&&room.gallery.deck)
  assert(court?.indices.length>=24,'a bare cut through the floor drops a courtyard wall')
  const point=i=>[room.center[0]+court.data[i*STRIDE],room.center[1]+court.data[i*STRIDE+2]]
  for(const h of parcel.f.holes)for(const corner of h){
    assert(court.indices.some(i=>Math.hypot(...point(i).map((v,j)=>v-corner[j]))<.02))
  }
})
