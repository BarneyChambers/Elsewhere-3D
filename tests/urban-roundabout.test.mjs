import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {circleStation} from '../Elsewhere/src/circle-layout.js'
import {add,along,centerBox,clamp,cross,dir,dist,dist2,dot,heading,length,sub,TAU,tile,unit} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {roadContact} from '../src/road-grip.js'
import {Space} from '../src/space.js'
import {Game} from '../src/game.js'
import {input} from './fixture.mjs'

const seed='Salt-1XQQGTC',focus=[3725677.6,-4977954.5]
const world=new World(seed),features=world.query(centerBox(focus,45),19)
const ring=features.find(f=>f.circle)
const {centre,track,core,arms}=ring.circle
const land=new Land(world),sectors=[]
const [x0,y0,x1,y1]=centerBox(centre,37).map(tile)
for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)sectors.push(land.generate(x,y,0,'explore'))

function loadTown(){
  const g=new Game({seed,town:'高湾',p:centre.slice(),centre,yaw:0},{mode:'explore'})
  for(const sector of sectors)g.integrate(structuredClone(sector))
  return g
}

test('the former duplicate exit has one continuous kerb, with a posted approach at each remaining entry',()=>{
  const g=loadTown(),space=g.space
  assert.equal(arms.length,5)
  assert.ok(sectors.length>1)
  const signs=sectors.flatMap(s=>s.solids.map(o=>o.sign).filter(id=>id?.startsWith(ring.id)))
  const expected=features.filter(f=>f.rotary?.kind==='yield').map(f=>f.id)
  assert.equal(expected.length,arms.length)
  assert.deepEqual(signs.sort(),expected.sort())
  // Check every new footway, including the gap between the two close
  // northbound streets. Posts and stationary cars must leave it usable.
  const paths=features.filter(f=>f.rotary?.kind==='walk')
  assert.equal(paths.length,arms.length*2)
  for(const f of paths){
    const end=length(f.p)
    for(let i=0;i<=Math.ceil(end*5);i++){
      const p=along(f.p,Math.min(end,i*.2))
      assert.ok(!space.solid(p,space.height(p),.36,1.8),f.id+' at '+p)
    }
  }
  for(let i=0;i<96;i++){
    const at=r=>add(centre,dir(i*TAU/96),r)
    const tyre=r=>roadContact(space,at(r),false,false)
    assert.equal(tyre(core-1).name,'grass')
    assert.equal(tyre(core+.79).label,'Cobbles')
    assert.equal(tyre(track).label,'New asphalt')
    assert.equal(roadContact(space,at(track),true,false).name,'snow')
    assert.ok(space.solid(at(core),space.height(at(core)),.23))
  }
})

test('bus shelters, lost bags and the wall of a corner house leave the circulating footway clear',()=>{
  for(const [key,c,plate] of [
    [seed,[3968236.83,-1346761.49],'А'],
    ['Halcyon',[20192587.46,-19486255.21],'حافلة'],
    [seed,[14456293.34,-11283425.42]]
  ]){
    const atlas=new World(key),land=new Land(atlas),space=new Space(),labels=[],homes=[]
    const [x,y,xx,yy]=centerBox(c,26).map(tile)
    for(let i=x;i<=xx;i++)for(let j=y;j<=yy;j++){
      const sector=land.generate(i,j,0,'explore')
      labels.push(...sector.labels.map(l=>l.text))
      homes.push(...sector.rooms.map(r=>r.id))
      space.add(sector)
    }
    if(plate)assert.ok(labels.includes(plate))
    else assert.ok(homes.includes('p1/921/-719/bsspe95~aaabab/lot2-0'))
    const paths=atlas.query(centerBox(c,25),19).filter(f=>f.rotary?.kind==='walk')
    assert.ok(paths.length>=8)
    for(const f of paths){
      for(let s=0,end=length(f.p);s<end;s+=.21){
        const p=along(f.p,s)
        assert.ok(!space.solid(p,space.height(p),.34),f.id+' at '+p)
      }
    }
  }
})

// Trace the incoming half-lane, the permitted arc and the outgoing
// half-lane. The vehicle receives ordinary throttle and steering inputs.
// Its position, tyre contact, body rotation and collisions belong to Game.
function turn(a,b){
  const lane=1.68
  const entry=circleStation(a,Math.sqrt(track**2-(a.offset-lane)**2),-lane)
  const exit=circleStation(b,Math.sqrt(track**2-(b.offset+lane)**2),lane)
  const angle=p=>Math.atan2(p[1]-centre[1],p[0]-centre[0])
  const start=angle(entry),arc=(start-angle(exit)+TAU)%TAU
  const shape=[circleStation(a,25,-lane),entry]
  for(let i=1;i<Math.floor(arc*track*3);i++)shape.push(add(centre,dir(start-i/(track*3)),track))
  shape.push(exit,circleStation(b,25,lane))
  return Array.from({length:Math.floor(length(shape)*4)},(_,i)=>along(shape,i*.25))
}

function drive(g,route,model,winter,description){
  const p=route[0].slice(),u=unit(sub(route[1],p)),yaw=heading(u)
  const v={id:'test',p,u,y:g.space.height(p),yaw,model,v:2.5,hp:100,fuel:95,modified:true}
  g.driving=v.id
  g.vehicles[v.id]=v
  g.camYaw=g.yaw=yaw
  g.p=p
  g.y=v.y
  g.packSnow=winter?1:0
  g.reindex()
  let station=0,entered=false
  for(let n=0;n<45*38;n++){
    const rear=add(v.p,v.u,-1.2)
    while(station+1<route.length&&dist2(rear,route[station+1])<dist2(rear,route[station]))station++
    if(station>=route.length-9){
      assert.ok(entered&&dist(v.p,route.at(-1))<2.25,description)
      return
    }
    const d=sub(route[Math.min(route.length-1,station+17)],rear)
    const curvature=2*cross(v.u,d)/dot(d,d)
    const steer=clamp(Math.atan((model===2?2.92:2.65)*curvature)/.765,-1,1)
    const gas=clamp(.078+.62*(14/3.6-v.v),-.5,.54)
    g.time+=1/45
    g.tick++
    g.motor({...input,pad:{steer,gas}},1/45)
    const r=dist(centre,v.p)
    entered||=r<track+2
    assert.ok(r>core+1&&r<31&&v.hp===100,description)
  }
  assert.fail('Did not exit '+description)
}

test('a car and van can make all twenty directed turns on dry roads and packed snow',()=>{
  const g=loadTown()
  for(const [i,a] of arms.entries())for(const [j,b] of arms.entries()){
    if(i===j)continue
    const route=turn(a,b)
    for(const model of [0,2])for(const winter of [false,true])
      drive(g,route,model,winter,`${i} to ${j}, model ${model}, winter ${winter}`)
  }
})
