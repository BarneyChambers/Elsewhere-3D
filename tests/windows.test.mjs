import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {wallContact,windowSense,leanOnWall,paneKey,breakCrossed} from '../src/windows.js'

function shop(extra=[]){
  const cut={x:4,w:1.5,b:.81,h:1.7,slot:0}
  const wall={room:'store',a:[-4,-1],u:[1,0],out:[0,-1],wall:0,y:0,rise:3.14,
    levels:[[cut,{x:6,w:1.2,b:0,h:2.37,door:true}],[{...cut,slot:4}]]}
  const tile=flat(0,0,[{a:wall.a,b:[4,-1],r:.055,y:-.3,h:7,glazing:wall},...extra])
  const g=world({mode:'horde'},tile)
  const z=infected('atGlass',[0,-1.63],g.seedInt,true)
  g.enemies.push(z)
  g.room={id:'store'}
  g.aim={p:g.p,y:1.42,axis:[0,0,-1]}
  const audio=[]
  g.sound=k=>audio.push(k)
  return {g,s:g.space,cut,wall,z,audio}
}

test('crowd probes prune dense cells while retaining a thick pier, a door jamb and a distant pane',t=>{
  const clutter=Array.from({length:48},(_,i)=>({
    a:[7.1,-7.3+i*.1],b:[7.5,-7.3+i*.1],r:.04,y:0,h:2
  }))
  const {g,s,z}=shop([...clutter,
    {a:[5.61,-4.2],b:[5.61,-3.8],r:.32,y:0,h:2},
    {a:[3.8,-2.55],b:[4.2,-2.55],r:.015,y:0,h:2,door:'hall'}
  ])
  const each=s.each.bind(s)
  function probe(prune){
    let visits=0
    s.each=(p,r,fn,bounds,...rest)=>p!==z.p?each(p,r,fn,bounds,...rest):
      each(p,r,w=>{visits++;return fn(w)},prune?bounds:undefined)
    z.p=[4,-4];z.scale=1
    const planes=[],out={setXYZW:(i,...v)=>planes.push(v)}
    wallContact(g,z,0,out,out,0)
    const walls=visits
    z.p=[0,-2.15]
    const seen=windowSense(g,z,2.15)
    return {planes,seen,walls,panes:visits-walls}
  }
  const full=probe(false),bounded=probe(true)
  assert.ok(Math.abs(full.planes[0][2]-1.265)<1e-8)
  assert.ok(Math.abs(full.planes[1][2]-1.315)<1e-8)
  assert.deepEqual(bounded.planes,full.planes)
  assert.ok(full.seen&&bounded.seen)
  t.diagnostic(`Wall callbacks fell from ${full.walls} to ${bounded.walls}, pane callbacks from ${full.panes} to ${bounded.panes}`)
  assert.ok(bounded.walls*10<full.walls)
  assert.ok(bounded.panes*10<full.panes)
})

test('a security wall stops arms on both sides, around a corner and only on its own floor',()=>{
  const wall=(a,b,door)=>({a,b,y:-24,h:3,r:.095,metro:true,door})
  const g=world({},flat(0,0,[
    wall([-2,0],[0,0]),wall([0,0],[0,3]),wall([0,0],[0,3]),
    wall([-3.68,0],[-2,0],'security'),wall([-8,0],[-3.68,0])
  ]))
  const z=Object.assign(infected('guard',[-.48,.47],7),{metro:'bunker'})
  function reach(y=-24){
    let first,second
    wallContact(g,z,y,{setXYZW:(i,...p)=>{first=p}},{setXYZW:(i,...p)=>{second=p}},0)
    return (dx,dz)=>first[2]>0&&[first,second].some(([x,v,limit])=>-dx*x-dz*v>limit)
  }
  assert.ok(reach()(0,-.74))
  assert.ok(reach()(.67,0))
  assert.ok(!reach()(-.76,0))
  assert.ok(!reach(-16)(0,-.74))
  z.p=[-.48,-.47]
  assert.ok(reach()(0,.75))
  assert.ok(!reach()(0,-.75))
  z.p=[-2.84,.43]
  assert.ok(reach()(0,-.86))
  g.space.open.add('security')
  assert.ok(!reach()(0,-.86))
  g.space.blocked.add('security')
  assert.ok(reach()(0,-.86))
})

test('only the visible openings pass a ray, on both sides and storeys',()=>{
  const {s}=shop()
  for(const y of [1.58,4.67]){
    assert.equal(s.project([0,0],y,[0,-2],y),1)
    assert.equal(s.project([0,-2],y,[0,0],y),1)
    assert(s.cast([0,-2],y,[0,0],y)<.5)
  }
  for(const [x,y] of [[0,.72],[0,2.54],[.733,1.32],[1.31,1.32],[2,1.32],[0,3.31]]){
    assert(s.project([x,0],y,[x,-2],y)<.5)
  }
  assert.deepEqual(s.move([0,0],[0,-.55],0),[0,-.55])
  assert(s.move([0,0],[0,-2],0)[1]>-.71)
  assert(s.project([0,0],1.43,[2.7,-3],1.42)<.4)
})

