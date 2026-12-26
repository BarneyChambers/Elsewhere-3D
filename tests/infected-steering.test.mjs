import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {bounds,dist,dot,heading,rect,unit,sub} from '../src/geo.js'
import {MIN_PURSUIT_SPEED,PURSUIT_SPEED} from '../src/pace.js'
import {steerPursuit,slideRail} from '../src/infected-steering.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {partition} from '../tools/population-grid.mjs'

test('bracing preserves travel along either rail and never forces a correction through the queue',()=>{
  const v=[.6,-.8],along=[.8,.6],stairs={v,p:[3,-6],half:1.51}
  for(const sign of [-1,1])for(const lane of [0,1.12,1.16])for(const drift of [-.11,.12]){
    const p=stairs.p.map((x,i)=>x+sign*lane*v[i])
    const step=along.map((u,i)=>.09*u+sign*drift*v[i])
    slideRail(stairs,p,step)
    assert.ok(Math.abs(dot(step,along)-.09)<1e-8)
    const expected=Math.min(drift,Math.max(0,1.15-lane))
    assert.ok(Math.abs(dot(step,v)*sign-expected)<1e-8)
  }
})

function pack(count,metro=false,solids=[]){
  const d=flat(0,0,solids)
  if(metro){
    const p=rect([0,0],[1,0],74,74)
    d.underground=[{p,box:bounds(p),id:'hall',structure:{start:-16},clearance:4}]
  }
  const g=world({},d)
  if(metro)g.y=-16
  g.enemies=Array.from({length:count},(_,i)=>{
    const z=infected('queue/'+i,[0,10+i*1.24],4,true)
    z.pursuit=PURSUIT_SPEED
    z.yaw=0
    z.see=true
    if(metro){z.metro='hall';z.floorY=g.y}
    return z
  })
  return g
}

function run(g,ticks,hz=60){
  for(let i=0;i<ticks;i++){
    const before=g.enemies.map(z=>z.p)
    g.time+=1/hz
    g.horde.update(1/hz)
    for(const [k,z] of g.enemies.entries()){
      assert.ok(dist(z.p,before[k])<=z.pursuit/hz+1e-6)
      assert.ok(!g.space.solid(z.p,g.y,.28))
    }
  }
  return g.enemies.map(z=>z.p)
}

for(const metro of [false,true])test('a single-file chase spreads to both sides in an open '+(metro?'station':'street'),()=>{
  const positions=run(pack(12,metro),60)
  assert.deepEqual(positions,run(pack(12,metro),60))
  assert.ok(positions.filter(([x])=>x<-.75).length>=2)
  assert.ok(positions.filter(([x])=>x>.75).length>=2)
  for(const [i,p] of positions.entries())assert.ok(dist(p,[0,0])<10+1.24*i-3.25)
})

test('closing on the survivor or winding up a bite takes priority over a passing move',()=>{
  const g=pack(2)
  const [z]=g.enemies
  g.velocity=[4,0]
  const u=[0,-1]
  // A close contact must not even query neighbours or the world.
  assert.equal(steerPursuit(g,z,u,1.4,0),u)
  for(const field of ['attack','stagger','stuck']){
    z[field]=.5
    assert.equal(steerPursuit(g,z,u,6,0),u)
    z[field]=0
  }
})

test('a lone pursuer runs straight, but leads a crossing survivor on either side',()=>{
  const g=pack(1),[z]=g.enemies
  g.velocity=[0,-4]
  run(g,1)
  assert.equal(z.p[0],0)
  g.velocity=[4,0]
  run(g,1)
  assert.ok(z.p[0]>0)
  const edge=z.p[0]
  g.velocity=[-4,0]
  run(g,1)
  assert.ok(z.p[0]<edge)
})

test('a narrow open gate keeps a column in line, then releases it into the hall',()=>{
  const walls=[-1,1].map(s=>({a:[s*.58,7],b:[s*.58,21],y:-16,h:3,r:.08,metro:true}))
  walls.push({a:[-.58,7],b:[.58,7],y:-16,h:3,r:.08,metro:true,door:'gate'})
  const g=pack(6,true,walls)
  g.space.open.add('gate')
  run(g,28)
  assert.ok(g.enemies.every(z=>Math.abs(z.p[0])<.19))
  run(g,61)
  assert.ok(g.enemies.filter(z=>z.p[1]<7).length>=3)
  assert.ok(g.enemies.some(z=>Math.abs(z.p[0])>.4))
})

