import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {worldIdentity} from '../Elsewhere/src/world-contract.js'
import {World} from '../Elsewhere/src/world.js'
import {CoopSession} from '../src/coop-session.js'
import {Game} from '../src/game.js'
import {tile} from '../src/geo.js'
import {MapControls} from '../src/map-controls.js'
import {SharedState} from '../src/shared-state.js'
import {chooseSpawn} from '../src/spawn.js'
import {Land} from '../src/tiles.js'
import {districtPlaces} from '../src/world-depth/id/client/district-walk.js'
import {checkRoomVisits} from '../src/world-depth/id/client/room-map.js'
import {homeRegions} from '../src/world-depth/reg/client/home.js'
import {startRoom} from '../tools/dedicated-room.mjs'
import {openWorldStore} from '../tools/world-store.mjs'
import {world} from './fixture.mjs'

// Use the real socket protocol and Field Map controls with a fixture seat.
// The dedicated room tests check the book against the server's terrain.
test('only the open district list recovers on reconnect and never repeats a confirmation',async()=>{
  const g=world({mode:'explore'}),game={seed:g.seed,nonce:0,mode:g.mode}
  const room='d'.repeat(32),sent=[],updates={},original=globalThis.document
  const book={planKey:viewWorldKey(g.seed),rows:[{role:'DS01',at:[0,0,0]}]}
  const session=new CoopSession({hello:{type:'join',room,name:'Guest',outfit:'hiker'},
    origin:'https://example.invalid',change(){},socket:()=>({
      readyState:1,send(value){sent.push(JSON.parse(value))},close(){this.readyState=3}
    })})
  const app={game:g,online:session,world:{},panelId:'map',
    checkDistrictVisits:(...args)=>checkRoomVisits(session,...args)}
  const map=app.map={g,app,center:g.p.slice(),draw(){}}
  const controls=new MapControls(map)
  function connect(){
    clearTimeout(session.retry)
    session.connect()
    const socket=session.ws
    const receive=packet=>socket.onmessage({data:JSON.stringify(packet)})
    socket.onopen()
    receive({type:'welcome',role:'guest',room,token:'local',game,personal:null,shared:null,
      durable:true,dedicated:true,worldId:worldIdentity(game)})
    assert.equal(session.state,'online')
    if(!session.requested)session.load()
    assert.equal(sent.at(-1).type,'load')
    return {receive,drop:()=>socket.onclose(),ready:()=>receive({type:'ready',districtVersion:1})}
  }
  const reads=()=>sent.filter(m=>m.type==='districts')
  try{
    globalThis.document={getElementById:id=>id==='mapUpdates'?updates:null}
    const a=connect()
    a.ready()
    g.coopLive=true
    session.attach(g)
    controls.group='districts'
    controls.bind({},()=>{})
    const request=controls.findDistrict()
    assert.deepEqual(reads(),[{type:'districts',seq:1,remember:true}])
    a.receive({type:'districtOffer',seq:1})
    assert.deepEqual(sent.at(-1),{type:'districtCommit',seq:1})
    a.drop()
    await request
    assert.match(updates.textContent,/interrupted/)
    const b=connect()
    a.receive({type:'districts',seq:1,here:'DS01',book})
    assert.deepEqual(districtPlaces(g),[])
    assert.equal(reads().length,1)
    b.ready()
    assert.deepEqual(sent.slice(-2),[{type:'active'},{type:'districts',seq:2,remember:false}])
    b.ready()
    assert.equal(reads().length,2)
    b.receive({type:'districts',seq:2,book,here:null})
    await delay(0)
    assert.match(updates.textContent,/Checked your visited districts/)
    assert.equal(districtPlaces(g).length,1)
    assert.equal(g.districtStops,undefined)
    b.drop()
    assert.deepEqual(districtPlaces(g),[])
    app.panelId='pause'
    const c=connect()
    c.ready()
    c.drop()
    controls.dispose()
    app.panelId='map'
    connect().ready()
    assert.equal(reads().length,2)
    assert.equal(sent.filter(m=>m.type==='districtCommit').length,1)
  }finally{
    controls.dispose()
    session.finish()
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
})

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
  const host=seat('host')
  const guest=seat('guest',[at[0],at[2]])
  assert.equal(guest.districtStops,undefined)
  assert.ok(store.create('walk',settings,{name:'Camp',outfit:host.outfit}))
  store.load('walk','guest',{name:'Walker',outfit:guest.outfit})
  const {personal,shared:group}=shared.checkpointGroup()
  store.commitWorld('walk',0,personal,group)
  return {role}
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
    if(message.type==='districts'&&/siteId|bindings|envelope|regionSync|identity/.test(JSON.stringify(message)))
      fault=Error('Private survey reached the socket')
    if(typeof message==='string')return
    if(message.type==='error'||message.type==='saveError')fault=Error(message.message)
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
    await run({post:sim.post,expect,host,guest,connect,inbox})
    if(fault)throw fault
  }finally{await sim.stop()}
}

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
