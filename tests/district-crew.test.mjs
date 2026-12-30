import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {dist,heading,sub,tile} from '../src/geo.js'
import {action} from '../src/server-actions.js'
import {SharedState} from '../src/shared-state.js'
import {chooseSpawn} from '../src/spawn.js'
import {Land} from '../src/tiles.js'
import {homeRegions} from '../src/world-depth/reg/client/home.js'
import {startRoom} from '../tools/dedicated-room.mjs'
import {openWorldStore} from '../tools/world-store.mjs'
import {input} from './fixture.mjs'

// Put the visitor on a measured public plot in the same world as the
// host's starting street. Only the simulation can record the visit.
function arrival(seed,store){
  const world=new World(seed,{cacheScale:.08}),land=new Land(world)
  const settings={seed,nonce:0,mode:'explore'}
  const shared=new SharedState(settings)
  const {role,at}=homeRegions(world,'host').reservations[0].destination
  function seat(name,point){
    const start={...chooseSpawn(world,settings.nonce,point),seed}
    const g=new Game(start,{...settings,testKit:false})
    shared.bind(name,g)
    g.integrate(land.generate(...start.p.map(tile),0,g.mode,'coarse',g.nonce))
    g.readyAtSpawn(!!point)
    shared.sync()
    return g
  }
  const host=seat('host'),target=host.partner.p.slice(),source=host.partner.id
  for(let i=0;i<280&&dist(host.p,target)>1.45;i++){
    host.camYaw=heading(sub(target,host.p))
    host.walk({...input,w:true},1/30)
  }
  for(let i=0;i<12;i++)host.walk(input,1/30)
  assert.ok(action(host,{cmd:'contactAction',k:'join',source}))
  const guest=seat('guest',[at[0],at[2]])
  assert.equal(guest.districtStops,undefined)
  assert.ok(store.create('walk',settings,{name:'Camp',outfit:host.outfit}))
  store.load('walk','guest',{name:'Walker',outfit:guest.outfit})
  const {personal,shared:group}=shared.checkpointGroup()
  store.commitWorld('walk',0,personal,group)
  return {source,role}
}

// The two socket endpoints are the only substitutes. The gateway, terrain,
// simulation, checkpoint port and SQLite store are the production ones.
async function session(store,run){
  let epoch=0
  const saved=store.load('walk','host')
  const room={id:'walk',game:saved.game,slots:new Map(),revision:saved.revision,sharedText:JSON.stringify(saved.shared)}
  const inbox=[]
  let fault
  function send(ws,message){
    const text=typeof message==='string'?message:JSON.stringify(message)
    if(/private-copy|nativeDigest|baseDigest/.test(text))fault=Error('Private journal reached the socket')
    if(typeof message==='string')return
    if(message.type==='error'||message.type==='saveError')fault=Error(message.message)
    if(ws.slot.role==='guest'&&'crewStatus' in message)fault=Error('Private crew status reached the visitor')
    if(['ready','saved','districts','districtOffer'].includes(message.type))inbox.push({ws,message})
  }
  const reject=(_,reason)=>{fault=Error(reason)}
  const sim=startRoom(room,store,{send,reject,idle(){},hz:20,snapHz:5,heapMb:768})
  async function expect(ws,type,seq){
    const end=performance.now()+60000
    while(performance.now()<end){
      if(fault)throw fault
      const i=inbox.findIndex(row=>row.ws===ws&&row.message.type===type&&(seq===undefined||row.message.seq===seq))
      if(i!==-1)return inbox.splice(i,1)[0].message
      await delay(10)
    }
    assert.fail('No '+type+' for '+ws.slot.role)
  }
  async function connect(role){
    const {profile,personal,shared}=store.load('walk',role)
    const slot={role,profile}
    const ws=slot.socket={slot,room,epoch:role+'-'+ ++epoch,loaded:true,readyState:1}
    room.slots.set(role,slot)
    sim.post(ws,'load',{profile,personal,shared})
    assert.equal((await expect(ws,'ready')).districtVersion,1)
    sim.post(ws,'active')
    return ws
  }
  try{
    const host=await connect('host'),guest=await connect('guest')
    const save=async seq=>{
      sim.post(host,'save',{seq})
      const reply=await expect(host,'saved',seq)
      assert.equal(reply.revision,room.revision)
      return store.readCrew('walk',room.revision)
    }
    await run({room,post:sim.post,expect,save,host,guest,connect,inbox})
    if(fault)throw fault
  }finally{await sim.stop()}
}

