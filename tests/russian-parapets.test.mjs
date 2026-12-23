import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {cityRoof} from '../src/city-roofs.js'
import {centerBox,centroid} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {architecture,massing} from '../src/regions.js'
import {atticPlan,atticOutline,streetOrder,streetAttic} from '../src/russian-attics.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {tenantIndex} from '../src/venues/sites.js'

const quarter={region:'ru',district:'perimeter',form:'merchant'}
const house={quarter,seed:843134774,block:1082710214,c:0xb58567,tex:T.brick,trim:0xd4ccb9,roof:0x366951}
const wall={q:(x,z=0)=>[x,z],u:[1,0],flip:1,index:0,len:18.58,cols:6,levels:3,top:13.21,gap:1.168}

function anchored(data,points){
  for(const [x,y,z] of points){
    let seen=false
    for(let j=0;j<data.length;j+=STRIDE)
      if(Math.abs(data[j]-x)<.001&&Math.abs(data[j+1]-y)<.001&&Math.abs(data[j+2]-z)<.001){seen=true;break}
    assert(seen,'missing skyline corner at '+[x,y,z].join())
  }
}

test('trading square profiles follow their surveyed period and leave the flat terrace outlet clear',()=>{
  const t=streetOrder(house,{year:1786})
  const plan=atticPlan(house,wall,t)
  assert.equal(plan.merchant.style,'classical')
  assert(plan.rise>2.5&&plan.span<wall.len-.4)
  for(const other of [{year:1931},{year:1961},{year:1786,roof:'flat'},{}])
    assert(!atticPlan(house,wall,streetOrder(house,other))?.merchant)
  for(const change of [{levels:1},{len:11.9},{index:1},{gap:.83},{cols:3}])
    assert(!atticPlan(house,{...wall,...change},t)?.merchant)
  for(const form of ['mansion','market','court']){
    const a={...house,quarter:{...quarter,form}}
    assert(!atticPlan(a,wall,streetOrder(a,{year:1872}))?.merchant)
  }
})

test('corner piers and recessed lintels fit above the cornice and resolve to at most 34 points',()=>{
  const seen=new Set()
  for(const [seed,year] of [[843134774,1786],[437604448,1899],[704147131,1907],[1822841773,1893],[972185675,1900]]){
    const a={...house,seed},t=streetOrder(a,{year})
    const profile=atticPlan(a,wall,t)
    seen.add(profile.merchant.style)
    const draw=C=>{
      const labels=[]
      const tile={base:new C(),near:new C(),label:(...args)=>labels.push(args)}
      streetAttic(tile,a,wall,t)
      assert.deepEqual(labels.map(l=>l[5]),seed%5?[String(year)]:[])
      return tile
    }
    const live=draw(Batch),layout=draw(BatchLayout)
    for(const key of ['base','near']){
      const {data,indices}=live[key].bake()
      assert.equal(indices.length,layout[key].indices.length)
      assert.equal(data.length,layout[key].n*STRIDE)
      for(let i=0;i<data.length;i+=STRIDE){
        assert(data[i]>.13&&data[i]<wall.len-.13)
        assert(data[i+1]>wall.top-.116&&data[i+1]<wall.top+profile.rise+.001)
        assert(data[i+2]>0&&data[i+2]<.394)
        if(key==='base'&&data[i+8]===T.brick){
          assert(Math.abs(data[i+6]*2.55-data[i])<.0001)
          assert(Math.abs(data[i+7]*2.55+wall.top-data[i+1])<.0001)
        }
      }
    }
    const points=[],indices=[]
    atticOutline(a,wall,t,wall.top,[0,0],(...v)=>points.push(v)-1,indices)
    assert(points.length<=34&&indices.length>0&&indices.every(i=>i>=0&&i<points.length))
    anchored(live.base.bake().data,points)
  }
  assert.deepEqual([...seen].sort(),['bow','classical','shoulders','steps'])
})

test('Степанино and Тихогорье keep their dated masonry, clay stacks and occupied lofts at map scale',()=>{
  const w=new World('Salt-1XQQGTC',{cacheScale:.064}),land=new Land(w)
  for(const [id,cell] of [['p2/-2751/3577/b1wz20q7~aba/lot2-2',[-89846,116824]],
    ['p1/903/-756/by8m54u~baaabb/lot3-0',[110778,-92727]]]){
    const tile=land.generate(...cell,0,'explore'),room=tile.rooms.find(r=>r.id===id)
    const box=centerBox(tile.origin,173)
    let full
    for(const z of [19,16,14]){
      const fs=streetFeatures(w,box,z),f=fs.find(x=>x.id===id),a=architecture(w,f)
      const {height,levels}=massing(f),roof=cityRoof(f,centroid(f.p),a,levels)
      const points=[],indices=[],vertex=(...p)=>points.push(p)-1
      districtOutline(f,a,room.y,height,levels,tile.origin,vertex,indices,fs,roof)
      const count=points.length
      roof.finish.outline(f,a,roof,w.s,room.top,tile.origin,vertex,indices,tenantIndex(fs).get(id))
      if(room.store){
        const wall=outsideWall(f,0,levels,fs)
        assert(atticPlan(a,wall,streetOrder(a,fabricFor(f.tags))).merchant)
        assert(tile.labels.some(l=>l.text==='1786'))
        assert.equal(points.length-count,24) // A shared breast with two masonry heads.
      }else{
        assert.equal(roof.finish.gable,a.c)
        assert(room.roofObstacles.some(o=>o[3]===.675*.5))
        assert(points.length-count>=38)
      }
      assert(count>0&&points.every(v=>v.every(Number.isFinite)))
      if(full)assert.deepEqual({points,indices},full)
      else{
        anchored(tile.base.data,points)
        full={points,indices}
      }
    }
  }
})
