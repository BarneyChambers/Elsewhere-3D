import assert from 'node:assert/strict'
import test from 'node:test'
import {basis,dir,dot,normal,point,polygon,sub} from '../src/geo.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {gardenBays} from '../src/chinese-housing.js'
import {applyWindows,windowStyles} from '../src/horizon-windows.js'
import {laneCanopy,quayCanopy} from '../src/chinese-eaves.js'

const p=[10725291.15,-2338416.57],u=dir(.533),v=normal(u),q=basis(p,u)
const box=(id,x,z,w,d,t)=>polygon(id,[q(x,z),q(x+w,z),q(x+w,z+d),q(x,z+d)],t)
const f=box('lot',0,0,18,12,{building:'apartments'})
const water=box('canal',-3,-27,29,12,{water:'river',natural:'water'})
const neighbour=box('other',.27,-8.11,17.25,3.1,{building:'house'})
const district=(district,details={})=>({
  quarter:{region:'zh',district},c:0xe4dcce,ink:0x36251f,trim:0x734436,roof:0x3d4146,
  block:3254,seed:544,variant:1,pattern:{crown:3,balcony:2,columns:1},...details
})
function outline(a,blocks,levels=4,origin=q(9,-271)){
  const vertices=[],indices=[]
  districtOutline(f,a,0,levels*3.2,levels,origin,(x,h,z,c,m,code=0)=>{
    const rel=sub([origin[0]+x,origin[1]+z],p)
    return vertices.push([dot(rel,u),h,dot(rel,v),c,m,code])-1
  },indices,blocks,{rise:2.16})
  assert.ok(indices.every(i=>i>=0&&i<vertices.length))
  assert.ok(vertices.every(row=>row.every(Number.isFinite)))
  return vertices
}
const depth=points=>Math.max(0,...points.map(row=>-row[2]))

test('distant quay overhangs use the street bank survey, even with the panorama building index',()=>{
  const quay=district('quay',{quay:'lime'}),w=outsideWall(f,0,4,[f])
  const extra=Array.from({length:141},(_,i)=>box('distant/'+i,115+i*9,0,6,8,{building:'house'}))
  for(const [bank,blocks] of [[false,[f]],[true,[f,water]],[false,[f,neighbour,water]]]){
    const expected=quayCanopy(quay,{...w,front:true,open:true,river:bank})
    for(const list of [blocks,blocks.concat(extra)]){
      const vertices=outline(quay,list)
      assert.ok(Math.abs(depth(vertices)-expected.depth)<1e-6)
      const lower=vertices.filter(([,h,z])=>h>2.5&&h<3.38&&z< -1.33)
      assert.equal(lower.length>0,bank)
    }
  }
})

test('work units and garden balconies keep their actual bay widths through an origin shift',()=>{
  for(const [name,levels] of [['workUnits',6],['gardens',14]]){
    const a=district(name),wall=outsideWall(f,0,levels,[f])
    const {stacks,depth:d}=gardenBays(a,{...wall,front:true})
    const origin=q(9,-271)
    const v1=outline(a,[f],levels,origin),v2=outline(a,[f],levels,[origin[0]-256,origin[1]])
    assert.ok(stacks.length)
    assert.equal(v1.length,v2.length)
    for(const [i,row] of v1.entries())assert.ok(row.every((n,k)=>Math.abs(n-v2[i][k])<1e-6))
    // Farther behind the rear wall the packed panorama drops that face.
    // Keep every visible bay at exactly the same coordinates.
    const obscured=outline(a,[f],levels,q(-117,-316)),visible=v1.filter(row=>row[2]<12.001)
    assert.ok(visible.length<v1.length)
    assert.equal(obscured.length,visible.length)
    for(const [i,row] of visible.entries())assert.ok(row.every((n,k)=>Math.abs(n-obscured[i][k])<1e-6))
    for(const {left,right} of stacks)for(const x of [left,right]){
      assert.ok(v1.some(([s,h,z,,skin])=>Math.abs(s-x)<1e-6&&Math.abs(z+d)<1e-6&&skin===6&&h>3))
    }
  }
})

test('lane eaves use the local profile and stop at an attached neighbour',()=>{
  const a=district('lilong',{lane:'village'}),w=outsideWall(f,0,4,[f])
  const cover=laneCanopy(a,{...w,facing:1,open:true})
  assert.ok(Math.abs(depth(outline(a,[f]))-cover.depth)<1e-6)
  const attached=box('attached',0,-5,18,5,{building:'house'})
  assert.ok(depth(outline(a,[f,attached]))<1e-6)
  assert.ok(depth(outline(a,[f],4,q(45,-1021)))>.75)
})

test('projected windows follow the occupied bays over the entry and skip a shop mezzanine',()=>{
  const shop=point('lot/business',q(5,0),{shop:'books'})
  for(const [name,levels,variant] of [['workUnits',6,1],['gardens',14,0],['gardens',23,3]]){
    const a=district(name,{variant}),wall=outsideWall(f,0,levels,[f])
    const {stacks,depth:d,phase,older}=gardenBays(a,{...wall,front:true})
    const style=older||phase%3===0?windowStyles.balcony:windowStyles.loggia
    const step=levels<16?8:4
    for(const first of [1,2])for(const origin of [q(9,-271),q(9,-956)]){
      const vertices=outline(a,first===2?[f,shop]:[f],levels,origin)
      for(const [,,,,m,code] of vertices)assert.equal(!!code,m===6)
      const front=vertices.filter(([,,z,,m])=>m===6&&Math.abs(z+d)<1e-6)
      assert.equal(front.length,stacks.length*4)
      const codes=new Int8Array(front.length*4)
      applyWindows(codes,front.flatMap((v,i)=>[i,v[5]]))
      for(const [i,bay] of stacks.entries()){
        const cols=[bay.first,bay.last,bay.last,bay.first]
        for(let k=0;k<4;k++){
          const off=16*i+4*k
          assert.deepEqual([...codes.slice(off,off+4)],[cols[k],(k<2?first:levels)*step,levels,-(style*8+(a.seed&7))])
        }
      }
    }
  }
})
