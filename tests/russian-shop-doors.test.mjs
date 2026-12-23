import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,dist,sub} from '../src/geo.js'
import {STRIDE,T} from '../src/mesh.js'
import {doorHandle,doorHeight,doorSwing} from '../src/interaction.js'
import {districtLeaf,gateLeaf} from '../src/neighbourhood-doors.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const shop={id:'market/lot1-1',store:true,w:1.83,tags:{shop:'clothes'}}
const market={region:'ru',district:'perimeter',form:'market'}
const samples=[
  ['perimeter/merchant','clothes','merchant'],['perimeter/market','post_office','enamel'],
  ['estate/slab','convenience','cooperative'],['exchange/tower','office','exchange'],
  ['timber/cottage','shoes','painted']
]
test('an occupied shop uses its own room district, independent of which neighbour loads first',()=>{
  const other={id:'another',district:{region:'ar',district:'boulevard',form:'tower'}}
  for(const [location,type,kind] of samples){
    const [district,form]=location.split('/')
    const room={id:shop.id,district:{region:'ru',district,form}}
    const door={...shop,tags:{shop:type}},before=structuredClone(door)
    assert.equal(districtLeaf(door,[other,room]),'ru/shop/'+kind)
    assert.equal(districtLeaf(door,[room,other]),'ru/shop/'+kind)
    assert.deepEqual(door,before)
    const parcel={...shop,tags:{building:'retail',shop:type,'elsewhere:district':'ru/'+location}}
    assert.equal(districtLeaf(parcel),'ru/shop/'+kind)
  }
})

test('venue, garage and fitted shopfronts take precedence over the ordinary buyer entrance',()=>{
  const rooms=[{id:shop.id,district:market}]
  assert.equal(districtLeaf(shop),undefined)
  assert.equal(districtLeaf({...shop,id:'neighbour'},rooms),undefined)
  for(const skip of [{w:1.42},{store:false},{entrance:'modern'},{entrance:'grille'},{farmLeaf:'mill'},
    {venueLeaf:'bank'},{roller:true},{metro:true},{shopfront:'salon'},{shopfront:'jeweller'},{shopfront:'dining'},
    {tags:{'elsewhere:district':'zh/lilong/row'}}])
    assert.equal(districtLeaf({...shop,...skip},rooms),undefined)
  for(const region of ['ar','zh','de'])
    assert.equal(districtLeaf(shop,[{id:shop.id,district:{...market,region}}]),undefined)
})

// Intersect the triangles with the hand plane. A tall pull can have both
// of its end rings well above and below the actual contact point.
function section(data,indices,height){
  const points=[]
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const a=indices[i+j]*STRIDE,b=indices[i+(j+1)%3]*STRIDE
    const y=data[a+1],h=data[b+1]
    if(y>=height||h<height)continue
    const k=(height-y)/(h-y)
    points.push([data[a]+(data[b]-data[a])*k,data[a+2]+(data[b+2]-data[a+2])*k])
  }
  return points
}

test('both faces follow the real hand through the full arc and fold clear of the doorway',()=>{
  for(const [,,kind] of samples){
    const {data,indices}=gateLeaf('ru/shop/'+kind)
    assert(data.every(Number.isFinite)&&indices.length<1200)
    const textures=new Set()
    for(let i=0;i<data.length;i+=STRIDE){
      assert(data[i]>=0&&data[i]<1.831&&data[i+1]>=0&&data[i+1]<doorHeight+.001)
      assert(Math.abs(data[i+2])<.14)
      textures.add(data[i+8])
    }
    assert(textures.has(T.frosted))
    for(const sign of [-1,1]){
      const d={...shop,a:[91,31],u:[.6,.8],out:[-.8*sign,.6*sign],y:34}
      const cut=section(data,indices,doorHandle(d).y-d.y)
      for(const amount of [0,.17,.54,.81,1]){
        const yaw=-Math.atan2(d.u[1],d.u[0])+sign*doorSwing*amount
        const c=Math.cos(yaw),s=Math.sin(yaw)
        const points=cut.map(([x,z])=>[d.a[0]+x*c+z*s,d.a[1]-x*s+z*c])
        for(const side of [-1,1]){
          const handle=doorHandle(d,amount,side)
          assert(points.some(p=>dist(p,handle.p)<.024))
        }
      }
    }
    for(let i=0;i<data.length;i+=STRIDE)
      assert(data[i]*Math.cos(doorSwing)+Math.abs(data[i+2])*Math.sin(doorSwing)<.2)
  }
})

test('Липовский keeps the named clinic and both neighbouring shops accessible from the pavement',()=>{
  const land=new Land(new World('Salt-1XQQGTC')),space=new Space()
  const tile=land.generate(145150,70014,0,'explore')
  space.add(tile)
  for(const [lot,kind] of [['aab/lot1-10','merchant'],['aab/lot1-11','enamel'],['aaa/lot1-0','cooperative']]){
    const id='p1/1183/571/bkx8fdb~'+lot,d=tile.doors.find(g=>g.id===id)
    assert.equal(districtLeaf(d,tile.rooms),'ru/shop/'+kind)
    const a=add(d.p,d.out,1.16),b=add(d.p,d.out,-.83)
    assert(space.solid(d.p,d.y))
    space.open.add(id)
    assert(dist(space.move(a,sub(b,a),d.y),b)<.02)
    assert.equal(space.room(b,d.y).id,id)
    assert(tile.containers.some(item=>item.room===id))
    space.open.delete(id)
    assert(space.solid(d.p,d.y))
  }
})
