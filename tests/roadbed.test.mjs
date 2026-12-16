import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {tile,surface,centerBox,dist,sub,unit,normal,add,along,GRID,linedRoute,vergeWalk} from '../src/geo.js'
import {mats,resolveSurface,groundInk} from '../src/ground.js'
import {roadContact} from '../src/road-grip.js'

test('Sable keeps the town approaches drivable and clears the empty hairpin across a sector seam',()=>{
  const w=new World('Sable-15INVYF'),land=new Land(w),space=new Space()
  const tip=[8496621.69,-11855311.86],[i,j]=tip.map(tile)
  for(const z of [j,j+1]){
    const sector=land.generate(i,z,0)
    space.add(sector)
    assert.equal(sector.roads.length,0,sector.key)
    assert.ok(!sector.solids.some(s=>s.lamp),sector.key)
  }
  assert.equal(roadContact(space,tip,false,false).name,'grass')

  // Sample just inside each surviving approach using the atlas routing geometry.
  const roads=w.query(centerBox(tip,900),13,{roadsOnly:true})
  for(const id of ['p1/541/-755/spine/0','p1/541/-755/spine/1']){
    const road=roads.find(f=>f.id===id)
    assert.ok(road,id)
    const p=along(road.p,35)
    space.add(land.generate(...p.map(tile),0))
    assert.equal(space.road(p)?.feature.id,id)
    assert.equal(roadContact(space,p,false,false).name,'asphalt')
  }
})

test('Castilete stays at street level through both hillside junctions and across sectors',()=>{
  const w=new World('Salt-1X5H1H9'),land=new Land(w),space=new Space()
  const box=centerBox([3227714.1,-8911146.8],220)
  const road=w.query(box,19,{roadsOnly:true}).find(f=>f.id==='p2/772/-2132~p2/773/-2132/limit/0')
  const u=unit(sub(road.p.at(-1),road.p[0])),side=normal(u)
  const height=p=>{
    if(!space.get(p))space.add(land.generate(...p.map(tile),0,'explore'))
    return space.height(p)
  }
  for(let s=110;s<=340;s+=2){
    const p=add(road.p[0],u,s),ground=w.groundAt(...p),y=height(p)
    assert.ok(Math.abs(y-ground)<.4,'road height at '+s+' m differs by '+(y-ground))
    assert.ok(Math.abs(space.height(p,y)-y)<.3,'driving surface at '+s+' m')
    for(const k of [-9,9])assert.ok(Math.abs(height(add(p,side,k))-y)<1,'verge at '+s+' m')
  }
})

test('Briar pass keeps its source climb without tilting the road across the hill',()=>{
  const w=new World('Briar-T5MRB6'),land=new Land(w),p=[1356352.6,3167378.3]
  const f=w.query(centerBox(p,265),19).find(f=>f.id==='p2/324/758~p2/325/758/limit/1')
  const path=f.p.filter(q=>dist(p,q)<85)
  assert.equal(path.length,16)
  const [x,z]=p.map(tile)
  const parts=[land.generate(x-1,z,0),land.generate(x,z,0),land.generate(x+1,z,0)]
  const mesh=q=>{
    const t=parts[tile(q[0])-x+1]
    assert.equal(tile(q[1]),z)
    return surface(t.heights,t.origin,...q)
  }
  const range=a=>Math.max(...a)-Math.min(...a)
  const source=path.map(q=>w.terrainAt(...q).elevation)
  assert.equal(range(source),12)
  // The 12 m hillside rise is now slightly eased on the road. Check
  // each deck height against the atlas, including both sector joins.
  const survey=path.map(q=>structureAt(f.structure,q))
  assert(range(survey)>9&&range(survey)<10)
  for(const [i,q] of path.entries())assert(Math.abs(mesh(q)-survey[i])<.12)
  assert(parts.some(t=>t.solids.some(s=>s.fence===.82)))
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],v=normal(unit(sub(b,a)))
    assert(Math.abs(mesh(a)-source[i-1])<2)
    assert(Math.abs(mesh(add(a,v,3))-mesh(add(a,v,-3)))/6<.04)
  }
  for(let i=1;i<parts.length;i++)for(let j=0;j<=GRID;j++){
    const n=j*(GRID+1)
    assert.equal(parts[i-1].heights[n+GRID],parts[i].heights[n])
  }
})

test('road furniture and markings follow the road classification',()=>{
  for(const highway of ['track','residential','service','living_street','footway']){
    const t={highway}
    assert(!linedRoute(t)&&!vergeWalk(t))
  }
  const arterial={highway:'tertiary',maxspeed:'50'}
  assert(linedRoute(arterial)&&vergeWalk(arterial))
  assert(!vergeWalk({...arterial,maxspeed:'60'}))
  assert(!vergeWalk({...arterial,sidewalk:'no'}))
  assert(vergeWalk({highway:'residential',sidewalk:'both'}))
})

test('blended road boundaries cannot turn into water or snow',()=>{
  const res=8,ink=groundInk
  for(const middle of [mats.snow,mats.water,3.4]){
    for(const vertical of [false,true]){
      const data=new Uint8Array(res*res*4)
      for(let i=0;i<res*res;i++){
        const k=vertical?i%res:Math.floor(i/res)
        data.set([ink(k<4?mats.grass:k===4?middle:mats.mud),198,44,255],i*4)
      }
      resolveSurface(data,res)
      for(let k=0;k<data.length;k+=4){
        assert([ink(mats.grass),ink(mats.mud)].includes(data[k]))
        assert.equal(data[k+1],198)
        assert.equal(data[k+2],44)
      }
    }
  }
})

test('a workshop pad at the Green Road junction leaves the tyre track level across the grade',()=>{
  const land=new Land(new World('Hollow-18PWFT0')),space=new Space()
  const p=[-3730086.0991854747,8774031.640534034],u=[.4964854394,.8680450498],side=normal(u)
  const i=tile(p[0]),j=tile(p[1])
  const a=land.generate(i,j,0),b=land.generate(i,j+1,0)
  space.add(a);space.add(b)
  assert.ok(a.roads.some(f=>f.tags.name==='Green Road'))
  for(let offset=-6;offset<22;offset+=.5){
    const q=add(p,u,offset)
    const across=space.height(add(q,side,-.72))-space.height(add(q,side,.72))
    assert.ok(Math.abs(across)<.125,'abrupt camber at '+offset)
  }
  assert.ok(space.height(add(p,u,-5))-space.height(add(p,u,18))>.55)
  for(let x=0;x<=GRID;x++)assert.equal(a.heights[(GRID+1)*GRID+x],b.heights[x])
})

test('Timber Row keeps the atlas rise through a streamed boundary and agrees at every shared vertex',()=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world)
  const x=2239946,z=446727,i=tile(x),j=tile(z)
  const south=land.generate(i,j,0,'explore'),north=land.generate(i,j-1,0,'explore','coarse')
  const n=GRID+1
  for(let k=0;k<n;k++)assert.equal(north.heights[GRID*n+k],south.heights[k])
  const heights=[]
  for(let dz=-128;dz<=32;dz+=8){
    const p=[x,z+dz],t=tile(p[1])===j?south:north
    assert.equal(land.relief.height(...p),world.groundAt(...p))
    const h=surface(t.heights,t.origin,...p)
    assert(Math.abs(h-world.groundAt(...p))<.65)
    heights.push(h)
  }
  const rise=heights.at(-1)-heights[0]
  assert(rise>1.65&&rise<5,'rise '+rise)
})
