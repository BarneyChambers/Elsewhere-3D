import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {Generator} from '../src/files.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {GraphicsRecovery} from '../src/graphics-recovery.js'
import {LoadControl} from '../src/load-control.js'
import {SectorStream} from '../src/sector-stream.js'
import {moveTo,returnTicket,stageTravel,startingSectors} from '../src/travel-load.js'
import {panel} from '../src/panels.js'
import {dist2,SIZE} from '../src/geo.js'

const turn=()=>new Promise(resolve=>setImmediate(resolve))
const route={q:{seed:'Unit',x:380,y:-121}}
const ticket={to:{id:'Hollow',line:'Line1',kind:'Rail',name:'Hollow',p:[265,0],minutes:11,metres:265}}
const device={hardwareConcurrency:1}

async function journey(t,mode='explore'){
  const screen={panel:{querySelectorAll:()=>[]},hud:{},loading:{},loadName:{},loadDetail:{},
    loadTrack:{firstElementChild:{style:{}},setAttribute(k,v){this[k]=v}}}
  globalThis.document={getElementById:id=>screen[id]}
  t.after(()=>{delete globalThis.document})
  const g=world({mode,nonce:88})
  g.readyAtSpawn()
  const calls=[]
  const flags={held:null,attempts:0,workers:0,retired:0,closed:0,presented:0,reset:0,saved:true}
  const bitmap=()=>({close(){flags.closed++}})
  const mesh=()=>({data:new Float32Array(0),indices:new Uint16Array(0)})
  const source=new Generator({
    prepare:async()=>'local',
    create:()=>{
      flags.workers++
      return {
        terminate(){flags.retired++},
        postMessage(request){
          const {op,id,i,j,point,trip}=request
          calls.push(request)
          if(op==='start'||op==='board')flags.attempts++
          const answer=()=>{
            const data=op==='tile'?{...flat(i,j),base:mesh(),glass:mesh(),sheet:bitmap()}:
              {generator:GENERATOR_ID,seed:g.seed,town:trip?.name||'Grove',p:(point||trip.p).slice(),centre:[0,0],yaw:0}
            if(flags.wrong&&op==='tile')data.key='99:99'
            this.onmessage({data:{id,generator:GENERATOR_ID,data}})
          }
          if(op===flags.hold){flags.hold=null;flags.held=answer;return}
          if(op===flags.fail&&(op!=='tile'||calls.filter(q=>q.op==='tile').length===3)){
            flags.fail=null
            this.onerror({message:'Interrupted '+op})
            return
          }
          answer()
        }
      }
    }
  })
  await source.init()
  t.after(()=>source.close())
  source.seed=g.seed
  const app={
    game:g,world:source,progress:new LoadControl({focus(){}}),
    settings:{quality:1},view:{programsReady:true,reset(){flags.reset++}},
    pointer:{foreground:true},graphics:new GraphicsRecovery(turn),panelId:'atlas',
    get graphicsLost(){return this.graphics.lost},
    tileStream:new SectorStream(source,g),atlas:{hide(){}},
    save(){return Promise.resolve(flags.saved)},
    release(){},endSurvey(){},clearControls(){},
    show(id,data){this.panelId=id;this.data=data;panel(this)},
    error(error){if(!this.progress.stop(error))throw error},
    async populate(game,start,{prepared}){
      assert.equal(game,g)
      assert.equal(prepared.length,9)
      for(const packet of prepared)game.integrate(packet)
      prepared.fill(null)
      game.readyAtSpawn(false,true,false)
      this.loading=false
      flags.presented++
    }
  }
  return {app,g,flags,calls,screen,travel:request=>moveTo(app,request,device)}
}

test('arrival rings use the nearest sector first on both sides of an edge',()=>{
  for(const p of [[-65,0],[123,78],[380,-121],[0,0]]){
    const order=startingSectors(p)
    assert.equal(new Set(order.map(pair=>pair.join(','))).size,9)
    const distances=order.map(([i,j])=>dist2(p,[i*SIZE,j*SIZE]))
    assert.deepEqual(distances,[...distances].sort((a,b)=>a-b))
  }
})

test('cancelling travel retires the old stream and a late reply cannot displace the next journey',async t=>{
  const {app,g,flags,travel,screen,calls}=await journey(t)
  const p=g.p.slice(),space=g.space,old=app.tileStream
  flags.hold='tile'
  old.fill()
  flags.hold='start'
  const going=travel(route)
  await turn()
  assert.ok(flags.held)
  assert.equal(flags.reset,0)
  assert.equal(app.progress.stop(),true)
  assert.equal(app.playing,false)
  assert.equal(app.loading,false)
  assert.equal(app.panelId,'travelFailed')
  assert.match(screen.panel.innerHTML,/Travel cancelled/)
  assert.match(screen.panel.innerHTML,/Resume here/)
  assert.match(screen.panel.innerHTML,/Destination · 399 m east/)
  assert.match(screen.panel.innerHTML,/X 380[.]0 m {2}Y -121[.]0 m/)
  assert.match(screen.panel.innerHTML,/data-do="reviewTravel"/)
  assert.match(screen.panel.innerHTML,/pin lacks clear ground/)
  assert.equal(app.data.request,route)
  assert.notEqual(app.tileStream,old)
  assert.equal(old.space,null)
  assert.equal(flags.retired,1)
  assert.deepEqual(g.p,p)
  assert.equal(g.space,space)
  const elsewhere={q:{seed:g.seed,x:256,y:0}}
  await travel(elsewhere)
  flags.held()
  await going
  assert.equal(flags.presented,1)
  assert.equal(flags.workers,2)
  assert.deepEqual(g.p,[256,0])
  assert.equal(calls.filter(q=>q.op==='start').length,2)
  assert.equal(old.error,undefined)
  assert.equal(app.tileStream.error,undefined)
})

