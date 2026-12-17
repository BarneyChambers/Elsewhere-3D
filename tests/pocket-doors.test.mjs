import assert from 'node:assert/strict'
import test from 'node:test'
import {Batch,STRIDE} from '../src/mesh.js'
import {geometry} from '../src/actors.js'
import {add,basis,dist,dot,normal,sub} from '../src/geo.js'
import {fitPockets,pocketPull} from '../src/pocket-doors.js'
import {doorTrack,pocketLeaf,movePockets} from '../src/pocket-panels.js'

import {readFileSync} from 'node:fs'
import {Game} from '../src/game.js'
import {infected} from '../src/horde.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {useDoor,openAmount} from '../src/interaction.js'
import {visitRun,positionVisit} from '../src/benchmark-camera.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {CoopWorld} from '../src/coop-world.js'
import {SharedState} from '../src/shared-state.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {advance} from './fixture.mjs'

function opening(role,width,kind,angle,origin){
  const u=[Math.cos(angle),Math.sin(angle)],q=basis(origin,u),p=q(.7,.3)
  const f={frame:role,kind,w:width,h:2.9,u,p:add(p,u,-(width+1.38)/2)}
  const room={id:'apartment',center:origin,y:14.173,level:3,brief:{seed:978,fittingsYear:1996},
    zones:[{u,role,kind,opening:1.38,door:p,wing:'unit/182'}],solids:[],fittings:[f]}
  fitPockets({},room)
  return room
}

test('two staggered washroom panels or one full-width studio panel move inside the original room draw',()=>{
  for(const [role,width,kind] of [['bathroom',.823,'tile'],['studioApartment',4.32,'stud'],['treatment',2.298,'clinical']]){
    const room=opening(role,width,kind,2.375,[1289385.794,3999243.125])
    const [door]=room.pockets,m=new Batch(room.center),motion=[]
    assert(door&&door.leaves===(width<1?2:1))
    const seen=new Set()
    m.observe=(first,...keys)=>{
      assert(first<m.n)
      for(const k of keys)seen.add(k)
    }
    doorTrack(m,door,false)
    const fixed=m.n*STRIDE
    pocketLeaf(m,door,false,motion)
    assert.equal(motion.length,door.leaves)
    const installed=new Set(['doorTrack','pocketDoor','slidingDoor','recessedPull'])
    if(role==='studioApartment')installed.add('peephole')
    assert.deepEqual(seen,installed)
    const geo=geometry(m.bake()),buffer=geo.attributes.position.data,base=buffer.array.slice()
    let end=Infinity
    for(let i=0;i<fixed;i+=STRIDE){
      const p=add(room.center,[base[i],base[i+2]])
      end=Math.min(end,dot(sub(p,door.p),door.u))
    }
    const depth=-end-door.w/2
    assert(depth<=width,'the casing ends within the return')
    assert(Math.abs(depth-(door.travel/door.leaves+.057))<.001,'clear the parked leaf and rear stop')
    const state={space:{open:new Set()},doorTimers:{},time:0}
    movePockets(motion,buffer,state)
    assert.equal(buffer.version,0)
    state.space.open.add(door.id)
    movePockets(motion,buffer,state)
    assert.deepEqual(base.slice(0,fixed),buffer.array.slice(0,fixed))
    const p=door.p,u=door.u,v=normal(u),pull=pocketPull(door,1)
    assert(dist(pull.p,add(p,u,-.538))<.066)
    assert(dot(sub(pull.p,p),u)>-.629)
    const version=buffer.version
    assert(version>0&&buffer.updateRanges.length>0)
    movePockets(motion,buffer,state)
    assert.equal(buffer.version,version,'idle doors must not dirty the buffer')
    let outer=-Infinity
    for(let i=fixed;i<base.length;i+=STRIDE){
      const q=sub(add(room.center,[buffer.array[i],buffer.array[i+2]]),p)
      const x=dot(q,u)
      assert(x>-.69-width)
      assert(Math.abs(dot(q,v))<.079)
      assert.equal(buffer.array[i+1],base[i+1])
      outer=Math.max(outer,x)
    }
    assert(Math.abs(outer+(.632-door.reveal))<.003,'pull remains accessible')
    for(let i=0;i<32;i++){
      state.space.open.clear()
      movePockets(motion,buffer,state)
      state.space.open.add(door.id)
      movePockets(motion,buffer,state)
    }
    state.space.open.clear()
    movePockets(motion,buffer,state)
    assert.deepEqual(buffer.array,base,'reversing does not accumulate floating point drift')
    geo.dispose()
  }
})

