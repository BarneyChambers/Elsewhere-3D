import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {layer} from '../src/ground.js'
import {streetFeatures} from '../src/street-lots.js'
import {area,bounds,centerBox,contains,dist,intersection,line,point,polygon,segDist2,tile,width} from '../src/geo.js'

function clearance(ps,road){
  let d=Infinity
  for(let i=1;i<road.p.length;i++){
    const a=road.p[i-1],b=road.p[i]
    assert(!contains(a,ps)&&!contains(b,ps))
    for(let k=0;k<ps.length;k++){
      const u=ps[k],v=ps[(k+1)%ps.length]
      assert(!intersection(a,b,u,v))
      d=Math.min(d,segDist2(u,a,b),segDist2(a,u,v),segDist2(b,u,v))
    }
  }
  return Math.sqrt(d)-width(road.tags)/2
}

test('angled Salt road keeps a full sidewalk beside the house at every detail level',()=>{
  const world=new World('Salt-1XQQGTC'),p=[-12113205.734,3254800.45],box=centerBox(p,120)
  const id='p0/-227/61/b10ryoxd~baabaab/lot4-0',raw=world.query(box,19)
  const road=raw.find(f=>f.id==='p0/-227/61~p2/-2900/779:0/part/0/limit/0')
  const find=(fs,suffix='')=>fs.find(f=>f.id===id+suffix)
  const original=find(raw),prior=structuredClone(original)
  const fs=streetFeatures(world,box),house=find(fs),pin=find(fs,'/door').p[0]
  assert(clearance(house.p,road)>=2.07)
  assert.equal(house.p.length,8)
  assert.deepEqual(house.box,bounds(house.p))
  assert.deepEqual(find(fs,'/access').p.at(-1),pin)
  assert.deepEqual(find(fs,'/access').p[0],find(raw,'/access').p[0])
  for(const zoom of [14,16])assert.deepEqual(find(streetFeatures(world,box,zoom)).p,house.p)
  const part=new Land(world).generate(...p.map(tile),0)
  assert.deepEqual(find(part.rooms).p,house.p)
  assert.deepEqual(find(part.features).p,house.p)
  assert(dist(find(part.doors).p,pin)<.001)
  assert.deepEqual(original,prior)
})

const read=fs=>streetFeatures({query:()=>fs},centerBox([0,0],80))
test('junctions respect explicit widths, parking aisles, courtyard holes and entrance pins',()=>{
  const lot=polygon('shop',[[2,2],[20,2],[20,18],[2,18]],{building:'retail'},
    {holes:[[[7,7],[7,11],[11,11],[11,7]]]})
  const pin=point('shop/door',[11,2],{entrance:'main'})
  const business=point('shop/business',[11,4],{shop:'books'})
  const roads=[line('ave',[[-100000,0],[100000,0]],{highway:'primary',width:10}),
    line('aisle',[[0,-19],[0,32]],{highway:'service',service:'parking_aisle',width:7})]
  const source=[lot,pin,business,...roads],original=structuredClone(source)
  const [house,entrance,poi]=read(source)
  assert.deepEqual(house.p,read(source.toReversed()).at(-1).p)
  for(const road of roads)assert(clearance(house.p,road)>=.48)
  assert(area(house.p)>100)
  assert(house.holes[0].every(p=>contains(p,house.p)))
  assert(segDist2(entrance.p[0],house.p[0],house.p[1])<1e-8)
  assert(contains(poi.p[0],house.p))
  assert.deepEqual(original,source)
})

test('rounded road ends and turning circles keep the middle of long walls clear',()=>{
  const lot=polygon('lot',[[-19,3],[19,3],[19,19],[-19,19]],{building:'house'})
  const road=line('road',[[0,-24],[0,0]],{highway:'service',width:8})
  const circle=point('circle',[0,0],{highway:'turning_circle',diameter:17})
  assert(clearance(read([lot,road])[0].p,road)>=.48)
  assert(read([lot,circle])[0].box[1]>=8.98)
  const privateDrive=line('lot/access',[[0,-27],[0,3]],{highway:'service',service:'driveway'})
  const source=[lot,privateDrive,line('under',[[0,-80],[0,80]],{highway:'trunk',tunnel:'yes'})]
  assert.equal(read(source),source)
})

test('crossing links are checked even when all vertices are clear, while open courtyards stay usable',()=>{
  const hall=polygon('hall',[[-18,-16],[18,-16],[18,16],[-18,16]],{building:'office'})
  const link=line('through',[[-180,1],[180,1]],{highway:'residential'})
  const [adjusted]=read([hall,link])
  assert.equal(adjusted.id,hall.id)
  assert(clearance(adjusted.p,link)>=.48)
  const court={...hall,holes:[[[-10,-7],[-10,7],[10,7],[10,-7]]]}
  const source=[court,line('parking',[[-6,0],[6,0]],{highway:'service',service:'parking_aisle'})]
  assert.equal(read(source),source)
})

test('paving-stone approaches and garage entrances paint under the through lane',()=>{
  const through={tags:{highway:'secondary',surface:'asphalt',lanes:'2'}}
  const approach={tags:{highway:'living_street',surface:'paving_stones'}}
  const drive={tags:{highway:'service',service:'driveway'}}
  assert(layer(through)>layer(approach))
  assert(layer(approach)>layer(drive))
  assert(layer({tags:{...through.tags,bridge:'yes'}})>layer(through))
})