test('a failed third sector preserves position, clock, ticket and supplies, then retry pays once',async t=>{
  const {app,g,flags,travel,screen}=await journey(t,'survival')
  const before=structuredClone(g.snapshot()),oldSpace=g.space
  flags.fail='tile'
  await travel(ticket)
  assert.equal(flags.presented,0)
  assert.equal(flags.reset,0)
  assert.equal(flags.closed,2)
  assert.equal(g.space,oldSpace)
  assert.deepEqual(structuredClone(g.snapshot()),before)
  assert.match(screen.panel.innerHTML,/map generator/)
  assert.match(screen.panel.innerHTML,/data-do="retryTravel"/)
  assert.equal(app.data.request,ticket)
  await travel(app.data.request)
  assert.equal(flags.presented,1)
  assert.equal(flags.reset,1)
  assert.equal(flags.closed,2)
  assert.equal(g.stats.journeys,1)
  assert.equal(g.stats.transit,ticket.to.metres)
  assert.equal(g.clock,before.clock+ticket.to.minutes)
  assert.equal(g.town,ticket.to.name)
  assert.notEqual(g.space,oldSpace)
})

test('a mismatched sector cannot replace the existing scene or partially advance a trip',async t=>{
  const {app,g,flags,travel}=await journey(t)
  const before=g.space
  flags.wrong=true
  await travel(ticket)
  // The worker contract rejects the wrong sector before staging.
  assert.match(app.data.message,/map generator/)
  assert.equal(flags.closed,1)
  assert.equal(g.space,before)
  assert.equal(flags.reset,0)
  assert.equal(g.stats.journeys||0,0)
  flags.wrong=false
  await travel(app.data.request)
  assert.equal(g.stats.journeys,1)
})

test('a denied checkpoint blocks departure until a successful retry or an explicit unsaved trip',async t=>{
  for(const proceed of [false,true]){
    const {app,g,flags,travel,screen}=await journey(t)
    flags.saved=false
    const p=g.p.slice()
    await travel(route)
    assert.equal(flags.attempts,0)
    assert.equal(flags.reset,0)
    assert.equal(app.data.storage,true)
    assert.match(screen.panel.innerHTML,/Local storage/)
    assert.match(screen.panel.innerHTML,/data-do="export"/)
    assert.match(screen.panel.innerHTML,/data-do="retryTravel:proceed"/)
    assert.deepEqual(g.p,p)
    flags.saved=!proceed
    await travel({...app.data.request,proceed})
    assert.equal(flags.attempts,1)
    assert.equal(flags.presented,1)
  }
})

test('a failed final stop leaves the ride paused with a route back to the original platform',async t=>{
  const {app,g,flags,travel,screen}=await journey(t)
  const checkpoint=g.snapshot(),p=g.p.slice(),clock=g.clock
  const ride=g.trainTrip={checkpoint,boardingY:g.y,ticket:ticket.to,phase:43,end:43}
  g.p=[200,0]
  flags.fail='board'
  await travel(ticket)
  assert.equal(g.trainTrip,ride)
  assert.equal(g.clock,clock)
  assert.match(screen.panel.innerHTML,/Return to platform/)
  assert.match(screen.panel.innerHTML,/Destination · Hollow/)
  assert.doesNotMatch(screen.panel.innerHTML,/reviewTravel/)
  assert.match(screen.panel.innerHTML,/Export checkpoint/)
  assert.doesNotMatch(screen.panel.innerHTML,/Continue ride/)
  await travel(returnTicket(g))
  assert.deepEqual(g.p,p)
  assert.equal(g.clock,clock)
  assert.equal(g.stats.journeys||0,0)
  assert.equal(g.trainTrip,null)
})

test('graphics failure during travel keeps the entire departure until the last possible cancellation',async t=>{
  const {app,flags,g,travel}=await journey(t)
  const before=g.space
  app.graphics.suspend()
  const loading=travel(route)
  await turn()
  assert.equal(app.graphics.waiters.size,1)
  assert.equal(flags.reset,0)
  app.progress.stop()
  await loading
  assert.equal(flags.closed,9)
  assert.equal(app.graphics.waiters.size,0)
  await app.graphics.restore(()=>{})
  assert.equal(g.space,before)
  assert.equal(flags.presented,0)
  await travel(route)
  assert.equal(flags.presented,1)
})

test('a host-approved move does not generate a second private destination ring',async()=>{
  let requests=0
  const start={p:[48,-2],town:'Host'}
  const arrival=await stageTravel({ask:async op=>{requests++;assert.equal(op,'start');return start}},
    {seed:'Unit',nonce:27},route,{signal:null,progress:assert.fail})
  assert.deepEqual(arrival,{start})
  assert.equal(requests,1)
})
