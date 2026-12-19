import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {MAX_INFECTED} from '../src/horde.js'
import {lastVisible} from '../src/population.js'
import {add,bounds,centerBox,dist,dot,heading,rect,sub,tileAt} from '../src/geo.js'
import {supportPoint} from '../src/levels.js'
import {Batch} from '../src/mesh.js'
import {buildTunnel,strandedCar} from '../src/underworld-tunnel.js'
import {populateUnderground} from '../src/underworld-encounters.js'
import {flat,world} from './fixture.mjs'

const extra=f=>f.metro?.includes('/drift')

test('Northwick U12 has a visible, responsive crowd beyond the station and down the grade',()=>{
  const w=new World('Halcyon'),land=new Land(w),start=chooseSpawn(w,47,[0,0])
  const tiles=[0,-1].map(i=>land.generate(i,0,0,'survival'))
  const hub=tiles[0].metroStops.find(s=>dist(s.centre,[0,0])<1)
  const deck=hub.platforms[0],id='p0/0/0/underworld/11/bore0'
  assert.equal(deck.line.ref,'U12')
  // An ordinary descent reaches the island with the camera already live.
  // Preload the far end of the sight line before stepping into the bore.
  const exit=new Game(start,{mode:'survival',nonce:47})
  for(const d of tiles)exit.integrate({...d,spawned:new Set(),deferred:new Map()})
  exit.p=add(hub.centre,deck.u,10);exit.y=deck.y+.3
  exit.camYaw=heading(deck.u)
  exit.aim={p:exit.p,y:exit.y+1.5,axis:[deck.u[0],0,deck.u[1]],fov:76,aspect:1.8}
  assert.equal(exit.space.metro(exit.p,exit.y).rail.station,hub.id)
  exit.horde.seedArea()
  const staged=exit.enemies.filter(z=>dist(z.p,exit.p)>108)
  assert.ok(staged.some(z=>dist(z.p,exit.p)>lastVisible+6))
  assert.ok(staged.every(z=>exit.space.metro(z.p,z.floorY)?.id===id))
  for(const metres of [43,86,118]){
    const g=new Game(start,{mode:'survival',nonce:47})
    g.firstVisit='metro-outbreak'
    for(const d of tiles)g.integrate({...d,spawned:new Set(),deferred:new Map()})
    g.readyAtSpawn(false,false)
    g.p=add(hub.centre,deck.u,metres)
    const track=g.space.get(g.p).underground.find(f=>f.id===id&&supportPoint(f,g.p)!=null)
    g.y=supportPoint(track,g.p)
    g.camYaw=g.yaw=heading(deck.u);g.torch=true
    g.horde.seedArea()
    g.updateContext()
    assert.ok(g.enemies.length<=MAX_INFECTED)
    assert.ok(g.enemies.every(z=>z.metro&&Math.hypot(dist(z.p,g.p),z.floorY-g.y)>=4))
    const near=g.enemies.filter(z=>z.metro.startsWith(id+'/')&&Math.abs(z.floorY-g.y)<2)
    const visible=near.filter(z=>dot(sub(z.p,g.p),deck.u)>0&&dist(z.p,g.p)<44&&
      g.space.cast(g.p,g.y+1.4,z.p,z.floorY+1.25,.08)>.99)
    assert.ok(visible.length>=12,metres+' m · only '+visible.length+' guards in sight')
    assert.ok(visible.filter(z=>!z.dormant).length>=5)
    assert.ok(near.filter(z=>dist(z.p,g.p)<20).length>=8)
    for(const z of visible){
      const floor=g.space.metro(z.p,z.floorY)
      assert.equal(floor.id,id)
      assert.ok(Math.abs(floor.y-z.floorY)<.16)
      assert.ok(!g.space.solid(z.p,z.floorY,.315,1.8))
    }
    if(metres!==43)continue
    const before=visible.map(z=>dist(z.p,g.p))
    g.horde.hear(g.p,50)
    for(let i=0;i<12;i++){
      g.time+=1/30
      g.horde.update(1/30)
    }
    assert.ok(visible.filter((z,i)=>z.alert>0&&dist(z.p,g.p)<before[i]-.05).length>=10)
    assert.ok(visible.every(z=>g.space.metro(z.p,z.floorY)?.id===id))
  }
})

