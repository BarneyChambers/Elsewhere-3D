import test from 'node:test'
import assert from 'node:assert/strict'
import {shareRoofVertices} from '../src/horizon-indices.js'
import {panoramaBlocks} from '../src/mesh.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {distantRoof} from '../src/city-roofs.js'
import {officeCrown,towerSkyline} from '../src/commercial-towers.js'
import {polygon} from '../src/geo.js'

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
  assert.equal(original.indices.length,compact.indices.length)
  assert(original.colour.some((k,i)=>i%4===3&&k===79))
  for(let i=0;i<original.indices.length;i++){
    const a=original.indices[i],b=compact.indices[i]
    assert.equal(original.slope[a],compact.slope[b])
    for(let j=0;j<3;j++)assert.equal(original.position[3*a+j],compact.position[3*b+j])
    for(let j=0;j<4;j++)assert.equal(original.colour[4*a+j],compact.colour[4*b+j])
  }
  const boxes=panoramaBlocks(original)
  assert(boxes?.length>0)
  assert.deepEqual(panoramaBlocks(compact),boxes)
})
