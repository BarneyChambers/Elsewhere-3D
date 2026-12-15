import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {campusWalk} from '../Elsewhere/src/university.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {inspect} from '../src/inspection.js'
import {panorama} from '../src/panorama.js'
import {STRIDE} from '../src/mesh.js'
import {add,dist,length,lerp,normal,tile} from '../src/geo.js'

const w=new World('Halcyon'),site=w.university(),land=new Land(w),space=new Space()
function load(p){
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  return space.get(p)
}

test('the campus has matching thresholds, floor uses and searchable rooms on every storey',()=>{
  const layouts={senate:'office',library:'library',science:'classroom',arts:'classroom',engineering:'workshop',
    theatre:'lecture',research:'laboratory',union:'dining',dining:'dining',pavilion:'changing'}
  for(const f of site.buildings){
    const {centre,role,door,code}=f.campus,d=load(centre)
    load(door)
    const room=space.room(centre)
    assert.equal(room.id,f.id)
    assert.equal(room.y,f.structure.start)
    assert.ok(dist(room.door,door)<.01)
    assert.ok(Math.abs(room.y-space.height(door))<.12)
    assert.equal(room.stairs.levels,Number(f.tags['building:levels']))
    assert.ok(d.labels.some(t=>t.text.startsWith(code+' ')&&t.text.endsWith(f.tags.name)))
    assert.ok(d.features.some(g=>g.id===f.id&&g.campus.code===code))
    for(let level=0;level<room.stairs.levels;level++){
      const floor=space.level(room,level)
      if(role==='residence'){
        assert.ok(['shared','lodgings'].includes(floor.layout))
        assert.ok(floor.fittings.some(a=>a.type==='bed'))
      }else{
        assert.equal(floor.layout,role==='science'&&level?'laboratory':layouts[role])
        assert.equal(floor.store,false)
      }
      const stock=level?floor:d
      assert.ok(stock.containers.some(c=>c.room===floor.id))
      if(role==='library')assert.ok(stock.containers.some(c=>c.room===floor.id&&c.fitting==='bookcase'))
      if(role==='theatre')assert.ok(stock.fixtures.some(c=>c.room===floor.id&&c.name==='Take a lecture seat'))
      if(floor.layout==='laboratory')assert.ok(floor.fittings.some(c=>c.type==='bench'))
    }
  }
})

test('every university path, gate and arcade remains passable across sector boundaries',()=>{
  // Load both sides of every seam before checking collisions. A pillar or
  // a door in a neighbouring tile can otherwise make an early check pass.
  for(const f of site.buildings){space.open.add(f.id);load(f.campus.centre)}
  const samples=[]
  for(const f of site.paths){
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i],n=Math.ceil(dist(a,b)*2)
      for(let j=0;j<=n;j++){
        const p=lerp(a,b,j/n)
        load(p)
        samples.push([f,p])
      }
    }
  }
  for(const [f,p] of samples){
    const drive=f.campus.kind==='drive'
    assert.equal(space.water(p),false,f.id)
    assert.equal(space.solid(p,space.height(p),drive?1.27:.35,drive?3.5:1.8),false,f.id)
  }
  for(const g of site.gates){
    const {u,span}=g.feature.campus,p=g.feature.p[0]
    assert.ok(load(p).labels.some(l=>l.text===g.name))
    for(const side of [-1,1]){
      const q=add(p,normal(u),side*span/2)
      assert.ok(space.solid(q,space.height(q),.75))
    }
  }
  for(const f of site.paths.filter(f=>f.campus.canopy)){
    for(const {p,eaves} of f.campus.canopy.piers){
      assert.ok(space.solid(p,eaves-.27,.33,.75))
      assert.ok(!space.solid(p,space.height(p),.41,2.3))
    }
  }
})

test('inspecting the library returns the atlas walk from each gate',()=>{
  const library=site.buildings.find(f=>f.campus.role==='library')
  const details=inspect(w,library.campus.door).campus
  assert.equal(details.code,library.tags.ref)
  assert.equal(details.ground,w.groundAt(...library.campus.door))
  assert.equal(details.circuit,length(site.track.p))
  assert.deepEqual(details.walks,site.gates.map(g=>({
    gate:g.feature.tags.name,metres:campusWalk(site,library,g).metres
  })).sort((a,b)=>a.metres-b.metres))
  assert.ok(details.walks.at(-1).metres>details.walks[0].metres*2)
})

test('the distant clock reaches the same surveyed height as the four near spires',()=>{
  const senate=site.buildings.find(f=>f.campus.clock),{centre,clock}=senate.campus
  const top=(a,stride,origin)=>{
    let h=-Infinity
    for(let i=0;i<a.length;i+=stride){
      if(Math.abs(a[i]+origin[0]-centre[0])<5&&Math.abs(a[i+2]+origin[1]-centre[1])<5)h=Math.max(a[i+1],h)
    }
    return h
  }
  const d=load(centre),far=panorama(land,centre,0)
  assert.ok(Math.abs(top(d.base.data,STRIDE,d.origin)-clock.top)<.01)
  assert.ok(Math.abs(top(far.position,3,far.origin)-clock.top)<.01)
  assert.equal(inspect(w,centre).campus.clock,clock.top)
})

test('pavement furniture cannot obstruct the path from Whitby’s sports gate to the street',()=>{
  const world=new World('Whitby'),land=new Land(world),space=new Space()
  const {p}=world.university().paths.find(f=>f.id.endsWith('/gate-sports'))
  const [i,j]=p[0].map(tile)
  for(const x of [i-1,i,i+1])for(const y of [j-1,j,j+1])space.add(land.generate(x,y,0))
  for(let k=0;k<=60;k++){
    const q=lerp(p[0],p[1],k/60)
    assert.ok(!space.solid(q,space.height(q),.35))
  }
})
