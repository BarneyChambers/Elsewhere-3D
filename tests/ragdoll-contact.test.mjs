import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,centroid,facing,normal,tile} from '../src/geo.js'
import {infected,infectedSnapshot,infectedState,MAX_INFECTED} from '../src/horde.js'
import {barrier,kerbFloor,nearbyKerbs,recoveryStep} from '../src/ragdoll-surfaces.js'
import {junctionKerbs} from '../src/roadside.js'
import {inWell,onStair,stairBarriers,stairHeight} from '../src/stairs.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {Land,transferList} from '../src/tiles.js'
import {flat,input,world} from './fixture.mjs'

const rates=[30,60,120]
function checkBody(b){
  for(const p of b.joints)assert.ok(Number.isFinite(p.x+p.y+p.z))
  for(const v of b.velocity)assert.ok(v.lengthSq()<=22**2+.00001)
  for(const {a,b:i,min,max} of b.links)if(min===max){
    assert.ok(Math.abs(b.joints[a].distanceTo(b.joints[i])-min)<.079,'stretched link '+a+'/'+i)
  }
}
function impact(g,z,dir,speed,side){
  g.enemies=[z]
  assert.ok(g.horde.contacts.scatter(g,z,dir,speed,side))
  return z.ragdoll
}

test('a swept limb hits a thin wall or round post without sticking to empty space above it',()=>{
  const wall={a:[-4,0],b:[4,0],y:0,h:1.2,r:.033}
  for(const sign of [-1,1]){
    const p=new V(.31,.6,.39*sign)
    assert.equal(barrier(p,new V(0,.64,-.41*sign),.07,wall),1)
    assert.ok(Math.abs(p.z+.103*sign)<1e-10)
    assert.equal(p.x,.31)
    const dot={...wall,a:[0,0],b:[0,0]}
    const hand=new V(0,.65,.4*sign)
    assert.equal(barrier(hand,new V(0,.65,-.4*sign),.07,dot),1)
    assert.ok(hand.z*sign<-.102)
  }
  const toe=new V(0,1.23,0)
  assert.equal(barrier(toe,new V(0,1.48,0),.08,wall),2)
  assert.equal(toe.y,1.28)
  assert.equal(barrier(new V(.15,1.32,.02),toe,.08,wall),0)
})

test('an impact on the lower flight clears the riser face before crossing each nosing',()=>{
  const s={id:'flight',p:[0,0],u:[0,-1],v:[1,0],y:0,levels:2,rise:3.3,steps:9,half:1.383,
    run:9*.263,length:9*.263+1.42,gap:.014,design:{frame:'steel',side:'open',open:false}}
  const width=s.run/s.steps,rise=s.rise/(2*s.steps)
  const walls=[]
  stairBarriers({solids:walls,solid(a,b,y,h,entity,r){walls.push({a,b,y,h,entity,r})}},s)
  for(const hz of [24,60,120])for(const hp of [0,45])for(const preset of [1,22]){
    const g=world({mode:'explore'},flat(0,0,walls))
    g.space.room=()=>({id:s.id,stairs:s,y:0})
    const start=onStair(s,s.run*(hp?.13:.57),.691)
    const z=Object.assign(infected('target',start,3),{hp,model:3,scale:1,yaw:Math.PI,
      floorY:stairHeight(s,start,s.y),attire:attireCode(g.seedInt,'target',{preset})})
    const b=impact(g,z,hp?s.u:[0,1],hp?2.22:4.8,1)
    const before=b.joints.map(p=>p.clone())
    for(let n=0;n<4*hz&&!b.sleeping&&!b.recovered;n++){
      b.step(g,z,null,1/hz,false)
      checkBody(b)
      for(const [j,q] of b.joints.entries()){
        if(b.age>.7)assert.ok(q.distanceTo(before[j])*hz<15,'late jump on joint '+j)
        before[j].copy(q)
        if(q.x<=0||q.x>s.half)continue
        const i=Math.max(0,Math.ceil(-q.z/width))
        if(i>=s.steps)continue
        const distance=Math.hypot(q.z+i*width,Math.max(0,q.y-(i+1)*rise))
        assert.ok(distance>=b.radii[j]-.002,'joint '+j+' entered step '+i)
      }
    }
    assert.ok(hp?b.recovered:b.sleeping)
    if(!hp)assert.ok(!b.stairs&&!b.walls.length)
  }
})

