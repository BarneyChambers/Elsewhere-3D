import test from 'node:test'
import assert from 'node:assert/strict'
import {roofForms} from '../Elsewhere/src/fabric.js'
import {roofDetails,roofDetailCatalog as ids} from '../Elsewhere/src/roof-details.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {aatRoofKind,aatRoofSkin,drawAatRoof} from '../src/aat-roofs.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {atticPlan} from '../src/attics.js'
import {area,basis,dir,roll} from '../src/geo.js'

const origin=[456736.87,2937381.21]
const style={tex:T.plaster,c:0xc1aa85}
const legacy=['flat','gabled','hipped','half-hipped','pyramidal']
const forms=roofForms.filter(shape=>!legacy.includes(shape))
const covers=['thatch','grass','earth','wood','fabric','metal','roof_tiles','slate','copper']

function lot(shape,seed,cover){
  const project=basis(origin,dir(roll(seed,2)*6.28))
  const w=6+roll(seed,3)*10,d=5+roll(seed,4)*8
  let ring=[[0,0],[w,0],[w,d],[0,d]]
  if(aatRoofKind(shape)==='radial'){
    const n=seed%2?16:12
    ring=Array.from({length:n},(_,i)=>[Math.cos(i*2*Math.PI/n)*w/2,Math.sin(i*2*Math.PI/n)*d/2])
  }else if(seed%3===1){
    ring=[[0,0],[w,0],[w,d],[w*.72,d],[w*.72,d*.6],[w*.28,d*.6],[w*.28,d],[0,d]]
  }
  if(seed%2===0)ring.reverse()
  const p=ring.map(([x,z])=>project(x,z))
  return {id:'roof/'+seed,p,tags:{building:'house','roof:shape':shape,'roof:material':cover,
    'roof:height':String(1.41+roll(seed,5)*3)}}
}

test('all shared roof forms have a renderer and distinct silhouettes',()=>{
  const shapes=new Set()
  assert.deepEqual(roofForms.filter(shape=>legacy.includes(shape)).sort(),[...legacy].sort())
  for(const shape of forms){
    assert(aatRoofKind(shape),shape)
    const plan=roofPlan(lot(shape,3,'metal'))
    const points=[]
    skyline(plan,0,origin,(x,y,z)=>points.push([x,y,z])-1,[])
    shapes.add(JSON.stringify(points))
  }
  assert.equal(shapes.size,forms.length)
})

test('2,048 rotated roofs cover each wing and share every triangle with the skyline',()=>{
  for(let seed=0;seed<2048;seed++){
    const shape=forms[seed%forms.length],f=lot(shape,seed,covers[seed%covers.length])
    const plan=roofPlan(f),label=shape+' '+seed
    assert.equal(plan.shell?.shape,shape,label)
    assert.equal(plan.rise,+f.tags['roof:height'])
    assert.deepEqual(atticPlan(plan,[1,0]),[])
    const tile={base:new Batch(origin),near:new Batch(origin)}
    drawAatRoof(tile,plan,8,style)
    const {data,indices}=tile.base.bake()
    assert(data.every(Number.isFinite)&&tile.near.bake().data.every(Number.isFinite),label)
    const points=[],far=[]
    skyline(plan,8,origin,(x,y,z)=>points.push([x,y,z])-1,far)
    assert.equal(far.length,indices.length,label)
    assert.equal(points.length*STRIDE,data.length,label)
    let areaXZ=0
    for(let i=0;i<far.length;i+=3){
      const a=points[far[i]],b=points[far[i+1]],c=points[far[i+2]]
      areaXZ+=((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]))*.5
      for(let k=i;k<i+3;k++){
        const j=indices[k]*STRIDE
        assert.equal(indices[k],far[k],label)
        assert(Math.hypot(data[j+3],data[j+4],data[j+5])>.999,label)
        for(let t=0;t<3;t++)assert.equal(data[j+t],Math.fround(points[far[k]][t]),label)
      }
    }
    // Signed area subtracts the underside of the projecting upper eaves.
    assert(Math.abs(areaXZ-Math.abs(area(f.p)))<.00001,label)
    if(seed<forms.length){
      const layout={base:new BatchLayout(origin),near:new BatchLayout(origin)}
      drawAatRoof(layout,plan,8,style)
      for(const key of ['base','near']){
        assert.equal(layout[key].n,tile[key].n)
        assert.equal(layout[key].indices.length,tile[key].indices.length)
      }
    }
  }
})

test('earth spans repeat, clerestories glaze, incompatible roof sites stay clear',()=>{
  const render=(shape,cover)=>{
    const tile={base:new Batch(origin),near:new Batch(origin)}
    drawAatRoof(tile,roofPlan(lot(shape,3,cover)),0,style)
    return tile.base.bake().data.filter((x,i)=>i%STRIDE===8)
  }
  assert(render('barrel','earth').length>render('barrel','metal').length)
  for(const shape of ['monitor','sawtooth'])assert(render(shape,'metal').includes(T.curtain))
  for(const cover of covers.slice(0,5))assert(render('gambrel',cover).includes(aatRoofSkin(cover)))
  const court=lot('gambrel',1,'wood')
  court.tags['roof:shape']='cone'
  assert.equal(roofPlan(court).shell,undefined)
  const split=lot('skillion',3,'metal')
  split.tags['building:split_level']='yes'
  assert.equal(roofPlan(split).shell,undefined)
  const hole=lot('tiered',3,'metal')
  hole.holes=[lot('dome',3,'metal').p]
  assert.equal(roofPlan(hole).shell,undefined)
})

test('ridge, verge, drain and snow trim follow the selected profile and covering',()=>{
  const seen=new Set()
  function detail(shape,cover){
    const plan=roofPlan(lot(shape,3,cover)),tile={base:new Batch(origin),near:new Batch(origin)}
    drawAatRoof(tile,plan,0,style)
    const {data,indices}=tile.near.bake()
    assert(indices.every(i=>i<tile.near.n))
    const choices=roofDetails(shape,cover)
    for(const id of choices)seen.add(id)
    const materials=t=>data.filter((x,i)=>i%STRIDE===8&&x===t).length
    const heights=data.filter((x,i)=>i%STRIDE===1)
    return {materials,has:id=>choices.includes(String(id)),above:Math.max(...heights)-plan.rise}
  }
  const clay=detail('gambrel','roof_tiles'),slate=detail('gambrel','slate')
  for(const id of [ids.ridge,ids.ridgeTile,ids.eavesTile,ids.eavesBoard,ids.gableEnd,ids.bargeboard])assert(clay.has(id))
  assert(clay.materials(T.clay)>90&&clay.above>.096)
  assert(slate.materials(T.roof)>16&&slate.materials(T.clay)===0)
  assert(slate.has(ids.snowGuard)&&slate.materials(T.metal)>36&&!clay.has(ids.snowGuard))
  assert(!detail('curved','thatch').has(ids.bargeboard))
  const copper=detail('mansard','copper')
  assert(copper.has(ids.cresting)&&copper.has(ids.finial)&&copper.above>.58&&copper.materials(T.brass)>0)
  for(const shape of ['butterfly','sawtooth','monitor']){
    const trim=detail(shape,'metal')
    assert(trim.has(ids.flashing)&&trim.materials(T.metal)>0)
    assert.equal(trim.has(ids.valleyGutter),shape!=='monitor')
  }
  assert.deepEqual(seen,new Set(Object.values(ids).map(String)))
})