async function crossing(seed){
  const dir=mkdtempSync(join(tmpdir(),'district-crew-'))
  let writes=0,record,source
  function profile({operation}){
    if(operation==='replace')writes++
    return {profile:'private-copy',cargo:'beans'}
  }
  const open=()=>openWorldStore(dir,1,true,undefined,profile)
  const store=open()
  try{
    try{
      const arrivalState=arrival(seed,store)
      source=arrivalState.source
      const {role}=arrivalState
      await session(store,async({post,expect,save,host,guest})=>{
        const first=await save(1)
        assert.equal(first.receipt.seq,0)
        assert.equal(first.saved.cache[source].beans,1)
        post(guest,'districts',{seq:1,remember:true})
        await expect(guest,'districtOffer',1)
        post(host,'action',{seq:1,data:{cmd:'contactAction',k:'packs',source}})
        post(host,'action',{seq:2,data:{cmd:'stow',k:'beans',source,count:1}})
        post(guest,'districtCommit',{seq:1})
        const reply=await expect(guest,'districts',1)
        assert.equal(reply.here,role)
        record=reply.book
        assert.deepEqual(record.rows.map(x=>x.role),[role])
        const h=store.load('walk','host'),g=store.load('walk','guest')
        assert.equal(h.revision,g.revision)
        assert.equal(h.personal.districtStops,undefined)
        assert.deepEqual(g.personal.districtStops,record)
        assert.equal(h.personal.cache[source].beans,2)
        assert.equal(g.personal.cache[source],undefined)
        assert.equal(h.shared.cache[source],undefined)
        assert.equal(writes,0)
        const db=new DatabaseSync(join(dir,'worlds.sqlite'),{readOnly:true})
        try{
          const rows=JSON.parse(db.prepare("SELECT entries FROM crew_stows WHERE room='walk'").get().entries)
          assert.equal(rows.length,1)
          const [{entity,cargo,from,to,held,left}]=rows
          assert.deepEqual({entity,cargo,from,to},{entity:source,cargo:'beans',from:1,to:2})
          assert.equal(held-left,1)
        }finally{db.close()}
      })
    }finally{store.close()}
    // A guest's confirmation can save a real host movement, but it cannot
    // authorise a private copy. Require the returning host to request it.
    const cold=open()
    try{
      await session(cold,async({post,expect,save,host,guest})=>{
        for(const seat of [guest,host]){
          post(seat,'districts',{seq:1,remember:false})
          const answer=await expect(seat,'districts',1)
          assert.deepEqual(answer.book.rows,seat===guest?record.rows:[])
        }
        assert.equal(writes,0)
        const copy=await save(1)
        assert.equal(copy.receipt.seq,1)
        assert.equal(copy.saved.cache[source].beans,2)
        assert.equal(copy.saved.districtStops,undefined)
        assert.deepEqual(await save(2),copy)
        assert.deepEqual(cold.load('walk','guest').personal.districtStops,record)
        assert.equal(writes,1)
      })
    }finally{cold.close()}
    return record.planKey
  }finally{rmSync(dir,{force:true,recursive:true})}
}

test('a guest district visit keeps the host pack transfer private through a room restart',async()=>{
  assert.notEqual(await crossing('0'),await crossing('00'))
})


