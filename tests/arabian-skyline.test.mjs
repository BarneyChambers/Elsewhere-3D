import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {STRIDE} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {cityRoof} from '../src/city-roofs.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {overviewVenue,tenantIndex} from '../src/venues/sites.js'
import {add,centerBox,centroid,polygon} from '../src/geo.js'

function outline(f,a,base,height,levels,origin,blocks,roof,venue){
  const points=[],indices=[]
  districtOutline(f,a,base,height,levels,origin,(...p)=>points.push(p)-1,indices,blocks,roof,venue)
  assert.equal(indices.length%3,0)
  assert(indices.every(i=>i>=0&&i<points.length))
  assert(points.every(v=>v.every(Number.isFinite)))
  return points
}

test('low merchant rooms and stepped hillside ends survive beyond the street mesh',()=>{
  const tags={building:'house','roof:shape':'gabled'}
  const f=polygon('low',[[0,0],[17,0],[17,13],[0,13]],tags)
  const block=polygon('other',[[1,-5],[19,-5],[19,-.64],[1,-.64]],tags)
  for(const district of ['coastal','hillside','courts','souk']){
    const a={quarter:{region:'ar',district,form:'merchant'},city:{hot:true},seed:83,block:7,variant:3,
      c:0xd9c492,trim:0xffeac4,ink:0x783e28,pattern:{tier:2,columns:3,windows:2,balcony:5}}
    const at=(y,origin,blocks)=>outline(f,a,y,6.48,2,origin,blocks)
    const low=at(-3,[0,0],[]),high=at(997,[230,-121],[])
    assert(low.length>0)
    assert.equal(at(-3,[0,0],[block]).length,0)
    assert.equal(low.length,high.length)
    const top=Math.max(...low.map(v=>v[1]))
    assert.equal(top>3.481,district==='hillside')
    for(let i=0;i<low.length;i++){
      const [x,y,z]=low[i],[u,v,w]=high[i]
      assert(Math.abs(u+230-x)+Math.abs(v-1000-y)+Math.abs(w-121-z)<1e-6)
    }
  }
})

function onStreet(data,[x,y,z]){
  for(let i=0;i<data.length;i+=STRIDE){
    if(Math.abs(x-data[i])+Math.abs(y-data[i+1])+Math.abs(z-data[i+2])<.001)return true
  }
  return false
}

const streets=[
  ['cold',[181222,-62493],'p0/434/-150/b1r7x6u0~',['aababa/lot3-2','aababbaa/lot1-3']],
  ['inland',[-93914,25911],'p1/-766/211/bge7bpx~aba/',['lot3-6','lot3-4','lot3-5']]
]
for(const [town,key,prefix,lots] of streets)test(town+' street projections match both ground and flight surveys',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.12})
  const block=new Land(world).generate(...key,0)
  const box=centerBox(add(block.origin,[64,64]),207)
  const seen=new Map()
  for(const z of [14,16,19]){
    const fs=streetFeatures(world,box,z),roles=tenantIndex(fs)
    for(const lot of lots){
      const id=prefix+lot,f=fs.find(g=>g.id===id)
      const a=architecture(world,f),{height,levels}=massing(f)
      const room=block.rooms.find(r=>r.id===id)
      const plan=cityRoof(f,centroid(f.p),a,levels)
      const venue=overviewVenue(f,plan,roles.get(id),a,world.s,z===16)
      const points=outline(f,a,room.y,height,levels,block.origin,fs,plan,venue)
      if(lot==='lot3-5'){
        assert.equal(room.venue,'bookshop')
        assert(venue)
        assert.equal(points.length,0)
      }else{
        assert(points.length>0&&points.length<=20)
        assert(points.every(p=>onStreet(block.base.data,p)),id)
      }
      if(seen.has(id))assert.deepEqual(points,seen.get(id))
      seen.set(id,points)
    }
  }
})
