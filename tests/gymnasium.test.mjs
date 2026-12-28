import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,basis,contains,dist,inShape,middle,normal,tile} from '../src/geo.js'
import {roomBatch} from '../src/interior.js'
import {reserved} from '../src/stair-frame.js'
import {sportPiece,sportSizes} from '../src/venues/sport-rooms.js'
import {gymTrusses} from '../src/venues/gymnasium.js'
import {inspectVisit} from '../tools/venue-survey.mjs'

function checkHall(space,room){
  const s=room.stairs,g=room.gallery,deck=space.level(room,1)
  assert.equal(room.business,'sports_hall')
  assert.equal(deck.business,room.business)
  assert.equal(deck.hall,'community')
  assert.ok(deck.gallery.deck&&!deck.units&&!deck.court)
  assert.deepEqual(g.ring,deck.gallery.ring)
  assert.ok(!reserved(s,g.p,g.u,g.w,g.d,1.47))
  assert.ok(room.court&&room.court.w<g.w&&room.court.d<g.d)
  assert.ok(!room.lamps.some(p=>contains(p,g.ring)))
  assert.ok(!deck.fittings.some(f=>contains(f.p,g.ring)))
  assert.ok(deck.fittings.every(f=>f.type!=='hoopStand'))
  assert.ok(roomBatch(deck).data.every(Number.isFinite))
  const hoop=room.fittings.find(f=>f.type==='hoopStand')
  assert.ok(hoop.h>3.9&&contains(hoop.p,g.ring))
  assert.ok(space.solid(hoop.p,room.y,.33,1.74))
  const top=deck.y+s.ceiling
  assert.ok(top-room.y>5.49)
  assert.equal(space.cast(g.p,room.y+1.6,g.p,top-.15),1)
  assert.equal(space.ground(g.p,deck.y),room.y)
  assert.ok(!space.solid(g.p,room.y,.33,1.74))
  for(const [i,a] of g.ring.entries()){
    const p=middle(a,g.ring[(i+1)%4])
    assert.ok(space.solid(p,deck.y,.33,1.74),'an open balcony edge')
    const spot=add(p,normal(g.u),i===0?-.72:.72)
    if(i===0||i===2)assert.ok(space.cast(spot,room.y+1.62,spot,deck.y+1.61)<1)
  }
  const frame=new Batch(g.p)
  gymTrusses(frame,room)
  const mesh=frame.bake()
  assert.ok(mesh.data.every(Number.isFinite))
  let strips=0
  for(let i=0;i<mesh.data.length;i+=STRIDE){
    const h=mesh.data[i+1]
    if(mesh.data[i+8]===T.light){
      assert.ok(h>room.y+4.5)
      strips++
    }
  }
  assert.ok(strips>0)
  for(let i=2;i<s.levels;i++){
    const upper=space.level(room,i)
    assert.ok(!upper.gallery&&!upper.court&&!upper.hall)
    assert.equal(upper.business,'apartment')
    assert.ok(!upper.store&&inShape(upper.door,upper))
    assert.equal(upper.id,room.id+'/level/'+i)
  }
}

