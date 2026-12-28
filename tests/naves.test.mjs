import test from 'node:test'
import assert from 'node:assert/strict'
import {Ray,Vector3} from 'three'
import {Game} from '../src/game.js'
import {add,basis,dist,dot,inShape,lerp,normal,sub} from '../src/geo.js'
import {insideFloor} from '../src/floor-space.js'
import {roomBatch,upperRoom} from '../src/interior.js'
import {Space} from '../src/space.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {sit} from '../src/seating.js'
import {approaches,inWell} from '../src/stair-frame.js'
import {navePiece,naveSizes} from '../src/venues/naves.js'
import {prayerPiece,prayerSizes} from '../src/venues/prayer-fittings.js'
import {overlap} from '../src/interior-space.js'
import {matWidth,matLength} from '../src/venues/prayer-halls.js'
import {withinReach} from '../src/vicinity.js'
import {inspectVisit} from '../tools/venue-survey.mjs'
import {checkApproach} from './venue-fixture.mjs'

// Use the player's capsule. Starting in the doorway or on the landing
// prevents a clear, isolated pocket from counting as an accessible aisle.
function aisle(space,room,entry){
  const q=basis(entry,room.u),cells=[],seen=new Set()
  function visit(x,z){
    const key=x+','+z
    if(seen.has(key))return
    seen.add(key)
    const p=q(x*.134,z*.134)
    if(!inShape(p,room)||inWell(room.stairs,p,.013)||space.solid(p,room.y,.334))return
    cells.push({x,z,p})
  }
  visit(0,0)
  for(const {x,z} of cells){
    visit(x-1,z);visit(x+1,z);visit(x,z-1);visit(x,z+1)
  }
  return cells.map(c=>c.p)
}

function checkGallery({room:base,seed,sector,space},deck){
  const {p,u,w,ring}=base.gallery
  assert.ok(deck.gallery.deck)
  assert.equal(space.ground(p,deck.y),base.y)
  assert.equal(space.cast(p,base.y+1.68,p,deck.y+1.68),1)
  const outside=add(p,u,w*.5+.68)
  assert.ok(space.cast(outside,base.y+1.68,outside,deck.y+1.68)<1)
  for(const [i,a] of ring.entries()){
    const edge=lerp(a,ring[(i+1)%4],.5)
    assert.ok(space.solid(edge,deck.y,.334))
    assert.ok(space.solid(edge,deck.y+1,.18))
    assert.ok(!space.solid(edge,deck.y+1.28,.05,.09))
  }
  const before=upperRoom({...base,gallery:undefined},1)
  assert.deepEqual(deck.containers.map(f=>f.id),before.containers.map(f=>f.id))
  for(const f of deck.fittings)assert.ok(insideFloor(deck,f.p,f.u,f.w,f.d),f.type)

  // Load a pre-gallery save above the aperture, retaining its searched shelf.
  const start={seed,town:base.name,centre:base.center,p,yaw:0}
  const visit=saved=>{
    const game=new Game(start,{mode:'explore',nonce:47,saved})
    game.integrate(structuredClone(sector))
    game.readyAtSpawn(!!saved)
    return game
  }
  const g=visit(),id=before.containers[0].id
  g.p=p.slice();g.room=before;g.y=before.y;g.cache[id]={water:1}
  const loaded=visit(JSON.parse(JSON.stringify(g.snapshot())))
  assert.equal(loaded.room.id,deck.id)
  assert.ok(inShape(loaded.p,deck))
  assert.ok(!loaded.space.solid(loaded.p,deck.y,.334))
  assert.deepEqual(loaded.cache[id],{water:1})
}

// Ceiling panels do not have collision bodies. Check the actual triangles
// along the sightline from a standing position behind each side rail.
function galleryViews(room,deck,space,{data,indices}){
  const {p,u,w,d}=room.gallery,q=basis(p,u)
  const vec=(a,h)=>new Vector3(a[0]-room.center[0],h,a[1]-room.center[1])
  const end=vec(p,room.y+1.567),hit=new Vector3()
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(const side of [-1,1])for(const z of [-.203,.203]){
    const spot=q(side*(w*.5+.511),z*d)
    assert.ok(!space.solid(spot,deck.y,.334))
    assert.equal(space.cast(spot,deck.y+1.671,p,end.y),1)
    const eye=vec(spot,deck.y+1.671),range=end.distanceTo(eye)
    const ray=new Ray(eye,end.clone().sub(eye).normalize())
    for(let i=0;i<indices.length;i+=3){
      a.fromArray(data,indices[i]*STRIDE)
      b.fromArray(data,indices[i+1]*STRIDE)
      c.fromArray(data,indices[i+2]*STRIDE)
      if(ray.intersectTriangle(a,b,c,false,hit)&&eye.distanceTo(hit)<range)assert.fail('obstructed gallery view')
    }
  }
}

