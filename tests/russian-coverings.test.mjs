import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {districtRoof} from '../src/district-roofs.js'
import {cityRoof} from '../src/city-roofs.js'
import {aatProfile} from '../src/aat-roofs.js'
import {roofHeight} from '../src/roof-height.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {architecture,massing} from '../src/regions.js'
import {at,centerBox,centroid,rect,scale} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {overviewVenue,tenantIndex} from '../src/venues/sites.js'

test('painted merchant roofs use standing seam and retain protected and uncommon materials',()=>{
  const a={block:817,seed:1120,quarter:{region:'ru',district:'perimeter',form:'merchant'}}
  const f={tags:{building:'commercial','roof:material':'metal'}},plan={rise:3.4,colour:0x454545}
  const finish=districtRoof(f,a,plan)
  assert.equal(finish.skin,T.seam)
  assert((finish.colour>>8&255)>(finish.colour>>16))
  assert.deepEqual(finish,districtRoof(f,a,plan))
  for(const kind of ['copper','thatch','wood','earth','glass'])
    assert.equal(districtRoof({tags:{...f.tags,'roof:material':kind}},a,plan),undefined)
  for(const change of [{split:true},{wing:{}},{tags:{...f.tags,'roof:colour':'#553333'}}])
    assert.equal(districtRoof({...f,...change},a,plan),undefined)
  for(const quarter of [{district:'foundry',form:'office'},{district:'exchange',form:'tower'}])
    assert.equal(districtRoof(f,{...a,quarter:{region:'ru',...quarter}},plan),undefined)
  assert.equal(districtRoof(f,a,{...plan,main:{}}),undefined)
  assert.equal(districtRoof(f,a,{...plan,rise:0}),undefined)
})

const seed='Salt-1XQQGTC',prefix='p0/74/-25/b1g6twrv~'
const box=centerBox([3968050,-1349260],213)
function survey(world,f){
  const p=centroid(f.p),a=architecture(world,f,p)
  const plan=cityRoof(f,p,a,massing(f).levels)
  return {a,plan}
}

test('renewed and original decks retain the tanks, clay hips and pitched slate recorded on their block',()=>{
  const w=new World(seed,{cacheScale:.09}),finishes=new Map()
  const lots=[['baababab/lot2-1',T.concrete,'tank'],['baababab/lot2-0',T.tarRoof,'tank'],
    ['baababab/lot2-3',T.roof],['babaaaaa/lot0-4',T.clay],['babaaaaa/lot0-3',T.seam],['babaaaaa/lot0-2',T.seam]]
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(w,box,zoom)
    for(const [suffix,skin,utility] of lots){
      const f=fs.find(g=>g.id===prefix+suffix),tags={...f.tags}
      const {plan}=survey(w,f)
      assert.equal(plan.finish.skin,skin)
      if(utility)assert.equal(plan.utility?.type,utility)
      assert.deepEqual(f.tags,tags)
      if(finishes.has(suffix))assert.deepEqual(plan.finish,finishes.get(suffix))
      finishes.set(suffix,plan.finish)
    }
  }
  assert.equal(new Set([...finishes.values()].map(f=>f.colour)).size,lots.length)
})

test('market roof crests share their street paint and the greengrocer keeps its own covering',()=>{
  const w=new World(seed,{cacheScale:.09}),block=new Land(w).generate(31001,-10541,0,'explore')
  const fs=streetFeatures(w,box,19),tenants=tenantIndex(fs)
  const {data}=block.base,street=new Set()
  const key=(x,y,z,skin,c)=>[Math.fround(x),Math.fround(y),Math.fround(z),skin,c].join()
  for(let k=0;k<data.length;k+=STRIDE)street.add(key(data[k],data[k+1],data[k+2],data[k+8],data[k+9]))
  for(const suffix of ['lot0-2','lot0-3','lot0-4','lot1-2']){
    const id=prefix+'babaaaaa/'+suffix
    const room=block.rooms.find(r=>r.id===id),f=fs.find(g=>g.id===id)
    const {a,plan}=survey(w,f)
    const venue=overviewVenue(f,plan,tenants.get(id),a,w.s,256,w)
    if(suffix==='lot1-2'){
      assert.equal(room.venue,'greengrocer')
      assert.equal(venue.model.id,room.venue)
      assert.equal(plan.colour,venue.model.roof)
      assert.equal(plan.finish,undefined)
      continue
    }
    const {skin,colour}=plan.finish,points=[]
    skyline(plan,room.top,block.origin,(...v)=>points.push(v)-1,[])
    const crest=points.filter(v=>v[3]===colour&&v[1]>=room.top+plan.rise-.001)
    assert(crest.length>1)
    for(const [x,y,z] of crest)assert(street.has(key(x,y,z,skin,colour)))
  }
})