function build(f,i=0,explore=false){
  const d=flat(i)
  Object.assign(d,{seed:2,explore,box:centerBox(d.origin,64),owns:p=>tileAt(p)===d.key,
    base:new Batch(d.origin),near:new Batch(d.origin),underground:[],lights:[],metroSites:[],label(){},
    solid(a,b,y,h,door=null,r=.055){d.solids.push({a,b,y,h,door,r})},
    obstacle(p,u,w,l,y,h){
      const ps=rect(p,u,w,l)
      for(let k=0;k<4;k++)this.solid(ps[k],ps[(k+1)%4],y,h)
    },
    loot(id,p,y,kind,name,room,info){d.containers.push({id,p,y,kind,name,room,...info})}})
  buildTunnel(d,f)
  populateUnderground(d)
  return d
}
const line={id:'local',name:'West',ref:'U1',colour:'#325476',year:1910}

test('a survivor watching down a long grade never outruns the initial tunnel population',()=>{
  const f={p:[[-190,0],[435,0]],underworld:{id:'long',line,heights:[-22,-12],lining:'box'}}
  const tiles=[0,-1,-2,1,2,3].map(i=>build(f,i))
  const g=world({},tiles[0]),floor=tiles[0].underground[0]
  tiles[3].underground.push({...floor,id:'lower',structure:{start:-36}})
  tiles[3].spawns.push({id:'lower/z0',p:[169,0],y:-36,metro:'lower'})
  for(const tile of tiles.slice(1))g.integrate(tile)
  g.camYaw=g.yaw=Math.PI/2
  const seen=new Set()
  // Sample one continuous run at population refresh intervals. Hold the
  // guards still so a pursuing group cannot fill in for a missing one.
  for(let x=0;x<=240;x+=6){
    g.p=[x,0];g.y=supportPoint(floor,g.p)
    if(x){
      g.time+=1.25
      g.aim={p:g.p,y:g.y+1.5,axis:[1,0,0],fov:76,aspect:1.8}
    }
    g.horde.prune()
    g.horde.seedArea()
    assert.ok(g.enemies.length<=MAX_INFECTED)
    if(!x)assert.ok(g.enemies.every(z=>z.p[0]>=-108&&z.metro!=='lower'))
    let ahead=0
    for(const z of g.enemies){
      if(z.p[0]>x&&z.metro!=='lower'){
        const d=dist(g.p,z.p)
        if(x&&!seen.has(z.id))assert.ok(d>lastVisible+6,'popped into view '+z.id)
        if(d<44)ahead++
      }
      seen.add(z.id)
    }
    assert.ok(ahead>=10,x+' m · only '+ahead+' guards ahead')
  }
})

test('a busy annex leaves space for the next group on the track before it comes into view',()=>{
  const f={p:[[-190,0],[435,0]],underworld:{id:'long',line,heights:[-22,-12],lining:'box'}}
  const tiles=[0,-1,-2,1,2,3].map(i=>build(f,i)),floor=tiles[0].underground[0]
  const annex=tiles[3],p=rect([85,24],[1,0],42,24)
  annex.underground.push({id:'annex',p,box:bounds(p),structure:{start:-19},clearance:4})
  for(let i=0;i<MAX_INFECTED;i++)annex.spawns.push({
    id:'annex/z'+i,p:[68+1.4*(i%25),17+1.5*Math.floor(i/25)],metro:'annex',y:-19,dormant:true})
  const g=world({},tiles[0])
  for(const d of tiles.slice(1))g.integrate(d)
  g.camYaw=g.yaw=Math.PI/2;g.speed=4;g.velocity=[4,0]
  const seen=new Set()
  for(let x=0;x<=240;x+=4){
    g.p=[x,0];g.y=supportPoint(floor,g.p)
    if(x){
      g.time++
      g.aim={p:g.p,y:g.y+1.5,axis:[1,0,0],fov:76,aspect:2.5}
    }
    g.horde.prune()
    g.horde.seedArea()
    const live=new Set()
    let ahead=0
    for(const z of g.enemies){
      assert(!live.has(z.id))
      live.add(z.id)
      if(z.metro==='annex'||z.p[0]<=x)continue
      const distance=dist(z.p,g.p)
      if(x&&!seen.has(z.id))assert.ok(distance>lastVisible+6,'late arrival '+z.id+' at '+x)
      if(distance>=44)continue
      const floor=g.space.publicFloor(z.p,z.floorY)
      assert.equal(floor?.id,'long')
      assert.ok(Math.abs(floor.y-z.floorY)<(extra(z) ? .002 : .16))
      assert.ok(!g.space.solid(z.p,z.floorY,.315,1.8))
      if(g.space.cast(g.p,g.y+1.4,z.p,z.floorY+1.25,.08)>.99)ahead++
    }
    if(!x)assert.ok(g.enemies.some(z=>z.metro==='annex'),'the annex keeps its own occupants')
    assert.ok(g.enemies.length<=MAX_INFECTED)
    assert.ok(ahead>=10,x+' m, only '+ahead+' on the visible track')
    for(const id of live)seen.add(id)
  }
})

