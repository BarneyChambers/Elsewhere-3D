import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {CoopSession,PeerMotion,pose,inviteRoom} from '../src/coop-session.js'
import {lobby,roomInfo,roomPause,leaveWorldPrompt} from '../src/coop-menu.js'
import {createGameServer} from '../tools/serve.mjs'
import {tunnelOrigin} from '../tools/online.mjs'
import {world} from './fixture.mjs'

const build='a'.repeat(64)
const hello={type:'host',build,seed:'Kestrel',nonce:84,mode:'explore',name:'Rowan',outfit:'hiker'}
function scene(){
  const g=world({mode:'explore'})
  g.ready=true
  return g
}

test('room links keep host and reconnect credentials out of the invite',()=>{
  const id='5a'.repeat(16)
  assert.equal(inviteRoom('#join='+id),id)
  for(const bad of ['#host='+id,'#join=12','#join='+id+'a','#seed=Rye','#join='+id+'/bad'])assert.equal(inviteRoom(bad),null)
  assert.equal(tunnelOrigin(' | https://little-mountain-34.trycloudflare.com   |'),'https://little-mountain-34.trycloudflare.com')
  assert.equal(tunnelOrigin(' https://wrong.trycloudflare.com.example.com '),undefined)
  assert.equal(tunnelOrigin(' http://wrong.trycloudflare.com '),undefined)
})

test('host invitation picker distinguishes reserved guests and escapes their character names',()=>{
  const origin='https://private.example'
  const s=new CoopSession({hello,origin})
  const first='a'.repeat(32),second='b'.repeat(32)
  Object.assign(s,{inviteOrigin:origin,state:'online',room:first,host:true,dedicated:true,
    token:'7'.repeat(64),invites:[first,second],guestNames:['<first>',null]})
  const view=roomInfo(s)
  assert(view.includes('Guest 1 · &lt;first&gt;'))
  assert(view.includes('value="'+origin+'/#join='+second+'" selected'))
  assert.equal(s.invite,origin+'/#join='+first)
  assert(!view.includes(s.token))
  s.host=false
  assert(!roomInfo(s).includes('#join='))
})

test('sample movement across angle wrap, hold on stalls, discard old sequence and snap after travel',()=>{
  const g=scene(),m=new PeerMotion()
  g.yaw=Math.PI-.1;g.speed=5
  g.p=[-11000001.1234,12100102.589]
  const a={...pose(g,false),seq:1}
  m.add(a,20)
  assert.equal(m.sample(20).p[0],-11000001.123)
  const b={...a,seq:2,p:[a.p[0]+2,a.p[1]],yaw:-Math.PI+.1}
  m.add(b,100)
  m.add({...a,p:[0,0]},101)
  const half=m.sample(165)
  assert.ok(Math.abs(half.yaw-Math.PI)<.001)
  assert.equal(half.p[0],a.p[0]+1)
  assert.equal(m.sample(510).speed,0)
  assert.equal(m.sample(5200),null)
  m.add({...a,seq:3,p:[1,2]},5300)
  assert.deepEqual(m.sample(5300).p,[1,2])
  g.driving='car'
  g.vehicles.car={id:'car',model:4,v:12,ride:0,pitch:.2,bank:.7}
  m.add({...pose(g,false),seq:4},5400)
  g.vehicles.car.ride=.2
  m.add({...pose(g,false),seq:5},5500)
  assert.equal(m.sample(5555).car.ride,.1)
  assert.equal(pose(g,true).speed,0)
})

test('equipment follows the delayed sample without blending unrelated weapons or crossing a shot reset',()=>{
  const g=scene(),m=new PeerMotion()
  g.equip={gun:'fw003'};g.pitch=.2;g.focus=true
  g.reload={id:'fw003',progress:.1}
  m.add({...pose(g,false),seq:1},20)
  g.pitch=.4;g.reload.progress=.7
  m.add({...pose(g,false),seq:2},100)
  const sample=m.sample(165)
  assert.equal(sample.kit[0],'fw003')
  assert(Math.abs(sample.kit[1]-.3)<.001&&Math.abs(sample.kit[4]-.4)<.001)
  g.equip={blade:'fw150'};g.reload=null
  m.add({...pose(g,false),seq:3},180)
  assert.equal(m.sample(245).kit[0],'fw003')
  assert.equal(m.sample(285).kit[0],'fw150')
  g.air=true
  assert(!pose(g,false).kit)
})

