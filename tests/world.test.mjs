import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {route} from '../Elsewhere/src/path.js'
import {inspect} from '../src/inspection.js'
import {Navigation} from '../src/navigation.js'
import {chooseSpawn,validLand} from '../src/spawn.js'
import {Land,mapRecords} from '../src/tiles.js'
import {roomBatch} from '../src/interior.js'
import {Space} from '../src/space.js'
import {Game} from '../src/game.js'
import {suspension} from '../src/vehicles.js'
import {vehicleFit} from '../src/coachwork.js'
import {sit} from '../src/seating.js'
import {withinReach} from '../src/vicinity.js'
import {GRID,SIZE,HALF,tile,tileAt,centerBox,centroid,dist2,dist,add,normal,segDist2,inside,inShape} from '../src/geo.js'

test('a mainline turnout retains all three destinations in the sector and inspector',()=>{
  const w=new World('Survey-f1e9cef3'),p=[11142601.1846,3132610.4105]
  const d=new Land(w).generate(...p.map(tile),0)
  const at=d.features.filter(f=>f.tags.railway==='switch'&&dist(f.p[0],p)<.01)
  assert.equal(at.length,1)
  assert.equal(new Set(at[0].mainline).size,3)
  const branches=d.features.filter(f=>f.tags.railway==='rail'&&f.p.some(q=>dist(q,p)<.01))
  assert.equal(branches.length,4)
  const info=inspect(w,p).features.find(f=>f.id===at[0].id)
  assert.equal(info.name,'Railway switch · 3 routes')
  assert.ok(d.near.data.every(Number.isFinite))
})

test('surveyed motorway pairs and village approaches keep their local refs through sector crops',()=>{
  for(const [seed,locations] of [
    ['Survey-30e5e8e6',[
      [-13612.879,-200141.670,'A360'],[79762.526,-103545.073,'A82'],
      [-134248.183,-193568.501,'A56'],[8493.615,-139009.134,'A369']
    ]],
    ['Survey-d0b1ae84',[
      [-2264873.28,-18080684.92,'MDR 317'],[-2265374.13,-18080943.42,'MDR 741'],
      [-2264255.35,-18079624.89,'MDR 749'],[-2263425.20,-18081497.31,'NH 2']
    ]]
  ]){
    const w=new World(seed)
    for(const [x,y,ref] of locations){
      const p=[x,y],fs=w.query(centerBox(p,140),18,{roadsOnly:true})
      assert.ok(mapRecords(fs,centerBox(p,32)).some(f=>f.tags.ref===ref),ref)
    }
  }
})

test('survey clearings and glacial coasts survive both the map crop and the playable sector',()=>{
  for(const [seed,p,r,z,key,value,conflict] of [
    ['Survey-eb6e8bb1',[419319.264,18169192.703],860,14,'landuse','meadow','wood'],
    ['Survey-5a3c394a',[-16312668.348,-22073212.806],50000,4,'water','sea','glacier']
  ]){
    const w=new World(seed)
    const overview=mapRecords(w.query(centerBox(p,r),z),centerBox(p,128))
    const sector=new Land(w).generate(...p.map(tile),0)
    for(const fs of [overview,sector.features]){
      const at=fs.filter(f=>f.kind==='area'&&inShape(p,f))
      assert.ok(at.some(f=>f.tags[key]===value),seed+' lost '+value)
      assert.ok(!at.some(f=>f.tags.natural===conflict),seed+' overlaps '+conflict)
    }
  }
})

