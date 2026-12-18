import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {basis,dist,lerp,sub,unit} from '../src/geo.js'
import {hasAnnex} from '../src/underworld-annex.js'

test('a concealed shelter behind the hall is blocked by a real door and both caches are reachable',()=>{
  const land=new Land(new World('Halcyon')),space=new Space()
  const sector=land.generate(0,0,0,'survival')
  space.add(sector)
  const s=sector.metroStops.find(s=>s.name==='Northwick')
  assert.ok(hasAnnex(s))
  const door=sector.doors.find(d=>d.id===s.id+'/refuge')
  assert.ok(door&&door.metro)
  const q=basis(s.centre,unit(sub(s.centre,s.entry))),y=s.y+6.3
  assert.ok(space.project(q(10.5,5.66),y+1.3,q(16,5.66),y+1.3)<.91)
  space.open.add(door.id)
  assert.equal(space.project(q(10.5,5.66),y+1.3,q(16,5.66),y+1.3),1)
  assert.ok(space.project(q(11,5.66),y+1.3,q(30,-6),y+1.3)<.4,'caches hidden behind the bend')
  const caches=sector.containers.filter(c=>[q(31.5,-4.5),q(31.5,-6.6)].some(p=>dist(c.p,p)<.01))
  assert.equal(caches.length,2)
  for(const c of caches){
    let p=q(7.2,5.66)
    for(const target of [q(18.25,5.66),q(18.25,-5.55),q(30,-5.55),c.p]){
      const a=p
      for(let j=1;j<=110;j++){
        const next=lerp(a,target,j/110)
        p=space.move(p,sub(next,p),y,.34,1.7)
        assert.ok(dist(next,p)<.01,'blocked at '+next)
        assert.ok(Math.abs(space.ground(p,y)-y)<.01)
      }
    }
  }
  const guards=sector.spawns.filter(z=>z.metro===s.id&&z.dormant&&dist(z.p,q(26,-5.5))<7)
  assert.ok(guards.length>=5)
  assert.ok(guards.every(z=>!space.solid(z.p,z.y,.33,1.74)))
  assert.ok(!space.metro(q(32,-5),s.ground))
})
