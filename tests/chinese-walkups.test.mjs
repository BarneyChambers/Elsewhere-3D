import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {point,polygon} from '../src/geo.js'
import {windowCode,windowStyles} from '../src/horizon-windows.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {gardenBays} from '../src/chinese-housing.js'
import {unitGallery,unitLanding} from '../src/chinese-walkups.js'

const q=(x,d=0)=>[x,d]
const a={quarter:{region:'zh',district:'workUnits',form:'walkup'},block:1473,
  c:0xceccbd,ink:0x464743,trim:0xf1e5cd,variant:1,seed:8521}
function wall(cols,fields={}){
  return {q,u:[1,0],index:0,len:cols*2.735,dy:3.1,levels:6,top:18.6,front:true,y:0,
    gap:2.15,cols,...fields}
}
test('paired washing galleries leave the entrance and service landings clear across odd and even fronts',()=>{
  for(let cols=5;cols<=14;cols++)for(let i=0;i<7;i++){
    const w=wall(cols),plan=gardenBays({...a,variant:i},w)
    const {start,end,l,r}=plan.unit.landing
    assert.equal(end-start,cols%2?1:2)
    assert.ok(Math.abs(r+l-w.len)<.0001)
    assert.equal(plan.stacks.length,cols<6?1:2)
    assert.equal(plan.stacks.filter(s=>s.enclosed).length,1)
    for(const {left,right} of plan.stacks){
      assert.ok(right<l||left>r)
      assert.ok(left>0&&right<w.len)
    }
  }
  for(const fields of [{gap:.54},{levels:2}])assert.equal(gardenBays(a,wall(8,fields)).unit,undefined)
  assert.equal(gardenBays({...a,quarter:{...a.quarter,form:'row'}},wall(8)).unit,undefined)
  assert.equal(gardenBays(a,wall(8,{store:true})).unit.landing,null)
  assert.equal(gardenBays(a,wall(8,{dock:true})).unit.landing,null)
})

test('transoms and pierced blocks fit between working sashes and inside a folded plan',()=>{
  for(const cols of [5,6,9,12])for(const store of [false,true]){
    const w=wall(cols,{gap:.86,store}),plan=gardenBays(a,w),first=store?2:1
    const fresh=Mesh=>({base:new Mesh([0,0]),near:new Mesh([0,0])})
    const tile=fresh(Batch),layout=fresh(BatchLayout)
    for(const parts of [tile,layout]){
      if(!store)unitLanding(parts,w,plan)
      for(const bay of plan.stacks)if(bay.enclosed)unitGallery(parts,w,plan,bay,first)
    }
    const skins=new Set()
    for(const layer of ['base','near']){
      const {data,indices}=tile[layer].bake()
      assert.equal(layout[layer].n*STRIDE,data.length)
      assert.equal(layout[layer].indices.length,indices.length)
      for(let i=0;i<indices.length;i+=3){
        const [p,q,r]=indices.slice(i,i+3).map(n=>n*STRIDE)
        const min=j=>Math.min(data[p+j],data[q+j],data[r+j])
        const max=j=>Math.max(data[p+j],data[q+j],data[r+j])
        skins.add(data[p+8])
        assert.ok(max(2)<w.gap)
        // The balcony slabs bear directly on the wall. Only these
        // horizontal faces may reach it from the front of the bay.
        if(min(2)<=.004){
          assert.equal(min(2),0)
          assert.equal(data[p+8],T.slab)
          assert.equal(min(1),max(1))
          assert.ok(Math.abs(max(2)-plan.depth)<.0001)
        }
        assert.ok(min(1)>w.dy*first-.119&&max(1)<w.top+.061)
        for(let j=first;j<w.levels;j++){
          const h=j*w.dy+.81
          if(min(1)>h+1.7||max(1)<h)continue
          for(let k=0;k<cols;k++){
            const x=k*plan.step
            assert.ok(min(0)>x+plan.step-.25||max(0)<x+.25,'projection crosses an opening')
          }
        }
      }
    }
    assert.ok(skins.has(T.frosted))
    assert.equal(skins.has(T.screen),!store)
  }
})

test('the same open, enclosed and landing windows survive a panorama shift above the shop line',()=>{
  const f=polygon('block',[[0,0],[22,0],[22,-11],[0,-11]],{building:'apartments'})
  const shop=point('block/business',[11,0],{shop:'shoes'})
  for(const store of [false,true])for(const z of [214,511,972]){
    const records=[],blocks=store?[f,shop]:[f]
    const w={...outsideWall(f,0,6,blocks),front:true,store},plan=gardenBays(a,w)
    districtOutline(f,a,0,18.6,6,[11,z],(x,h,d,c,m,code)=>records.push({depth:d+z,m,code})-1,[],blocks)
    const read=d=>records.filter(r=>r.m===6&&Math.abs(r.depth-d)<1e-6).map(r=>r.code)
    const cells=(l,r,kind,first)=>[l,r,r,l].map((col,j)=>windowCode(kind,a.seed,6,col,j<2?first:6))
    const expected=plan.stacks.flatMap(b=>cells(b.first,b.last,b.enclosed?windowStyles.loggia:windowStyles.balcony,store?2:1))
    assert.deepEqual(read(plan.depth),expected)
    assert.deepEqual(read(.283),store?[]:cells(3,5,windowStyles.compound,1))
  }
})