test('hillside foundation grading keeps the Prince Road parking lane driveable',()=>{
  const w=new World('Hollow-18PWFT0'),p=[-3721060.746,8772977.891]
  const g=new Game(chooseSpawn(w,1,p),{mode:'explore'})
  g.integrate(new Land(w).generate(...p.map(tile),0))
  const v=Object.values(g.vehicles).find(v=>dist(v.p,p)<.01)
  assert(v)
  suspension(g.space,v,vehicleFit[v.model])
  assert(Math.abs(v.bank)<.065)
  assert(Math.abs(v.ride)<.028)
  const f=g.space.nearby(p,'fixtures',25).find(f=>f.type==='seat'&&!f.room)
  const bag=g.space.nearby(p,'containers',25).find(obj=>obj.id===f.id+'/lost')
  assert(f&&bag&&dist(bag.p,f.p)>1.12)
  const side=normal(f.front),check=(x,z,h=0)=>g.space.solid(add(add(f.p,side,x),f.front,z),f.floor+h,.04)
  // The sign and shelter now straddle a clear boarding pad. Check both
  // at chest height where each obstruction must actually stop a walker.
  assert(check(-3.77,0,1.15)&&check(0,-.54,1.15),'pole and glazing')
  for(const z of [-.36,0,.36])assert(!check(-2.6,z,1.15),'boarding pad')
  assert(check(0,.1)&&!check(0,.1,.58)&&check(0,-.2,.58),'seat and backrest')
  assert(!check(1.62,.72)&&check(1.25,0),'clear path around the bag')
  g.p=add(f.p,f.front,1.04);g.y=g.space.height(g.p)
  assert(withinReach(g,bag))
  assert(sit(g,f))
})
test('the shop sign, windows, furniture and save recovery use the actual parcel',()=>{
  const w=new World('Hollow-18PWFT0'),p=[-3721058.57574,8773134.6031]
  const d=new Land(w).generate(...p.map(tile),0),space=new Space()
  space.add(d)
  const room=space.room(p)
  assert.equal(room.name,'35 Kirkbridge Close')
  assert(d.labels.some(a=>a.text===room.name))
  assert(!d.labels.some(a=>a.text==='Kirkbridge Close'))
  assert(d.glass.indices.length>120)
  assert(d.glass.data.every(Number.isFinite))
  assert(room.bays.length>14)
  assert.equal(room.workplace.kind,'auto')
  assert(room.luminaires.filter(l=>l.kind==='panel').length>3)
  const shelf=room.fittings.find(f=>f.type==='bookcase')
  assert(shelf)
  assert(!shelf.model,'the workshop now builds the shelves in its own room mesh')
  const recovered=space.resolveFurnishings(shelf.p)
  assert(dist(shelf.p,recovered)>.5)
  assert.equal(space.room(recovered),room)
  assert(!space.solid(recovered,room.y,.32))
  assert.deepEqual(space.resolveFurnishings(recovered),recovered)
  const door=d.doors.find(t=>t.id===room.id)
  space.open.add(room.id)
  for(let k=1;k<12;k++)assert(!space.solid(add(door.p,door.out,-k*.24),room.y,.32))
})