test('upright faces on a swept roof opt into wall paint without moving any roof vertex',()=>{
  const a={quarter:{region:'ru',district:'timber',form:'cottage'},c:0x805c3e,block:90,seed:301}
  for(const shape of ['skillion','gambrel','saltbox','butterfly']){
    const f={id:'estate/'+shape,p:[[0,0],[16,0],[16,11],[8,11],[8,8],[0,8]],
      tags:{building:'house','roof:shape':shape,'roof:material':'metal'}}
    const plan=roofPlan(f)
    const [main,wing]=plan.parts.map(part=>aatProfile(plan,part))
    assert.equal(main.form,shape)
    assert.equal(wing.form,shape==='gambrel'?'gambrel':'bonnet')
    const finish=districtRoof(f,a,plan)
    assert.equal(finish.gable,a.c)
    assert.equal(!!finish.hearth,shape!=='butterfly')
    assert.equal(!!finish.outline,!!finish.hearth)
    const draw=finish=>{
      const points=[],indices=[]
      skyline({...plan,finish},5,[1,2],(...p)=>points.push(p)-1,indices)
      return {points,indices}
    }
    const marked=draw(finish),plain=draw({skin:finish.skin,colour:finish.colour})
    assert.deepEqual(marked.indices,plain.indices)
    assert(plain.points.every(p=>p[4]===4&&p[3]===finish.colour))
    assert(marked.points.some(p=>p[4]===78&&p[3]===a.c))
    for(const [i,p] of marked.points.entries()){
      assert.deepEqual(p.slice(0,3),plain.points[i].slice(0,3))
      assert.equal(p[3],p[4]===78?a.c:finish.colour)
    }
  }
})

test('standing gutters follow both windings of a broad merchant hip without changing its crest or walkable profile',()=>{
  const a={block:817,seed:1120,quarter:{region:'ru',district:'perimeter',form:'merchant'}}
  const tags={building:'retail','roof:shape':'hipped','roof:material':'metal','roof:height':'4.21'}
  const ring=rect([0,0],[.8,.6],26,18),top=12
  for(const p of [ring,[...ring].reverse()]){
    const f={id:'trade/hip',p,tags},plan=roofPlan(f)
    plan.finish=districtRoof(f,a,plan)
    const room={id:f.id,p,top,roof:{shape:'hipped',height:'4.21',building:'retail',cover:'metal'}}
    const base=new Batch(),layout=new BatchLayout(),original=new Batch()
    for(const mesh of [base,layout])plan.finish.ridge({base:mesh},plan,plan,top)
    const ridge=top+plan.rise
    original.beam(at(plan.left,ridge),at(plan.right,ridge),.121,scale(plan.finish.colour,1.24),T.metal,5)
    assert.equal(layout.n,base.n)
    assert.equal(layout.indices.length,base.indices.length)
    assert.equal(base.n-original.n,96)
    assert.equal(base.indices.length-original.indices.length,48*3)
    const {data}=base.bake()
    assert.deepEqual(data.subarray(0,original.n*STRIDE),original.bake().data)
    let ties=0
    for(let k=original.n*STRIDE;k<data.length;k+=STRIDE){
      const y=roofHeight(room,[data[k],data[k+2]])
      assert(data[k+4]>0)
      if(Math.abs(data[k+1]-y)<.0001)ties++
      else assert(data[k+1]>y+.02&&data[k+1]<y+.13&&data[k+1]<ridge)
    }
    assert.equal(ties,16)
  }
  for(const change of [{'roof:shape':'gabled'},{'roof:material':'roof_tiles'},{building:'house'}]){
    const f={id:'trade/plain',p:ring,tags:{...tags,...change}}
    assert.equal(districtRoof(f,a,roofPlan(f)).ridge,undefined)
  }
})