test('a neighbouring body on a different deck cannot redirect a same-floor chase',()=>{
  const g=pack(2,true)
  const [z,other]=g.enemies
  other.floorY-=8
  g.horde.organize()
  const u=unit(sub(g.p,z.p)),key=(i,j)=>(i&127)*128+(j&127)
  const direction=()=>steerPursuit(g,z,u,10,-16,g.horde.bins,key)
  assert.equal(direction(),u)
  other.floorY=-16;other.metro=null
  assert.equal(direction(),u)
  other.metro='hall'
  z.pursuit=MIN_PURSUIT_SPEED
  const offsets=[]
  for(let i=0;i<12;i++){
    z.phase=i*Math.PI/6
    const v=direction()
    assert.ok(Math.abs(Math.hypot(...v)-1)<1e-6)
    offsets.push(v[0])
  }
  assert.ok(Math.max(...offsets)-Math.min(...offsets)>.1)
})

test('server ownership uses the shared bins to disperse an overlapping pack',()=>{
  const a=pack(10),b=pack(0)
  a.seatId='host';b.seatId='guest';b.p=[0,-5]
  for(let i=0;i<48;i++){
    partition([a,b])
    for(const g of [a,b]){g.time+=1/60;g.horde.update(1/60)}
  }
  assert.ok(a.enemies.every(z=>z.targetSeat==='host'&&b.enemies.includes(z)))
  assert.ok(a.enemies.some(z=>z.p[0]>.8)&&a.enemies.some(z=>z.p[0]<-.8))
})

const wall=(a,b,h=3)=>({a,b,y:0,h,r:.08})
function listeners(tile,points,pace=3.75){
  const g=world({mode:'survival'},tile)
  g.ready=true;g.clock=720;g.p=[0,-44];g.volume=g.rain=0;g.torch=false
  g.enemies=points.map((p,i)=>{
    const z=infected('listener/'+i,p,g.seedInt)
    z.yaw=heading(sub([0,0],p));z.sight=0;z.dormant=true
    if(pace)z.pace=z.pursuit=pace
    return z
  })
  return g
}

test('a sound across a rail or fence gets the same crossing when an unseen survivor moves near or far',()=>{
  for(const hz of [30,120])for(const lure of [false,true])for(const tall of [false,true]){
    const paths=[]
    for(const sign of [-1,1]){
      const rail=wall([-16,4],[16,4],tall?2.03:.9)
      if(tall)rail.fence=rail.h
      const g=listeners(flat(0,0,[rail,wall([-62,-6],[62,-6])]),[[0,9]])
      const [z]=g.enemies,path=[]
      g.p=[0,-12]
      g.horde.hear([0,0],75,lure?12:.8,lure,0)
      let climbed=false,nearest=Infinity
      for(let i=0;i<hz*4.6;i++){
        if(i===Math.floor(hz*.75)){
          g.p=sign>0?[9,-10]:[-9,-46]
          g.velocity=[sign*4,0]
        }
        const from=z.p
        g.time+=1/hz;g.horde.update(1/hz)
        assert.ok(!z.see&&!z.attack&&dist(from,z.p)<=z.pursuit/hz+1e-6)
        if(z.vault)climbed=true
        else assert.ok(!g.space.solid(z.p,z.floorY??0,.29))
        nearest=Math.min(nearest,dist(z.p,[0,0]))
        path.push([z.p,z.yaw,z.phase,z.memory,z.memoryY,z.search,z.alert,z.vault?.progress,z.floorY])
      }
      assert.ok(climbed&&nearest<1&&!z.vault&&!z.support)
      paths.push(path)
      // A real close sighting still overrides a running lure.
      g.p=[z.p[0],z.p[1]-.88];g.velocity=[0,0]
      run(g,Math.ceil(.32*hz),hz)
      assert.ok(z.see&&!z.decoy)
      assert.deepEqual(z.memory,g.p)
    }
    assert.deepEqual(...paths)
  }
})

test('converging runners sidestep before their shoulders collide and keep their gait across a save',()=>{
  for(const hz of [20,30,60,120])for(const oncoming of [true,false])for(const offset of [0,.24,-.24]){
    const speed=4.6
    const g=listeners(flat(),[[-speed,0],oncoming?[speed,offset]:[0,-speed+offset]],speed)
    // Isolate the steering between two visual samples. Each runner has
    // just seen a different person at the far end of its own street.
    const goals=[[14,0],oncoming?[-14,offset]:[0,14]]
    for(const [i,z] of g.enemies.entries())Object.assign(z,{
      speed,see:true,sight:5,memory:goals[i],memoryY:0,alert:9,yaw:heading(sub(goals[i],z.p))})
    let nearest=Infinity,loss=0,copy
    for(let i=0;i<hz*2;i++){
      const before=g.enemies[0].p
      const [a,b]=run(g,1,hz)
      nearest=Math.min(nearest,dist(a,b))
      if(dist(a,before)*hz<.74*speed)loss+=1/hz
      if(copy)assert.deepEqual(run(copy,1,hz),[a,b])
      else if(i>=.8*hz)copy=world({mode:'survival',saved:validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))})
    }
    assert.ok(nearest>.62&&loss<.11&&g.enemies[0].p[0]>3)
  }
})

