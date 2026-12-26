import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector2} from 'three'
import {World,surveyCurrent} from '../Elsewhere/src/index.js'
import {tidelands} from '../Elsewhere/src/tidelands.js'
import {primaryFloodplain} from '../Elsewhere/src/floodplain.js'
import {currentSpeed,currentGauge} from '../Elsewhere/src/water-current.js'
import {add,dist,dot,GRID,HALF,SIZE,tile} from '../src/geo.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {bankRates,currentAt} from '../src/water-current.js'
import {ground} from '../src/renderer.js'
import {boatWater} from '../src/boat-water.js'
import {depthAt} from '../src/swim.js'
import {helmHud} from '../src/boats/controls.js'
import {input,world} from './fixture.mjs'
import {helmStep} from '../src/boats/gameplay.js'
import {makeBoat,advanceHull} from '../src/boats/motion.js'
import {replayHelm} from '../src/boats/replay.js'
import {MovementHistory} from '../src/prediction.js'

const w=new World('Halcyon'),land=new Land(w)
const close=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)
const size=(GRID+1)**2
function straight(flow=0,depth=2){
  const space=new Space()
  const d={origin:[0,0],key:'0:0',shore:new Uint8Array(SIZE**2).fill(1),features:[],
    solids:[],wrecks:[],rooms:[],surfaces:[],heights:new Float32Array(size).fill(-depth),
    riverDepth:new Float32Array(size).fill(depth),riverFlow:new Uint8Array(size).fill(flow)}
  space.add(d)
  space.setWaterClock(4320)
  return {space,d}
}

test('current gauges on a generated tidal inlet and a river agree with the packed game sectors',()=>{
  for(const site of [tidelands(w),primaryFloodplain(w)]){
    const {p,kind}=currentGauge(site)
    const d=land.generate(...p.map(tile),0),space=new Space()
    assert.ok(d.waterCurrent)
    assert.ok(d.waterCurrent.byteLength<=200)
    const buffers=transferList(d)
    assert.equal(buffers.filter(b=>b===d.waterCurrent.buffer).length,1)
    space.add(structuredClone(d,{transfer:buffers}))
    assert.equal(boatWater(space,p).kind,kind)
    assert.ok(depthAt(space,p)>.6)
    for(const clock of [0,186,372,558,4320,8640]){
      space.setWaterClock(clock)
      const flow=currentAt(space,p)??[0,0],chart=surveyCurrent(w,p,clock)
      assert.ok(dist(flow,chart)<.06,kind+' '+clock+' '+flow+' vs '+chart)
      if(kind==='sea'&&clock===186)assert.ok(dot(flow,site.u)<-.25)
      if(kind==='sea'&&clock===558)assert.ok(dot(flow,site.u)>.25)
    }
    if(kind==='river'){
      space.setWaterClock(0)
      const normal=currentAt(space,p)
      space.setWaterClock(4320)
      assert.ok(dot(currentAt(space,p),site.u)>dot(normal,site.u))
    }
  }
})

test('a channel stays continuous on either side of a surveyed sector seam',()=>{
  const site=tidelands(w),p=add(site.p,site.u,1080*site.scale)
  const axis=Math.abs(site.u[0])>Math.abs(site.u[1])?0:1
  const q=p.slice(),side=site.u[axis]>0?1:-1
  q[axis]=tile(p[axis])*SIZE+side*HALF
  const cross=add(p,site.u,(q[axis]-p[axis])/site.u[axis])
  const space=new Space()
  space.setWaterClock(186)
  const velocities=[-.01,.01].map(t=>{
    const sample=add(cross,site.u,t)
    space.add(land.generate(...sample.map(tile),0))
    return currentAt(space,sample)
  })
  assert.equal(space.sectors.size,2)
  assert.ok(velocities.every(v=>v&&dot(v,site.u)<-.2))
  assert.ok(dist(...velocities)<.01)
})

test('the rendered river and tidal ripples carry the measured current through slack, reversal and flood',()=>{
  const rates=new Vector2()
  for(const site of [primaryFloodplain(w),tidelands(w)]){
    const {p,kind}=currentGauge(site),pitch=SIZE/GRID
    const q=p.map(v=>Math.round(v/pitch)*pitch)
    const space=new Space(),d=land.generate(...q.map(tile),0)
    space.add(d)
    const floor=ground(d),attr=floor.attributes.surfaceData
    const i=(q[0]-d.origin[0]+HALF)/pitch,j=(q[1]-d.origin[1]+HALF)/pitch
    const word=attr.getY(i+j*(GRID+1))
    const east=((word>>8)&255)-128,south=(word&255)-128
    // The signed factor changes with the clock. No vertex upload is
    // needed even if the player loads a save on the opposite tide.
    for(const time of [0,186,372,558,4320,8640,-186]){
      space.setWaterClock(time)
      bankRates(time,rates)
      const rate=kind==='river'?rates.x:rates.y
      const motion=[east*rate,south*rate]
      const physical=currentAt(space,q)??[0,0]
      assert.ok(dist(motion,physical)<.008,kind+' '+time+' '+motion+' vs '+physical)
    }
    floor.dispose()
  }
})

test('wet river triangles interpolate directions through a wrapped bearing and discard dry vertices',()=>{
  const {space,d}=straight(255),p=[.5,.5]
  const k=GRID/2*(GRID+2)
  d.riverFlow[k+1]=1
  d.riverFlow[k+GRID+1]=128
  d.riverDepth[k+GRID+1]=-.1
  const v=currentAt(space,p)
  assert.ok(v[0]>.75&&Math.abs(v[1])<.025)
  d.riverDepth.fill(.12)
  assert.ok(currentAt(space,[0,0])[0]<.15)
  d.riverDepth.fill(-.001)
  assert.equal(currentAt(space,p),null)
  d.riverDepth.fill(3)
  delete d.riverFlow
  assert.equal(currentAt(space,p),null)
  assert.equal(currentAt(space,[900,0]),null)
})