test('the gym entrance leads to an open court with a guarded spectator deck and apartments above',()=>{
  const {room,door,space,sector}=inspectVisit('gymnasium')
  assert.ok(room.fittings.some(f=>f.type==='ballRack'))
  assert.ok(sector.solids.some(f=>f.entity?.includes('hoopStand')))
  assert.equal(room.id,'p0/0/0/ward/3d~babbababa/lot3-1')
  assert.equal(room.stairs.levels,6)
  const q=basis(door.p,normal(door.out))
  for(let z=.68;z<14.01;z+=.2)assert.ok(!space.solid(q(0,z),room.y,.33,1.74))
  checkHall(space,room)
  for(let i=2;i<6;i++)assert.equal(space.level(room,i).units.length,7)
  // An older save can be over the new opening. Recover on the same
  // storey, even when the nearest guard is beyond the normal search.
  const start={seed:'Ash-3RZBLT',town:'Chantère',centre:room.center,p:room.center,yaw:0}
  const saved=new Game(start,{mode:'explore'}).snapshot()
  saved.floor={id:room.id,above:room.stairs.rise}
  const deck=space.level(room,1)
  // This formerly clear apartment spot is 25 cm from the new guard.
  // The centre is on the deck, but the character overlaps the railing.
  const edge=[-42.575630527384654,151.29915828588946]
  assert.ok(inShape(edge,deck)&&space.solid(edge,deck.y,.33,1.74))
  for(const p of [room.center,edge,deck.door]){
    const g=new Game(start,{mode:'explore',saved:{...saved,p}})
    for(const sector of space.sectors.values())g.integrate(sector)
    g.readyAtSpawn(true)
    assert.equal(g.room.id,deck.id)
    assert.ok(inShape(g.p,g.room)&&!g.space.solid(g.p,g.y,.33,1.74))
    assert.equal(g.y,g.room.y)
    if(p===deck.door)assert.deepEqual(g.p,p)
    else assert.ok(dist(g.p,p)>.1)
  }
})

test('a smaller gym fits a practice hoop under its intact floor, while a second large site has a stair-safe opening',()=>{
  for(const [seed,p,open] of [
    ['Survey-b44b0f74',[660.414,-632.191],false],
    ['Survey-1a9d7786',[17620.328,-16032.135],true]
  ]){
    const land=new Land(new World(seed)),space=new Space(),sector=land.generate(...p.map(tile))
    space.add(sector)
    const room=space.room(p)
    assert.equal(room.venue,'gymnasium')
    assert.equal(!!room.gallery,open)
    if(open){checkHall(space,room);continue}
    const hoop=room.fittings.find(f=>f.type==='hoopStand'),upper=space.level(room,1)
    assert.ok(hoop.h<room.stairs.ceiling-.23)
    assert.ok(room.court&&!upper.court&&!upper.gallery)
    assert.equal(upper.business,'apartment')
    assert.ok(space.cast(p,room.y+1.59,p,upper.y+1.59)<1)
  }
})

test('the hoop has a 3.05 m rim and open woven net, and each basketball uses a round shell with seams',()=>{
  const draw=(type,h)=>{
    const m=new Batch([0,0]),[w,d]=sportSizes[type]
    sportPiece(m,{type,p:[0,0],u:[1,0],w,d,h},0)
    const {data,indices}=m.bake(),points=[]
    assert.ok(data.every(Number.isFinite)&&indices.every(i=>i<m.n))
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,y,z]=data.subarray(i,i+3)
      assert.ok(Math.abs(x)<=w/2+.01&&Math.abs(z)<=d/2+.01&&y>=0&&y<=h+.01)
      points.push({x,y,z,t:data[i+8],c:data[i+9]})
    }
    return points
  }
  const hoop=draw('hoopStand',3.96)
  assert.ok(hoop.some(v=>Math.abs(v.y-3.05)<.02&&v.z>.59&&v.c===0xd34120))
  const net=hoop.filter(v=>v.z>.07&&v.t===T.cloth)
  assert.ok(net.length>300)
  assert.ok(net.every(v=>v.y>2.62&&v.y<3.06&&Math.hypot(v.x,v.z-.373)>.1))
  const balls=draw('ballRack',sportSizes.ballRack[2]).filter(v=>v.t===T.solid)
  for(let j=0;j<3;j++)for(let i=-2;i<=2;i++){
    const shell=balls.filter(v=>Math.abs(v.x-.321*i)<.129&&Math.abs(v.y-(.279+j*.397))<.129)
    assert.ok(shell.length>=300&&shell.some(v=>v.c===0x1b1715))
    assert.ok(shell.every(v=>Math.abs(Math.hypot(v.x-.321*i,v.y-(.279+j*.397),v.z)-.122)<.0011))
  }
})