test('a listening pack feeds through an offset doorway, including a reopened diagonal one',()=>{
  for(const hz of [30,60])for(const [angle,offset,count,delay] of [[0,1.2,5,0],[.56,-2.31,12,0],[1.13,1.2,12,2]]){
    const u=[Math.cos(angle),Math.sin(angle)],out=[-u[1],u[0]]
    const at=(x,z=4)=>[u[0]*x+out[0]*z,u[1]*x+out[1]*z]
    const a=at(offset-.56),b=at(offset+.56),p=at(offset)
    const tile=flat(0,0,[wall(at(-52),a),{...wall(a,b),door:'gate'},wall(b,at(52))])
    tile.doors.push({id:'gate',a,b,p,u,out,w:1.12,y:0})
    const g=listeners(tile,Array.from({length:count},(_,i)=>at((i%5-2)*1.04,9+Math.floor(i/5)*1.13)))
    g.space.open.add('gate')
    g.horde.hear([0,0],90,10,true)
    if(delay){
      g.space.blocked.add('gate')
      run(g,delay*hz,hz)
      assert.ok(g.enemies.every(z=>dot(sub(z.p,p),out)>.36))
      g.space.blocked.delete('gate')
      g.navVersion++
    }
    run(g,6*hz,hz)
    assert.ok(g.enemies.every(z=>!z.see&&z.decoy&&dot(sub(z.p,p),out)<-.8))
  }
})

test('a listener keeps the same shoulder around a low planter across a checkpoint',()=>{
  const tile=()=>{
    const shape=rect([-.37,4],[1,0],3.65,.61)
    return flat(0,0,shape.map((a,i)=>({...wall(a,shape[(i+1)%4],.42),entity:'flowerbed',shape})))
  }
  const g=listeners(tile(),[[0,9]],0),[z]=g.enemies
  g.horde.hear([0,0],80,.78)
  let copy,side=0,nearest=Infinity
  for(let i=0;i<60*8;i++){
    run(g,1)
    assert.ok(!z.see&&!z.vault)
    side=Math.max(side,z.p[0])
    nearest=Math.min(nearest,dist(z.p,[0,0]))
    if(copy){
      run(copy,1)
      const [a]=copy.enemies
      assert.deepEqual([a.p,a.yaw,a.phase,a.tryAt],[z.p,z.yaw,z.phase,z.tryAt])
    }else if(z.p[0]>.51&&z.tryAt>g.time){
      copy=world({saved:validateSurvivor(JSON.parse(JSON.stringify(g.snapshot()))),mode:'survival'},tile())
    }
  }
  assert.ok(copy&&side>1.8&&nearest<1)
})

test('a dense approach preserves shoulder room without repeated reversals or bashing empty air',()=>{
  for(const hz of [20,24,30,60,120])for(const queue of [false,true]){
    const points=Array.from({length:20},(_,i)=>queue?[0,6+i*1.07]:[(i%5-2)*1.04,9+Math.floor(i/5)*1.13])
    const g=listeners(flat(),points,queue?0:5.5)
    const steps=points.map(()=>[0,0]),arrived=new Set()
    g.horde.hear([0,0],90,10,true)
    g.bash=()=>assert.fail('no walls in this street')
    let reversals=0
    for(let i=0;i<hz*7;i++){
      const before=g.enemies.map(z=>z.p)
      run(g,1,hz)
      for(const [k,z] of g.enemies.entries()){
        for(let j=0;j<k;j++)assert.ok(dist(z.p,g.enemies[j].p)>.47)
        const d=dist(z.p,[0,0])
        if(d<1.5)arrived.add(z)
        const v=sub(z.p,before[k]),old=steps[k],a=Math.hypot(...v),b=Math.hypot(...old)
        if(d<2.5&&a*hz>.35&&b*hz>.35&&dot(v,old)<-.5*a*b)reversals++
        steps[k]=v
      }
    }
    assert.ok(arrived.size>=(queue?8:16))
    assert.ok(reversals<40)
  }
})
