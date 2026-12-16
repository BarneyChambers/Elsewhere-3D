import test from 'node:test'
import assert from 'node:assert/strict'
import {entranceCatalog,entrancePlan,entranceConcepts} from '../Elsewhere/src/entrance.js'
import {entranceDetail,entranceLeaf} from '../src/aat-entrance.js'
import {Batch,BatchLayout,STRIDE} from '../src/mesh.js'
import {doorHeight,doorHandle} from '../src/interaction.js'

const house={type:'house',portal:'lintel',window:'sash',year:1918}
const designs=[house,{...house,portal:'segmental',year:1987},
  {...house,portal:'canopy',window:'louver'}, {...house,portal:'fanlight',window:'lattice'},
  ...[1902,1903,1904].map(year=>({...house,portal:'pointed',tradition:'southAsian',window:'jali',year}))]

function draw(d,options={},Mesh=Batch,seed=9){
  const tile={seed,near:new Mesh()}
  const q=(x,z=0)=>[x,z],f={id:'home',p:[q(0),q(9),q(9,-10),q(0,-10)]}
  const w={q,index:0,y:0,dy:3.15,len:9,u:q(1),mid:4.5,dw:1.42,front:true,top:6.3,
    windows:[{x:1.5,w:1.41,h:1.7,base:.81,level:0}],...options}
  entranceDetail(tile,f,d,{trim:0x868377},w,[{door:true,x:4.5,w:1.42},{x:1.5,w:1.41}])
  return tile.near
}

test('all mapped entrance concepts occur on supported residential openings',()=>{
  const ids=designs.flatMap(entranceConcepts)
  assert.deepEqual(new Set(ids),new Set(Object.values(entranceCatalog).map(String)))
  for(const d of [{...house,type:'warehouse'},{...house,plan:'radial'},{...house,portal:'plain'},null]){
    assert.equal(entrancePlan(d),null)
    assert.deepEqual(entranceConcepts(d),[])
  }
  assert.deepEqual(designs.slice(-3).map(d=>entrancePlan(d).bands),[1,2,3])
  assert.equal(entrancePlan({...house,renovated:true}).leaf,'modern')
})

test('moving leaves retain their hinge envelope and hand target on both sides',()=>{
  const kinds=new Set(designs.map(d=>entrancePlan(d).leaf))
  assert.equal(kinds.size,5)
  for(const kind of kinds){
    const {data,indices}=entranceLeaf(kind)
    assert.ok(indices.length/3<1400)
    assert.ok(data.every(Number.isFinite))
    const pts=[]
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,y,z]=data.subarray(i,i+3)
      assert.ok(x>=-.002&&x<=1.421&&y>=0&&y<doorHeight+.001&&Math.abs(z)<.14,kind)
      pts.push([x,y,z])
    }
    for(const side of [-1,1]){
      const {p:[x,z],y}=doorHandle({a:[0,0],u:[1,0],out:[0,1],y:0,w:1.42},0,side)
      assert.ok(pts.some(([u,h,v])=>Math.abs(x-u)<.083&&Math.hypot(h-y,v-z)<.028))
    }
    // No broad panel sealing the ventilation field.
    if(kind==='louver'||kind==='grille')for(let i=0;i<indices.length;i+=3){
      const p=Array.from(indices.subarray(i,i+3),j=>pts[j])
      const span=k=>Math.max(...p.map(r=>r[k]))-Math.min(...p.map(r=>r[k]))
      if(p.every(r=>r[1]>=1.243))assert.ok(span(0)<.19||span(1)<.17)
    }
  }
})

test('near surrounds retain clear passage, house numbers and window lights across seeds',()=>{
  for(const d of designs)for(let seed=0;seed<48;seed++){
    const n=draw(d,{},Batch,seed),layout=draw(d,{},BatchLayout,seed)
    assert.equal(layout.n,n.n)
    assert.equal(layout.indices.length,n.indices.length)
    assert.ok(n.n>0&&n.indices.length/3<175)
    const {data}=n.bake()
    assert.ok(data.every(Number.isFinite))
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,y,z]=data.subarray(i,i+3)
      if(Math.abs(x-4.5)<.71)assert.ok(y>=2.36)
      if(Math.abs(x-4.5)<.3)assert.ok(y>2.536||z>.5)
      if(Math.abs(x-1.5)<.706)assert.ok(y>2.51)
      assert.ok(y<3.15&&z<1.1)
    }
  }
  for(const conditions of [{store:true},{dock:true},{bay:{}},{front:false},{dy:2.71}])
    assert.equal(draw(house,conditions).n,0)
  assert.deepEqual(draw(house).bake(),draw(house).bake())
  assert.ok(draw(house,{windows:[]}).n<draw(house).n)
})
