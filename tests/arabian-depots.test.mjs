import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,centerBox,centroid,dot,polygon,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtPalette} from '../src/district-palette.js'
import {cityRoof} from '../src/city-roofs.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {aatProfile,drawAatRoof} from '../src/aat-roofs.js'
import {arabianDepot,depotIntakes,depotWall} from '../src/arabian-depot-walls.js'
import {depotFinish} from '../src/arabian-depot-finish.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[278134.723,-5912439.67],q=basis(origin,[.6,.8]),top=33.22
const frames=['barrel','pointed-barrel','monitor','skillion','sawtooth']
const yard=(lang='ar',cold=false)=>districtPalette({seed:23046,block:813,city:{lang,hot:!cold,frozen:cold}},
  {region:lang,district:{ar:'depot',zh:'mill',ru:'foundry'}[lang],form:'works'},'metal')
function shed(shape,hand=1){
  return polygon('depot',[[0,0],[42,0],[42,22],[0,22]].map(([x,z])=>q(x,hand*z)),
    {building:'industrial','roof:shape':shape,'roof:material':'metal','roof:height':'3.28'})
}

test('delivery wings and unrelated sheds keep their own finish and profile',()=>{
  const f=shed('monitor'),a=yard()
  assert(arabianDepot(f,a))
  for(const building of ['shed','barn','retail','apartments','hangar','residential']){
    const g={...f,tags:{...f.tags,building}}
    assert(!arabianDepot(g,a))
    assert(!depotFinish(g,a,roofPlan(g)))
  }
  for(const key of ['port','campus','airportId','polder','hydro','waystation','wing']){
    assert(!arabianDepot({...f,[key]:true},a))
  }
  for(const a of [yard('ru'),yard('zh'),{},null])assert(!arabianDepot(f,a))
  const tagged={...f,tags:{...f.tags,'roof:colour':'#bc9e71'}}
  assert(!depotFinish(tagged,a,roofPlan(tagged)))
  const flat=shed('flat')
  assert(!depotFinish(flat,a,roofPlan(flat)))
  delete flat.tags['roof:material']
  assert.equal(depotFinish(flat,a,roofPlan(flat)).skin,T.tarRoof)
  assert(!depotFinish(flat,a,{rise:0}))
})

test('coated roof bays keep identical geometry, glass and colour at the horizon',()=>{
  for(const shape of frames)for(const hand of [1,-1]){
    const f=shed(shape,hand),a=yard('ar',hand>0),plan=cityRoof(f,centroid(f.p),a,2)
    const draw=roof=>{
      const t={base:new Batch(origin),near:new Batch(origin)}
      drawAatRoof(t,roof,top,a)
      return t.base.bake()
    }
    const raw=draw({...plan,finish:undefined}),mesh=draw(plan),seen=new Set(),paints=new Set()
    assert.deepEqual(mesh.indices,raw.indices)
    assert.equal(mesh.data.length,raw.data.length)
    const key=(x,y,z,c)=>[x,y,z,c].map(Math.fround).join('/')
    for(let i=0;i<mesh.data.length;i+=STRIDE){
      const [x,h,z,,,,,,skin,c]=mesh.data.subarray(i,i+STRIDE)
      for(let j=0;j<9;j++)assert.equal(mesh.data[i+j],raw.data[i+j])
      if(skin===T.curtain)assert.equal(c,raw.data[i+9])
      seen.add(key(x,h,z,c))
      paints.add(c)
    }
    if(shape!=='skillion')assert(paints.size>=3)
    let n=0
    const indices=[]
    skyline({...plan,extraction:undefined},top,origin,(x,y,z,c)=>{
      assert(seen.has(key(x,y,z,c)),shape)
      return n++
    },indices)
    assert(indices.length&&indices.every(i=>i>=0&&i<n))
  }
})

test('roof intakes bear outside the actual steel beam with clear clerestories and surveyed apron',()=>{
  for(const shape of frames)for(const hand of [1,-1]){
    const f=shed(shape,hand),a=yard('ar',hand>0),roof=cityRoof(f,centroid(f.p),a,2)
    const {stations}=aatProfile(roof,roof)
    let count=0
    for(let index=0;index<4;index++){
      const w={...outsideWall(f,index,2),gap:.883,top,roof}
      assert(!depotIntakes(f,a,{...w,gap:.881}))
      const bays=depotIntakes(f,a,w)
      if(!bays)continue
      count+=bays.length
      if(index%2)for(const b of bays)for(let j=1;j<stations.length;j++){
        if(stations[j][2]!=='glass')continue
        const t=z=>w.len*(index===1?z:1-z)
        const x=t(stations[j-1][0]),z=t(stations[j][0])
        assert(b.r<Math.min(x,z)||b.l>Math.max(x,z))
      }
      const draw=M=>{
        const t={base:new M(origin),near:new M(origin)}
        depotWall(t,f,a,w)
        return t
      }
      const t=draw(Batch),layout=draw(BatchLayout),start=sub(w.q(0),origin)
      for(const part of ['base','near']){
        assert.equal(layout[part].n,t[part].n)
        const {data,indices}=t[part].bake()
        assert(data.every(Number.isFinite)&&indices.every(i=>i>=0&&i<t[part].n))
        for(let i=0;i<data.length;i+=STRIDE){
          const v=sub([data[i],data[i+2]],start),x=dot(v,w.u),d=dot(v,w.out)
          assert(x>.25&&x<w.len-.25&&d>.185&&d<w.gap*.5)
          assert(data[i+1]>=top-.2&&data[i+1]<=top+roof.rise)
        }
      }
    }
    assert(count>0&&count<=10)
  }
})

const sites=[
  ['Salt-1XQQGTC',-83089,10403,'p1/-677/85/b1pulcfy~abb/',['lot3-0','lot3-2','lot7-0']],
  ['Halcyon',127470,161309,'p1/1039/1315/b11k1y2h~aaaa/',['lot0-0','lot1-2','lot1-1']]
]
for(const [seed,i,j,street,lots] of sites)test('industrial approaches align across survey zooms at '+street,()=>{
  const world=new World(seed,{cacheScale:.064}),land=new Land(world),sector=land.generate(i,j,0,'explore')
  const box=centerBox(add(sector.origin,[64,64]),168),seen=new Map(),{data}=sector.base
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom)
    for(const lot of lots){
      const id=street+lot,f=fs.find(f=>f.id===id),room=sector.rooms.find(r=>r.id===id)
      const {height,levels}=massing(f),p=centroid(f.p),a=architecture(world,f,p)
      const roof=cityRoof(f,p,a,levels),points=[],indices=[]
      districtOutline(f,a,room.y,height,levels,sector.origin,(...p)=>points.push(p)-1,indices,fs,roof)
      assert(points.length>0&&indices.every(k=>k>=0&&k<points.length))
      if(seen.has(id))assert.deepEqual(points,seen.get(id))
      else for(const [x,y,z] of points){
        let found=false
        for(let k=0;k<data.length;k+=STRIDE){
          if(Math.abs(x-data[k])+Math.abs(y-data[k+1])+Math.abs(z-data[k+2])<.001){found=true;break}
        }
        assert(found,id+' missing an intake corner '+[x,y,z])
      }
      seen.set(id,points)
    }
  }
  assertNearReplay(land,i,j,sector.near)
})
