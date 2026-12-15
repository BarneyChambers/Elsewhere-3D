import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,input,advance} from './fixture.mjs'
import {rect,dir,add,heading,tile,dist,dot,sub,normal} from '../src/geo.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {climbHeight,planStep} from '../src/traversal.js'
import {packObstacles,unpackObstacles} from '../src/sector-packet.js'

function box(p,w,d,h,y=0,u=[1,0],entity){
  const shape=rect(p,u,w,d)
  return shape.map((a,i)=>({a,b:shape[(i+1)%4],...(h<=climbHeight?{shape}:{}),r:.055,y,h,door:null,entity}))
}
const bed=()=>box([0,-1.7],4.32,2.21,.886,-.24)
const game=(solids=bed(),saved)=>world({mode:'explore',saved},flat(0,0,solids))
const climb=(g,hz=60)=>{
  g.update(1/hz,{...input,jump:true})
  assert(g.vault?.prop)
  for(let i=0;i<hz*2&&g.vault;i++)g.update(1/hz,input)
  assert(!g.vault)
  assert.equal(g.support,null)
}
test('a planter holds feet across the soil and drops the survivor beyond the rim',()=>{
  for(const hz of [24,60,144]){
    const g=game()
    advance(g,.4,{w:true,run:true},hz)
    assert(g.p[1]>-.22)
    g.updateContext()
    assert(g.vaultHint)
    assert.equal(g.vaultLabel,'Climb on')
    climb(g,hz)
    advance(g,.2,{w:true},hz)
    advance(g,.6,{},hz)
    assert(Math.abs(g.y-.646)<.001)
    assert(g.space.solid(g.p,0)&&!g.space.solid(g.p,g.y))
    const saved=g.snapshot(),resume=game(bed(),saved)
    resume.readyAtSpawn(true)
    assert.deepEqual(resume.p,g.p)
    assert.equal(resume.y,g.y)
    advance(g,1.3,{w:true},hz)
    assert(g.p[1]<-3.4)
    assert.equal(g.y,0)
    assert(!g.air)
  }
})
test('ordinary jumps land on low boxes and cannot tunnel through them at low FPS',()=>{
  const g=game(box([0,-2],4,3,.4))
  assert(g.space.move(g.p,[0,-9],0)[1]>-.2)
  g.update(1/60,{...input,jump:true,run:true,w:true})
  assert(g.vault)
  const jumper=game(box([0,-3.6],4,4.6,.4))
  jumper.update(1/60,{...input,jump:true,run:true,w:true})
  assert(jumper.air&&!jumper.vault)
  advance(jumper,.65,{w:true,run:true})
  assert.equal(jumper.y,.4)
  assert(!jumper.air)
})
test('the step respects the actual rise, obstructions and headroom on either side',()=>{
  const base=()=>box([0,-1.4],2,1.5,climbHeight)
  assert(planStep(game(base()),[0,-1]))
  for(const s of [
    box([0,-1.4],2,1.5,climbHeight,.01),
    [...bed(),...box([0,-1.22],.26,.24,4)],
    [...bed(),...box([0,-.88],2,1.04,.25,2.15)],
    [...bed(),{a:[-4,-.41],b:[4,-.41],r:.055,y:0,h:3,door:'locked'}]
  ])assert.equal(planStep(game(s),[0,-1]),null)
  const indoor=game(base())
  indoor.room={id:'room',y:0}
  indoor.space.room=()=>indoor.room
  assert.equal(planStep(indoor,[0,-1]),null)
})
test('rotated furniture works indoors after the worker transfer and clears on eviction',()=>{
  const u=dir(.71),v=[u[1],-u[0]]
  const solids=Array.from({length:16},(_,i)=>box(add([i*6,0],v,1.2),2,1.3,.84,0,u,'desk'+i)).flat()
  const g=game(unpackObstacles(structuredClone(packObstacles(solids,[]))))
  g.space.room=()=>({id:'room',y:0})
  g.camYaw=heading(v);g.updateContext()
  climb(g)
  assert.equal(g.y,.84)
  assert(!g.space.solid(g.p,0,.32,1.68,'desk0'))
  assert(g.space.solid(g.p,0))
  g.space.remove(flat().key)
  assert.equal(g.space.topAt(g.p,1),-Infinity)
  assert(!g.space.solid(g.p,0))
})
test('solid interiors span multiple cells and survive removal of adjacent sectors',()=>{
  const g=game(box([0,0],44,42,.62))
  assert(g.space.solid([0,0],0))
  assert.equal(g.space.topAt([0,0],.9),.62)
  g.space.add(flat(1,0,box([0,0],8,8,1)))
  assert.equal(g.space.topAt([0,0],1.2),1)
  g.space.remove(flat().key)
  assert.equal(g.space.topAt([0,0],1.2),1)
  g.space.remove(flat(1,0).key)
  assert.equal(g.space.tops.size,0)
})