test('front, glancing and lateral panel hits cannot push a joint through a barrier as the gap closes',()=>{
  for(const hz of rates)for(const side of [0,-.92,.92,'slide']){
    const slide=side==='slide',speed=slide?0:side?14:27,yaw=slide?-Math.PI/2:0
    const wall={a:[-22,slide?-5.7:-6.25],b:[22,slide?-5.7:-6.25],r:.044,y:0,h:7.5}
    const g=world({mode:'explore',benchmark:true},flat(0,0,[wall]))
    g.readyAtSpawn()
    const v={id:'car',model:0,type:'car',p:[0,slide?-2.7:0],u:facing(yaw),yaw,v:speed,lateral:slide?12:0,y:0,hp:100,fuel:95}
    g.vehicles.car=v;g.driving=v.id;g.speed=speed;g.p=v.p.slice();g.reindex()
    const z=infected('target0',slide?[0,-4.08]:[side,-4],3)
    Object.assign(z,{hp:98,scale:1,model:1,yaw:yaw+Math.PI,wait:1,sight:100,wander:5})
    g.enemies=[z]
    let touched=false
    for(let i=0;i<hz*6&&!z.ragdoll?.sleeping;i++){
      if(slide){
        if(i/hz>.105)v.lateral=0
        v.p=add(v.p,normal(v.u),v.lateral/hz)
        g.p=v.p.slice();g.time+=1/hz;g.reindex()
        g.horde.tick++
        g.horde.contacts.begin(g,1/hz)
        g.horde.contacts.update(g.horde,z,1/hz)
      }else g.update(1/hz,{...input,...i/hz<.248?{w:true}:{jump:true}})
      const body=z.ragdoll
      if(!body)continue
      checkBody(body)
      for(const [j,p] of body.joints.entries()){
        const distance=p.z-body.radii[j]-wall.a[1]-wall.r
        assert.ok(distance>=-.0001,'crossed wall at '+hz+' Hz')
        if(distance<=.002)touched=true
      }
    }
    assert.ok(touched&&z.ragdoll.sleeping)
    assert.equal(g.stats.kills,1)
    if(!slide&&side)assert.ok(z.p[0]*side>0)
  }
})

test('staggered simulation keeps physical time through 250 simultaneous impacts and releases all active work',()=>{
  for(const hz of rates){
    const g=world({mode:'explore'}),h=g.horde,c=h.contacts
    g.enemies=Array.from({length:MAX_INFECTED},(_,i)=>{
      const angle=(i%9-4)*.071
      const z=infected('crowd/'+i,[(i%9-4)*.696,-4-Math.floor(i/9)*.712],g.seedInt,true)
      Object.assign(z,{yaw:Math.PI,hp:-3,deadTime:0,scale:1,model:i%4+1})
      c.scatter(g,z,[Math.sin(angle),-Math.cos(angle)],13,i%2?1:-1)
      return z
    })
    let staggered=false
    for(let i=0;i<6*hz;i++){
      h.tick++;c.begin(g,1/hz)
      if(c.stride>1)staggered=true
      for(const z of g.enemies){
        c.update(h,z,1/hz)
        const b=z.ragdoll
        if(b.sleeping)continue
        assert.ok(Math.abs(b.age+b.elapsed-(i+1)/hz)<.00001)
        if(i%Math.floor(hz/10)===0)checkBody(b)
      }
      if(!c.active)break
    }
    assert.ok(staggered)
    assert.equal(c.active,0)
    assert.ok(g.enemies.every(z=>z.ragdoll.sleeping&&z.ragdoll.walls.length===0))
  }
})

test('a wounded actor can brace towards dry ground without moving through a wall or into deep water',()=>{
  const wall={a:[-4,-.55],b:[4,-.55],r:.05,h:2.8,y:0}
  const g=world({mode:'explore'},flat(0,0,[wall]))
  g.space.water=p=>p[1]>-.8
  assert.equal(recoveryStep(g.space,[0,0],0,false),undefined)
  wall.snapped=true
  const landing=recoveryStep(g.space,[0,0],0,false)
  assert.ok(landing.shift&&!g.space.water(landing.foot))
  assert.equal(recoveryStep(g.space,[0,2.4],0,false),undefined)
})

