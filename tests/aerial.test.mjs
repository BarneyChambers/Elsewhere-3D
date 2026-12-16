import test from 'node:test'
import assert from 'node:assert/strict'
import {panorama} from '../src/panorama.js'
import {lineColour} from '../src/aerial.js'
import {centerBox} from '../src/geo.js'

test('flight extends streets, roads and windows using the same zoom 16 geometry',()=>{
  const building={kind:'area',id:'a',tags:{building:'house','roof:material':'roof_tiles'},
    p:[[95,22],[108,22],[108,30],[95,30]],box:[95,22,108,30]}
  const p=[5,23]
  const birch={kind:'point',id:'b',box:centerBox(p,0),p:[p],tags:{natural:'tree',height:'9'}}
  const land={w:{s:13,terrainAt(){return {elevation:29,biome:'ice'}},
    query(box,level){assert.equal(level,16);return [building,birch]}},relief:{sample:()=>29,height:()=>29}}
  for(const x of [0,256]){
    const m=panorama(land,[x,0],1024)
    assert.equal(m.treeCount,1);assert.equal(m.buildings,1)
    let crowns=0,roofs=0
    for(let i=0;i<m.colour.length/4;i++){
      const k=m.colour[i*4+3],v=m.position.subarray(i*3,i*3+3)
      if(k>=8){
        assert.deepEqual([v[0]+x,v[2]],p)
        assert.equal(k%4,crowns++)
        assert.equal(m.colour[i*4]/8,9)
      }
      if(k===4)assert.deepEqual([v[0]+x,v[2]],building.p[roofs++])
    }
    assert.equal(crowns,4);assert.equal(roofs,4)
    assert.ok(m.indices.every(i=>i<m.position.length/3))
    assert.ok(m.position.every(Number.isFinite))
  }
})
test('aerial routes retain surface distinctions and hide underground travel',()=>{
  assert.notEqual(lineColour({highway:'residential'}),lineColour({highway:'footway'}))
  assert.notEqual(lineColour({highway:'residential'}),lineColour({waterway:'river'}))
  for(const t of [{highway:'primary',tunnel:'yes'},{railway:'subway'},{route:'ferry'},{barrier:'wall'}])
    assert.equal(lineColour(t),undefined)
})

test('the forest skyline retains visible crowns through a diagonal survey change and leaves steppe open',()=>{
  const w={s:245,query:()=>[],terrainAt(x,z){
    return {elevation:201,biome:x>=512&&z>=128?'taiga':'steppe'}
  }}
  const sample=(x,z)=>201+.12*x-.05*z
  function visible(offset){
    const m=panorama({w,relief:{height:sample,sample}},[offset,offset],1024)
    const visible=new Map()
    let distant=0
    for(let i=0;i<m.colour.length/4;i++){
      const kind=m.colour[4*i+3]
      if(kind<8||kind%4!==0)continue
      const x=m.position[3*i]+offset,z=m.position[3*i+2]+offset
      const limit=m.slope[4*i+3]*9,d=Math.hypot(x-222,z-222)
      assert.ok(x>=448&&z>=64)
      assert.ok(Math.abs(m.position[3*i+1]-sample(x,z))<.001)
      for(let j=1;j<4;j++)assert.equal(m.slope[4*(i+j)+3]*9,limit)
      if(d>limit)continue
      if(d>875)distant++
      visible.set(Math.round(x*4)+':'+Math.round(z*4),limit)
    }
    assert.ok(distant>10)
    return visible
  }
  assert.deepEqual(visible(0),visible(256))
})

