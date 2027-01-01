import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,basis,centerBox,dist,dist2,hash,lerp,normal,tile} from '../src/geo.js'
import {tapReach} from '../src/household.js'
import {motorSite} from '../src/motor-sites.js'
import {fringeSkyline} from '../src/outskirts/horizon.js'
import {contents} from '../src/stock/supplies.js'
import {T} from '../src/surfaces.js'
import {fence} from '../src/outskirts/site.js'
import {benches} from '../src/outskirts/quarry.js'

const w=new World('Sorrel-1UOCYIS'),land=new Land(w)
function parcel(kind,p,world=w,terrain=land){
  const features=world.query(centerBox(p,72),19)
  const yard=features.find(f=>f.fringe?.part==='yard'&&f.fringe.kind===kind&&dist(p,f.fringe.centre)<1)
  assert.ok(yard,kind+' near '+p)
  const g=yard.fringe,fs=features.filter(f=>f.fringe?.id===g.id)
  const space=new Space(),sectors=[]
  for(const a of fs.flatMap(f=>f.p))if(!space.get(a)){
    const d=terrain.generate(...a.map(tile),0,'survival','full')
    space.add(d)
    sectors.push(d)
  }
  const records=key=>sectors.flatMap(d=>d[key]).filter(r=>r.id?.startsWith(g.id+'/'))
  assert.ok(space.get(g.centre).features.some(f=>f.fringe?.id===g.id))
  const clear=(p,r=.36)=>!space.solid(p,space.ground(p),r,1.77)
  return {g,q:basis(g.centre,g.u),fs,space,sectors,records,clear}
}

test('chain link follows sloping contact points and leaves the missing bay physically open',()=>{
  const panels=[],contacts=[],poles=[]
  const batch={pole(p){poles.push(p)},beam(){},quad(...args){panels.push(args)}}
  const tile={owns:()=>true,h:p=>14+p[0]*.12,solid:(...args)=>contacts.push(args)}
  const fenceRun={tile,m:batch,n:batch,kind:'depot',s:4819}
  fence(fenceRun,[0,0],[12,0],true,1)
  assert.equal(poles.length,5)
  assert.deepEqual(contacts.map(([a,b])=>[a[0],b[0]]),[[0,3],[6,9],[9,12]])
  assert.equal(panels.length,contacts.length)
  for(const [i,[a,b,c,d,,material,w,h]] of panels.entries()){
    const [left,right,floor,height]=contacts[i]
    assert.equal(material,T.chainLink)
    assert.equal(w,dist(left,right))
    assert.equal(h,1.91)
    assert.deepEqual([a[0],a[2]],left)
    assert.deepEqual([b[0],b[2]],right)
    assert.ok(a[1]>=floor&&c[1]<=floor+height&&a[1]===tile.h(left)&&b[1]===tile.h(right))
    assert.equal(d[1],a[1]+h)
    assert.equal(c[1],b[1]+h)
  }
})

test('quarry benches share their broken skyline with collision on either side of a sector cut',()=>{
  const origin=[13.4,27],u=[.8,.6],fs=[{id:'cut',fringe:{part:'yard',kind:'quarry',centre:origin,u}}]
  const inspect=seed=>{
    const a=[],indices=[]
    fringeSkyline(fs,origin,()=>12,(x,y,z)=>a.push([x,y,z])-1,indices,1024,seed)
    assert.ok(indices.length&&indices.every(i=>a[i]?.every(Number.isFinite)))
    assert.ok(a.length<200)
    const ledges=a.filter(p=>p[1]>12)
    assert.ok(new Set(ledges.map(p=>p[1])).size>=8,'individual blasted benches')
    const faces=[],contacts=[],caps=[]
    const tile={h:()=>12,solid:(...args)=>contacts.push(args)}
    const g={q:basis(origin,u),tile,s:hash('cut',seed),m:{quad:(...v)=>faces.push(v),tri:(a,p,b)=>caps.push(a,p,b)},n:{pole(){}}}
    for(const side of [-1,1]){
      tile.owns=p=>side<0?p[1]<40:p[1]>=40
      benches(g)
    }
    assert.ok(contacts.length>=80&&contacts.length<140)
    const foot=faces.filter(([a])=>a[1]<12)
    assert.equal(foot.length,contacts.length)
    for(const [left,right,low,h] of contacts){
      assert.ok(foot.some(([a,,,b])=>dist(left,[a[0],a[2]])<1e-6&&dist(right,[b[0],b[2]])<1e-6))
      assert.ok(low<12&&h>1)
    }
    const crowns=faces.flatMap(f=>f.slice(0,4)).concat(caps)
    for(const [x,y,z] of ledges)assert.ok(crowns.some(p=>Math.hypot(p[0]-origin[0]-x,p[1]-y,p[2]-origin[1]-z)<1e-6))
    return a
  }
  assert.deepEqual(inspect(87),inspect(87))
  assert.notDeepEqual(inspect(194),inspect(87))
})

test('the Sorrel pump and tower are solid, have usable water and a single stash across sector seams',()=>{
  for(const [kind,p] of [['water',[5191523,-9859474]],['well',[5191566,-9859988]]]){
    const {g,q,space,records,clear}=parcel(kind,p)
    const taps=records('fixtures').filter(f=>f.type==='water')
    assert.equal(taps.length,1)
    assert.equal(records('containers').length,1)
    const at=add(taps[0].p,normal(g.u),-1.33)
    assert.ok(clear(at)&&tapReach({space,p:at,y:space.ground(at)},taps[0]))
    assert.ok(!clear(q(3,3)))
  }
})

