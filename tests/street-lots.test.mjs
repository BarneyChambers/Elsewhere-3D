import {waystationPlots} from '../src/venues/waystation-sites.js'
import {buildingVisits} from '../src/venues/visits.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {layer} from '../src/ground.js'
import {streetFeatures} from '../src/street-lots.js'
import {add,area,bounds,centerBox,contains,dist,intersection,line,overlaps,point,polygon,segDist2,sub,tile,unit,width} from '../src/geo.js'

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

// Retain the original irregular corner in local metres as a regression
// even if the town later replots this block or changes the street name.
test('an angled road cutting through a courtyard wing moves the door with its wall',()=>{
  const road=line('road',[[359.156939,8.728197],[-70.428405,-11.696976]],
    {highway:'unclassified',lanes:'2',maxspeed:'50',surface:'asphalt',name:'طريق بئر السدرة'})
  const house=polygon('house',[[5.047183,-4.767414],[2.966468,6.280735],[-6.444488,4.508355],
    [-5.876065,1.490153],[-.947089,2.418435],[-.003219,-2.593311],[-4.932195,-3.521593],
    [-4.363773,-6.539795]],{building:'detached'})
  const pin=point('house/door',[4.006826,.75666],{entrance:'main'})
  const approach=line('house/access',[[12.327958,2.323792],pin.p[0]],{highway:'footway',access:'private'})
  assert(clearance(house.p,road)<-1)
  const fs=streetFeatures({s:17},centerBox([0,0],120),19,[road,house,pin,approach])
  const fitted=fs.find(f=>f.id===house.id),door=fs.find(f=>f.id===pin.id).p[0]
  assert(clearance(fitted.p,road)>=2.07)
  assert.equal(fitted.p.length,8)
  assert(segDist2(door,fitted.p[0],fitted.p[1])<1e-8)
  assert.deepEqual(fs.find(f=>f.id===approach.id).p,[approach.p[0],door])
})

for(const [id,p,corners] of [
  ['p0/-227/61/b1hc70r2~aab/lot4-2',[-12113023.88,3254806.39],8],
  ['p0/-227/61/b53vh7m~aaababbaa/lot2-0',[-12113288.97,3254774.72],4]
])test('angled Salt road keeps a full sidewalk at every detail level beside '+id,()=>{
  const world=new World('Salt-1XQQGTC'),box=centerBox(p,120)
  const raw=world.query(box,19)
  const road=raw.find(f=>f.id==='p0/-227/61~p2/-2900/779:0/part/0/limit/0')
  const find=(fs,suffix='')=>fs.find(f=>f.id===id+suffix)
  const original=find(raw),prior=structuredClone(original)
  const fs=streetFeatures(world,box),house=find(fs),pin=find(fs,'/door').p[0]
  assert(clearance(house.p,road)>=2.07)
  assert.equal(house.p.length,corners)
  if(corners===4)assert(clearance(original.p,road)<1)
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

test('E37 and its crossing street stay open in Hollow-ULRIC6',()=>{
  const world=new World('Hollow-ULRIC6'),p=[2620672.5,-9941382],box=centerBox(p,65)
  const id='p1/167/-633/spine/2/bridge/488998'
  const space=new Space(),sector=new Land(world).generate(...p.map(tile),0)
  space.add(sector)
  const main=sector.roads.find(f=>f.tags.ref==='E37')
  const street=sector.roads.find(f=>f.id===id)
  const i=main.p.findIndex((b,i)=>i&&intersection(main.p[i-1],b,...street.p))
  assert.ok(i>0,'E37 crosses the full width of the street')
  const a=main.p[i-1],b=main.p[i],crossing=intersection(a,b,...street.p).p
  for(const axis of [unit(sub(b,a)),unit(sub(street.p[1],street.p[0]))]){
    for(const direction of [-1,1]){
      const start=add(crossing,axis,-14*direction),end=add(crossing,axis,14*direction)
      const reached=space.move(start,sub(end,start),space.height(start),1.1,3.4)
      assert.ok(dist(reached,end)<.01,'road blocked '+dist(reached,end).toFixed(2)+' m before the target')
    }
  }
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom),through=fs.find(f=>f.tags.ref==='E37')
    const ways=fs.filter(f=>f.id===id||f.id===id+'/pavement1')
    assert.equal(ways.length,zoom===14?1:2)
    for(const f of ways)assert.ok(layer(f)<layer(through),f.id)
  }
  assert.equal(world.query(box,19).find(f=>f.id===id).tags.bridge,'yes')
})

