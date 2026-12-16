import test from 'node:test'
import assert from 'node:assert/strict'
import {Worker} from 'node:worker_threads'
import {once} from 'node:events'
import {validateSurvivor} from '../src/survivor-save.js'
import {unpackObstacles} from '../src/sector-packet.js'
import {World} from '../Elsewhere/src/world.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {Game} from '../src/game.js'
import {tile,HALF,GRID,SIZE,dist,tileAt,sub} from '../src/geo.js'
import {inspect} from '../src/inspection.js'
import {formationCards} from '../tools/formation-guide.mjs'
import {surveyStart} from '../src/formation-cards.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'
import {T,STRIDE} from '../src/mesh.js'

const locations=[
 ['phreatic-passage',86503,-14941],['vadose-passage',4613,72870],['keyhole-passage',1580,47001],
 ['cave-chamber',47477,-12454],['solution-cave',-255115,-217117],['vertical-shaft',584596,-222561],
 ['collapse-chamber',-400459,11953],['natural-bridge',18152,45814],['rock-arch',-294350,115149],
 ['lava-tube',5924288,-212212],['adit',-1848219,1703369]
]
const seed='Halcyon'
const world=new World(seed),land=new Land(world)
function packet(p){
  const d=land.generate(...p.map(tile),0,'explore','coarse')
  return structuredClone(d,{transfer:transferList(d)})
}
function close(a,b,epsilon=.002,message=''){
  assert.ok(Math.abs(a-b)<epsilon,message+' '+a+' vs '+b+' ± '+epsilon)
}

for(const [model,x,z] of locations)test(model+' carries a real floor, slab and headroom through streaming',()=>{
  const s=world.formationAt(x,z)
  assert.equal(s?.model,model)
  const space=new Space(),route=world.formationRoute(s.id)
  let meshes=0,previous,roof=false
  for(const r of route){
    const {p}=r
    if(!space.get(p)){
      const d=packet(p)
      space.add(d)
      assert.ok(d.formations.some(t=>t.id===s.id))
      const {data,indices}=d.base
      assert.ok(indices.every(i=>i*STRIDE<data.length))
      for(let k=0;k<data.length;k+=STRIDE){
        if(data[k+8]!==T.vault)continue
        assert.ok(Math.abs(data[k])<=HALF+.0001&&Math.abs(data[k+2])<=HALF+.0001)
        close(Math.hypot(data[k+3],data[k+4],data[k+5]),1,.002)
        meshes++
      }
    }
    const foot=space.ground(p,r.floor)
    close(foot,r.floor,.40,model+' floor '+p)
    assert.equal(space.water(p,foot),false)
    assert.ok(!space.solid(p,foot,.34,1.78),model+' obstruction '+p)
    if(previous){
      const pos=space.move(previous.p,sub(p,previous.p),previous.foot,.33,1.74)
      close(dist(pos,p),0,.001,model+' walk '+p)
    }
    previous={p,foot}
    if(r.inside){
      close(space.height(p),r.top,.003)
      close(space.ceiling(p,foot),r.ceiling,.003)
      assert.equal(space.solid(p,r.ceiling-.5),true)
      assert.equal(space.solid(p,r.top+.04),false)
      const start=foot+1.52,end=r.top+2
      close(space.cast(p,start,p,end,0),(r.ceiling-start)/(end-start),.0004)
      close(space.cast(p,end,p,start,0),(end-r.top)/(end-start),.0004)
      if(!roof){
        const info=inspect(world,p).formation
        assert.equal(info.id,s.id)
        assert.ok(info.facts.some(([k])=>k==='Clearance'))
        roof=true
      }
    }else{
      close(space.cast(p,foot+1.52,p,foot+95,0),1)
    }
  }
  assert.ok(roof&&meshes>30)
  const r=route.find(t=>t.inside),key=tileAt(r.p)
  const d=space.get(r.p)
  assert.ok(d.features.some(f=>f.formation?.part==='passage'))
  for(const a of space.sectors.values())for(const b of space.sectors.values()){
    if(a.origin[0]+SIZE!==b.origin[0]||a.origin[1]!==b.origin[1])continue
    for(let j=0;j<=GRID;j++)assert.equal(a.heights[GRID+j*(GRID+1)],b.heights[j*(GRID+1)])
  }
  for(const k of [...space.sectors.keys()])space.remove(k)
  assert.equal(space.rockSectors.size,0)
  assert.equal(space.cast(r.p,r.floor+1,r.p,r.top+1,0),1)
  const replay=packet(r.p)
  assert.equal(replay.key,key)
  assert.deepEqual(replay.heights,d.heights)
  assert.deepEqual(replay.base,d.base)
  space.add(replay)
  close(space.ground(r.p),r.top,.003)
})

