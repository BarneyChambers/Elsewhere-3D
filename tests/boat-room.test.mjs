import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {startRoom} from '../tools/dedicated-room.mjs'
import {openWorldStore} from '../tools/world-store.mjs'
import {restoreState} from '../src/shared-state.js'
import {applyFrame} from '../src/server-frame.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {dist} from '../src/geo.js'
import {crew,id,player,settings} from './crew-fixture.mjs'
import {aimAt} from './fixture.mjs'

// Use the real dedicated, terrain and checkpoint workers. Only the two
// socket endpoints are simulated. No network listener or saved profile.
test('a live helm survives a SQLite save, pilot loss, ladder takeover and guest-first restart',
  {timeout:120000},async t=>{
    const root=resolve(tmpdir()),dir=await mkdtemp(join(root,'ew-helm-'))
    let store=openWorldStore(dir,1,true),sim,error
    t.after(async()=>{
      if(sim)await sim.stop()
      store.close()
      if(dirname(dir)===root)await rm(dir,{recursive:true,force:true,maxRetries:3})
    })
    const fixture=crew(),{personal,shared}=fixture.room.checkpointGroup()
    const world='boat-fixture',slots=new Map(),gates=[]
    const profile=role=>({name:role,outfit:personal[role].outfit})
    assert.ok(store.create(world,settings,profile('host')))
    for(const role of ['host','guest']){
      store.load(world,role,profile(role))
      const g=player()
      g.serverReplica=true
      const slot={role},socket={slot,g,epoch:1,loaded:true,rx:{},seq:0,frames:0}
      slot.socket=socket
      slots.set(role,slot)
      gates.push(socket)
    }
    const revision=store.commitWorld(world,0,personal,shared)
    const room={id:world,game:settings,slots,sharedText:JSON.stringify(shared),revision}
    const [pilot,rider]=gates
    function send(socket,raw){
      try{
        const m=typeof raw==='string'?JSON.parse(raw):raw
        if(m.type==='frame'){
          socket.rx.ack=m.seq;socket.rx.held=m.held
          assert.ok(applyFrame(socket.g,m.data,socket.rx))
          socket.frames++
          socket.peer=m.peer
        }else if(m.type==='saved')socket.saved=m.seq
        else if(m.type==='saveError'||m.type==='error')throw Error(m.type)
      }catch(e){error=e}
    }
    sim=startRoom(room,store,{send,idle(){},reject(){error=Error('Worker stopped')},hz:30,snapHz:10,heapMb:512})
    async function until(condition,hold){
      const end=performance.now()+45000
      let next=0
      while(!condition()){
        if(error)throw error
        assert.ok(performance.now()<end,String(condition))
        if(hold&&performance.now()>=next){hold();next=performance.now()+250}
        await pause(25)
      }
      if(error)throw error
    }
    const command=(c,data)=>sim.post(c,'action',{seq:++c.seq,data})
    const drive=(c,input)=>sim.post(c,'controls',{seq:++c.seq,data:{input,camYaw:c.g.camYaw,pitch:.15,paused:false}})
    const save=async c=>{
      const seq=++c.seq
      sim.post(c,'save',{seq})
      await until(()=>c.saved===seq)
    }
    function aboard(c){
      const {g}=c,b=g.boats.get(id)
      aimAt(g,b.p,b.waterY+.44)
      assert.equal(g.prompt?.action,'helm')
      command(c,{cmd:'interact',choice:choiceIntent(g),camYaw:g.camYaw,pitch:g.pitch})
    }
    for(const socket of gates){
      const role=socket.slot.role
      sim.post(socket,'load',{profile:profile(role),personal:personal[role]})
      await until(()=>socket.simReady)
      sim.post(socket,'active')
      await until(()=>socket.frames)
    }
    aboard(pilot);await until(()=>pilot.g.helmSeat===0)
    aboard(rider);await until(()=>rider.g.helmSeat===1&&pilot.peer?.helmSeat===1)
    assert.equal(rider.peer.helm,id)
    const berth=pilot.g.p.slice()
    command(rider,{cmd:'key',k:'KeyF'})
    command(rider,{cmd:'key',k:'KeyV'})
    await until(()=>rider.g.helmView)
    assert.ok(!pilot.g.helmView&&!pilot.g.helm.lights)
    await until(()=>dist(berth,pilot.g.p)>34,()=>drive(pilot,{w:true}))
    assert.ok(pilot.g.helm.v>3)
    assert.ok(dist(pilot.g.p,rider.g.p)<2.5)
    await save(rider)
    const moving=store.load(world,'guest',profile('guest'))
    assert.equal(moving.shared.boats.length,1)
    assert.equal(moving.shared.boats[0].v,0)
    assert.ok(dist(berth,moving.shared.boats[0].p)>30)
    assert.ok(dist(moving.personal.p,moving.shared.boats[0].p)>1)
    assert.ok(!moving.personal.helm)
    sim.post(pilot,'leave')
    pilot.slot.socket=null
    await until(()=>!rider.g.helm&&rider.g.swimming)
    assert.equal(rider.g.boats.get(id).v,0)
    aboard(rider)
    await until(()=>rider.g.helmSeat===0)
    command(rider,{cmd:'key',k:'KeyF'})
    await until(()=>rider.g.helm.lights)
    await save(rider)
    await sim.stop()
    sim=null
    store.close()
    store=openWorldStore(dir,1,true)
    const reopened=store.load(world,'guest',profile('guest'))
    const restored=player(null,'guest',restoreState(settings,reopened.personal,reopened.shared))
    assert.ok(reopened.revision>moving.revision)
    assert.equal(reopened.shared.boats.length,1)
    assert.equal(restored.helm,null)
    assert.ok(restored.boats.get(id).lights)
    assert.ok(restored.swimming&&!restored.space.solid(restored.p,restored.y))
    assert.ok(dist(restored.p,restored.boats.get(id).p)<3)
    assert.equal(store.load(world,'host',profile('host')).revision,reopened.revision)
  })