test('glass, absent returns and unsupported room types stay clear',()=>{
  for(const [role,width,material] of [['study',2.22,'glass'],['bathroom',.433,'tile'],['den',2.8,'stud']]){
    const room=opening(role,width,material,0,[0,0])
    assert.equal(room.pockets,null)
    assert.equal(room.solids.length,0)
  }
})

const start=JSON.parse(readFileSync(new URL('../assets/postcards/arcades.json',import.meta.url)))
const run={...visitRun('flat'),nonce:47}
const wire=f=>JSON.parse(JSON.stringify(f))
let sector
function player(saved,state,role){
  const g=new Game(start,{...run,saved})
  if(state)state.bind(role,g)
  sector??=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
  g.integrate(structuredClone(sector))
  g.readyAtSpawn(!!saved)
  if(!saved)positionVisit(g,'flat')
  g.updateContext()
  return g
}
const studio=(g,letter='B')=>g.room.pockets.find(p=>p.name==='Studio '+letter)
function approach(g,f,side=1){
  g.p=add(f.p,f.out,side*.946)
  g.updateContext()
}

test('the sliding collision tracks the real leading edge during motion, reversal, and a doorway save',()=>{
  const g=player(),d=studio(g),y=g.y
  approach(g,d)
  const entry=add(d.p,d.u,.316),back=add(d.p,d.u,-.273)
  assert(g.space.solid(entry,y,.041))
  assert(useDoor(g,d))
  assert(g.space.solid(entry,y,.041),'motion has just started')
  g.time+=g.doorTimers[d.id].length*.5
  assert(Math.abs(openAmount(g,d)-.5)<1e-6)
  assert(!g.space.solid(entry,y,.041)&&g.space.solid(back,y,.041))
  assert(useDoor(g,d))
  assert(!g.space.solid(entry,y,.041)&&g.space.solid(back,y,.041))
  g.time+=1
  assert(g.space.solid(entry,y,.041))
  const saved=wire(g.snapshot())
  // A prior release or an older room fit can leave the actor in a new door.
  saved.p=d.p.slice()
  const again=player(validateSurvivor(saved,g.seed))
  assert.equal(again.room.id,g.room.id)
  assert(!again.space.solid(again.p,again.y,.34))
  assert(dist(again.p,d.p)<1.55)
})

test('the two studio doors, wet room, companion and pursuer are confined to their own floor',()=>{
  const g=player(),b=studio(g),c=studio(g,'C')
  assert(b&&c&&b.id!==c.id&&b.room===c.room)
  const wet=g.room.pockets.find(d=>d.id===b.id.replace(/\/door$/,'/bathroom/door'))
  assert(wet&&wet.leaves===2)
  approach(g,b)
  assert(useDoor(g,b))
  g.time+=1
  assert(!g.space.solid(b.p,g.y))
  assert(g.space.solid(c.p,g.y)&&g.space.solid(wet.p,g.y))
  g.partner={health:100,p:b.p,y:g.y}
  assert.equal(useDoor(g,b),false)
  g.partner=null
  const enemy={p:b.p,hp:50,floorY:g.y}
  g.enemies.push(enemy)
  assert.equal(useDoor(g,b),false)
  enemy.floorY=g.y+3
  assert(useDoor(g,b),'occupants on another floor do not obstruct the door')
  g.time+=1
  enemy.floorY=g.y
  enemy.p=add(b.p,b.out,-.63)
  for(let i=0;i<4;i++)g.bash(enemy)
  g.time+=1
  assert(g.space.open.has(b.id))
  assert(!g.space.solid(b.p,g.y))
  assert(!g.space.open.has(c.id)&&!g.space.open.has(wet.id))
})

