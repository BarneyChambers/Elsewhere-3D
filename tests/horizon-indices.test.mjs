import test from 'node:test'
import assert from 'node:assert/strict'
import {shareRoofVertices} from '../src/horizon-indices.js'
import {panoramaBlocks} from '../src/mesh.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {distantRoof} from '../src/city-roofs.js'
import {officeCrown,towerSkyline} from '../src/commercial-towers.js'
import {polygon} from '../src/geo.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {T} from '../src/surfaces.js'

function mesh(shared){
  const position=[],colour=[],indices=[],slope=[]
  const push=(x,y,z,c,k,code)=>{
    position.push(x,y,z)
    colour.push(c>>16,(c>>8)&255,c&255,k)
    slope.push(code??0)
    return position.length/3-1
  }
  return {position,colour,indices,slope,put:shared?shareRoofVertices(position,colour,push):push}
}

test('only identical unencoded roof and trim corners share an index',()=>{
  const {put,slope}=mesh(true)
  const point=[38.183,241.947,-93.517],ink=0x83a715
  for(const k of [4,78,79]){
    const i=put(...point,ink,k)
    assert.equal(put(...point,ink,k),i)
    for(const code of [0,1,0x123402af]){
      const j=put(...point,ink,k,code)
      assert.notEqual(j,i)
      assert.equal(slope[j],code)
    }
    assert.notEqual(put(...point,ink+1,k),i)
    assert.notEqual(put(point[0]+1e-7,point[1],point[2],ink,k),i)
    assert.notEqual(put(...point,ink,78),put(...point,ink,79))
  }
  for(const k of [0,2,3,6,75,76,77,252])assert.notEqual(put(...point,ink,k),put(...point,ink,k))
})

function district(shared){
  const block=mesh(shared),{put,indices}=block
  const f=polygon('tower',[[100,80],[124,80],[124,111],[100,111]],{building:'commercial'})
  const office={quarter:{region:'ar'},seed:523,variant:3,ink:0x273643,trim:0xe3ceb0,roof:0xb98754}
  towerSkyline(f,office,39.75,86.8,28,[0,0],put,indices,[f])
  for(let i=0;i<84;i++){
    const x=17*(i%14),z=25*Math.floor(i/14)
    const shape=['barrel','monitor','tiered','beehive','mansard','ogee'][i%6]
    const corners=[[x,z],[x+14,z],[x+14,z+19],[x,z+19]]
    const f=polygon('lot'+i,corners,{building:'house','roof:shape':shape,'roof:material':'earth'})
    const plan=roofPlan(f)
    skyline(plan,16+i*.079,[0,0],put,indices)
  }
  // An open crown crosses both unlit steel and the separately coded lights.
  const plan={u:[.8,.6],span:24,depth:31}
  for(let i=0;i<4;i++){
    const a={...office,city:{port:true},block:1559,variant:i,seed:i<<17}
    const p=[-12171218+i*47,3330994]
    const crown=officeCrown(a,p,plan,32)
    assert.equal(typeof crown.frame,'function')
    const before=block.position.length
    distantRoof(crown,135,p,put,indices)
    block.frameSize=(block.frameSize||0)+block.position.length-before
  }
  return block
}

test('roof indexing preserves every rendered triangle and every horizon culling box',()=>{
  const original=district(false),compact=district(true)
  assert(compact.frameSize<original.frameSize*.91)
  assert(compact.position.length<original.position.length*.7)
  assert(original.colour.some((k,i)=>i%4===3&&k===79))
  sameTriangles(original,compact)
})

function sameTriangles(original,compact){
  assert.equal(original.indices.length,compact.indices.length)
  for(let i=0;i<original.indices.length;i++){
    const a=original.indices[i],b=compact.indices[i]
    assert.equal(original.slope[a],compact.slope[b])
    for(let j=0;j<3;j++)assert.equal(original.position[3*a+j],compact.position[3*b+j])
    for(let j=0;j<4;j++)assert.equal(original.colour[4*a+j],compact.colour[4*b+j])
  }
  const boxes=panoramaBlocks(original)
  assert(boxes?.length>0)
  assert.deepEqual(panoramaBlocks(compact),boxes)
}

function frontage(shared){
  const meshData=mesh(shared),{put,indices}=meshData
  const origin=[10725291.15,-2338416.57]
  const districts=[
    {quarter:{region:'ar',district:'courts',form:'merchant'},city:{hot:true}},
    {quarter:{region:'ru',district:'estate',form:'slab'},tex:T.precast},
    {quarter:{region:'zh',district:'quay'},quay:'lime'}
  ]
  for(let i=0;i<126;i++){
    const a={...districts[i%3],seed:314,block:118,c:0xd9c492,trim:0xffeac4,ink:0x783e28,
      variant:i%4,roof:0x3d4146,pattern:{tier:2,crown:3,columns:3,windows:2,balcony:5}}
    const rows=i%3===1?10:4
    const x=origin[0]+i%14*32,z=origin[1]+Math.floor(i/14)*25
    const f=polygon('lot'+i,[[x,z],[x+24,z],[x+24,z-15],[x,z-15]],
      {building:'apartments','building:levels':String(rows),'roof:shape':'flat'})
    const before=indices.length
    districtOutline(f,a,35.72,rows*3.2,rows,origin,put,indices,[f],{rise:0})
    assert.ok(indices.length>before,a.quarter.district)
  }
  return meshData
}

test('district returns reuse trim corners without merging coded windows or changing culling',()=>{
  const original=frontage(false),compact=frontage(true)
  assert(compact.slope.some(code=>code!==0))
  assert(compact.position.length<original.position.length)
  sameTriangles(original,compact)
})
