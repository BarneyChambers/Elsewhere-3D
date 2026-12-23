import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,centerBox,centroid,dir,dot,normal,polygon,sub} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {cityRoof} from '../src/city-roofs.js'
import {hallHead,hallWall} from '../src/arabian-headwalls.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[-4773021.92,16394838.257],top=225.592
const villa={quarter:{region:'ar',district:'villas',form:'villa'},city:{lang:'ar',hot:true},
  seed:8789,block:4758,ink:0x773349,trim:0xe6cdbe,c:0xe6dcda}
function house(hand,shape,points=[[0,0],[17,0],[17,11],[0,11]]){
  const x=dir(1.37),z=normal(x)
  return polygon('home',points.map(([u,v])=>add(add(origin,x,u),z,v*hand)),
    {building:'house','roof:shape':shape,'roof:height':'4.21'})
}

test('hall ends have a bearing below the eave, a clear rafter and an outward fall above the vents',()=>{
  for(const shape of ['gabled','half-hipped','hipped','skillion','saltbox','gambrel','bonnet']){
    for(const hand of [-1,1]){
      const f=house(hand,shape),roof=roofPlan(f)
      for(const index of [1,3]){
        const w={...outsideWall(f,index,2),roof,top,gap:index===1?.792:2.15}
        const s=hallHead(f,villa,w)
        assert(s.arch&&s.h>s.lo&&s.h>s.hi&&s.h<roof.rise)
        if(shape==='skillion'||shape==='saltbox'){
          const shift=(s.left+s.right)/2-w.len/2
          assert(Math.abs(shift)>1)
          assert.equal(shift>0,(shape==='skillion')===(index===1))
        }
        const draw=M=>{
          const tile={base:new M(origin),near:new M(origin)}
          hallWall(f,villa,w,tile)
          return tile
        }
        const batch=draw(Batch),layout=draw(BatchLayout),start=sub(w.q(0),origin)
        let bearing=0,arches=0,fall=0
        for(const layer of ['base','near']){
          const {data,indices}=batch[layer].bake()
          assert.equal(batch[layer].n,layout[layer].n)
          assert.equal(indices.length,layout[layer].indices.length)
          assert(data.every(Number.isFinite)&&indices.every(i=>i>=0&&i<batch[layer].n))
          for(let k=0;k<data.length;k+=STRIDE){
            const delta=sub([data[k],data[k+2]],start),height=data[k+1]-top
            const x=dot(delta,w.u),depth=dot(delta,w.out)
            assert(height>-.03&&height<roof.rise)
            assert(x>.105&&x<w.len-.105&&depth>-.0001&&depth<w.gap*.5)
            if(height>0)assert(depth>.146)
            if(depth<.001&&height<0)bearing++
            if(data[k+8]===T.arch){
              assert(data[k+6]>=0&&data[k+6]<=1&&data[k+7]>=0&&data[k+7]<=1)
              arches++
            }
            if(depth>.38&&data[k+4]>.9){
              assert(dot([data[k+3],data[k+5]],w.out)>0&&height<s.h)
              fall++
            }
          }
        }
        assert.equal(bearing,2)
        assert.equal(arches,12)
        assert.equal(fall,2)
        assert(batch.base.n<=148&&batch.near.n<=60)
      }
    }
  }
})

test('a kitchen gets a lower shoulder and a T-shaped plan puts the arches on the two true ends',()=>{
  for(const hand of [-1,1]){
    const ell=house(hand,'half-hipped',[[0,0],[18,0],[18,12],[6,12],[6,9],[0,9]])
    const roof=roofPlan(ell),w={...outsideWall(ell,1,1),roof,top}
    const side=hallHead(ell,villa,w)
    assert(side.r>w.len-.11&&side.hi<roof.parts[1].rise&&side.lo>roof.parts[1].rise)
    assert(side.right<roof.parts[0].depth)
    const tee=house(hand,'gabled',[[0,0],[11,0],[11,2.5],[17,2.5],[17,14],[-6,14],[-6,2.5],[0,2.5]])
    const pitch=roofPlan(tee)
    const ends=tee.p.flatMap((_,i)=>{
      const wall=outsideWall(tee,i,2)
      return wall&&hallHead(tee,villa,{...wall,roof:pitch,top})?[i]:[]
    })
    assert.deepEqual(ends,[3,5])
  }
})

test('party walls, dormer gutters, reserved roofs and other house types remain clear',()=>{
  const f=house(1,'gabled'),roof=roofPlan(f)
  const w={...outsideWall(f,1,2),roof,top}
  assert(hallHead(f,villa,w))
  assert(!hallHead(f,villa,{...w,gap:.791}))
  const hip=house(1,'hipped',[[0,0],[7,0],[7,13],[0,13]])
  assert(!hallHead(hip,villa,{...outsideWall(hip,1,2),roof:roofPlan(hip),top}))
  for(const pitch of [{rise:0},{main:{}},{reservation:{}}])assert(!hallHead(f,villa,{...w,roof:{...roof,...pitch}}))
  for(const tags of [{building:'shed'},{shop:'deli'},{amenity:'school'}])
    assert(!hallHead({...f,tags:{...f.tags,...tags}},villa,w))
  for(const key of ['split','wing','holes'])assert(!hallHead({...f,[key]:[{}]},villa,w))
  for(const city of [{lang:'zh'},{lang:'ru'},undefined])assert(!hallHead(f,{...villa,city},w))
  const street={...outsideWall(f,0,2),roof,top}
  assert(hallHead(f,villa,street))
  assert(!hallHead({...f,tags:{...f.tags,'elsewhere:fabric':'survey'}},villa,street))
})

const streets=[
  ['Elsewhere',202106,71109,'p1/1648/580/bob1o1x~bbaaaaa/',['lot5-1','lot5-2','lot5-3']],
  ['Halcyon',143436,125977,'p0/344/302/b12hntfr~aba/',['lot2-1','lot2-5','lot0-0']],
  ['Halcyon',-38174,196014,'p1/-311/1598/b1ppx4rh~abbbaa/',['lot4-12','lot4-18','lot0-1']]
]
for(const [seed,i,j,street,lots] of streets)test('street and skyline share the new hall silhouettes in '+street,()=>{
  const world=new World(seed,{cacheScale:.064}),land=new Land(world),block=land.generate(i,j,0,'explore')
  const box=centerBox(add(block.origin,[64,64]),168),seen=new Map(),{data}=block.base
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom)
    for(const lot of lots){
      const id=street+lot,f=fs.find(f=>f.id===id),room=block.rooms.find(r=>r.id===id)
      const {height,levels}=massing(f),p=centroid(f.p),a=architecture(world,f,p)
      const roof=cityRoof(f,p,a,levels),points=[],indices=[]
      districtOutline(f,a,room.y,height,levels,block.origin,(...v)=>points.push(v)-1,indices,fs,roof)
      assert(indices.every(k=>k>=0&&k<points.length))
      const rise=points.filter(v=>v[1]>room.top)
      assert(rise.length>0&&rise.length<=54&&rise.every(v=>v[1]<room.top+roof.rise&&v[4]===78),id)
      if(seen.has(id))assert.deepEqual(points,seen.get(id))
      else for(const [x,y,z] of points){
        let found=false
        for(let k=0;k<data.length;k+=STRIDE){
          if(Math.abs(x-data[k])+Math.abs(y-data[k+1])+Math.abs(z-data[k+2])<.001){found=true;break}
        }
        assert(found,id+' missing a corner at '+[x,y,z])
      }
      seen.set(id,points)
    }
  }
  assertNearReplay(land,i,j,block.near)
})