// Pause only the reply from the real SQLite writer. The next socket can
// already move, but its map must see the final result of the first save.
async function reconnect(seed){
  const dir=mkdtempSync(join(tmpdir(),'district-reconnect-'))
  const open=()=>openWorldStore(dir,1,true)
  let held,record,wait=false
  const store=open()
  try{
    const {role}=arrival(seed,store)
    const db=new DatabaseSync(join(dir,'worlds.sqlite'))
    try{
      db.exec(`CREATE TRIGGER refuse_visit BEFORE UPDATE OF guest_save ON worlds
        WHEN instr(NEW.guest_save, '"districtStops"')>0
        BEGIN SELECT RAISE(ABORT,'Interrupted visit'); END;
        CREATE TABLE visits (book TEXT NOT NULL);
        CREATE TRIGGER count_visits AFTER UPDATE OF guest_save ON worlds
        WHEN json_extract(OLD.guest_save,'$.districtStops') IS NOT json_extract(NEW.guest_save,'$.districtStops')
        BEGIN INSERT INTO visits VALUES(json_extract(NEW.guest_save,'$.districtStops')); END`)
      const {openCheckpoints}=store
      store.openCheckpoints=(id,rev,send,...rest)=>openCheckpoints(id,rev,packet=>{
        if(!wait||held||packet.ok&&!store.load(id,'guest').personal.districtStops)return send(packet)
        held={ok:packet.ok,release:()=>send(packet)}
      },...rest)
      await session(store,async({post,expect,connect,host,guest,inbox})=>{
        let current=guest
        for(const ok of [false,true]){
          post(current,'districts',{seq:1,remember:true})
          await expect(current,'districtOffer',1)
          wait=true
          post(current,'districtCommit',{seq:1})
          post(current,'districtCommit',{seq:1})
          const until=performance.now()+30000
          while(!held&&performance.now()<until)await delay(10)
          try{
            assert.equal(held?.ok,ok)
            const next=await connect('guest')
            // The replacement requests a read only. Its predecessor can
            // neither force a second commit nor receive this seat's reply.
            post(next,'districts',{seq:2,remember:false})
            post(current,'districtCommit',{seq:1})
            post(host,'districts',{seq:ok?2:1,remember:false})
            const own=await expect(host,'districts',ok?2:1)
            assert.deepEqual(own.book.rows,[])
            assert.equal(inbox.some(x=>x.message.type==='districts'),false,'district reply escaped the writer')
            current=next
          }finally{
            wait=false
            held?.release()
            held=null
          }
          const answer=await expect(current,'districts',2)
          const durable=store.load('walk','guest').personal.districtStops
          assert.equal(answer.here,null)
          assert.equal(inbox.length,0)
          if(!ok){
            assert.deepEqual(answer.book.rows,[])
            assert.equal(durable,undefined)
            db.exec('DROP TRIGGER refuse_visit')
            current=await connect('guest')
          }else{
            assert.deepEqual(answer.book,durable)
            assert.deepEqual(durable.rows.map(row=>row.role),[role])
            record=answer
          }
        }
      })
    }finally{db.close();store.close()}
    const fresh=open()
    try{
      await session(fresh,async({post,guest,expect})=>{
        post(guest,'districts',{seq:1,remember:true})
        const retry=await expect(guest,'districts',1)
        assert.equal(retry.here,role)
        assert.deepEqual(retry.book,record.book)
        assert.deepEqual(retry.guide,record.guide)
        post(guest,'districtCommit',{seq:1})
        post(guest,'districts',{seq:2,remember:false})
        assert.deepEqual(await expect(guest,'districts',2),record)
      })
    }finally{fresh.close()}
    const check=new DatabaseSync(join(dir,'worlds.sqlite'),{readOnly:true})
    try{
      const visits=check.prepare('SELECT book FROM visits').all()
      assert.deepEqual(visits.map(v=>JSON.parse(v.book)),[record.book])
      return {seed,role,rejected:1,accepted:visits.length,restored:record.book.rows.length}
    }finally{check.close()}
  }finally{rmSync(dir,{force:true,recursive:true})}
}

test('a returning guest waits for their district write while the host can read immediately',async t=>{
  for(const seed of ['0','00'])t.diagnostic(JSON.stringify(await reconnect(seed)))
})
