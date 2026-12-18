import assert from 'node:assert/strict'
import test from 'node:test'
import {separation,meetingPoint,departureProblem} from '../src/reunion.js'

function pair(kind){
  const g={p:[0,0],y:0,space:{},cache:{crew:{beans:4,bandage:1}},
    partner:{id:'crew',name:'Tess',joined:true,follow:true,health:61,stuck:2.5,
      p:[9,0],y:kind==='stairs'?3:0,outfit:'female-mechanic',home:{name:'Shed',p:[20,0]}}}
  const s=g.space
  const barrier=(p,q)=>kind==='gate'&&!s.open&&Math.min(p[0],q[0])<=4&&Math.max(p[0],q[0])>4
  s.get=([x,z])=>x>=-1&&x<=14&&Math.abs(z)<=3
  s.room=()=>kind==='stairs'?{stairs:{levels:2}}:undefined
  s.ground=([x])=>kind==='stairs'?Math.min(3,Math.max(0,(x-1)/2)):0
  s.water=([x])=>kind==='water'&&x>3&&x<7
  s.solid=p=>kind==='gate'&&!s.open&&Math.abs(p[0]-4)<.34
  s.move=(p,d)=>{
    const q=p.map((v,i)=>v+d[i])
    return barrier(p,q)||s.solid(q)||s.water(q)?p:q
  }
  s.cast=(p,y,q,z,r,ignore,fences,glass,also,cover,probe)=>{
    if(!barrier(p,q))return 1
    if(probe)probe.wall={door:'mill-gate',fence:true}
    return Math.abs((4-p[0])/(q[0]-p[0]))
  }
  return g
}
function walk(g,plan){
  assert.ok(plan?.points?.length>1)
  let previous=g.p,h=g.y
  for(const p of plan.points){
    assert.ok(g.space.get(p))
    assert.ok(!g.space.water(p)&&!g.space.solid(p))
    const v=p.map((x,i)=>x-previous[i])
    assert.ok(Math.hypot(...v)<1.17)
    const after=g.space.move(previous,v)
    assert.ok(Math.hypot(...after.map((x,i)=>x-p[i]))<1e-5)
    h=g.space.ground(p,h)
    previous=p
  }
  assert.deepEqual(plan.p,previous)
  assert.equal(plan.y,h)
}
test('a closed gate stops boarding and the meeting pin stays on the accessible side',()=>{
  const g=pair('gate')
  const before=structuredClone({a:g.partner,items:g.cache})
  assert.equal(separation(g).kind,'gate')
  assert.match(departureProblem(g),/Tess.*gate/i)
  const plan=meetingPoint(g)
  assert.equal(plan.kind,'gate')
  walk(g,plan)
  assert.ok(plan.p[0]>2&&plan.p[0]<4)
  assert.deepEqual({a:g.partner,items:g.cache},before)
  g.space.open=true
  g.partner.stuck=0
  assert.equal(departureProblem(g),'')
  assert.equal(separation(g),null)
})
test('the stair route reaches the right landing without a jump between decks',()=>{
  const g=pair('stairs')
  assert.equal(separation(g).kind,'stairs')
  assert.match(departureProblem(g),/Tess.*stair/i)
  const plan=meetingPoint(g)
  walk(g,plan)
  assert.ok(plan.y>2.4)
  assert.ok(plan.p[0]>6)
  assert.equal(g.partner.health,61)
  assert.equal(g.partner.outfit,'female-mechanic')
})
test('a water crossing gets a dry pin and a distant follower cannot travel through it',()=>{
  const g=pair('water')
  const plan=meetingPoint(g)
  assert.equal(plan.kind,'water')
  assert.ok(plan.p[0]>1&&plan.p[0]<3)
  walk(g,plan)
  assert.match(departureProblem(g),/water|shore|bank/i)
  g.partner.p=[400,0]
  assert.equal(separation(g).kind,'distance')
  assert.equal(meetingPoint(g),null)
  assert.match(departureProblem(g),/Tess/)
})
test('a waiting or riding companion never blocks a solo ticket, and a stale blockage clears on reunion',()=>{
  const g=pair('gate')
  g.partner.follow=false
  assert.equal(departureProblem(g),'')
  g.partner.follow=true
  g.partner.ride='car'
  assert.equal(departureProblem(g),'')
  g.partner.ride=null
  g.partner.p=[1,0]
  assert.equal(departureProblem(g),'')
  assert.equal(separation(g),null)
  assert.deepEqual(g.cache.crew,{beans:4,bandage:1})
})

test('choosing to leave a follower waiting is explicit and preserves their pack, injuries and role',async()=>{
  const {waitAtStop,pinMeeting}=await import('../src/reunion.js')
  const g=pair('gate')
  const a=g.partner
  const pack=g.cache[a.id]
  const old=structuredClone([a.p,a.health,a.outfit,a.id,pack])
  assert.equal(waitAtStop(g,false),false)
  assert.equal(a.follow,true)
  assert.equal(pinMeeting(g),true)
  assert.deepEqual(g.marker,g.route.at(-1))
  assert.ok(g.marker[0]<4)
  assert.equal(waitAtStop(g,true),true)
  assert.equal(a.follow,false)
  assert.equal(departureProblem(g),'')
  assert.deepEqual([a.p,a.health,a.outfit,a.id,g.cache[a.id]],old)
  assert.equal(g.partner,a)
  assert.equal(g.cache[a.id],pack)
  assert.equal(waitAtStop(g,true),false)
})
