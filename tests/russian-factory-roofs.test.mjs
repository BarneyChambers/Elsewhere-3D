import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {basis,centerBox,centroid,polygon} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T,cross3,minus} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {districtPalette} from '../src/district-palette.js'
import {cityRoof} from '../src/city-roofs.js'
import {skyline} from '../src/roofline.js'
import {aatHorizon,drawAatRoof} from '../src/aat-roofs.js'
import {roofClear} from '../src/roof-height.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'

const origin=[-15115339.77,-25885684.419],top=201.346,q=basis(origin,[.6,.8])
const style=(seed=306401)=>districtPalette({seed,block:114,city:{lang:'ru'}},
  {region:'ru',district:'foundry',form:'works'},'brick')
const works=(shape,hand=1,span=31,skew=0)=>polygon('north-light',
  [[0,0],[span,0],[span+skew,24],[0,24]].map(([x,z])=>q(x,z*hand)),
  {building:'industrial','roof:shape':shape,'roof:material':'metal','roof:height':'2.26'})
const key=(...p)=>p.map(Math.fround).join('/')
function glassArea(plan){
  const vertices=[],indices=[]
  aatHorizon(plan,(p,h,c,skin,lit)=>{
    if(lit)assert.equal(skin,'glass')
    return vertices.push([...p,h,skin])-1
  },indices)
  let area=0
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=indices.slice(i,i+3).map(i=>vertices[i])
    if(a[3]==='glass')area+=Math.hypot(...cross3(minus(a,b),minus(a,c)))*.5
  }
  return area
}
function draw(roof,a,M=Batch){
  const tile={base:new M(origin),near:new M(origin)}
  drawAatRoof(tile,roof,top,a)
  return tile
}

test('the lit aisle fits between the original mullions on both faces of a monitor and each bank of north lights',()=>{
  for(const shape of ['monitor','sawtooth'])for(const hand of [-1,1]){
    const f=works(shape,hand),a=style(),roof=cityRoof(f,centroid(f.p),a,1)
    const room={id:f.id,p:f.p,top,roof:{shape,building:'industrial',cover:'metal',height:f.tags['roof:height']}}
    const prior={...roof,finish:{gable:a.c}},old=draw(prior,a).base.bake()
    assert(Math.abs(glassArea(roof)-glassArea(prior))<.00001)
    const actual=draw(roof,a),layout=draw(roof,a,BatchLayout)
    for(const part of ['base','near']){
      assert.equal(actual[part].n,layout[part].n)
      assert.equal(actual[part].indices.length,layout[part].indices.length)
    }
    const {data,indices}=actual.base.bake(),uv=new Map(),keys=[]
    let lights=0
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,y,z,,,,u,v,skin,c]=data.subarray(i,i+STRIDE)
      if(skin===T.tube){
        lights++
        assert(!roofClear(room,[origin[0]+x,origin[1]+z],0))
      }
      if(skin===T.curtain)uv.set(key(x,y,z),[u,v])
      keys.push(key(x,y,z,c,skin===T.tube?79:skin===T.brick?78:4))
    }
    assert(lights&&lights<=12)
    assert.equal(indices.length-old.indices.length,lights*3)
    for(let i=0;i<old.data.length;i+=STRIDE)if(old.data[i+8]===T.curtain){
      const [x,y,z,,,,u,v]=old.data.subarray(i,i+STRIDE)
      const point=uv.get(key(x,y,z))
      assert(point&&Math.abs(point[0]-u)+Math.abs(point[1]-v)<.0001)
    }
    // Expand the actual indices. The renderer can reuse earlier opaque
    // corners or insert this roof after other buildings in the same mesh.
    const ids=new Map(),points=new Map(),far=[]
    skyline({...roof,extraction:undefined},top,origin,(...p)=>{
      const k=key(...p)
      if(!ids.has(k)){ids.set(k,ids.size*2+7);points.set(ids.get(k),k)}
      return ids.get(k)
    },far)
    assert.equal(far.length,indices.length)
    for(let j=0;j<far.length;j++)assert.equal(points.get(far[j]),keys[indices[j]])
  }
})

test('dark shifts, twisted spans and broad glazing retain their continuous glass and named finishes',()=>{
  for(const [f,a] of [[works('monitor'),style(31)],[works('monitor',1,32,.21),style()],[works('sawtooth',1,94),style()]]){
    f.tags['roof:colour']='#284053'
    const roof=cityRoof(f,centroid(f.p),a,1),actual=draw(roof,a).base.bake()
    assert(!roof.finish.coats)
    assert.deepEqual(actual,draw({...roof,finish:undefined},a).base.bake())
  }
})

test('streamed and distant night shifts share the same cells in Белское',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.09}),land=new Land(world)
  for(const [j,lot] of [[42483,'ab/lot9-0'],[42486,'b/lot2-0']]){
    const id='p1/-1471/346/b1n5qw8o~'+lot,sector=land.generate(-180429,j,0,'explore')
    const room=sector.rooms.find(r=>r.id===id),{data}=sector.base,lit=new Set()
    for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.tube){
      lit.add(key(data[i],data[i+1],data[i+2],data[i+9]))
    }
    let previous
    for(const zoom of [14,16,19]){
      const f=streetFeatures(world,centerBox(sector.origin,146),zoom).find(f=>f.id===id)
      const a=architecture(world,f),roof=cityRoof(f,centroid(f.p),a,massing(f).levels),points=[]
      skyline({...roof,extraction:undefined},room.top,sector.origin,(...p)=>points.push(p)-1,[])
      const cells=points.filter(p=>p[4]===79).map(([x,y,z,c])=>key(x,y,z,c))
      assert(cells.length&&cells.every(k=>lit.has(k)))
      if(previous)assert.deepEqual(cells,previous)
      previous=cells
    }
  }
})