test('repositioning an unseen pursuer releases its old world-space pose',()=>{
  const g=world()
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(i||j)g.integrate(flat(i,j))
  g.horde.flow.update(g,true)
  const z=infected('return',[0,-185],g.seedInt,true)
  z.hp=25;z.missing=1
  impact(g,z,[0,-1],5,1)
  assert.ok(g.horde.returnPursuer(z))
  assert.ok(!z.ragdoll&&!infectedSnapshot(z).knockdown)
  assert.equal(z.hp,25)
  assert.equal(z.missing,1)
})

test('a generated raised shopping-street kerb supports the body without changing movement or retaining its sector',()=>{
  const d=new Land(new World('Salt-1XQQGTC',{cacheScale:.1})).generate(31001,-10534,0,'coarse')
  const g=world({mode:'explore'},d)
  assert.ok(d.kerbRuns.byteLength<8192&&transferList(d).includes(d.kerbRuns.buffer))
  const p=[3968132.673671365,-1348336.4637918472],u=[-.6379878913423427,-.7700463950312026],n=normal(u)
  const grade=.00278566024,cap=3.479665637,road=g.space.height(p)
  assert.ok(cap-road>.09&&!g.space.solid(p,road,.31))
  for(const hz of rates){
    const z=infected('kerb1.88',add(p,n,-1.88),3)
    Object.assign(z,{hp:0,scale:1,model:1,yaw:Math.atan2(n[0],-n[1])})
    const b=impact(g,z,n,3.32,-1)
    let contact=false
    for(let i=0;i<hz*4&&!b.sleeping;i++){
      b.step(g,z,null,1/hz,false)
      checkBody(b)
      for(const [j,q] of b.joints.entries()){
        const x=q.x-p[0],v=q.z-p[1],along=x*u[0]+v*u[1]
        if(Math.abs(along)>2.58||Math.abs(x*n[0]+v*n[1])>.113)continue
        const clearance=q.y-b.radii[j]-cap-along*grade
        assert.ok(clearance>-.001)
        if(clearance<.005)contact=true
      }
    }
    assert.ok(contact&&b.sleeping&&!b.kerbs)
  }
  assert.equal(g.space.height(p),road)
  assert.ok(!g.space.solid(p,road,.31))
})

test('merged kerb strips follow crossing ramps and end at gaps, including a neighbouring sector seam',()=>{
  const d=flat(1,0),g=world()
  const p=[[-3,0],[-2,0],[-1.4,0],[-.78,0],[0,0],[.78,0],[1.4,0],[2,0],[3,0]].map(([x,z])=>[65+x,z])
  const corner={p,walkA:true,walkB:true,ramp:{p:[65,0],u:[1,0]},normals:p.map(()=>[0,1])}
  const draw={origin:d.origin,near:{quad(){}},owns:()=>true,h:()=>0,kerbRuns:[],junctions:[{arms:[],corners:[corner]}]}
  junctionKerbs(draw)
  d.kerbRuns=Float32Array.from(draw.kerbRuns)
  assert.ok(d.kerbRuns.length<6*(p.length-1))
  g.integrate(d)
  const body={sample:[0,0]}
  nearbyKerbs(body,g.space,[63.8,0],2.2)
  const y=x=>kerbFloor(body.kerbs,new V(x,.12,.099),.1,0)
  assert.ok(y(63)>.105&&y(63.9)>.05&&y(63.9)<.07)
  assert.ok(y(65)>.011&&y(65)<.013)
  assert.equal(y(61.8),0)
  g.space.remove(d.key)
  nearbyKerbs(body,g.space,[63.8,0],2.2)
  assert.equal(y(63),0)
})

