import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Triangle,Vector3} from 'three'
import {STRIDE} from '../src/mesh.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {basis,dist,lerp,sub,unit} from '../src/geo.js'
import {hasAnnex} from '../src/underworld-annex.js'

let survey
function northwick(){
  return survey??=new Land(new World('Halcyon')).generate(0,0,0,'survival')
}

test('the refuge doorway is clear of hanging ribs at face height on both sides of the threshold',()=>{
  const d=northwick(),s=d.metroStops.find(s=>s.name==='Northwick')
  assert.ok(hasAnnex(s))
  const [ux,uz]=unit(sub(s.centre,s.entry)),y=s.y+6.3
  // Project real mesh triangles into hall coordinates. The door spans
  // x=17.2..19.3 at z=-3. Leave the side pipes and jambs out of the aisle.
  const aisle=new Box3(new Vector3(17.45,1.1,-4.35),new Vector3(19.05,1.93,-2.55))
  const face=new Triangle()
  const local=(p,data,i)=>{
    const x=data[i]+d.origin[0]-s.centre[0],z=data[i+2]+d.origin[1]-s.centre[1]
    p.set(x*ux+z*uz,data[i+1]-y,z*ux-x*uz)
  }
  for(const layer of ['base','near','glass']){
    const {data,indices}=d[layer]
    for(let i=0;i<indices.length;i+=3){
      local(face.a,data,indices[i]*STRIDE)
      local(face.b,data,indices[i+1]*STRIDE)
      local(face.c,data,indices[i+2]*STRIDE)
      if(aisle.intersectsTriangle(face))assert.fail(layer+' triangle hangs in the doorway at '+face.a.toArray())
    }
  }
})

test('a concealed shelter behind the hall is blocked by a real door and both caches are reachable',()=>{
  const sector=northwick(),space=new Space()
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
