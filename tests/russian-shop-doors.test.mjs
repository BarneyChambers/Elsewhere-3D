import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,dist,dot,sub} from '../src/geo.js'
import {STRIDE,T} from '../src/mesh.js'
import {signWidth,signHeight} from '../src/label-atlas.js'
import {shopAddress} from '../src/russian-signs.js'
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

test('both jambs have room for a number clear of the barber pole, crest or dining lamps',()=>{
  for(const flip of [-1,1])for(const shopfront of ['salon','jeweller','dining']){
    const len=5.4,mid=flip===1?1.18:len-1.18,dw=1.83
    const q=(x,z=0)=>[x,z*flip],u=[1,0]
    const door={p:q(mid),out:[0,flip],shopfront},labels=[],frames=[]
    const tile={base:{box:(...args)=>frames.push(args)},label:(...args)=>labels.push(args)}
    shopAddress(tile,door,{q,u,flip,y:0,len,mid,dw},null,'157')
    assert.equal(labels.length,1)
    const [[x,z],y,w,h]=frames[0]
    assert(x-w*.5>0&&x+w*.5<len)
    assert((mid-x)*flip-w*.5>dw*.5)
    const [p,,,width,height,title,,side]=labels[0]
    assert.equal(title,'157')
    assert.equal(side,flip)
    assert(p[1]*flip>Math.max(z*flip,.278)&&width<w&&height<h)
    if(shopfront==='dining')assert(y+h<1.457)
  }
})

// Recover each sign's four corners from its atlas cell so the check
// includes actual fascia placement on the parcel, before detail loads.
function corners(tile,d,text){
  const {data}=tile.base
  const found=[]
  for(const l of tile.labels.filter(l=>l.text===text)){
    const x=(l.x+.5)/signWidth,y=1-(l.y+signHeight-.5)/signWidth
    for(let i=0;i<data.length;i+=STRIDE){
      if(data[i+8]!==T.sign||Math.abs(data[i+6]-x)>1e-6||Math.abs(data[i+7]-y)>1e-6)continue
      for(let j=i;j<i+4*STRIDE;j+=STRIDE){
        const p=sub([data[j]+tile.origin[0],data[j+2]+tile.origin[1]],d.p)
        if(Math.hypot(...p)<3)found.push([Math.abs(dot(p,d.u)),data[j+1]-d.y,dot(p,d.out)])
      }
    }
  }
  assert.equal(found.length,4,text)
  return found
}

test('Солнечная улица has visible numbers and addresses on solid, marquee and cloth shades',()=>{
  const tile=new Land(new World('Salt-1XQQGTC')).generate(145150,70014,0,'coarse')
  for(const [lot,no] of [[11,'10'],[10,'16'],[9,'20'],[8,'24']]){
    const d=tile.doors.find(d=>d.id==='p1/1183/571/bkx8fdb~aab/lot1-'+lot)
    for(const [x,y,z] of corners(tile,d,no))
      assert(x>d.w*.5&&x<d.w*.5+.24&&y>1.45&&y<1.8&&z>.24)
    if(no==='10')continue
    const a=d.awning
    assert(a)
    for(const [,y,z] of corners(tile,d,no+' Солнечная улица')){
      assert(y>2.05&&y<2.45&&z>a.depth&&z<a.depth+.09)
      if(no==='20')assert(y<2.21)
    }
    if(no!=='24')continue
    const {data}=tile.base
    const edge=sub(add(a.p,d.u,a.span*.5),tile.origin)
    let supported=false
    for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.cloth&&
      dist([data[i],data[i+2]],edge)<.001&&Math.abs(data[i+1]-a.y-.143)<.001)supported=true
    assert(supported)
  }
})