test('only the active sight rides the delayed pose stream, with no blending across a swap',()=>{
  const g=scene(),m=new PeerMotion()
  g.equip={gun:'fw045'}
  g.gunOptics={fw045:'scope',fw069:'precision'}
  const before=pose(g,false)
  assert.equal(before.kit[5],'scope')
  assert(!JSON.stringify(before).includes('fw069'))
  m.add({...before,seq:1},20)
  delete g.gunOptics.fw045
  m.add({...pose(g,false),seq:2},100)
  assert.equal(m.sample(165).kit[5],'scope')
  assert.equal(m.sample(205).kit.length,5)
  g.effects.toss={id:'fw151',progress:.3}
  assert.equal(pose(g,false).kit.length,5)
})

test('pose rate is independent of rendering, skips idle duplicates and bounds buffered output',()=>{
  const sent=[],g=scene()
  const ws={readyState:1,bufferedAmount:0,send:data=>sent.push(JSON.parse(data)),close(){}}
  const s=new CoopSession({hello,origin:'https://test.example',change(){},socket:url=>{
    assert.equal(url,'wss://test.example/ws')
    return ws
  }})
  s.connect();ws.onopen()
  ws.onmessage({data:JSON.stringify({type:'welcome',room:'a'.repeat(32),role:'host',peer:{name:'Guest'}})})
  s.attach(g)
  const positions=()=>sent.filter(m=>m.type==='pose')
  for(let i=0;i<240;i++){g.p[0]=i/60;s.step(i*1000/240,1/240,false)}
  assert.equal(positions().length,15)
  for(let i=240;i<960;i++)s.step(i*1000/240,1/240,false)
  assert.equal(positions().length,18)
  ws.bufferedAmount=64000
  for(let i=960;i<1200;i++){g.p[0]=i/60;s.step(i*1000/240,1/240,false)}
  assert.equal(positions().length,18)
  ws.bufferedAmount=0
  s.step(5200,.02,true)
  assert.equal(positions().length,19)
  assert.equal(positions().at(-1).paused,true)
  s.finish()
  assert.equal(sent.at(-1).type,'leave')
  assert.ok(!g.coopWorld)
})

test('two real clients exchange world state and resume the same room across a lost socket',{timeout:15000},async t=>{
  const tunnel={origin:'https://public.example'},key='b'.repeat(64)
  const {server,stop}=createGameServer({hostKey:key,tunnel,maxRooms:1})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(stop)
  const origin='http://127.0.0.1:'+server.address().port
  async function client(hello,external=false){
    const session=new CoopSession({hello,origin:external?tunnel.origin:origin,change(){},
      socket:()=>new WebSocket(origin.replace('http:','ws:')+'/ws',{origin:external?tunnel.origin:origin})})
    t.after(()=>session.finish())
    session.connect()
    await until(()=>session.state!=='connecting')
    return session
  }
  async function until(condition,step=()=>{}){
    const end=Date.now()+6000
    while(!condition()){
      if(Date.now()>end)assert.fail('room update timed out')
      step()
      await pause(10)
    }
  }
  assert.equal((await client(hello,true)).state,'closed')
  const host=await client({...hello,hostKey:key})
  assert.equal(host.invite,tunnel.origin+'/#join='+host.room)
  assert.ok(!host.invite.includes(host.token)&&!host.invite.includes(key))
  const guest=await client({type:'join',build,name:'Morgan',outfit:'fisherman',room:host.room},true)
  const a=scene(),b=scene()
  a.clock=821;b.p=[2,0]
  host.attach(a);guest.attach(b)
  const step=()=>{host.step(performance.now(),.02,false);guest.step(performance.now(),.02,false)}
  await until(()=>a.peer&&b.peer&&b.clock===821,step)
  assert.equal(a.peer.name,'Morgan')
  assert.equal(b.peer.name,'Rowan')
  assert.ok(!JSON.stringify(a.snapshot()).includes('Morgan'))
  const token=guest.token
  guest.ws.terminate()
  await until(()=>guest.state==='retry'&&!a.peer,step)
  a.clock=960
  await until(()=>guest.state==='online'&&a.peer&&b.peer&&b.clock===960,step)
  assert.equal(guest.token,token)
  host.finish()
  await until(()=>guest.state==='closed')
  assert.ok(!b.peer&&!b.coopWorld)
})