const hull=()=>makeBoat({id:'mooring/skiff',p:[0,0],yaw:0,y:0,site:'mooring',water:'river',
  order:{key:'skiff',stamp:421,scheme:3}})
const clear=()=>({ok:true,level:0,depth:2,kind:'river'})
const driver=space=>{
  const helm=hull()
  helm.v=4
  return {space,helm,boats:new Map([[helm.id,helm]]),time:0,seedInt:9,
    mode:'explore',rain:0,pitch:0,camYaw:0,p:helm.p}
}

test('the river carries a moving hull through each checked sweep and releases it at the mooring',()=>{
  const {space}=straight(),rate=currentSpeed('river',2,4320)
  for(const fps of [30,60,90]){
    const b=hull(),a=hull()
    for(let i=0;i<fps;i++)advanceHull(b,{},1/fps,clear,true,space)
    assert.deepEqual(b.p,[0,0])
    b.v=a.v=4
    for(let i=0;i<fps;i++){
      advanceHull(b,{w:true},1/fps,clear,true,space)
      advanceHull(a,{w:true},1/fps,clear,true)
    }
    close(b.p[0],rate)
    close(a.p[1],b.p[1])
    close(b.v,a.v)
    close(b.fuel,a.fuel)
    assert.ok(b.distance>a.distance)
    for(let i=0;i<6*fps;i++)advanceHull(b,{jump:true},1/fps,clear,true,space)
    const stopped=b.p.slice()
    close(b.v,0)
    advanceHull(b,{},.1,clear,true,space)
    assert.deepEqual(b.p,stopped)
  }
  const b=hull()
  b.v=6
  const limit=p=>p[0]>.037?{ok:false,reason:'obstacle'}:clear()
  const hit=advanceHull(b,{w:true},.12,limit,true,space)
  assert.equal(hit.reason,'obstacle')
  assert.ok(b.p[0]>0&&b.p[0]<=.037)
  assert.equal(b.v,0)
  b.v=3
  const snap=structuredClone(b.p)
  const fuel=b.fuel
  assert.equal(advanceHull(b,{w:true},.05,()=>({ok:false,reason:'unloaded'}),true,space).reason,'unloaded')
  assert.deepEqual(b.p,snap)
  assert.equal(b.fuel,fuel)
})

test('a helm correction reproduces drift without a second engine burn or change in through-water speed',()=>{
  const {space}=straight(),g=driver(space),other=driver(space),steps=[]
  for(let n=0;n<12;n++){
    const input={w:true,a:n>4},dt=1/30
    g.time+=dt
    helmStep(g,input,dt)
    steps.push({input,dt,seq:n,helm:g.helm.id})
  }
  const fuel=other.helm.fuel,b=g.helm
  replayHelm(other,{time:0},steps,-1,0,false)
  assert.deepEqual(other.helm.p,b.p)
  assert.deepEqual(other.velocity,g.velocity)
  assert.equal(other.helm.fuel,fuel)
  assert.ok(b.p[0]>.18)
  close(g.velocity[0],b.u[0]*b.v-b.u[1]*b.drift+currentSpeed('river',2,4320))
  close(g.speed,Math.hypot(...g.velocity))
})

test('a swimmer can make progress against the stream after a partial acknowledgement',()=>{
  const {space}=straight(),history=new MovementHistory(),dt=.05
  const g={space,p:[0,0],time:0,swimming:true,y:0,velocity:[0,0],yaw:0}
  const f={p:[0,0],velocity:[0,0],speed:0,y:0,yaw:0,time:0,actor:{air:false,vertical:0}}
  for(let i=0;i<10;i++){
    history.record(g,{},dt,i)
    history.stride([0,0],0,false,0,true)
    history.finish()
    g.time+=dt
  }
  history.reconcile(g,f,0,.02,false)
  close(history.target[0],currentSpeed('river',2,4320)*.48)
  assert.deepEqual(g.velocity,[0,0])
  for(const step of history.steps){step.motion=[-1,0];step.vel=1.62}
  history.reconcile(g,f,0,.02,false)
  assert.ok(history.target[0]<-.12)
})

test('a swimmer drifts without input at the same ground speed as a channel gauge',()=>{
  const g=world({mode:'explore'}),{space}=straight()
  g.space=space
  g.y=g.footing(0)
  assert.equal(g.swimming,true)
  for(let n=0;n<30;n++)g.walk(input,1/30)
  close(g.p[0],currentSpeed('river',2,4320))
  close(g.p[1],0)
  assert.deepEqual(g.velocity,[0,0])
  g.camYaw=-Math.PI/2
  for(let n=0;n<60;n++)g.walk({...input,w:true},1/30)
  assert.ok(g.p[0]<0)
})

test('the helm reports where the current goes, in knots, until a safety message takes priority',()=>{
  const g=driver(straight().space)
  g.helm.depth=2
  assert.match(helmHud(g).hint,/Current E 1\.9 kn/)
  g.helm.waiting=true
  assert.doesNotMatch(helmHud(g).hint,/Current/)
  g.helm.waiting=false
  g.space.get(g.p).riverFlow.fill(192)
  assert.match(helmHud(g).hint,/Current N 1\.9 kn/)
  g.space.get(g.p).riverFlow.fill(96)
  assert.match(helmHud(g).hint,/Current SW 1\.9 kn/)
})