test('resuming on a sloped viaduct or on the road below preserves the starting level',()=>{
  const d=flat(),p=[[0,-24],[0,24]],heights=[4.8,7.2]
  d.surfaces=[{p,id:'pass',r:5,box:[-5,-24,5,24],stacked:true,kind:'viaduct',structure:{path:p,heights}}]
  const g=world({mode:'explore'},d)
  for(const hz of rates)for(const y of [0,6]){
    let z=Object.assign(infected('grade',[0,0],3),{hp:0,model:3,scale:1,floorY:y})
    let b=impact(g,z,[0,-1],3.4,1)
    for(let i=0;i<4*hz&&!b.sleeping;i++){
      if(i===hz/5){
        z=infectedState(infectedSnapshot(z))
        b=z.ragdoll
      }
      b.step(g,z,null,1/hz,false)
      assert.ok(Math.abs(b.origin.y-y)<.23)
      for(const [j,q] of b.joints.entries()){
        assert.ok(q.y-b.radii[j]>=g.space.ground([q.x,q.z],y)-.001)
      }
    }
    assert.ok(b.sleeping)
  }
})

test('both Yorkbridge flights keep a knockdown above the cut terrain across a save',()=>{
  const map=new World('Halcyon',{cacheScale:.1}),land=new Land(map)
  const house=map.query(centerBox([836887,588966.9],64),19).find(f=>f.split&&
    f.tags['addr:housenumber']==='64'&&f.tags['addr:street']==='Yorkbridge Road')
  const d=land.generate(...centroid(house.p).map(tile),0,'coarse')
  const flights=d.surfaces.filter(f=>f.flight&&f.id.startsWith(house.id+'/'))
  assert.equal(flights.length,2)
  const g=world({mode:'explore'},d)
  for(const {flight:s} of flights)for(const sign of [-1,1])for(const hz of [24,60,120]){
    const p=onStair(s,s.run*.54,0),floorY=s.y+s.rise*.54
    assert.ok(floorY>g.space.height(p)+1)
    let z=Object.assign(infected('terrace',p,3),{hp:0,scale:1,model:1,floorY,
      yaw:Math.atan2(s.u[0],-s.u[1])})
    let b=impact(g,z,s.u.map(v=>sign*v),2.45,sign)
    assert.equal(z.floorY,floorY)
    for(let i=0;i<4*hz&&!b.sleeping;i++){
      if(i===Math.floor(hz*.4)){
        z=infectedState(JSON.parse(JSON.stringify(infectedSnapshot(z))))
        b=z.ragdoll
      }
      b.step(g,z,null,1/hz,false)
      checkBody(b)
      assert.equal(z.floorY,b.origin.y)
      assert.ok(Math.abs(b.origin.y-g.space.ground(z.p,floorY))<.002)
    }
    assert.ok(b.sleeping&&b.indoor&&!b.stairs)
    assert.ok(b.joints.every(q=>q.y>s.y-.01))
  }
})

test('the Ash Street stair receives a fall on the treads and keeps a second body underneath the return',()=>{
  const land=new Land(new World('Hollow-18PWFT0',{cacheScale:.1}))
  const [i,j]=[-3720890.76,8773177.25].map(tile),d=land.generate(i,j,0,'coarse')
  const g=world({mode:'explore'},d)
  g.integrate(land.generate(i-1,j,0,'coarse'))
  const s=d.rooms.find(r=>r.name==='18 Ash Street').stairs
  for(const hz of rates)for(const side of [1,-1]){
    const f=side===1?.4:.6,start=onStair(s,s.run*f,s.half*.5*side)
    const z=infected('step'+side+'/'+f,start,3)
    Object.assign(z,{hp:0,model:1,scale:1,yaw:Math.atan2(s.u[0],-s.u[1]),floorY:stairHeight(s,start,s.y)})
    const b=impact(g,z,s.u,2.45,side)
    let contact=false
    for(let n=0;n<6*hz&&!b.sleeping;n++){
      b.step(g,z,null,1/hz,false)
      checkBody(b)
      if(side===-1)assert.ok(Math.abs(b.origin.y-s.y)<.01)
      for(const [k,q] of b.joints.entries()){
        const pt=[q.x,q.z]
        if(!inWell(s,pt))continue
        const y=stairHeight(s,pt,b.origin.y,true)
        if(y>b.origin.y+1.06)continue
        const clearance=q.y-b.radii[k]-y
        assert.ok(clearance>=-.001)
        if(clearance<.005)contact=true
      }
    }
    assert.ok(b.sleeping&&contact)
  }
})
