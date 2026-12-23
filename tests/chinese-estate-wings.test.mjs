import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {gardenBays,housingWall} from '../src/chinese-housing.js'
import {balconyBase,beamDrop,transfer} from '../src/chinese-estate-wings.js'
import {lowerGallery} from '../src/chinese-estate-street.js'

const q=(x,d=0)=>[x,d]
const u=[1,0],y=0
function facade(block,step=2.72,dy=3.193,wide=false){
  const a={quarter:{region:'zh',district:'gardens',form:'point'},block,variant:2,
    seed:10472+block,city:{hot:!!(block%2)},ink:0x443737,trim:0xdfd8bf,c:0xc7bda8}
  const cols=6,levels=15,windows=[]
  for(let k=0;k<cols;k++)for(let level=1;level<levels;level++){
    const w=wide&&level===6&&k===3?step-.5:1.68
    windows.push({k,level,x:(k+.5)*step,w,h:1.7,base:level*dy+.81})
  }
  const w={q,u,y,index:0,len:cols*step,cols,levels,dy,top:levels*dy,windows,gap:2.15}
  return {w,a,plan:gardenBays(a,w)}
}

test('facing tile and stone stay together around the compound while other blocks have different orders',()=>{
  const stock=new Set(),rhythms=new Set()
  for(let i=0;i<6;i++){
    const {a,w,plan}=facade(793+(i<<16)+((i%2)<<13))
    const other=gardenBays({...a,seed:47,variant:5},{...w,index:3})
    assert.equal(other.masonry,plan.masonry)
    assert.equal(other.band,plan.band)
    assert.notEqual(other.band,plan.masonry)
    assert.equal(other.wings.rhythm,plan.wings.rhythm)
    stock.add(plan.masonry)
    const floors=[]
    for(let j=1;j<=w.levels-plan.upper;j++)if(transfer(plan,j,w.levels))floors.push(j)
    assert.equal(floors.at(-1),w.levels-plan.upper)
    assert.equal(floors[1]-floors[0],plan.wings.rhythm)
    rhythms.add(plan.wings.rhythm)
  }
  assert.equal(stock.size,6)
  assert.deepEqual([...rhythms].sort(),[2,3])
  const {a,w}=facade(27)
  assert.equal(gardenBays({...a,quarter:{district:'workUnits'}},w).wings,undefined)
  assert.equal(gardenBays(a,{...w,levels:6}).wings,undefined)
})

test('balcony returns and service spandrels fit between all working sashes, even one wider replacement',()=>{
  for(const width of [2.701,3.163])for(const wide of [false,true]){
    const {w,a,plan}=facade(68,width,3.079,wide)
    assert.equal(plan.wings.pier>.36,!wide)
    const tile=m=>({base:new m([0,0]),near:new m([0,0])})
    const mesh=tile(Batch),layout=tile(BatchLayout)
    housingWall(mesh,{},a,w)
    housingWall(layout,{},a,w)
    const {data,indices}=mesh.base.bake()
    assert.equal(data.length,layout.base.n*STRIDE)
    assert.equal(indices.length,layout.base.indices.length)
    for(let i=0;i<indices.length;i+=3){
      const [a,b,c]=indices.slice(i,i+3).map(j=>j*STRIDE)
      const min=k=>Math.min(data[a+k],data[b+k],data[c+k])
      const max=k=>Math.max(data[a+k],data[b+k],data[c+k])
      assert.ok(min(2)>=-.001&&max(2)<w.gap)
      const x0=min(0),x1=max(0),y0=min(1),y1=max(1)
      const hit=w.windows.find(o=>o.base<y1&&o.base+o.h>y0&&o.x-o.w*.5<x1&&o.x+o.w*.5>x0)
      assert.equal(hit,undefined,'a facing crosses an opening at '+[x0,x1,y0,y1])
    }
  }
})

test('deep balcony edges meet the soffit and leave full depth above every fitted sunshade',()=>{
  for(let i=0;i<12;i++){
    const {a,w,plan}=facade((i<<10)+i,2.773,3.069)
    w.front=true
    for(const bay of plan.stacks){
      const tile={base:new Batch([0,0]),near:new Batch([0,0])}
      lowerGallery(tile,a,w,plan,bay,1)
      const {data}=tile.base.bake()
      assert.equal(data[8],T.seam)
      for(let j=0;j<4*STRIDE;j+=STRIDE){
        assert.ok(data[j]>bay.left+plan.wings.pier&&data[j]<bay.right-plan.wings.pier)
        const level=Math.ceil(data[j+1]/w.dy)
        assert.ok(!transfer(plan,level,w.levels))
        assert.ok(data[j+1]<w.dy*level-.113)
      }
      const course=w.levels-plan.upper,base=w.dy*course
      const beam=new Batch([0,0])
      balconyBase(beam,w,plan,bay,course,base)
      const mesh=beam.bake().data,low=base-beamDrop(plan,course,w)
      assert.ok(low>base-w.dy+2.51)
      for(let j=0;j<4*STRIDE;j+=STRIDE)assert.ok(Math.abs(mesh[j+1]-low)<.0001)
      assert.ok(Math.abs(mesh[4*STRIDE+1]-low)<.0001)
      // Each course runs from bottom left to top left via the right
      // edge. Both corners have to meet their neighbours in 3D.
      for(const [a,b] of [[7,8],[6,9],[11,12],[10,13]])for(let j=0;j<3;j++){
        assert.ok(Math.abs(mesh[a*STRIDE+j]-mesh[b*STRIDE+j])<.0001)
      }
    }
  }
})