function checkHall({room,door,space}){
  const {venue,fittings,u,y}=room,v=normal(u)
  const service=fittings.find(f=>['lectern','prayerNiche','gong','lampStand'].includes(f.type))
  const start=add(door.p,v,.966),end=add(service.p,v,-service.d*.5-.566)
  assert.equal(space.cast(start,y+1.62,end,y+1.46,.132),1,'sightline from door')
  assert.ok(dist(space.move(start,sub(end,start),y,.334),end)<.01,'main aisle')
  for(const f of fittings)if(Object.hasOwn(prayerSizes,f.type)){
    const restored=space.resolveFurnishings(f.p,y)
    assert.ok(inShape(restored,room)&&!space.solid(restored,y,.334),f.type+' save position')
  }
  if(venue==='folded'){
    const benches=fittings.filter(f=>f.type==='pew')
    for(const f of benches)assert.ok(dot(sub(f.p,door.p),u)*dot(f.u,v)>0,'inward facing bench')
  }
  if(service.type==='prayerNiche'){
    const pulpit=fittings.find(f=>f.type==='minbar')
    const feet=add(pulpit.p,v,-pulpit.d*.5-.619)
    assert.ok(!space.solid(feet,y,.384),'pulpit approach')
    assert.ok(dist(space.move(add(feet,v,-1.265),add([0,0],v,1.265),y,.334),feet)<.01)
    const aligned=room.mats.filter(p=>Math.abs(dot(sub(p,service.p),u))<.05)
    assert.equal(!!aligned.length,venue==='friday')
    assert.ok(room.mats.length>60)
    for(const p of room.mats){
      assert.ok(dot(sub(service.p,p),v)>matLength*.5)
      assert.ok(!fittings.some(f=>overlap(f,{p,u,w:matWidth,d:matLength},.14)))
    }
  }
  if(venue==='carved-temple'){
    const q=basis(service.p,u)
    let p=q(-1.516,-1.428)
    for(const next of [q(1.516,-1.428),q(1.516,1.428),q(-1.516,1.428),q(-1.516,-1.428)]){
      p=space.move(p,sub(next,p),y,.334)
      assert.ok(dist(p,next)<.01,'circuit around the lamps')
    }
  }
}

function checkChapel(small){
  assert.ok(small.area<100)
  assert.equal(small.room.hall,'nave')
  assert.equal(small.room.finish.tex,T.fir)
  const bench=small.sector.fixtures.find(f=>f.room===small.room.id&&f.type==='seat')
  assert.ok(bench)
  const space=new Space(),{door}=small,q=basis(door.p,door.u)
  space.add(small.sector)
  space.open.add(door.id)
  const spot=add(bench.p,bench.front,bench.depth*.5+.438)
  let p=q(0,.53)
  for(const end of [q(dot(sub(spot,door.p),door.u),.53),spot]){
    p=space.move(p,sub(end,p),door.y,.334)
    assert.ok(Math.hypot(...sub(p,end))<.01,'the aisle must lead to the front of the pew')
  }
  const g={space,p,y:door.y,room:small.room,yaw:0,walkView:true,message:assert.fail}
  assert.ok(sit(g,bench))
  assert.equal(g.seat.seat,bench)
}

