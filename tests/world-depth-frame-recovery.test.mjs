import test from 'node:test'
import assert from 'node:assert/strict'
import {GENERATOR_ID,World,readWorldSave,restoreWorld} from '../Elsewhere/src/index.js'
import {readViewSeed} from '../Elsewhere/app/view-link.js'
import {validWorldResult,validWorldReply} from '../src/worker-contract.js'
import {Game} from '../src/game.js'
import {backupBody} from '../src/run-session.js'
import {Worker} from 'node:worker_threads'
import {readFileSync,mkdtempSync,rmdirSync,unlinkSync,writeFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {runInNewContext} from 'node:vm'
import {gzipSync} from 'node:zlib'
import {once} from 'node:events'
import {Atlas} from '../src/atlas-bridge.js'

// Run the shipped browser handlers with a dedicated worker and a structured
// message port. All world construction, dispatch and answers are theirs.
function worldEndpoint(atlas=false){
  const entry=new URL(atlas?'../Elsewhere/app/worker.js':'../src/worker.js',import.meta.url)
  const boot=`
    import {parentPort,workerData} from 'node:worker_threads'
    globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)}
    if(workerData.atlas){
      const load=name=>import(new URL('../src/'+name+'.js',workerData.entry))
      globalThis.World=(await load('world')).World
      globalThis.GENERATOR_ID=(await load('revision')).GENERATOR_ID
      globalThis.seedToken=(await load('world-depth/seed')).seedToken
      globalThis.displayTransfer=(await load('display')).displayTransfer
    }
    await import(workerData.entry)
    parentPort.on('message',data=>self.onmessage({data,ports:[]}))
  `
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(boot)),{
    workerData:{entry:entry.href,atlas},execArgv:[]
  })
  let id=0
  async function ask(input,refuse=false){
    const packet={...input,id:++id}
    const reply=once(worker,'message',{signal:AbortSignal.timeout(60000)})
    worker.postMessage(packet)
    const [answer]=await reply
    assert.equal(answer.id,packet.id)
    if(!atlas)assert.ok(validWorldReply(answer))
    if(refuse){
      assert.ok(answer.error)
      assert.equal(answer.payload,undefined)
      assert.equal(answer.data,undefined)
      return
    }
    assert.equal(answer.error,undefined,answer.trace||answer.stack)
    if(atlas){
      assert.equal(answer.seed,input.seed)
      assert.equal(answer.cmd,input.cmd)
      return answer.payload
    }
    assert.equal(answer.generator,GENERATOR_ID)
    assert.equal(answer.planKey,input.planKey)
    assert.ok(validWorldResult(packet,answer.data))
    return answer.data
  }
  return {ask,stop:()=>worker.terminate()}
}

// The frame, DOM bindings and transport are local. The embedded viewer code,
// host receiver, progress envelope and synchronous selection are all shipped code.
async function embeddedSelection(t){
  const source=readFileSync(new URL('../Elsewhere/app/embedded.js',import.meta.url),'utf8')
  const nodes={where3d:{},atlasActions:{},atlas:{}}
  let receive,deliver
  const sent=[],seen=[]
  const parent={postMessage:data=>{
    seen.push(structuredClone(data))
    receive({source:child,data:structuredClone(data)})
  }}
  const child={parent,postMessage:data=>sent.push(structuredClone(data))}
  const frame={dataset:{},contentWindow:child,closest:()=>null}
  nodes.atlas.querySelector=name=>name==='iframe'?frame:null
  for(const [name,value] of Object.entries({
    GAME_FILES:{atlas:gzipSync(source).toString('base64')},location:{protocol:'file:'},
    addEventListener:(name,handler)=>{if(name==='message')receive=handler},
    document:{getElementById:id=>nodes[id]}
  })){
    const original=Object.getOwnPropertyDescriptor(globalThis,name)
    t.after(()=>{if(original)Object.defineProperty(globalThis,name,original)
                 else delete globalThis[name]})
    Object.defineProperty(globalThis,name,{value,configurable:true})
  }
  return async(game,point)=>{
    const host=new Atlas({game})
    await host.show(game.seed,point,16)
    assert.equal(frame.srcdoc,source)
    const params=new URLSearchParams(frame.dataset.viewport)
    const state={seed:readViewSeed(params),x:Number(params.get('x')),y:Number(params.get('y')),z:Number(params.get('z'))}
    const seed={value:state.seed,addEventListener(){}}
    const scene={frame,window:child,state,GENERATOR_ID,journey:null,travelMode:'walk',
      usableRoute:()=>false,lookupWorld:new World(state.seed,{cacheScale:.04}),
      screen:p=>p,map:{},vp:{insertBefore(){}},worldProgress:null,
      document:{createElement:()=>({style:{}})},$:name=>name==='seed'?seed:null,
      addEventListener:(name,fn)=>{if(name==='message')deliver=data=>fn({source:parent,data})}}
    const bridge=runInNewContext(frame.srcdoc+'\nconnectAtlas(frame)',scene)
    bridge.worldChanged()
    bridge.sync()
    const view=host.destination(),preview=seen.shift(),progress=sent.shift()
    assert.deepEqual(view,preview)
    assert.equal(view.seed,game.seed)
    assert.deepEqual([view.x,view.y],point)
    assert.equal(view.planKey,key(game.seed))
    assert.equal(progress.planKey,view.planKey)
    assert.equal(progress.action,'progress')
    deliver({...progress,planKey:view.planKey+'-stale'})
    assert.throws(()=>bridge.progress(),/Waiting for the survivor/)
    deliver(progress)
    assert.deepEqual(bridge.progress(),progress.progress)
    host.send('view')
    deliver(sent.shift())
    assert.deepEqual(seen.shift(),view)
    assert.equal(sent.length,0)
    assert.equal(seen.length,0)
    return view
  }
}


