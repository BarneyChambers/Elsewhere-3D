import test from 'node:test'
import assert from 'node:assert/strict'
import {panorama} from '../src/panorama.js'
import sharp from 'sharp'
import {readFile} from 'node:fs/promises'
import {crownSpan} from '../src/shaders.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {canopy,lineColour} from '../src/aerial.js'
import {centerBox,inShape} from '../src/geo.js'

test('the Yardang reference keeps the bright valley behind both right-hand ridges',async()=>{
  const bytes=await readFile(new URL('../assets/formations/yardang.webp',import.meta.url))
  const {data,info}=await sharp(bytes).greyscale().raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height],[872,523])
  // Compare each patch with the adjacent shaded slope in the same light.
  // The old wedges brightened 28% and 46% of the two samples.
  for(const [x,y,w,h] of [[686,310,26,18],[834,300,36,49]]){
    let bright=0
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
      const k=j*info.width+i
      if(data[k]>data[k-w]+35)bright++
    }
    assert.ok(bright<w*h*.10,'bright valley showing through at '+x+', '+y)
  }
})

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

test('a mapped conifer stand stays wooded at the Halcyon steppe boundary in both views',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const origin=[-5800064,-1180160],east=[origin[0]+128,origin[1]]
  assert.equal(w.terrainAt(...origin).biome,'steppe')
  assert.equal(w.terrainAt(...east).biome,'taiga')
  const fs=w.query(centerBox(origin,550),16)
  const forest=fs.filter(f=>f.tags.natural==='wood'&&f.tags.leaf_type==='needleleaved')
  const far=canopy(land,fs,origin,288)
  const pines=new Map(far.filter(t=>t[2]===2).map(([p,h])=>[p.join(),h]))
  for(const i of [-45313,-45312]){
    const d=land.generate(i,-9220,0,'explore')
    const trunks=d.solids.filter(s=>s.a===s.b&&s.h>3&&forest.some(f=>inShape(s.a,f)))
    assert.ok(trunks.length>70)
    for(const {a,h} of trunks)assert.ok(Math.abs(pines.get(a.join())*.62-h)<1e-6,'missing conifer at '+a)
  }
})

test('distant tree quads remove empty columns without clipping a crown at any elevation',async()=>{
  const bytes=await readFile(new URL('../assets/crowns.webp',import.meta.url))
  const {data,info}=await sharp(bytes).extractChannel('alpha').raw().toBuffer({resolveWithObject:true})
  const size=info.width/4
  assert.equal(info.height,info.width)
  assert.ok(crownSpan.fir<=.64&&crownSpan.broad<=.9)
  for(let id=0;id<4;id++){
    const span=id<2?crownSpan.broad:crownSpan.fir
    const border=(1-span)*size/2
    for(let angle=0;angle<4;angle++){
      let left=size,right=-1,n=0
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        if(!data[(angle*size+y)*info.width+id*size+x])continue
        left=Math.min(left,x)
        right=Math.max(right,x)
        n++
      }
      assert.ok(n>size*size*.05,'empty silhouette')
      assert.ok(Math.min(left,size-1-right)>border+size*.05,'allow a filtering margin at both edges')
    }
  }
})
