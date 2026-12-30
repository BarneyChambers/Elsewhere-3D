import assert from 'node:assert/strict'
import test from 'node:test'
import {setTimeout as pause} from 'node:timers/promises'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {worldIdentity} from '../Elsewhere/src/world-contract.js'
import {CoopSession} from '../src/coop-session.js'
import {MapControls} from '../src/map-controls.js'
import {checkRoomVisits} from '../src/world-depth/id/client/room-map.js'
import {districtPlaces} from '../src/world-depth/id/client/district-walk.js'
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
    await pause(0)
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