test('a pursuer can leave studio C, take the landing, then break into B without passing through a shut panel',()=>{
  const g=player(),b=studio(g),c=studio(g,'C')
  g.partner=null
  g.horde.cooldown=100
  const z=infected('indoor/pursuit',add(c.p,c.out,-.855),g.seedInt,true)
  z.floorY=g.y
  g.enemies=[z]
  assert(!g.space.solid(z.p,g.y,.291))
  assert(!g.space.open.has(b.id)&&!g.space.open.has(c.id))
  for(let i=0;i<640&&dist(z.p,g.p)>1.17;i++){
    g.time+=1/30
    g.horde.update(1/30)
    assert(Math.abs(z.floorY-g.y)<.1)
    for(const d of [c,b])if(dist(d.p,z.p)<1.07&&!g.space.open.has(d.id)){
      assert(dot(sub(z.p,d.p),d.out)*(d===c?-1:1)>.28,'the moving body is stopped at the door')
    }
  }
  assert.deepEqual(Object.keys(g.doorDamage),[c.id,b.id],'only the two intervening leaves are struck')
  for(const f of [b,c]){
    assert.equal(g.doorDamage[f.id],4)
    assert(g.space.open.has(f.id))
  }
  assert(dist(z.p,g.p)<1.18)
})

test('authoritative frames contain the player’s floor, and a shared survivor can obstruct or operate the panel',()=>{
  const state=new SharedState(run),a=player(null,state,'host'),b=player(null,state,'guest')
  const door=studio(a)
  approach(a,door)
  b.p=door.p.slice()
  assert(useDoor(a,door))
  a.time+=1;b.time=a.time
  assert.equal(useDoor(a,door),false)
  assert(makeFrame(a).doors.some(([id,open])=>id===door.id&&open))
  approach(b,studio(b),-1)
  assert(useDoor(b,studio(b)))
  assert(!a.space.open.has(door.id))
  assert(makeFrame(b).doors.some(([id,open])=>id===door.id&&!open))
})

test('a player stepping into an already closing pocket reopens it without a jump or a crush',()=>{
  const g=player(),d=studio(g)
  approach(g,d)
  assert(useDoor(g,d))
  advance(g,.72)
  assert(useDoor(g,d))
  advance(g,.117)
  const phase=openAmount(g,d)
  assert(phase>.8&&phase<1)
  g.p=add(d.p,d.u,.184)
  assert(!g.space.solid(g.p,g.y,.32))
  const p=g.p.slice()
  advance(g,1/60)
  assert(g.space.open.has(d.id))
  assert(Math.abs(openAmount(g,d)-phase)<.006)
  advance(g,.64)
  assert.equal(openAmount(g,d),1)
  assert(dist(g.p,p)<.01)
  assert(!g.space.solid(g.p,g.y,.32))
  approach(g,d,-1)
  assert(useDoor(g,d))
  advance(g,.72)
  assert(!g.space.open.has(d.id))
})

test('a late authoritative frame preserves both the travel and the mid-slide reversal',()=>{
  const a=player(),b=player(),tx={},rx={}
  const d=studio(a)
  approach(a,d)
  for(const wait of [.212,.093,.57]){
    if(wait<.5)assert(useDoor(a,d))
    a.time+=wait
    assert(applyFrame(b,wire(makeFrame(a,tx)),rx))
    assert(Math.abs(openAmount(b,studio(b))-openAmount(a,d))<.002)
    assert.equal(a.space.solid(d.p,d.y,.05),b.space.solid(d.p,d.y,.05))
  }
  assert.equal(openAmount(b,studio(b)),0)
})

test('co-op echoes a studio door, denies a close across a peer and refuses a request through a wall',()=>{
  const a=player(),b=player()
  const pose=g=>({p:g.p,y:g.y,name:'Friend',paused:false})
  let sent
  const guest=new CoopWorld(b,{host:false,send:m=>host.receive(wire(m))})
  const host=new CoopWorld(a,{host:true,send:m=>{sent=wire(m);guest.receive(sent)}})
  const step=()=>{guest.update(.14,pose(a));host.update(.14,pose(b))}
  const door=studio(b)
  approach(b,door);approach(a,studio(a),-1)
  step()
  assert(sent.doors.some(([id,open])=>id===door.id&&!open))
  assert(useDoor(b,door))
  step()
  assert(a.space.open.has(door.id)&&b.space.open.has(door.id))
  a.time+=1;b.time+=1
  a.p=door.p
  step()
  assert(!useDoor(b,door))
  approach(a,studio(a),-1)
  step()
  assert(useDoor(b,door))
  step()
  assert(!a.space.open.has(door.id)&&!b.space.open.has(door.id))
  a.time+=1;b.time+=1
  b.p=add(door.p,door.u,-2.2)
  step()
  host.command(['door',door.id,true])
  assert(!a.space.open.has(door.id))
})