test('Sorrel road gates and doors stay passable, and the petrol stop contains actual pumps',()=>{
  for(const [kind,p,count] of [['homes',[5191755,-9859866],3],['fuel',[5191374,-9847948],1]]){
    const {fs,space,records,clear}=parcel(kind,p)
    const lane=fs.find(f=>f.fringe.part==='lane')
    assert.ok(lane)
    const [a,b]=lane.p
    for(let i=0;i<=12;i++)assert.ok(clear(lerp(a,b,i/12),1.08),kind+' drive '+i)
    assert.equal(records('rooms').length,count)
    assert.equal(records('doors').length,count)
    for(const r of records('rooms')){
      const door=fs.find(f=>f.id===r.id+'/door').p[0]
      assert.ok(dist(r.door,door)<.02)
      assert.ok(records('containers').some(c=>c.room===r.id))
      space.open.add(r.id)
      assert.ok(!space.solid(door,r.y,.32,1.77))
    }
    if(kind==='fuel'){
      const station=motorSite(fs.find(f=>f.fringe.part==='forecourt'))
      assert.equal(records('fixtures').filter(f=>f.station===station.id).length,2)
    }
  }
})

test('the relay keeps its silhouette and identical detail on late and full passes',()=>{
  const {g,fs,space,records}=parcel('relay',[5191146,-9848832])
  const pin=fs.find(f=>f.fringe.part==='tower'),p=pin.p[0]
  assert.equal(records('containers').find(c=>c.id===g.id+'/service').kind,'parts')
  const d=space.get(p),[i,j]=p.map(tile)
  const coarse=land.generate(i,j,0,'survival','coarse')
  const replay=land.generate(i,j,0,'survival','near')
  assert.deepEqual(coarse.base,d.base)
  assert.deepEqual(replay,d.near)
  assert.ok(replay.data.every(Number.isFinite))
  assert.ok(d.base.data.length<5000*10)
  for(const res of [0,1024]){
    const points=[],indices=[]
    fringeSkyline(fs,p,()=>10,(x,y,z)=>points.push([x,y,z])-1,indices,res)
    assert.equal(Math.max(...points.map(a=>a[1])),10+Number(pin.tags.height))
    assert.ok(points.length<48&&indices.length&&indices.every(i=>points[i]))
  }
})

// Check the connected component of the gate, not just an empty point
// beside a chest. Sample below a player's diameter through the compound.
function reachable({g,q,clear,space},target){
  const first=4-g.d/2,step=.61,seen=new Set(),queue=[[0,0]]
  for(const [x,z] of queue){
    const dx=x*step,dz=first+z*step
    if(Math.abs(dx)>g.w/2||Math.abs(dz)>g.d/2)continue
    const p=q(dx,dz)
    if(!clear(p,.32))continue
    if(dist2(p,target.p)<1.58**2&&space.cast(p,space.ground(p)+1.17,target.p,target.y+.29,.018)>.98)return true
    for(const [nx,nz] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
      const key=nx*256+nz
      if(seen.has(key))continue
      seen.add(key)
      queue.push([nx,nz])
    }
  }
  return false
}

test('outlying compounds have reachable, useful stock in the actual collision world',()=>{
  for(const [kind,x,z,key] of [
    ['camp',5191511,-9859176,'food'],['ruin',5191255,-9859793,'keepsakes'],
    ['quarry',5191433,-9859149,'survey'],['salvage',5191826,-9859667,'sort'],
    ['works',5192012,-9860077,'crew'],['depot',5191967,-9859827,'dispatch'],
    ['layby',5191016,-9848907,'supplies'],['shop',5193449,-9857838,'drop']
  ]){
    const site=parcel(kind,[x,z])
    const stock=site.records('containers').filter(c=>c.id===site.g.id+'/'+key)
    assert.equal(stock.length,1,kind)
    assert.ok(Object.keys(contents(stock[0].id,stock[0].kind,w.s)).length,kind)
    assert.ok(reachable(site,stock[0]),kind)
    assert.ok(!site.records('containers').some(c=>c.id.includes('/yard/')),kind)
  }
})

test('a distant relay keeps the open steel frame and height of the playable mast',()=>{
  const origin=[1253,-777],u=[.8,-.6]
  const tower={fringe:{part:'tower',kind:'relay',u},tags:{height:'42'},p:[origin]}
  const v=[],indices=[]
  fringeSkyline([tower],origin,()=>17,(x,y,z)=>v.push([x,y,z])-1,indices,1024,3)
  assert.equal(Math.max(...v.map(p=>p[1])),59)
  assert.ok(v.length<48&&indices.length>0)
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=indices.slice(i,i+3).map(j=>v[j])
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const x=c[0]-a[0],y=c[1]-a[1],z=c[2]-a[2]
    const area=.5*Math.hypot(dy*z-dz*y,dz*x-dx*z,dx*y-dy*x)
    assert.ok(area>0&&area<2,'oversized solid relay face in m²: '+area)
  }
})