const read=fs=>streetFeatures({query:()=>fs},centerBox([0,0],80))
test('water bridges, surveyed decks and ramps ending at a motorway keep their bridge layer',()=>{
  const motorway=line('E37',[[0,-60],[0,60]],{highway:'motorway'})
  const tags={highway:'secondary',bridge:'yes',layer:'1'}
  const deck=line('deck',[[-25,0],[25,0]],tags)
  const ramp=line('ramp',[[-25,0],[0,0]],{...tags,highway:'motorway_link'})
  const surveyed={...deck,structure:{start:6}}
  const stream=line('stream',[[8,-12],[8,12]],{waterway:'stream'})
  const pond=polygon('pond',[[-14,-5],[-8,-5],[-8,5],[-14,5]],{natural:'water'})
  for(const fs of [[surveyed,motorway],[ramp,motorway],[deck,motorway,stream],[deck,motorway,pond],[deck,stream]]){
    assert.ok(layer(read(fs)[0])>layer(motorway))
  }
  const [crossing]=read([deck,motorway])
  assert.ok(layer(crossing)<layer(motorway))
  assert.equal(layer(deck),12)
  assert.deepEqual(crossing.tags,deck.tags)
})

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

test('summit, station and landing buildings match on both sides of a streaming seam',()=>{
  for(const id of ['ferry','tickets','refuge']){
    const {seed,point:p,parcel}=buildingVisits.get('building-'+id)
    const world=new World(seed),box=centerBox(p,128),raw=world.query(box,19)
    const anchor=raw.find(f=>f.id===parcel.split('/buildings/')[0])
    assert.ok(anchor)
    const lots=fs=>fs.filter(f=>f.waystation&&f.tags.building)
    assert.equal(lots(raw).length,0)
    const near=lots(streetFeatures(world,box,19,raw))
    assert.equal(near.length,id==='ferry'?2:1)
    assert.ok(near.some(f=>f.id===parcel))
    for(const zoom of [14,16,19]){
      const offset=centerBox(add(anchor.p[0],[1,0],48),118)
      assert.deepEqual(lots(streetFeatures(world,offset,zoom)),near)
    }
    for(const lot of near){
      for(const p of lot.p)assert.ok(world.groundAt(...p)>0)
      for(const f of raw){
        if(f.tags.building&&f.kind==='area')assert.ok(!overlaps(lot.p,f.p))
        if(f.kind==='line'&&f.tags.highway)assert.ok(clearance(lot.p,f)>1.5)
      }
    }
    if(id==='ferry'){
      assert.ok(raw.some(f=>f.tags.amenity==='ferry_terminal'&&f.tags.ferry==='yes'))
      assert.ok(world.query(centerBox(p,800),14).some(f=>f.tags.man_made==='lighthouse'))
      assert.ok(!overlaps(near[0].p,near[1].p))
    }
    assert.equal(lots(raw).length,0)
  }
})

test('a wet, steep or occupied summit gets no refuge, nor does a low hill',()=>{
  const p=[0,0],box=centerBox(p,110)
  const peak=point('peak/3/5',p,{natural:'peak',ele:'1575'})
  const blocked=polygon('other',[[-90,-90],[90,-90],[90,90],[-90,90]],{building:'hut'})
  const trySite=(groundAt,source=[peak])=>waystationPlots({query:()=>source,groundAt,s:9},source,box,19)
  assert.deepEqual(trySite(()=>0),[peak])
  assert.deepEqual(trySite((x,z)=>1032+.74*x+.26*z),[peak])
  assert.deepEqual(trySite(()=>1571,[peak,blocked]),[peak,blocked])
  const low=point('peak/3/4',p,{natural:'peak',ele:'317'})
  assert.deepEqual(trySite(()=>317,[low]),[low])
  assert.equal(trySite(()=>1573).filter(f=>f.waystation).length,3)
})
