import test from 'node:test'
import assert from 'node:assert/strict'
import {Generator} from '../src/files.js'
import {Game} from '../src/game.js'
import {MapControls,mapControls} from '../src/map-controls.js'
import {stageTravel,commitTravel} from '../src/travel-load.js'
import {add,heading,sub,centerBox,tile,dist} from '../src/geo.js'
import {setWeather} from '../src/climate.js'
import {choiceIntent,cycleChoice} from '../src/interaction-choice.js'
import {gatheringActors,nextMeeting} from '../src/courtyard-meeting.js'
import {exportRun} from '../src/saves.js'
import {readBackup} from '../src/run-session.js'
import {bindings} from '../src/key-bindings.js'
import {playContext,commandEvent} from '../src/input-keys.js'
import {useGameKey} from '../src/interaction-keys.js'
import {aimAt,advance,input} from './fixture.mjs'

// Run the browser worker entry in process with its normal Generator envelopes.
// Keep just the arrival and approach cells, without a renderer or a second worker.
async function arrive(g,world,saved){
  const [x,y,u,v]=centerBox(g.p,8).map(tile),cells=[]
  for(let i=x;i<=u;i++)for(let j=y;j<=v;j++)
    cells.push(await world.ask('tile',{i,j,detail:0,mode:g.mode,mazeNonce:g.nonce}))
  g.integrateRing(cells)
  g.readyAtSpawn(!!saved,true)
  assert.ok(g.ready)
}
function press(g,code){
  const raw={code},action=bindings.resolve(playContext(g),raw)
  const command=commandEvent(raw,action)
  assert.equal(command.code,code)
  if(command.code==='KeyE')useGameKey({game:g},{command,offer:choiceIntent(g)})
  else assert.ok(cycleChoice(g,command.code==='BracketLeft'?-1:1))
}
function walk(g,to){
  for(let i=0;i<90&&dist(g.p,to)>.08;i++){
    g.camYaw=heading(sub(to,g.p))
    g.update(1/30,{...input,w:true,slow:true})
  }
  advance(g,.18)
  assert.ok(dist(g.p,to)<.18)
}

async function visit(seed,world,nodes){
  const nonce=12,options={mode:'explore',nonce,testKit:false}
  const start=await world.ask('start',{seed,nonce})
  let g=new Game(start,options)
  await arrive(g,world)
  setWeather(g,{minute:492,rate:0,sky:'Clear'})
  const initial=g.p.slice(),bag=structuredClone(g.bag)
  const app={game:g,world,panelId:'map',view:{reset(){}},
    async travel(q){
      const entry=await stageTravel(world,g,{q},{})
      assert.equal(commitTravel(this,{q},entry),true)
      await arrive(g,world)
      this.playing=true
      this.panelId=''
    }}
  const controls=new MapControls(app.map={app,g})
  controls.updatePin()
  assert.equal(nodes.courtFind.hidden,false)
  await controls.act('courtFind')
  assert.equal(nodes.courtVisit.hidden,false,nodes.courtHint.textContent)
  assert.deepEqual(g.p,initial)
  const site=controls.court.site
  document.activeElement=nodes.courtVisit
  setWeather(g,{sky:'Storm'})
  await controls.act('courtVisit')
  assert.equal(nodes.courtVisit.hidden,true)
  assert.equal(document.activeElement,nodes.courtFind)
  assert.deepEqual(g.p,initial)
  setWeather(g,{sky:'Clear'})
  await controls.act('courtFind')
  assert.deepEqual(controls.court.site,site)
  await controls.act('courtVisit')
  assert.ok(app.playing)
  assert.ok(dist(g.p,site.p)<.45)
  assert.equal(gatheringActors(g).length,2)
  advance(g,.64,{w:true,slow:true})
  assert.ok(dist(g.p,site.approach)<.59,JSON.stringify([seed,site,g.p]))
  const chair=[...g.space.sectors.values()].flatMap(d=>d.fixtures).find(s=>s.id===site.id)
  walk(g,add(chair.p,chair.front,chair.depth*.5+.438))
  aimAt(g,chair.p,chair.y)
  const cue=g.prompt?.label
  assert.match(cue,/Sit alone.*either side/)
  press(g,'KeyE')
  advance(g,2.2)
  assert.equal(g.seat?.phase,'idle')
  assert.ok(!g.gathering)
  press(g,'KeyE')
  advance(g,1.2)
  walk(g,site.approach)
  aimAt(g,chair.p,chair.y)
  const labels=g.interactionChoices.map(c=>c.label)
  assert.equal(g.prompt?.action,'fixture')
  press(g,'BracketRight')
  assert.equal(g.prompt?.action,'courtJoin')
  press(g,'BracketRight')
  assert.equal(g.prompt?.action,'courtWatch')
  press(g,'BracketLeft')
  assert.equal(g.prompt?.action,'courtJoin')
  const action=choiceIntent(g)
  press(g,'KeyE')
  assert.equal(g.interact(false,action),false)
  const meeting=structuredClone(g.gathering)
  assert.equal(meeting.active.choice,'join')
  const text=await exportRun(g.snapshot())
  const {saved}=await readBackup(new Blob([text]),()=>true)
  assert.ok(saved)
  g=new Game(await world.ask('start',{seed,nonce,point:saved.p}),{...options,saved})
  await arrive(g,world,true)
  assert.deepEqual(g.gathering,meeting)
  aimAt(g,chair.p,chair.y)
  assert.equal(g.prompt?.action,'courtSit')
  assert.ok(!g.interactionChoices.some(c=>c.action==='fixture'&&c.item.id===site.id))
  press(g,'KeyE')
  advance(g,2.2)
  assert.equal(g.seat?.phase,'idle')
  assert.equal(gatheringActors(g).length,2)
  press(g,'KeyE')
  advance(g,1.2)
  assert.ok(!g.seat)
  assert.equal(g.gathering.active,null)
  assert.equal(g.gathering.recent[0].outcome,'released')
  assert.equal(gatheringActors(g).length,0)
  assert.deepEqual(g.bag,bag)
  assert.ok(nextMeeting(g).reason)
  return {seed,initial,site,cue,labels,receipt:g.gathering.recent[0]}
}

async function tour(){
  const old=['document','self','OffscreenCanvas'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)])
  const nodes={courtFind:{focus(){document.activeElement=this}},courtVisit:{},courtHint:{}}
  const transport={postMessage:data=>self.onmessage({data}),terminate(){}}
  const world=new Generator({prepare:()=>null,create:()=>transport})
  try{
    globalThis.document={getElementById:id=>nodes[id]}
    globalThis.self={postMessage:(reply,files)=>transport.onmessage({data:structuredClone(reply,{transfer:files})})}
    await import('../src/worker.js')
    await world.init()
    // Like a browser worker, expose a canvas. Neither the map query nor
    // any of these detail-zero sector reads should attempt to paint.
    globalThis.OffscreenCanvas=class{
      constructor(){assert.fail('A physical survey tried to paint a sector')}
    }
    assert.match(mapControls(),/Find a courtyard gathering/)
    const a=await visit('0',world,nodes),b=await visit('00',world,nodes)
    assert.notEqual(a.site.id,b.site.id)
    assert.notDeepEqual(a.site.p,b.site.p)
    return [a,b]
  }finally{
    world.close()
    for(const [k,value] of old)if(value)Object.defineProperty(globalThis,k,value);else delete globalThis[k]
  }
}

test('Find a courtyard in Explore, join, come back from a save and leave the chairs free',tour)
