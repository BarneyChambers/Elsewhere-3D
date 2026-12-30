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
    const ws=slot.socket={slot,room,epoch:role+'-'+room.revision,loaded:true,readyState:1}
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
    await run({room,post:sim.post,expect,save,host,guest})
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
