import test from 'node:test'
import assert from 'node:assert/strict'
import {boatTypes} from '../src/boats/catalogue.js'
import {makeBoat,advanceHull,floatBoat,boatPoint} from '../src/boats/motion.js'
import {add,dist,dist2,facing,normal} from '../src/geo.js'
import {sampleWaves} from '../src/waves.js'

const deep={ok:true,kind:'sea',depth:130,level:0}
const ocean=()=>deep
const boat=(key='skiff',yaw=0)=>makeBoat({
  id:'mooring/'+key,p:[0,0],yaw,y:0,site:'mooring',water:'sea',order:{key,stamp:421,scheme:3}
})
function sail(b,keys,seconds,fps=60,clear=ocean,consume=true){
  for(let i=0;i<Math.round(seconds*fps);i++){
    const blocked=advanceHull(b,keys,1/fps,clear,consume)
    if(blocked)return blocked
  }
}
const close=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<=e,a+' vs '+b+' ± '+e)

test('every hull reaches cruising speed, sheds way, reverses and stops under its own power',()=>{
  const tested=new Set()
  for(const {key} of boatTypes){
    const b=boat(key),{plan:p}=b
    assert.equal(b.fuel,p.fuel)
    assert.ok(!sail(b,{w:true},36),key)
    assert.ok(b.v>p.speed*.91&&b.v<=p.speed+.01,key+' '+b.v+' of '+p.speed)
    assert.ok(b.p[1]<-50&&b.fuel>0&&b.fuel<p.fuel,key)
    close(b.p[0],0)
    const speed=b.v
    sail(b,{},.5)
    assert.ok(b.v>0&&b.v<speed,key)
    sail(b,{jump:true},25)
    close(b.v,0)
    const at=b.p.slice()
    sail(b,{s:true},8)
    assert.ok(b.v<-.5&&b.v>=-p.reverse-.01&&b.p[1]>at[1]+2,key)
    sail(b,{jump:true},12)
    close(b.v,0)
    tested.add(p.tier)
  }
  assert.equal(tested.size,5)
})

test('rudder response reverses astern and lateral resistance damps a turn without pivoting at rest',()=>{
  const b=boat()
  sail(b,{d:true},3)
  close(b.yaw,0)
  for(const sign of [1,-1]){
    const b=boat(),keys=sign===1?{w:true}:{s:true}
    sail(b,keys,3)
    const before=b.p.slice()
    sail(b,{...keys,d:true},1)
    assert.ok(b.yaw*sign>.08&&b.p[0]>before[0])
    assert.ok(b.drift<0)
    sail(b,{jump:true},7)
    close(b.drift,0,.001)
    const point=b.p.slice(),angle=b.yaw
    sail(b,{a:true},1)
    close(dist(b.p,point),0,.001)
    close(b.yaw,angle,.001)
  }
})

test('docking speed and analogue input stay distinct from full throttle, a dead motor can still stop',()=>{
  for(const key of ['record','skiff','punt']){
    const dock=boat(key),half=boat(key),fast=boat(key)
    sail(dock,{w:true,slow:true},20)
    sail(half,{gas:.53,steer:.12},20)
    sail(fast,{w:true},20)
    assert.ok(dock.v>.8&&dock.v<=2.2,key)
    assert.ok(half.v>dock.v&&half.v<fast.v&&half.yaw!==0,key)
    const old=fast.v
    fast.fuel=.00001
    sail(fast,{w:true},2)
    assert.equal(fast.fuel,0)
    assert.ok(fast.v<old)
    sail(fast,{jump:true},27)
    close(fast.v,0)
    sail(fast,{w:true},4)
    close(fast.v,0)
    fast.fuel=fast.plan.fuel;fast.hp=0
    sail(fast,{w:true},4)
    close(fast.v,0)
    const free=boat(key)
    sail(free,{w:true},6,60,ocean,false)
    assert.equal(free.fuel,free.plan.fuel)
  }
})