for(const [id,pews,stores,landmarks] of [
  ['bell-gable',1,5,{lectern:1}],
  ['stave',6,9,{timberPost:4,organ:1}],
  ['parish',22,12,{stonePier:4,font:1,votiveStand:1}],
  ['basilica',22,10,{stonePier:8,highAltar:1,organ:1}],
  ['onion',22,11,{drumPier:4,sanctuaryDoors:1,screenLeaf:2}],
  ['folded',22,11,{organ:1,lectern:1}],
  ['friday',0,8,{marblePost:4,prayerNiche:1,minbar:1}],
  ['square-minaret',0,8,{arcadePost:8,prayerNiche:1,minbar:1}],
  ['pagoda',0,8,{lacquerPost:4,gong:1}],
  ['carved-temple',0,8,{carvedPost:8,lampStand:1,stoneShrine:1}]
])test(id+' keeps the street entrance, aisles, stairs and storage accessible',()=>{
  const visit=inspectVisit(id)
  const {room:base,space,sector,door}=visit
  if(['stave','basilica','folded','carved-temple'].includes(id))checkApproach(id,visit)
  if(id==='bell-gable')checkChapel(visit)
  if(id==='friday')assert.ok(visit.area>350&&base.mats.length>=4)
  const deck=space.level(base,1)
  for(const [type,n] of Object.entries(landmarks))assert.equal(base.fittings.filter(f=>f.type===type).length,n,type)
  assert.equal(!!base.gallery?.worship,id!=='bell-gable')
  if(base.gallery&&!base.gallery.choir)checkHall(visit)
  if(base.gallery)checkGallery(visit,deck)
  const seats=sector.fixtures.filter(f=>f.room===base.id&&f.type==='seat')
  assert.equal(seats.length,pews)
  let count=0
  for(const room of [base,deck]){
    const cells=aisle(space,room,room.level?room.door:add(door.p,door.out,-.899))
    const player={space,room,y:room.y,yaw:0,walkView:true,message(){}}
    for(const point of approaches(room.stairs))assert.ok(cells.some(p=>dist(p,point)<.326),'stair')
    if(room.gallery?.deck)for(const corner of room.gallery.ring){
      const target=add(corner,sub(corner,room.gallery.p),.19)
      assert.ok(cells.some(p=>dist(p,target)<1.16),'gallery corner')
    }
    if(!room.level)for(const seat of seats){
      const spot=add(seat.p,seat.front,seat.depth*.5+.438)
      assert.ok(cells.some(p=>dist(p,spot)<.217&&sit({...player,p},seat)),seat.id)
    }
    for(const f of room.containers||sector.containers)if(f.room===room.id){
      count++
      assert.ok(cells.some(p=>withinReach({...player,p},f,room)),f.id)
    }
    for(const coarse of [false,true]){
      const mesh=roomBatch(room,false,null,0,null,{coarse})
      assert.ok(mesh.data.every(Number.isFinite))
      assert.ok(mesh.indices.every(i=>i<mesh.data.length/STRIDE))
      assert.ok(mesh.indices.length/3<(coarse?10500:24000),room.id+' mesh budget')
      if(!room.level&&room.gallery&&!room.gallery.choir)galleryViews(room,deck,space,mesh)
    }
  }
  assert.equal(count,stores)
})

test('worship fittings stay within their collision envelopes and mesh budgets',()=>{
  const check=(draw,type,[w,d,h],prayer)=>{
    const f={type,prayer,p:[0,0],u:[1,0]},batch=new Batch([0,0]),layout=new BatchLayout([0,0])
    draw(batch,f,0);draw(layout,f,0)
    assert.ok(batch.n>12&&batch.n<8000,type)
    assert.equal(batch.n,layout.n)
    assert.equal(batch.indices.length,layout.indices.length)
    const {data}=batch.bake()
    for(let i=0;i<data.length;i+=STRIDE){
      assert.ok(Math.abs(data[i])<=w*.5+.067,type)
      assert.ok(Math.abs(data[i+2])<=d*.5+.067,type)
      assert.ok(data[i+1]>=-.068&&data[i+1]<=h+.067,type)
    }
  }
  for(const [type,size] of Object.entries(naveSizes))check(navePiece,type,size)
  for(const [type,size] of Object.entries(prayerSizes))check(prayerPiece,type,size)
  for(const id of ['friday','square-minaret'])check(prayerPiece,'prayerNiche',[2.24,.681,2.43],id)
  check(prayerPiece,'lampStand',[1.61,1.12,1.91],'carved-temple')
  check(prayerPiece,'gong',[1.957,.691,2.13],'pagoda')
  check(prayerPiece,'desk',[1.92,.82,1.12],'pagoda')
  check(prayerPiece,'pew',[2.76,.706,1.04],'folded')
  check(prayerPiece,'lectern',[.851,.635,1.232],'folded')
  check(prayerPiece,'organ',[2.38,.83,2.52],'folded')
})