test('a crossing line below a bore waits for its own approach and can activate on arrival',()=>{
  const d=flat(),p=rect([0,0],[1,0],110,12)
  d.underground=[['top',-12,'U12'],['under',-27,'U14']].map(([id,y,line])=>({
    id,p,tunnel:true,box:bounds(p),structure:{start:y},clearance:5,rail:{line}}))
  d.spawns=d.underground.map(({id,structure})=>({id:id+'/z0',metro:id,p:[20,1],y:structure.start}))
  const g=world({},d)
  g.y=-12;g.camYaw=Math.PI/2
  g.horde.seedArea()
  assert.deepEqual(g.enemies.map(z=>z.metro),['top'])
  assert.ok(!d.spawned.has('under/z0'))
  g.y=-27
  g.horde.seedArea()
  assert.deepEqual(g.enemies.map(z=>z.metro),['top','under'])
})

test('backing down a bore then turning reveals the group already on the track',()=>{
  const f={p:[[-190,0],[435,0]],underworld:{id:'long',line,heights:[-22,-12],lining:'box'}}
  const tiles=[0,-1,-2,1,2,3].map(i=>build(f,i))
  const g=world({},tiles[0]),floor=tiles[0].underground[0]
  for(const tile of tiles.slice(1))g.integrate(tile)
  const seen=new Set()
  for(let x=0;x<=210;x+=6){
    const look=x<72?-1:1
    g.p=[x,0];g.y=supportPoint(floor,g.p)
    g.camYaw=g.yaw=look*Math.PI/2
    if(x){
      g.time+=1.25;g.velocity=[4.8,0];g.speed=4.8
      g.aim={p:g.p,y:g.y+1.5,axis:[look,0,0],fov:76,aspect:1.8}
    }
    g.horde.prune()
    g.horde.seedArea()
    if(!x)assert.ok(g.enemies.every(z=>z.p[0]<=108),'no initial rear extension')
    if(x===66)assert.ok(g.enemies.filter(z=>z.p[0]>180&&z.p[0]<224).length>=10)
    if(x>=156)assert.ok(g.enemies.filter(z=>z.p[0]>x&&dist(z.p,g.p)<44).length>=10)
    for(const z of g.enemies){
      if(look>0&&z.p[0]>x&&!seen.has(z.id))assert.ok(dist(z.p,g.p)>lastVisible+6)
      seen.add(z.id)
    }
    assert.ok(g.enemies.length<=MAX_INFECTED)
  }
})

test('platform staging requires a connected bore at the open end of this line',()=>{
  const t=flat(),d=flat(1),p=rect([0,0],[1,0],64,10)
  const rail={station:'south',line:line.id,u:[1,0],open:[true,false]}
  t.underground=[{id:'platform',p,box:bounds(p),structure:{start:-16},clearance:5,rail}]
  d.underground=[]
  for(const [i,id] of ['correct','passing','other line','opposite','station'].entries()){
    const x=160+i*4,p=rect([x,0],[1,0],3,10)
    const link={line:id==='other line'?'other':line.id,
      from:id==='passing'||id==='opposite'?'north':'south',to:id==='opposite'?'south':'central'}
    d.underground.push({id,p,box:bounds(p),tunnel:id!=='station',rail:link,
      structure:{start:-16},clearance:5})
    d.spawns.push({p:[x,0],id,metro:id,y:-16})
  }
  const g=world({},t)
  g.integrate(d)
  g.y=-16;g.camYaw=Math.PI/2
  g.horde.seedArea()
  assert.equal(g.enemies.length,0)
  delete rail.open
  g.horde.seedArea()
  assert.equal(g.enemies.length,0,'an unsurveyed exit keeps the normal radius')
  rail.open=[false,true]
  g.horde.seedArea()
  assert.deepEqual(g.enemies.map(z=>z.id),['correct'])
  // Reverse both the viewing direction and the end of the line.
  const west=flat(-1),q=rect([-164,0],[1,0],8,10)
  west.underground=[{id:'return',tunnel:true,p:q,box:bounds(q),structure:{start:-16},
    clearance:5,rail:{line:line.id,from:'north',to:'south'}}]
  west.spawns.push({p:[-164,0],id:'behind',metro:'return',y:-16})
  g.integrate(west)
  g.camYaw=-Math.PI/2
  g.horde.seedArea()
  assert.equal(g.enemies.length,1,'the inbound exit is closed')
  rail.open=[true,false]
  g.horde.seedArea()
  assert.deepEqual(g.enemies.map(z=>z.id),['correct','behind'])
})

