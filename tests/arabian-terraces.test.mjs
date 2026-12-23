import test from 'node:test'
import assert from 'node:assert/strict'
import {isDeepStrictEqual} from 'node:util'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {add,centerBox,centroid,dir,dot,normal,rect,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {drawTerrace,terraceCorner} from '../src/aat-terraces.js'
import {terraceFitting,terraceGarden} from '../src/arabian-terraces.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {architecture,massing} from '../src/regions.js'
import {cityRoof} from '../src/city-roofs.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[-16912618.095,-12816862.417],y=189.945
const brief={type:'house',roof:'flat',cover:'concrete',wear:.14,year:1931,plan:'hall'}
const style={seed:13,block:716,variant:3,ink:0x654721,trim:0xf6e5cf,c:0xd6b485}
const fixtures=(Mesh=Batch)=>({base:new Mesh(origin),near:new Mesh(origin)})
function terrace(f,d,a){
  const tile=fixtures(),slots=[]
  drawTerrace(tile,f,d,y,(...v)=>slots.push(v),a)
  return {slots,base:tile.base.bake(),near:tile.near.bake()}
}

test('folded cloth, woven screens and vine trellises fit both orientations of the original corner',()=>{
  for(const [district,city,skin] of [['courts',{hot:true},T.awning],['coastal',{frozen:true},T.ivy],
    ['hillside',{mountain:true},T.screen]]){
    const a={...style,quarter:{region:'ar',district},city}
    for(const reverse of [false,true])for(const width of [3.6,8.1])for(const water of [false,true]){
      const ps=rect(origin,dir(.891),width,4.1)
      if(reverse)ps.reverse()
      const f={p:ps},d=water?{...brief,year:1980}:brief
      const deck=terraceCorner(ps),original=terrace(f,d),actual=terrace(f,d,a)
      assert.deepEqual(actual.slots,original.slots)
      const [[c,u,w,z]]=actual.slots
      const centre=sub(c,origin)
      const make=Mesh=>{
        const tile=fixtures(Mesh)
        if(!water)assert(terraceGarden(tile,a,d,deck,y))
        assert(terraceFitting(a,d,deck,y,water,tile))
        return tile
      }
      const tile=make(Batch),layout=make(BatchLayout)
      let apex=0
      const materials=new Set()
      for(const layer of ['base','near']){
        const {data,indices}=tile[layer].bake()
        assert(data.every(Number.isFinite)&&indices.every(i=>i<tile[layer].n))
        assert.equal(tile[layer].n,layout[layer].n)
        assert.equal(indices.length,layout[layer].indices.length)
        for(let i=0;i<data.length;i+=STRIDE){
          const delta=sub([data[i],data[i+2]],centre)
          assert(Math.abs(dot(delta,u))<=w*.5+.0001)
          assert(Math.abs(dot(delta,normal(u)))<=z*.5+.0001)
          assert(data[i+1]>=y-.0001)
          apex=Math.max(apex,data[i+1]-y)
          materials.add(data[i+8])
        }
      }
      if(!water)for(const tex of [skin,T.leaf,T.weeds])assert(materials.has(tex))
      assert(Math.abs(apex-(water?1.46+.07*(d.year%4):2.386))<.0001)
    }
  }
})

test('photovoltaic arrays, bare earth and unselected districts retain their original surfaces',()=>{
  const f={p:rect(origin,dir(-.79),7.43,6.72)}
  for(const [region,district,d] of [
    ['ar','courts',{...brief,year:2002}],['ar','courts',{...brief,cover:'earth'}],
    ['ar','villas',brief],['ru','courts',brief],['zh','hillside',{...brief,year:1980}]
  ])assert(isDeepStrictEqual(terrace(f,d),terrace(f,d,{...style,quarter:{region,district},city:{hot:true}})))
})

function onStreet(data,x,y,z){
  for(let i=0;i<data.length;i+=STRIDE){
    if(Math.abs(data[i]-x)+Math.abs(data[i+1]-y)+Math.abs(data[i+2]-z)<.001)return true
  }
  return false
}

for(const [name,seed,i,j,id] of [
  ['forest','Elsewhere',-59626,66846,'p2/-1826/2047/bhsq78e~bbaab/lot1-0'],
  ['steppe','Halcyon',11909,-92457,'p2/365/-2831/b1kx6grd~abbba/lot1-7'],
  ['ridge','Elsewhere',-132130,-100132,'p2/-4046/-3066/b9fp591~bbab/lot3-4'],
  ['cistern','Elsewhere',-132130,-100131,'p2/-4046/-3066/b9fp591~bbaa/lot4-4']
])test(name+' skyline uses the real terrace, roof reservation and street supports',()=>{
  const world=new World(seed,{cacheScale:.11}),land=new Land(world)
  const tile=land.generate(i,j,0,'explore'),room=tile.rooms.find(r=>r.id===id)
  const box=centerBox(add(tile.origin,[64,64]),189)
  let earlier
  for(const z of [14,16,19]){
    const fs=streetFeatures(world,box,z),f=fs.find(g=>g.id===id)
    const a=architecture(world,f),{height,levels}=massing(f),roof=cityRoof(f,centroid(f.p),a,levels)
    const original=terrace(f,fabricFor(f.tags))
    assert.deepEqual(room.roofObstacles,original.slots.map(([p,u,w,d])=>[p,u,w*.5,d*.5]))
    const points=[],indices=[]
    districtOutline(f,a,room.y,height,levels,tile.origin,(...p)=>points.push(p)-1,indices,fs,roof)
    assert(points.length>=18&&points.length<=44&&indices.length%3===0)
    assert(indices.every(i=>i>=0&&i<points.length))
    for(const [x,y,z] of points)assert(onStreet(tile.base.data,x,y,z),id+' at '+[x,y,z])
    if(name==='ridge'){
      const steps=points.filter(p=>p[1]>room.y+height+.98&&p[1]<room.y+height+1.45)
      assert(steps.length>=4)
      assert(!points.some(p=>p[1]>room.y+height&&p[1]<room.y+height+.229))
    }
    if(earlier)assert.deepEqual(points,earlier)
    earlier=points
  }
  if(name==='ridge')assertNearReplay(land,i,j,tile.near)
})