test('a short helm course agrees at 24, 60 and 144 Hz, including its fuel bill',()=>{
  const run=fps=>{
    const b=boat('cruiser')
    for(const [keys,s] of [[{w:true},6],[{w:true,d:true},1],[{w:true},2],[{w:true,a:true},1],[{},2]]){
      sail(b,keys,s,fps)
    }
    return b
  }
  const ref=run(60)
  for(const rate of [24,144]){
    const b=run(rate)
    close(dist(b.p,ref.p),0,.65)
    close(b.v,ref.v,.08)
    close(b.yaw,ref.yaw,.015)
    close(b.fuel,ref.fuel,.01)
  }
})

test('a loaded obstruction stops a fast hull inside a long frame, including a mid-frame crossing',()=>{
  const b=boat('record')
  sail(b,{w:true},23)
  const start=b.p.slice(),probe=[]
  const blocked=advanceHull(b,{w:true},.082,p=>{
    const m=start[1]-p[1];probe.push(m)
    return m>1.3&&m<1.7?{ok:false,reason:'bridge'}:deep
  },true)
  assert.equal(blocked.reason,'bridge')
  assert.ok(blocked.impact>20)
  assert.ok(probe.length>=4)
  assert.ok(dist(b.p,start)<=1.3)
  close(b.v,0);close(b.drift,0)
  const at=b.p.slice()
  sail(b,{s:true},1)
  assert.ok(b.p[1]>at[1])
})

test('missing water pauses safely before consuming fuel, with momentum available on release',()=>{
  const b=boat('flybridge')
  sail(b,{w:true},7)
  const old=structuredClone(b),gap={ok:false,reason:'unloaded',missing:[0,-192]}
  const result=advanceHull(b,{w:true,a:true},1/24,()=>gap,true)
  assert.deepEqual(result,gap)
  for(const k of ['p','v','u','fuel','hp','yaw','steer','drift','throttle'])assert.deepEqual(b[k],old[k],k)
  assert.ok(!advanceHull(b,{w:true},1/24,ocean,true))
  assert.ok(b.p[1]<old.p[1])
})

test('probes, seats and boarding use the same right-handed, bow-forward frame at every heading',()=>{
  for(const angle of [0,.49,-2.91,Math.PI,Math.PI/2]){
    const b=boat('bluewater',angle)
    b.p=[12027805,-8020353]
    b.y=341.02
    const local=[.89,1.45,-3.2],u=facing(angle)
    const [x,y,z]=boatPoint(b,local)
    close(dist([x,z],add(add(b.p,u,3.2),normal(u),.89)),0)
    close(y,342.47)
    b.pitch=.16;b.roll=.19
    assert.ok(boatPoint(b,[0,0,-1])[1]>b.y)
    assert.ok(boatPoint(b,[1,0,0])[1]>b.y)
    const q=boatPoint(b,local)
    close(dist2(b.p,[q[0],q[2]])+(q[1]-b.y)**2,.89**2+1.45**2+3.2**2,1e-5)
  }
})

test('floating follows the rendered wave trains, settles in the shallows and stays bounded through a storm',()=>{
  const g={seedInt:384,time:0,localWeather:{wind:[12,9],storm:1,rain:1}}
  for(const key of ['bluewater','record','skiff']){
    const b=boat(key,.28)
    b.p=[8202458.98,-4078659.33];b.waterY=12;b.depth=112
    floatBoat(g,b,0,true)
    let high=0,low=0,error=0,samples=0
    for(let i=0;i<1500;i++){
      g.time+=1/60
      floatBoat(g,b,1/60)
      const target=b.waterY+sampleWaves(g,b.p,b.depth,b.kind).height
      error+=Math.abs(target-b.y)
      high=Math.max(high,b.y-b.waterY);low=Math.min(low,b.y-b.waterY)
      assert.ok(Number.isFinite(b.heave)&&Math.abs(b.pitch)<.63&&Math.abs(b.roll)<.74)
      samples++
    }
    assert.ok(high>.2&&low<-.2&&error/samples<.39,key+' '+[high,low,error/samples])
    b.depth=0
    for(let j=0;j<300;j++)floatBoat(g,b,1/60)
    close(b.y,b.waterY,.006)
    close(b.heave,0,.006)
    close(b.pitch,0,.006)
    close(b.roll,0,.006)
  }
})