// Public UTF-16 controls use numeric code units, including isolated units and
// the six printable characters that represent a backslash, u and four digits.
const chars = (...units) => String.fromCharCode(...units)
const units = value => Array.from({length:value.length}, (_,i) => value.charCodeAt(i))
const cp15 = chars(112,97,105,114,45,55296,45,65)
const printed = chars(112,97,105,114,45,92,117,100,56,48,48,45,65)
const controls = {
  CP01:'Estuary', CP02:'Halcyon', CP03:'Ember-Field', CP04:'0',
  CP05:chars(95,95,112,114,111,116,111,95,95), CP06:'constructor',
  CP07:'Tide/"north"|3'+chars(92)+'%?&[]',
  CP08:'Port-'+chars(233), CP09:'Port-e'+chars(769),
  CP10:chars(28023,28286,32,55356,57098,32,1606,1607,1585),
  CP11:'map'+chars(9)+'road', CP12:'inside'+chars(0)+'value',
  CP13:chars(65).repeat(80), CP14:chars(55357,56969).repeat(40), CP15:cp15, CP16:'-1.00e+8',
  high:chars(55296), low:chars(57343), printed, literal:'u1-0061',
  ordinaryA:'Juniper Crest', ordinaryB:'Brass Quay'
}
const key = seed => JSON.stringify([GENERATOR_ID,seed,'world',1])

test('actual frame, atlas and game workers keep a committed save through cancellation before publication',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'elsewhere-seed-'))
  const written=new Set()
  const load=file=>readFileSync(file,'utf8')
  const store=(file,text)=>{
    const draft=file+'.writing'
    writeFileSync(draft,text,{encoding:'utf8',flag:'wx'})
    written.add(draft)
    renameSync(draft,file)
    written.delete(draft)
    written.add(file)
  }
  t.after(()=>{
    for(const name of written)unlinkSync(name)
    rmdirSync(folder)
  })
  const embedded=await embeddedSelection(t)
  const pending=[]
  const atlas=worldEndpoint(true)
  const primary=worldEndpoint()
  try{
    for(const seed of Object.values(controls)){
      const planKey=key(seed)
      const point=[12.125,-165]
      const ref={seed,planKey,generator:GENERATOR_ID}
      const search={...ref,cmd:'nearby',query:'station',origin:point,radius:64}
      await atlas.ask({...search,planKey:planKey+'!'},true)
      const related=await atlas.ask(search)
      const reference=new World(seed,{cacheScale:.04})
      assert.deepEqual(related,structuredClone(reference.nearby(point,'station',{limit:12,radius:64})))
      const start={op:'start',...ref,nonce:0,point}
      await primary.ask({...start,planKey:planKey+'!'},true)
      const data=await primary.ask(start)
      assert.deepEqual(units(data.seed),units(seed))
      const game=new Game(data,{mode:'explore',nonce:0})
      const view=await embedded(game,point)
      assert.deepEqual(units(view.seed),units(data.seed))
      const prior=game.snapshot()
      const file=join(folder,String(pending.length)+'.world')
      const initial=await primary.ask({op:'save',...ref,progress:prior})
      store(file,initial)
      const before=await readWorldSave(load(file))
      assert.equal(before.seed,seed)
      const selected=structuredClone(prior)
      selected.p[0]+=0.125
      let current=true,computed
      const world={seed,worker:true,async ask(op,params){
        assert.equal(op,'save')
        computed=await primary.ask({...ref,...params,op})
        current=false
        return computed
      }}
      const app={world,game:{seed,snapshot:()=>structuredClone(selected)}}
      const interrupted=await backupBody(app,null,()=>current)
      assert.equal(interrupted,undefined)
      assert.ok(computed)
      assert.deepEqual((await readWorldSave(computed)).progress.p,selected.p)
      assert.notEqual(computed,initial)
      assert.equal(load(file),initial)
      pending.push({ref,start,file,before,computed,selected})
    }
  }finally{
    await Promise.all([primary.stop(),atlas.stop()])
  }
  // No worker or cached world survives. Reopen the old files in reverse
  // order, replay the same selections and then publish the checked files.
  const restarted=worldEndpoint()
  try{
    for(const {ref,start,file,before,computed,selected} of pending.reverse()){
      const reopen=()=>restarted.ask({op:'open',...ref,text:load(file)})
      const loaded=await reopen()
      assert.deepEqual(loaded,before)
      assert.deepEqual(units(loaded.seed),units(ref.seed))
      await restarted.ask(start)
      const resume=()=>restarted.ask({op:'save',...ref,progress:selected})
      const second=await resume()
      assert.equal(second,computed)
      assert.equal(await resume(),second)
      assert.deepEqual(await reopen(),before)
      store(file,second)
      const after=await reopen()
      assert.deepEqual(after.progress.p,selected.p)
      assert.equal(key(after.seed),ref.planKey)
      const restored=await restoreWorld(load(file),{cacheScale:.04})
      assert.equal(restored.world.seed,ref.seed)
      assert.deepEqual(restored.progress,after.progress)
    }
  }finally{await restarted.stop()}
})
