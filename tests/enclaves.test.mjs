import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {area,centerBox,segDist2} from '../Elsewhere/src/math.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {tile,add,dist,centroid} from '../src/geo.js'

test('the detached coastal grid in Salt has one set of rooms and every nearby latch opens into its own home',()=>{
  const p=[2284546.699,-5348825.503],[x,z]=p.map(tile)
  const w=new World('Salt-1XQQGTC'),land=new Land(w),space=new Space()
  const rooms=new Map()
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const t=land.generate(x+i,z+j,0)
    for(const r of t.rooms){
      assert(!rooms.has(r.id),r.id)
      rooms.set(r.id,r)
    }
    space.add(t)
  }
  const atlas=w.query(centerBox(p,120),19)
  for(const f of atlas){
    if(f.kind!=='area'||!f.tags.building||dist(p,centroid(f.p))>100)continue
    // Collinear entrance nodes can be omitted from the room mesh.
    const outline=rooms.get(f.id)?.p
    assert(outline,f.id)
    assert(Math.abs(area(outline)-area(f.p))<.001,f.id)
    for(const [from,to] of [[outline,f.p],[f.p,outline]])for(const point of from)
      assert(to.some((v,i)=>segDist2(point,to.at(i-1),v)<1e-6),f.id)
  }
  const doors=space.nearby(p,'doors',100)
  assert(doors.length>25)
  for(const d of doors){
    const a=add(d.p,d.out,1),b=add(d.p,d.out,-1)
    assert(!space.solid(a,space.height(a),.32),d.id)
    assert(space.cast(a,d.y+1,b,d.y+1,.04)<.95,d.id)
    space.open.add(d.id)
    const pos=space.move(a,d.out.map(n=>-n*2),d.y)
    assert.equal(space.room(pos)?.id,d.roller?d.room:d.id)
    space.open.delete(d.id)
  }
})