test('a saved foot traveller resumes in the same chamber and mineral columns block sight',async()=>{
  const {vaultDeposits}=await import('../Elsewhere/src/rock-volume.js')
  const s=world.formationAt(47477,-12454),p=s.p
  const a=world.subsurfaceAt(...p)
  function arrive(saved){
    const g=new Game({seed,p:p.slice(),centre:p.slice(),town:'Limestone survey',yaw:0},{mode:'explore',nonce:731,saved})
    g.integrate(packet(p))
    g.readyAtSpawn(!!saved)
    return g
  }
  const g=arrive()
  g.p=p.slice();g.y=g.space.height(p,a.floor)
  const snap=structuredClone(g.snapshot())
  assert.equal(snap.floor.id,s.id+'/passage')
  validateSurvivor(JSON.parse(JSON.stringify(snap)))
  const other=arrive(snap)
  close(other.y,g.y,.005)
  close(dist(other.p,g.p),0)
  const d=vaultDeposits(s).find(d=>d.kind==='cave-column')
  const space=other.space
  if(!space.get(d.p))space.add(packet(d.p))
  const y=(d.y0+d.y1)/2
  assert.ok(space.solid(d.p,y))
  const start=[d.p[0]-2,d.p[1]],end=[d.p[0]+2,d.p[1]]
  assert.ok(space.cast(start,y,end,y,.03)<.5)
  assert.ok(space.move(start,[4,0],y)[0]<d.p[0])
})

test('panorama retains both contacts and a clear approach at different ranges',()=>{
  const s=world.formationAt(-294350,115149),origin=panoramaOrigin(s.p)
  for(const res of [0,256]){
    const m=panorama(land,origin,res)
    const types=new Set()
    for(let i=3;i<m.colour.length;i+=4)types.add(m.colour[i])
    assert.ok(types.has(185)&&types.has(186))
    assert.ok(m.position.every(Number.isFinite))
    assert.ok(m.indices.every(i=>i*3<m.position.length))
  }
})

test('each discoverable volume starts on a dry, surveyed approach and has a cutaway',()=>{
  const cards=formationCards('vault')
  for(const [model,x,z] of locations){
    const s=world.formationAt(x,z),t=cards.find(c=>c.model===model)
    assert.deepEqual(surveyStart(t,false).point,world.formationRoute(s.id)[0].p)
    assert.ok(Number.isFinite(surveyStart(t,false).headingIn))
    assert.ok(t.rows.some(([roof,floor,ceiling])=>roof>ceiling&&ceiling>floor))
    assert.equal(t.id,s.id)
  }
})

test('the dedicated room terrain worker supplies the same footing without a render mesh',async()=>{
  const worker=new Worker(new URL('../tools/terrain-worker.mjs',import.meta.url),
    {workerData:{seed,nonce:773,mode:'explore'}})
  try{
    const s=world.formationAt(47477,-12454),p=s.p
    const [i,j]=p.map(tile)
    worker.postMessage({op:'sector',id:47,i,j})
    const [reply]=await once(worker,'message')
    assert.ok(!reply.error,reply.error)
    const d=reply.data
    assert.ok(!d.base)
    if(d.solids.boxes)d.solids=unpackObstacles(d.solids)
    const space=new Space()
    space.add(d)
    const q=world.subsurfaceAt(...p)
    close(space.height(p),q.roof,.002)
    close(space.ground(p,q.floor),q.floor,.08)
    close(space.ceiling(p,q.floor),q.ceiling,.002)
  }finally{
    await worker.terminate()
  }
})

test('a blind working face stops a walk and an oblique view through the hill',()=>{
  const s=world.formationAt(-1848219,1703369)
  const r=world.formationRoute(s.id).at(-1)
  const target=r.p.map((x,i)=>x+s.axis[i]*19)
  const space=new Space()
  space.add(packet(r.p))
  if(!space.get(target))space.add(packet(target))
  const y=space.ground(r.p,r.floor),end=space.move(r.p,sub(target,r.p),y)
  assert.ok(dist(r.p,end)<3)
  assert.ok(space.cast(r.p,y+1.52,target,y+2,.01)<.24)
})