test('the rendered diagonal boards obstruct their own footprints and leave the gaps clear',()=>{
  const {s,cut}=shop()
  cut.boards=[[.34,.24],[1.01,-.12]]
  const test=(x,y)=>s.project([x,0],y,[x,-2],y,.01)
  assert(test(-.52,1.222)<.5)
  assert.equal(test(.52,1.222),1)
  assert.equal(test(0,1.59),1)
  assert(test(0,1.84)<.5)
})

test('one hit through glass, one shatter, no duplicate effects when loading the save',()=>{
  const {g,wall,z,cut,audio}=shop()
  g.horde.shoot()
  assert(z.hp<=0)
  assert(g.shotFX.hit)
  const key=paneKey(wall,cut,0)
  assert.equal(g.brokenPanes[key],true)
  assert.equal(g.shards.length,1)
  const from={p:g.p,y:1.37},to={p:z.p,y:1.37}
  assert.equal(breakCrossed(g,from,to),false)
  assert.equal(audio.filter(a=>a==='shatter').length,1)
  const restored=world({saved:JSON.parse(JSON.stringify(g.snapshot()))})
  assert.equal(restored.brokenPanes[key],true)
  assert.equal(restored.glassVersion,1)
  assert.equal(restored.shards.length,0)
  assert.equal(restored.brokenPanes[paneKey(wall,cut,1)],undefined)
})

test('an off-axis shoulder camera cannot hit through cover or shatter a pane behind cover',()=>{
  const {g,z}=shop([{a:[-.75,-.38],b:[.75,-.38],y:0,h:2.1,r:.03}])
  g.aim={p:[0,-.58],y:1.35,axis:[0,0,-1]}
  g.horde.shoot()
  assert(z.hp>0)
  assert.equal(g.shotFX.hit,false)
  assert.equal(g.glassVersion,0)
})

test('infected pound and reach in staggered phases, then look for a way around',()=>{
  const {g,z,audio}=shop()
  assert(windowSense(g,z,1.63))
  const attacks=new Set()
  let reach=false
  for(let frame=0;frame<600;frame++){
    g.time+=1/60
    if(frame%6===0)windowSense(g,z,1.63)
    leanOnWall(g,z,true,1/60)
    attacks.add(Math.round(z.press.drive*10))
    reach||=z.press.reach>0
  }
  assert(attacks.size>=9)
  assert(audio.includes('windowKnock')&&audio.includes('shatter')&&reach)
  assert(!leanOnWall(g,z,true,1/60).hold)
  assert(g.space.cast(g.p,1.26,z.p,1.36)<1)
  assert.equal(g.health,100)
  g.room=null
  assert.equal(leanOnWall(g,z,true,1/60),null)
  assert(!z.press)
})

test('limb limits are relative to the live facade, including boarding and open doorways',()=>{
  const {g,z,wall,cut}=shop()
  let face,aperture
  function capture(){
    wallContact(g,z,0,{setXYZW:(i,...p)=>{face=p}},{setXYZW:(i,...p)=>{aperture=p}},0)
  }
  z.p[0]=.21
  windowSense(g,z,1.63);capture()
  assert.deepEqual(face.slice(0,2),wall.out)
  assert(Math.abs(face[2]-.63)<.001&&face[3]>0)
  assert(Math.abs(aperture[0]+.21)<.001)
  assert(aperture[1]<cut.w/2&&aperture[2]>cut.b&&aperture[3]<cut.b+cut.h)
  g.brokenPanes[paneKey(wall,cut,0)]=true
  capture()
  assert(face[3]<-.24,'reach through a broken pane')
  cut.boards=[[.44,.1]]
  capture()
  assert.equal(aperture[1],0)
  z.p[0]=1.04
  windowSense(g,z,2);capture()
  assert.equal(aperture[1],0)
  z.p[0]=2
  g.space.open.add(wall.room)
  windowSense(g,z,2.61);capture()
  assert.equal(face[2],0)
})

test('an infected still trapped at a broken pane tries again unless the door opens',()=>{
  const {g,z}=shop()
  windowSense(g,z,1.63)
  g.time=9.85
  assert(!leanOnWall(g,z,true,1/60).hold)
  g.time=14.154
  assert(leanOnWall(g,z,true,1/60).hold)
  g.space.open.add(g.room.id)
  assert(!leanOnWall(g,z,true,1/60).hold)
})

test('boards stay in place under a crowd and a different floor is out of sight',()=>{
  const {g,z,cut}=shop()
  cut.boards=[[.46,.07]]
  assert(!windowSense(g,z,1.63))
  for(let i=0;i<300;i++){g.time+=1/60;leanOnWall(g,z,true,1/60)}
  assert.equal(g.glassVersion,0)
  assert.equal(z.press.reach,0)
  g.room={id:'other'}
  assert(!windowSense(g,z,1.63))
  assert(!leanOnWall(g,z,true,1/60))
})