test('tall packed boxes block the centre at their own height without becoming climbing targets',()=>{
  const refs=Array.from({length:16},(_,i)=>box([i*6,-2.1],3,3,2.4,0,dir(.21),'cabinet'+i)).flat()
  const transfer=[],packet=packObstacles(refs,transfer)
  assert.equal(packet.boxes.length,160)
  const walls=unpackObstacles(structuredClone(packet,{transfer}))
  assert.deepEqual(walls,refs)
  const g=game(walls),p=[0,-2.1]
  assert(g.space.solid(p,0))
  assert(!g.space.solid(p,0,.32,1.7,'cabinet0'))
  assert(!g.space.solid(p,2.4))
  assert(!g.space.solid(p,-2))
  assert.equal(g.space.topAt(p,3),-Infinity)
  assert.equal(planStep(g,[0,-1]),null)
  const end=g.space.move([0,0],[0,-6],0)
  assert(Math.abs(dot(sub(end,p),normal(dir(.21)))-(1.5+.055+.32))<.001)
  assert(!g.space.solid(end,0))
  walls[0].snapped=true
  assert(!g.space.solid(p,0))
})

test('wide static props cover interior cells, release on eviction and move old saves clear',()=>{
  const p=[0,0],block=()=>box(p,34,31,3.15,0,dir(.58))
  const g=game(block())
  assert(g.space.solid(p,0))
  assert(!g.space.solid([20,-12],0))
  assert(!g.space.solid(g.space.safeSpot(p),0))
  const restored=game(block(),g.snapshot())
  restored.readyAtSpawn(true)
  assert(dist(restored.p,p)>15)
  assert(!restored.space.solid(restored.p,0))
  g.space.remove(flat().key)
  assert(!g.space.solid(p,0))
  assert.equal(g.space.tops.size,0)
})

test('open paths and separate walls never turn into full boxes',()=>{
  const independent=box([0,0],4,12,3).map(s=>({...s,b:s.b.slice()}))
  const doors=box([9,0],4,12,3)
  doors[0].door='entry'
  const ends=box([-9,0],4,12,3).slice(1)
  const g=game([...independent,...doors,...ends,...box([20,0],8,6,2,2.1)])
  for(const x of [0,9,-9,20]){
    assert(!g.space.solid([x,0],0))
    assert.deepEqual(g.space.move([x,0],[0,3],0),[x,3])
  }
  assert(g.space.solid([20,0],2.1))
})

test('a clear vault landing cannot be blocked by furniture on a separate storey',()=>{
  const rail={a:[-1,-.65],b:[1,-.65],y:0,h:1.08,r:.055}
  const vault=y=>planStep(game([{...rail},...box([0,-1.73],2,1,.8,y)]),[0,-1])
  assert.equal(vault(3.2)?.kind,'vault')
  assert.equal(vault(-3.2)?.kind,'vault')
  assert.equal(vault(2.1),null)
})

test('a lazily furnished upstairs room blocks its own cabinets without obstructing the floor below',()=>{
  const land=new Land(new World('Hollow-18PWFT0'))
  const d=land.generate(...[-3720890.76,8773177.25].map(tile),0)
  const space=new Space()
  space.add(d)
  const base=d.rooms.find(r=>r.name==='18 Ash Street')
  const room=space.level(base,1),shower=room.fittings.find(f=>f.type==='shower')
  assert(shower&&shower.w>.8&&shower.d>.8)
  assert(space.solid(shower.p,room.y,.01))
  assert(!space.solid(shower.p,base.y,.01))
  space.remove(d.key)
  assert(!space.solid(shower.p,room.y,.01))
})

test('parked wrecks leave no static footprint when moved and retain their own roof handling',()=>{
  const v={p:[0,0],u:[1,0],id:'wreck',y:0,model:1}
  const d=flat(0,0,box(v.p,4.41,1.87,1.72,0,v.u,v.id)),space=new Space()
  d.wrecks.push(v)
  space.add(d)
  assert(space.solid(v.p,0))
  assert.equal(space.tops.size,0)
  space.detachWreck(v)
  const from=v.p
  v.p=[12,0]
  space.setDynamic([{...v,vehicle:v,w:4.41,d:1.87,h:1.72}])
  assert(!space.solid(from,0))
  assert(space.solid(v.p,0))
  assert.equal(space.topAt(v.p,3),-Infinity)
})