test('offline lobby explains private guest links and includes local host setup with a way back',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'location')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'location',old);else delete globalThis.location})
  globalThis.location=new URL('file:///Elsewhere%203D.html')
  const view=lobby({})
  assert.match(view,/Ask the host.*Copy invite.*#join=/)
  assert.match(view,/<summary>Set up a two-player room/)
  assert.match(view,/pnpm build\npnpm host/)
  assert.match(view,/docs\/Multiplayer\.md/)
  assert.match(view,/data-do="close".*Back/)
})

test('first-time and returning guests can check the mode before joining, with no fallback for an expired link',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'location')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'location',old);else delete globalThis.location})
  globalThis.location=new URL('http://localhost/')
  const invite={room:'a'.repeat(32),name:'Bea',outfit:'hiker'}
  for(const [mode,description] of [['explore',/Exploration.*without infected/],['survival',/Survival.*face nearby infected/]]){
    for(const returning of [false,true]){
      const data={...invite,mode,returning,worlds:returning?[{game:{seed:'Kestrel',mode}}]:undefined}
      const view=lobby({data})
      assert.match(view,description)
      assert.match(view,/Join world/)
      assert.doesNotMatch(view,/name="crewMode"/)
      if(!returning)assert.match(view,/id="crewDNA" aria-describedby="crewCodeError"/)
    }
  }
  for(const state of [{},{checking:true},{mode:'explore',error:'Room expired.'}]){
    const view=lobby({data:{...invite,...state}})
    assert.doesNotMatch(view,/Survival|Exploration|Join world/)
  }
})

test('matching names gain the other role in presence and travel without changing either profile',()=>{
  for(const host of [true,false]){
    const origin='https://private.example'
    const s=new CoopSession({hello,origin}),g=scene()
    const peer={name:'Bea',paused:true}
    Object.assign(s,{profile:{name:'Bea'},other:peer,inviteOrigin:origin,state:'online',game:g,host})
    g.peer=peer
    const role=host?'Guest':'Host'
    assert.equal(s.status,'Bea ('+role+') · in menu')
    assert.ok(roomPause(s,g).includes('Meet near Bea ('+role+')'))
    assert.equal(g.peer.name,'Bea')
    assert.equal(s.profile.name,'Bea')
    assert.equal(s.partnerName({...peer,role:'guest3'}),'Bea (Guest 3)')
    peer.name='Ada'
    assert.equal(s.status,'Ada · in menu')
    assert.match(roomPause(s,g),/Meet near Ada<\/span>/)
  }
})

test('a temporary guest gets Cancel, Export save and deliberate Leave instead of a direct exit',()=>{
  const origin='https://private.example'
  const s=new CoopSession({hello,origin}),g=scene()
  Object.assign(s,{inviteOrigin:origin,state:'online',host:false})
  const pause=roomPause(s,g)
  assert.match(pause,/data-do="leaveWorld".*Leave world/)
  assert.doesNotMatch(pause,/data-do="quit"/)
  const confirm=leaveWorldPrompt('<p id="exportStatus"></p>')
  assert.match(confirm,/doesn’t autosave/)
  assert.match(confirm,/exportStatus.*data-do="close".*Cancel.*data-do="export".*Export save.*data-do="quit".*Leave/)
  s.host=true
  assert.match(roomPause(s,g),/End session/)
  s.durable=true
  assert.match(roomPause(s,g),/Save and leave/)
  assert.doesNotMatch(roomPause(s,g),/data-do="leaveWorld"/)
})

