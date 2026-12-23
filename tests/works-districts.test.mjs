import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,basis,centerBox,centroid,inShape,tile} from '../src/geo.js'
import {architecture,massing} from '../src/regions.js'
import {districtPalette} from '../src/district-palette.js'
import {exterior} from '../src/neighbourhood-walls.js'
import {cityRoof} from '../src/city-roofs.js'
import {roofPlan} from '../src/roofline.js'
import {roofClear,roofHeight} from '../src/roof-height.js'
import {worksWall} from '../src/works-fronts.js'
import {plantRoom,plantSkyline} from '../src/works-roofs.js'

const districts={zh:'mill',ru:'foundry',ar:'depot'}
const styles=(region,seed=427)=>districtPalette({block:563,seed},
  {region,district:districts[region],form:'works'},region==='ru'?'brick':'metal')

function facade(len,mid,gap,levels){
  const cols=Math.max(1,Math.floor(len/4.5)),dx=len/cols
  const w={q:(x,d=0)=>[x,d],u:[1,0],flip:1,glazing:{},len,mid,dw:1.42,front:true,gap,
    top:100+(levels===2?6.6:3.42),y:100,cols,windows:[],roof:{},title:'Workshop',number:23}
  for(let k=0;k<cols;k++){
    const x=(k+.5)*dx,b=Math.min(2.3,dx-.5)
    if(Math.abs(x-mid)<b*.5+w.dw*.5+.24)continue
    w.windows.push({x,k,w:b,base:100.81,h:.94})
  }
  return w
}

test('factory entrances, high lights and shades respect each opening and the space above the lane',()=>{
  for(const region of Object.keys(districts))for(const gap of [.16,.292,.556,1.11,2.15]){
    for(const [len,mid] of [[5.21,1.65],[8.421,4.3],[16.8,9.3],[23.74,7.6],[55.2,45.6]])for(const levels of [1,2]){
      const a=styles(region),wall=facade(len,mid,gap,levels)
      assert.equal(exterior(a),worksWall)
      const draw=C=>{
        const m={base:new C(),near:new C(),label(){}}
        worksWall(m,{},a,wall)
        return m
      }
      const real=draw(Batch),layout=draw(BatchLayout)
      const holes=[...wall.windows,{x:mid,w:wall.dw,base:100,h:2.37}]
      for(const part of ['base','near']){
        assert.equal(real[part].n,layout[part].n)
        assert.equal(real[part].indices.length,layout[part].indices.length)
        const {data}=real[part].bake()
        if(gap<.29)assert.equal(data.length,0)
        for(let i=0;i<data.length;i+=STRIDE){
          const [x,h,z]=data.subarray(i,i+3)
          const why=()=>[region,len,mid,gap,x,h,z].join(' / ')
          if(!Number.isFinite(x+h+z)||x<-.05||x>len+.05||z>gap+.001)assert.fail(why())
          if(z>.295&&h<102.21)assert.fail('pavement '+why())
          for(const c of holes)if(Math.abs(c.x-x)<c.w*.5-.002&&h>c.base+.002&&h<c.base+c.h-.002)
            assert.fail('opening '+why())
        }
      }
    }
  }
})

test('painted metal, brick and rendered trade yards remain distinct when a company crosses a border',()=>{
  const frames=Object.keys(districts).map(r=>styles(r))
  assert.deepEqual(frames.map(a=>a.tex),[T.seam,T.brick,T.seam])
  for(const key of ['ink','roof','c'])assert.equal(new Set(frames.map(a=>a[key])).size,3)
  const f={id:'airport',p:[[0,0],[20,0],[20,20],[0,20]],tags:{building:'warehouse'}}
  assert.equal(architecture({},f),null)
  f.tags['elsewhere:district']='ar/depot/works'
  f.tags.aeroway='hangar'
  assert.equal(architecture({},f),null)
})

