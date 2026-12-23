import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,dist,random} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtLeaf,gateLeaf} from '../src/neighbourhood-doors.js'
import {doorHeight,doorHandle} from '../src/interaction.js'
import {shutter,shutterWidth} from '../src/garages.js'
import {shutterHeight} from '../src/garage-space.js'
import {gardenScreen} from '../src/arabian-boundaries.js'
import {boundary} from '../src/boundaries.js'

const f={id:'sample',tags:{'elsewhere:district':'ar/courts/row','addr:housenumber':'15'}}

test('hand-painted leaves keep working pulls on both faces and preserve surveyed upper lights',()=>{
  const door={...f,u:[1,0],out:[0,1],a:[0,0],w:1.42,y:0}
  for(const skip of [{store:true},{shopfront:'salon'},{roller:true},{w:1.83},{venueLeaf:'hotel'},{entrance:'modern'},
    {tags:{'elsewhere:district':'ar/boulevard/tower'}},{tags:{}}])assert.equal(districtLeaf({...door,...skip}),undefined)
  const finishes=new Set()
  for(const material of ['adobe','plaster'])for(const entrance of ['panel','louver','grille']){
    const tags={...f.tags,'building:material':material}
    const key=districtLeaf({...door,tags,entrance})
    finishes.add(key)
    const {data,indices}=gateLeaf(key),points=[],textures=new Set()
    assert(data.every(Number.isFinite)&&indices.length/3<1300)
    for(let j=0;j<data.length;j+=STRIDE){
      const [x,h,z]=data.subarray(j,j+3)
      points.push([x,h,z])
      textures.add(data[j+8])
      assert(x>=0&&x<=door.w+.001&&h>=0&&h<=doorHeight+.001&&Math.abs(z)<.14)
    }
    assert(textures.has(T.brass))
    assert.equal(textures.has(T.screen),entrance==='grille')
    if(entrance==='louver'){
      const tips=points.filter(([x,h,z])=>x<.25&&h>1.25&&h<1.878&&Math.abs(z-.048)<.001)
      assert(new Set(tips.map(p=>p[1])).size>=10)
    }
    for(const side of [-1,1]){
      const {p:[x,z],y}=doorHandle(door,0,side)
      assert(points.some(([u,h,v])=>Math.abs(x-u)<.086&&Math.hypot(y-h,z-v)<.03))
    }
  }
  assert.equal(finishes.size,6)
})

function fence(kind,local,Mesh=Batch){
  const plan={id:f.id,f,r:random(1),o:[0,-3],u:[1,0],out:[0,1],facing:[-1,0],clear:()=>true}
  const t={base:new Mesh(),near:new Mesh(),blocks:[],seed:1425,h:([x])=>x*.117,solids:[],shadows:[],labels:[],posts:[],
    solid(...args){this.solids.push({args})},loot(...args){this.posts.push(args)},label(...args){this.labels.push(args)}}
  boundary(t,plan,[0,0],[11.43,0],{kind,color:0x824020,h:.975,court:local&&gardenScreen(f)},true)
  t.after=plan.r()
  return t
}

test('sloping garden screens leave gates, breakable spans and letterbox searches in the same places',()=>{
  const plain=t=>t.solids.map(({args,span,fence})=>[args,span?.slice(0,2),fence])
  for(const kind of ['picket','rail','iron','stone','brick','hedge']){
    const ordinary=fence(kind,false),local=fence(kind,true),layout=fence(kind,true,BatchLayout)
    assert.deepEqual(plain(local),plain(ordinary))
    assert.deepEqual(local.solids,layout.solids)
    assert.deepEqual(local.shadows,ordinary.shadows)
    assert.equal(local.after,ordinary.after)
    assert.deepEqual(local.posts,ordinary.posts)
    assert.equal(local.posts[0][0],f.id+'/post')
    assert.equal(local.labels[0][5],'15')
    assert(local.labels[0][8].rtl)
    assert(dist(local.posts[0][1],local.labels[0][0])<.02)
    for(const key of ['base','near']){
      assert.equal(local[key].indices.length,layout[key].indices.length)
      assert.equal(local[key].n,layout[key].n)
      assert(local[key].bake().data.every(Number.isFinite))
    }
  }
})

test('courtyard rollers clear the driveway, with controls, adjoining mail and workshop loot still in place',()=>{
  const sector=new Land(new World('Salt-1XQQGTC',{cacheScale:.12})).generate(-95089,26024,0)
  const space=new Space()
  space.add(sector)
  for(const number of ['1465','177']){
    const door=sector.doors.find(d=>d.tags?.['addr:housenumber']===number)
    const garage=sector.doors.find(d=>d.room===door.id&&d.roller)
    assert(garage.button&&garage.inner)
    assert.equal(garage.id,door.id+'/garage')
    const {data,indices}=shutter(garage.finish),textures=new Set()
    assert(data.every(Number.isFinite)&&indices.length/3<600)
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,h,z]=data.subarray(i,i+3)
      assert(x>=-.001&&x<=shutterWidth+.001&&h>=-.078&&h<=shutterHeight+.001&&Math.abs(z)<.14)
      textures.add(data[i+8])
    }
    assert(textures.has(T.screen)&&textures.has(T.shutter))
    assert(space.solid(garage.p,door.y,.31))
    space.open.add(garage.id)
    assert(!space.solid(garage.p,door.y,.31))
    assert(sector.containers.some(c=>c.id===door.id+'/workbench'&&c.place==='workshop'))
    const box=sector.containers.find(c=>c.id===door.id+'/post')
    assert(box.post&&!space.solid(add(box.p,door.out,.44),door.y,.23))
    const fence=sector.solids.find(w=>w.fence&&dist(w.a,box.p)<.46)
    const [kind,,start,count]=fence.span
    assert.equal(kind,number==='1465'?'picket':'rail')
    const {base}=sector
    assert(base.indices.slice(start,start+count).some(j=>base.data[j*STRIDE+8]===T.screen))
  }
})
