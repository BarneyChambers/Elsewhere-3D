import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {add,centerBox,dist,GRID,inside,lane,lerp,segDist2,tile} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

test('the Ash waterfront market, shop approaches and intersecting streets share a walkable grade',()=>{
  const seed='Ash-JHQNUG',p=[-10684138.9,909846.6]
  const w=new World(seed),land=new Land(w),space=new Space()
  const [i,j]=p.map(tile)
  const tiles=[[i,j],[i-1,j],[i,j+1],[i-1,j+1]].map(([a,b])=>land.generate(a,b,0))
  for(const t of tiles)space.add(t)
  const area=centerBox([-10684170,909859],54)
  let roads=0,walks=0,entries=0,posts=0,stalls=0
  for(const t of tiles){
    for(const f of t.features){
      if(f.kind!=='line'||!f.tags.highway||f.tags.bridge||f.tags.tunnel)continue
      const road=lane(f.tags)
      if(!road&&f.tags.highway!=='footway')continue
      for(let k=1;k<f.p.length;k++){
        const a=f.p[k-1],b=f.p[k],d=dist(a,b)
        for(let s=0;s+1<=d;s++){
          const x=lerp(a,b,s/d),y=lerp(a,b,(s+1)/d)
          if(!inside(x,area))continue
          const rise=Math.abs(space.height(x)-space.height(y))
          assert.ok(rise<(road?.09:.19),f.id+' rises '+rise+' m in one metre')
          if(road)roads++
          else walks++
        }
      }
    }
    for(const door of t.doors){
      if(!inside(door.p,area))continue
      const step=add(door.p,door.out,1)
      assert.ok(Math.abs(space.height(step)-door.y)<.2,door.id)
      space.open.add(door.id)
      const end=space.move(step,door.out.map(n=>-n*2),door.y)
      if(space.room(end)?.id===(door.room??door.id))entries++
    }
    stalls+=t.containers.filter(c=>c.court&&c.counter&&inside(c.p,area)).length
    // Each canopy has four narrow poles on wider stone feet. The poles
    // start 21 cm above the stall datum and must meet their bases exactly.
    const feet=new Map(t.solids.filter(s=>s.h===.39&&s.r===.16).map(s=>[s.a,s]))
    for(const s of t.solids){
      if(s.h!==2.55||s.r!==.056||!inside(s.a,area))continue
      const foot=feet.get(s.a),grade=space.height(s.a)
      assert.ok(foot&&Math.abs(foot.y+foot.h-s.y)<1e-6)
      assert.ok(foot.y<=grade&&grade<s.y)
      assert.ok(Math.abs(grade-(s.y-.21))<.18)
      posts++
    }
  }
  assert.ok(roads>100&&walks>80&&entries>=4&&posts>=12)
  assert.equal(posts,stalls*4)
  const [a,b,c,d]=tiles,stride=GRID+1
  for(let k=0;k<=GRID;k++){
    assert.equal(a.heights[k*stride],b.heights[k*stride+GRID])
    assert.equal(c.heights[k*stride],d.heights[k*stride+GRID])
    assert.equal(a.heights[GRID*stride+k],c.heights[k])
    assert.equal(b.heights[GRID*stride+k],d.heights[k])
  }
  const reverse=new Land(new World(seed))
  reverse.generate(i-1,j+1,0)
  assert.deepEqual(reverse.generate(i,j,0).heights,a.heights)
})

for(const [seed,i,j,name] of [
  ['Survey-d8257a483bd4',-795,1535,'Малиново'],
  ['Survey-93f5637f3347',-1584,-1648,'Северовка']
]){
  test(name+' has a dry road into town and a working shop door near the landing',()=>{
    const w=new World(seed),town=site(w,1,i,j),land=new Land(w),space=new Space()
    assert.equal(town.name,name)
    const box=centerBox(town.p,285),prefix=town.id+'/'
    const street=w.query(box,13,{roadsOnly:true}).find(f=>f.id===prefix+'harbour/0')
    assert.equal(street?.tags.highway,'tertiary')
    const [a,b]=street.p
    const edge=land.generate(...a.map(tile),0)
    space.add(edge)
    // The sector clips the far end to its halo. Compare the actual shared segment.
    const [start,endPoint]=edge.features.find(f=>f.id===street.id).p
    assert.deepEqual(start,a)
    assert.ok(dist(start,endPoint)>50&&segDist2(endPoint,a,b)<1e-8)
    const length=dist(a,b)
    for(let m=0;m<50;m++){
      const p=lerp(a,b,m/length),q=lerp(a,b,(m+1)/length),y=space.height(p)
      assert.ok(space.get(q)&&space.road(p)&&!space.water(p))
      assert.ok(!space.solid(p,y,.4,1.8)&&Math.abs(space.height(q)-y)<.09)
    }

    const centre=land.generate(...town.p.map(tile),0)
    space.add(centre)
    const ids=new Set(w.query(box,19).filter(f=>f.id.startsWith(prefix)&&f.id.endsWith('/business'))
      .map(f=>f.id.slice(0,-'/business'.length)))
    const door=centre.doors.filter(d=>ids.has(d.room??d.id)&&space.get(add(d.p,d.out,1)))
      .sort((a,b)=>dist(a.p,town.p)-dist(b.p,town.p))[0]
    assert.ok(door&&dist(door.p,town.p)<110)
    const outside=add(door.p,door.out,1)
    assert.ok(!space.water(outside)&&Math.abs(space.height(outside)-door.y)<.2)
    space.open.add(door.id)
    const end=space.move(outside,door.out.map(n=>-n*2),door.y)
    assert.equal(space.room(end)?.id,door.room??door.id)
  })
}