test('factory equipment stays on the sheet metal, clears the glass and agrees with the distant profile',()=>{
  const seen=new Set()
  for(const region of Object.keys(districts))for(const shape of ['skillion','monitor','barrel','pointed-barrel','sawtooth']){
    for(const [seed,reverse,span] of [[1234321,false,23],[2835711,true,14],[2131984,true,32],[1678438,false,48]]){
      const c=[-24385380.288,4594881.137],q=basis(c,[.8,.6])
      const p=[q(-28,-span/2),q(28,-span/2),q(28,span/2),q(-28,span/2)]
      if(reverse)p.reverse()
      const f={id:'site'+seed,p,box:centerBox(c,60),tags:{building:'industrial','roof:shape':shape,'roof:height':'3.37','roof:material':'metal'}}
      const a=styles(region,seed),plan=cityRoof(f,c,a,1),t=plan.extraction
      if(!t)continue
      seen.add(t.kind)
      const room={id:f.id,p,top:200,roof:{shape,height:'3.37',cover:'metal',building:'industrial'}}
      const pt=basis(t.p,t.u)
      for(const s of [-.5,0,.5])for(const d of [-.5,-.25,0,.25,.5]){
        const pos=pt(s*t.w,d*t.d),h=roofHeight(room,pos)-room.top
        assert.ok(h>=t.base-.001&&h<=t.deck+.001,shape)
        assert.equal(roofClear(room,pos,0),true,shape)
      }
      const mesh={base:new Batch(c),near:new Batch(c)}
      plantRoom(mesh,t,200,(p,u,w,d)=>room.roofObstacles=[[p,u,w*.5,d*.5]])
      assert.equal(roofClear(room,t.p),false)
      const key=(x,y,z)=>[x,y,z].map(n=>Math.fround(n)).join('/')
      const buffer=new Set(),indices=[]
      for(const part of [mesh.base,mesh.near]){
        const {data}=part.bake()
        for(let i=0;i<data.length;i+=STRIDE){
          const [x,h,z]=data.subarray(i,i+3)
          assert.ok(inShape(add(c,[x,z]),f))
          if(part===mesh.base)buffer.add(key(x,h,z))
        }
      }
      let count=0
      plantSkyline(t,200,c,(x,h,z)=>{
        assert.ok(buffer.has(key(x,h,z)))
        return count++
      },indices)
      assert.ok(indices.length&&indices.every(i=>i>=0&&i<count))
    }
  }
  assert.deepEqual([...seen].sort(),['duct','solar','stack','vent'])
})

test('real mills, foundries and depots keep their doors, delivery stock and roof supports on reload',()=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world)
  const lots=[
    ['zh',[-24385338,4595295],'duct','Motor spares','收货口'],
    ['ru',[-23094266,5437989],'stack','Motor spares','ПРИЁМКА'],
    ['ar',[15491171,24236270],'solar','Fruit delivery','استلام البضائع']
  ]
  for(const [lang,p,kind,crate,word] of lots){
    const f=world.query(centerBox(p,2),19).find(f=>f.kind==='area'&&f.tags.building&&inShape(p,f))
    assert.ok(f)
    const style=architecture(world,f)
    assert.equal(style.works,lang)
    assert.equal(style.quarter.district,districts[lang])
    const plan=cityRoof(f,centroid(f.p),style,massing(f).levels)
    assert.equal(plan.extraction.kind,kind)
    const surveyed=roofPlan(f)
    assert.deepEqual(plan.ps,surveyed.ps)
    assert.equal(plan.rise,surveyed.rise)
    assert.deepEqual(plan.shell,surveyed.shell)
    const key=p.map(tile),sec=land.generate(...key,0)
    const room=sec.rooms.find(r=>r.id===f.id)
    assert.ok(room)
    assert.equal(roofClear(room,plan.extraction.p),false)
    assert.deepEqual(room.district,style.quarter)
    assert.ok(sec.doors.some(d=>d.name===room.name))
    assert.ok(sec.containers.some(c=>c.id.startsWith(f.id+'/')&&c.name===crate))
    assert.ok(sec.labels.some(l=>l.text.startsWith(word)))
    assert.ok(!sec.labels.some(l=>l.text.startsWith('GOODS IN')))
    const late=land.generate(...key,0,'near')
    assert.deepEqual(late.data,sec.near.data)
    assert.deepEqual(late.indices,sec.near.indices)
  }
})