test('survivor nonce changes the starting settlement independently of world seed',()=>{
  const w=new World('Hollow-18PWFT0')
  const a=chooseSpawn(w,47),b=chooseSpawn(w,33)
  assert.notEqual(a.town,b.town)
  assert(dist(a.p,b.p)>10000)
  for(const s of [a,b]){
    assert(!s.terrain.ocean&&!s.terrain.water)
    assert(validLand(s.p,w.query(centerBox(s.p,20),19)))
    assert(dist(s.p,w.home.p)>1000)
  }
  assert.deepEqual(chooseSpawn(w,47),a)
})
test('world coordinates remain in Elsewhere metres after clipping, including holes',()=>{
  const ps=[[-16,-19],[17,-19],[17,18],[-16,18]]
  const holes=[[[-2,-1],[2,-1],[2,1],[-2,1]]]
  const fs=[{id:'land',kind:'area',box:[-16,-19,17,18],p:ps,holes,tags:{natural:'water'}},
    {id:'way',kind:'line',box:[-20,-2,21,3],p:[[-20,-2],[0,0],[21,3]],tags:{highway:'footway'}}]
  const [f,g]=mapRecords(fs,[-5,-5,5,5])
  assert(f.p.every(q=>inside(q,[-5,-5,5,5])))
  assert(inShape([3,0],f));assert(!inShape([0,0],f));assert.deepEqual(f.holes,holes)
  assert(f.id==='land'&&g.id==='way')
  assert.deepEqual(g.p[1],[0,0])
  assert(segDist2(g.p[0],fs[1].p[0],fs[1].p[1])<1e-13)
  assert(segDist2(g.p.at(-1),fs[1].p[1],fs[1].p[2])<1e-13)
})
test('tiles align to native zoom 19 features, streets, doorways and conditioned terrain',()=>{
  for(const [seed,point] of [['Hollow-18PWFT0',[-3720922.7,8773095.3]],['Ember-Field'],['Wren-94']]){
    const w=new World(seed),s=chooseSpawn(w,47,point),land=new Land(w),space=new Space()
    const [i,j]=s.p.map(tile)
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const d=land.generate(i+dx,j+dz)
      for(const band of [d.base,d.near]){
        assert(band.data.every(Number.isFinite),seed+' non-finite mesh data')
        assert(band.indices.every(k=>k<band.data.length/10))
      }
      delete d.base;delete d.near;space.add(d)
    }
    const d=space.get(s.p),east=space.sectors.get((i+1)+':'+j),south=space.sectors.get(i+':'+(j+1))
    for(let k=0;k<=GRID;k++){
      assert.equal(d.heights[GRID+k*(GRID+1)],east.heights[k*(GRID+1)])
      assert.equal(d.heights[k+(GRID+1)*GRID],south.heights[k])
    }
    // Include the centre of a highway whose shoulder reaches this tile.
    const fs=w.query(centerBox(d.origin,HALF+12),19)
    const records=new Map(fs.map(f=>[f.id,f]))
    const plots=fs.filter(f=>f.kind==='area'&&f.tags.building&&tileAt(centroid(f.p))===d.key)
    assert(plots.length>2)
    assert.deepEqual(d.rooms.map(o=>o.id).sort(),plots.map(f=>f.id).sort())
    for(const f of plots){
      const room=d.rooms.find(t=>t.id===f.id)
      assert.deepEqual(room.p,f.p)
      for(const p of [...f.p,room.door,centroid(f.p)])
        assert(space.height(p)<room.y+.001,'ground above plot '+f.id)
      if(room.fittings){
        const batch=roomBatch(room)
        assert(batch.data.every(Number.isFinite))
        assert(room.fittings.every(b=>inShape(b.p,room)))
      }
    }
    let samples=0
    for(const rec of d.features){
      const src=records.get(rec.id)
      if(rec.kind==='point'){
        assert(src);assert.deepEqual(src.p,rec.p);assert.deepEqual(rec.tags,src.tags)
      }else if(rec.kind==='line'&&rec.tags.highway){
        assert(src)
        assert.deepEqual(src.tags,rec.tags)
        for(const p of rec.p){
          assert(src.p.some((a,k)=>k&&segDist2(p,src.p[k-1],a)<.000001))
          samples++
        }
      }
    }
    assert(samples>2)
    assert(!space.water(s.p))
    assert(space.road(s.p).d<6.5)
    assert(d.doors.length>0)
    let entered=0
    for(const door of d.doors){
      const start=add(door.p,door.out,1),end=add(door.p,door.out,-1)
      assert(space.cast(start,door.y+1,end,door.y+1,.04)<.95)
      space.open.add(door.id)
      if(space.solid(start,space.height(start),.32))continue
      const pos=space.move(start,door.out.map(n=>-n*2),door.y)
      if(space.room(pos)?.id===(door.roller?door.room:door.id))entered++
    }
    assert(entered/d.doors.length>.8,seed+' doors entered '+entered+'/'+d.doors.length)
  }
})
test('the Elsewhere atlas and the playable junction at Green Lane agree',()=>{
  const seed='Hollow-18PWFT0',p=[-3720922.7,8773095.3]
  const w=new World(seed)
  const s=chooseSpawn(w,1,p)
  assert.equal(s.town,'Wrenwall')
  const g=new Game({...s,seed},{mode:'explore'})
  const land=new Land(w)
  g.integrate(land.generate(...p.map(tile)))
  g.readyAtSpawn(false,true)
  assert.equal(g.street,'Green Lane')
  assert(dist(g.p,p)<1)
  const door=g.space.nearby(p,'doors',42).find(d=>d.name==='79 Glenstead Close')
  assert(door)
  const native=w.query(centerBox(door.p,2),19).find(f=>f.tags.entrance&&f.id.startsWith(door.id+'/'))
  assert(native);assert(dist(native.p[0],door.p)<.01)
  const r=route(w,p,door.p,{mode:'walk',buffer:500,maxSnap:160})
  assert(r.p.length>=2)
  const details=inspect(w,[-3720927.22,8773068.84])
  assert.equal(details.features[0].name,door.name)
  assert.equal(details.lot.area,667)
  assert.equal(details.country,'Eastland')
  assert.equal(details.region,'Southern terraces')
  assert.equal(details.language,'English')
})
test('navigation uses forward bends and recovers off-route users',()=>{
  const path=[[0,0],[0,-46],[-30,-46],[-30,-84]]
  const ahead=new Navigation(path)
  const a=ahead.guide([0,-1])
  assert.equal(a.title,'Left');assert.equal(a.metres,45);assert.equal(a.remaining,113)
  assert.equal(ahead.guide([-10,-46]).title,'Right')
  assert.equal(ahead.guide([-30,-65]).title,'Destination')
  assert.equal(ahead.guide([30,-36]).title,'Rejoin route')
})
test('the open ocean is swimmable, with bridges kept walkable',()=>{
  const w=new World('Harbour'),p=[-220384,5900000],a=new Space()
  const d=new Land(w).generate(...p.map(tile))
  assert(w.terrainAt(...p).ocean)
  a.add(d)
  assert(a.water(p))
  d.waterAccess.push({p:[add(p,[1,0],-4),add(p,[1,0],4)],tags:{highway:'residential',bridge:'yes'}})
  assert(!a.water(p))
})

