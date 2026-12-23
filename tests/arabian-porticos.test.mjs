import test from 'node:test'
import assert from 'node:assert/strict'
import {assertNearReplay} from './mesh-replay.mjs'
import {World} from '../Elsewhere/src/world.js'
import {courtyardGate} from '../src/arabian-houses.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,dot,dist,normal,sub} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

function gate(district,climate,flip,Mesh=Batch,fittedPortal=false){
  const mid=4.73,y=1851.352,u=[.8,.6],out=normal(u).map(x=>x*flip)
  const q=(x,z)=>add(add([0,0],u,x-mid),out,z)
  const tile={base:new Mesh(),near:new Mesh()},door={id:'1',u,out,y,fittedPortal}
  const a={ink:0x443732,trim:0xe3d6af,city:{humid:climate==='humid'},pattern:{entrance:2},
    medina:true,quarter:{region:'ar',district}}
  const finish={stone:0xedc499,glaze:0x20136d,wood:0x683011,earth:district==='courts',cold:climate==='cold'}
  const w={mid,q,u,y,door,home:true,top:y+6.44,dy:3.22,gap:1.765,dw:1.42,len:10.3,holes:[{x:mid,w:1.42,door:true}]}
  courtyardGate(tile,a,w,finish)
  return {tile,door,cover:tile.porchCovers?.get(door)}
}

test('a rejected garden or a fitted portal keeps the exact short head',()=>{
  for(const district of ['courts','coastal','villas','hillside'])for(const flip of [-1,1]){
    const {tile,cover}=gate(district,'dry',flip)
    const other=gate(district,'dry',flip,Batch,true)
    assert(!other.tile.porchCovers)
    assert(!cover.depth)
    cover.draw(tile,cover)
    assert.deepEqual(tile.base.bake(),other.tile.base.bake())
    assert.deepEqual(tile.near.bake(),other.tile.near.bake())
  }
})

test('the five porch roofs bear on both knees, outside the upper sash and number',()=>{
  const designs=[['courts','dry',T.fret],['coastal','hot',T.cloth],['courts','cold',T.seam],
    ['villas','dry',T.limewash],['villas','humid',T.seam]]
  for(const [district,climate,skin] of designs)for(const flip of [-1,1]){
    for(const [half,deep] of [[1.412,1.04],[1.822,1.422],[3.688,2.209]]){
      const {tile,door,cover}=gate(district,climate,flip)
      const layout=gate(district,climate,flip,BatchLayout)
      const counts=[tile.base.n,tile.near.n]
      for(const [t,g] of [[tile,cover],[layout.tile,layout.cover]]){
        assert(g.timber)
        g.depth=deep
        g.width=half*2
        g.draw(t,g)
      }
      const posts=new Set(),materials=new Set()
      for(const [slot,key] of ['base','near'].entries()){
        const mesh=tile[key],{data,indices}=mesh.bake()
        assert.equal(mesh.n,layout.tile[key].n)
        assert.equal(indices.length,layout.tile[key].indices.length)
        assert(data.every(Number.isFinite)&&indices.every(i=>i<mesh.n))
        for(let i=counts[slot]*STRIDE;i<data.length;i+=STRIDE){
          const p=[data[i],data[i+2]],x=dot(p,door.u),z=dot(p,door.out),h=data[i+1]-door.y
          const t=data[i+8]
          materials.add(t)
          assert(h>2.11&&h<2.76&&Math.abs(x)<half+.001&&z>-.002&&z<deep+.064)
          if(z<.33){
            assert(Math.abs(x)<.887&&h<2.627)
            if(Math.abs(x)<.32)assert(h>2.545)
          }
          if(Math.abs(z-deep+.174)<.001&&Math.abs(Math.abs(x)-half+.224)<.092&&h<2.43)
            posts.add(Math.sign(x))
          if(t===T.fret)assert(data[i+7]===0||data[i+7]===1)
          if(t===T.fret||t===T.screen&&h<2.56||t===T.plaster||t===T.ashlar)
            assert(z>deep-.174+.062&&z<deep,'front trim stays beyond both diagonal braces')
        }
      }
      assert.equal(posts.size,2)
      assert(materials.has(skin))
      assert.equal(materials.has(T.screen)&&materials.has(T.seam),climate==='cold')
    }
  }
})

test('a low winter eave shelters the same porch supports and traversable door',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.08})),space=new Space()
  const block=land.generate(188550,122371,0,'explore')
  const id='p0/452/293/b1r547hw~bababbab/lot4-2'
  const {p,u,out,y}=block.doors.find(d=>d.id===id)
  const q=(x,z)=>add(add(p,u,x),out,z)
  space.add(block)
  for(const s of [-1,1]){
    const post=q(s*1.291,1.417782835-.174)
    assert(block.solids.some(v=>v.garden&&v.r===.135&&dist(v.a,post)<.001))
    assert(space.solid(post,y,.17))
  }
  assert(space.solid(p,y,.27))
  let seams=0
  const {data}=block.base
  for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.seam){
    const delta=sub(add(block.origin,[data[i],data[i+2]]),p)
    if(Math.abs(dot(delta,u))<1.516&&dot(delta,out)>.54&&dot(delta,out)<1.419&&data[i+1]-y<3){
      assert(data[i+1]-y<2.76)
      seams++
    }
  }
  assert(seams>=4)
  space.open.add(id)
  const start=q(0,1.67),end=q(0,-.87)
  assert.equal(space.room(space.move(start,sub(end,start),y,.27),y)?.id,id)
  assertNearReplay(land,188550,122371,block.near)
})