async function checkGuestSelection(){
  const {guestJoin}=await import('../src/coop-session.js')
  const {roomStart}=await import('../src/load-control.js')
  const {roomWorldKey}=await import('../tools/rooms.mjs')
  const {worldIdentity}=await import('../Elsewhere/src/world-contract.js')
  const {viewWorldKey}=await import('../Elsewhere/app/view-link.js')
  const room='a'.repeat(32),otherRoom='b'.repeat(32)
  function open(join){
    const sent=[]
    const socket={readyState:1,send:text=>sent.push(JSON.parse(text)),close(){}}
    const s=new CoopSession({hello:{...join,build,name:'Rowan',outfit:'hiker'},
      origin:'https://example.invalid',socket:()=>socket,change(){}})
    const request=()=>{s.connect();socket.onopen();return sent.at(-1)}
    const receive=packet=>socket.onmessage({data:JSON.stringify(packet)})
    const welcome=(game,patch={})=>receive({type:'welcome',role:'guest',room,token:'temporary',
      game,personal:null,shared:null,durable:true,dedicated:true,worldId:worldIdentity(game),
      planKey:viewWorldKey(game.seed),...patch})
    return {s,socket,request,receive,welcome}
  }
  const legacy=guestJoin(room,undefined)
  assert.deepEqual(legacy,{type:'join',room})
  const temp=open(legacy)
  try{
    const packet=temp.request()
    for(const key of ['seed','planKey','worldId'])assert(!Object.hasOwn(packet,key))
    temp.receive({type:'welcome',room,role:'guest',token:'temporary',
      game:{seed:'0',mode:'explore',nonce:1}})
    assert.equal(roomStart(temp.s).seed,'0')
  }finally{temp.s.finish()}
  const cp15='pair-'+String.fromCharCode(0xd800)+'-A'
  for(const [seed,other] of [['0','00'],[cp15,'pair-\\ud800-A'],['e\u0301','é']]){
    const game={seed,mode:'survival',nonce:19},row={room,game}
    const selection=guestJoin(room,[row])
    assert.deepEqual(selection,guestJoin(room,[{...row,name:'Rowan',outfit:'hiker'}]))
    for(const invalid of [null,[],[row,row],[{room:otherRoom,game}],[{room}],
      [{room,game:{...game,seed:' trailing'}}],[{room,game:{...game,planKey:viewWorldKey(other)}}]])
      assert.equal(guestJoin(room,invalid),null)
    for(const foreign of [{...game,seed:other},{...game,mode:'explore'},{...game,nonce:20}]){
      const {s,request,welcome}=open(selection)
      try{
        const packet=request()
        assert.equal(roomWorldKey(packet),viewWorldKey(seed))
        assert.equal(roomWorldKey(game,packet.planKey,packet),viewWorldKey(seed))
        assert.equal(roomWorldKey(foreign,packet.planKey,packet),null)
        welcome(foreign)
        assert.equal(s.state,'closed')
        assert.equal(s.settings,undefined)
        assert(!s.token)
      }finally{s.finish()}
    }
    for(const dedicated of [false,true]){
      const {s,socket,request,receive,welcome}=open(selection)
      const accept=()=>welcome(game,dedicated?{}:{dedicated:false,worldId:undefined})
      try{
        assert.equal(request().seed,seed)
        accept()
        assert.equal(roomStart(s).seed,seed)
        socket.onclose()
        clearTimeout(s.retry)
        const retry=request()
        assert.equal(retry.type,'resume')
        assert.equal(retry.worldId,worldIdentity(game))
        assert.equal(roomWorldKey(game,retry.planKey,retry),viewWorldKey(seed))
        receive({type:'error',code:'resumeExpired'})
        clearTimeout(s.retry)
        const reclaim=request()
        assert.equal(reclaim.type,'join')
        assert.equal(reclaim.seed,seed)
        assert.equal(reclaim.worldId,worldIdentity(game))
        accept()
        assert.equal(roomStart(s).seed,seed)
        welcome(game,{room:otherRoom})
        assert.equal(s.state,'closed')
        assert.equal(s.settings.seed,seed)
      }finally{s.finish()}
    }
  }
}

test('durable guest claims, resumes and reclaim retain the preview, temporary joins stay unkeyed',checkGuestSelection)