test('track residents own their side of a sector seam without changing luggage or legacy packs',()=>{
  const f={p:[[64,-52],[64,52]],underworld:{id:'seam',line,heights:[-20,-16],lining:'bored'}}
  const a=build(f),b=build(f,1),spawns=[...a.spawns,...b.spawns].filter(extra)
  assert.ok(b.containers.some(c=>c.id==='seam/bay6/slot1/bag'))
  assert.ok(b.spawns.some(z=>z.id==='seam/pack1/z0'&&!z.dormant))
  assert.ok(spawns.length>=32&&spawns.length<=48)
  assert.equal(new Set(spawns.map(z=>z.id)).size,spawns.length)
  for(const d of [a,b]){
    const quiet=build(f,d===a?0:1,true)
    assert.deepEqual(d.containers,quiet.containers)
    assert.deepEqual(d.spawns.filter(z=>!extra(z)),quiet.spawns)
    const side=d.spawns.filter(extra)
    assert.ok(side.length>=12)
    for(const z of side){
      assert.equal(tileAt(z.p),d.key)
      const offset=Math.abs(z.p[0]-64)
      assert.ok(offset>=1.1&&offset<=3.1)
      assert.ok(Math.abs(supportPoint(d.underground[0],z.p)-z.y)<1e-6)
      assert.ok(side.every(q=>q===z||dist(q.p,z.p)>=1.15))
    }
  }
  assert.deepEqual([build(f,1),build(f)].flatMap(d=>d.spawns.filter(extra)).sort(byId),spawns.sort(byId))
  const tourist=world({mode:'explore'},build(f,1,true))
  tourist.p=[64,0];tourist.y=-18
  tourist.horde.seedArea()
  assert.equal(tourist.enemies.length,0)
  const g=world({},a)
  g.integrate(b);g.p=[64,0]
  g.horde.seedArea()
  assert.equal(g.enemies.length,0)
  g.y=-18
  const dead=spawns.find(z=>dist(z.p,g.p)>10)
  g.killed[dead.id]=true
  g.horde.seedArea()
  const count=g.enemies.filter(extra).length
  assert.ok(count>=24)
  g.horde.seedArea()
  assert.equal(g.enemies.filter(extra).length,count)
  assert.ok(!g.enemies.some(z=>z.id===dead.id))
})
function byId(a,b){return a.id.localeCompare(b.id)}

test('service doors and relief stock keep clear approaches, with groups beyond both ends',()=>{
  const branch={id:'spur/branch',i:1,side:1,type:'lab',depth:24,code:'G-07',
    portals:[{p:[-26,0],y:-16,t:.25},{p:[26,0],y:-14,t:.75}]}
  const d=build({p:[[-52,0],[52,0]],underworld:{id:'spur',line,heights:[-17,-13],lining:'brick',branch}})
  const crowd=d.spawns.filter(extra)
  assert.ok(crowd.length>=20)
  assert.ok(crowd.every(z=>branch.portals.every(g=>Math.abs(z.p[0]-g.p[0])>2.5)))
  const f={p:[[-59,0],[-43,0],[43,0],[59,0]],
    underworld:{id:'service',line,heights:[-12,-12,-12,-12],lining:'box'}}
  assert.equal(strandedCar(f.underworld,f.p).i,2)
  const rail=build(f).spawns.filter(extra)
  assert.ok(rail.every(z=>Math.abs(z.p[0])>11))
  for(const side of [-1,1])assert.ok(rail.some(z=>z.p[0]*side>11&&z.p[0]*side<43))
})

test('both approaches to a rescue car stay populated across every phase of the bay pattern',()=>{
  // The middle run has no ordinary groups or luggage anywhere along it.
  // Vary the preceding length to shift the 13-bay pattern under the car.
  for(let offset=1;offset<=13;offset++){
    const f={p:[[-52-offset*8,0],[-52,0],[52,0],[68,0]],
      underworld:{id:'service',line,heights:[-12,-12,-11.6,-11.6],lining:'box'}}
    assert.equal(strandedCar(f.underworld,f.p)?.i,2)
    const d=build(f)
    const guards=d.spawns.filter(s=>extra(s)&&Math.abs(s.p[0])<52)
    const g=world({},d)
    for(const z of guards){
      assert.ok(Math.abs(z.p[0])>11,'keep the whole car, doors and couplings clear')
      assert.ok(!g.space.solid(z.p,z.y,.315,1.8))
      assert.ok(Math.abs(g.space.publicFloor(z.p,z.y).y-z.y)<.002)
    }
    for(const side of [-1,1]){
      const closest=Math.min(...guards.map(z=>side*z.p[0]).filter(d=>d>0))
      assert.ok(closest<22,'phase '+offset+', side '+side+' has no guard for '+closest.toFixed(1)+' m')
    }
    assert.equal(new Set(guards.map(z=>z.id)).size,guards.length)
  }
})
