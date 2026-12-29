import assert from 'node:assert/strict'
import {World,saveWorld,restoreWorld} from '../../Elsewhere/src/index.js'
import {chooseRoutine} from '../../src/world-depth/life/contract.js'
import {orderChooseRoutine} from '../../src/world-depth/life/client/order.js'

// Use the same generated district, native command, street renderer and fitted
// actors as the two-day population trace. No graph or placement data is authored.
export async function orderedResidents({models,assignments,register,advance,request,cast,frame,checkPosition,
  stable,compareMovement,expectClip,digest,options,DEPART,HOUR,END}){
  const bank=await models()
  const saves=new Map(),reports=[]
  try{
    for(const seed of ['0','00'])saves.set(seed,await run(seed))
    assert.notEqual(saves.get('0').routes,saves.get('00').routes)
    for(const seed of ['00','0'])await run(seed,saves.get(seed))
    return reports
  }finally{bank.dispose()}

  async function run(seed,saved){
    const {world,progress}=saved?await restoreWorld(saved.bytes,options):{world:new World(seed,options)}
    assert.equal(world.seed,seed)
    const {network,features,selected,tileOrder,offset}=assignments(world,Boolean(saved))
    const fresh=register(world,selected),{inputs}=fresh
    const last=progress?.last??[]
    let {state,clock}=progress??fresh
    const rig=cast(state,bank.fit),{street,bodies}=rig
    const worker=bodies[0],{id,generation,planKey}=worker.entry
    const access={planKey,generation,resident:id,ownerId:state.owner,owner:{},local:{}}
    const human=i=>({world,network,features,entry:bodies[i].entry,access:i===0?access:undefined})
    const frames=()=>bodies.map(p=>[frame(p),p.entry.routine])
    const applied=[],trace=[],steps=[]
    const routes=digest(selected)
    function present(i,prior,{result,context}){
      const local=human(i)
      const decision=street.presentRoutine(local,prior,result,context)
      assert(decision.ok,decision.reason)
      assert.deepEqual(decision.receipt,result.receipt)
      assert.deepEqual(decision.events,[])
      stable(decision.receipt,prior.residents[i])
      const observed=frame(bodies[i])
      checkPosition(decision,observed,local,selected[i])
      last[i]=context
      if(i===0&&decision.receipt.activity==='travel'&&observed.visible)steps.push({decision,observed})
      return observed
    }
    function issue(i,prior,time,name,tier){
      clock=advance(clock,time)
      const context=request(prior,clock,i,inputs[i],name,tier)
      const result=chooseRoutine(prior,inputs[i],context)
      assert(result.ok,result.reason)
      assert.equal(result.next.revision,prior.revision+1)
      assert.equal(result.events.length,1)
      assert.equal(result.events[0].cause,context.command.id)
      return {result,context}
    }
    function neighbour(i,time,name){
      const reply=issue(i,state,time,name)
      present(i,state,reply)
      state=reply.result.next
    }
    // Preserve cursor and authoritative state as a pair. Only publish a whole
    // verified batch. The network function itself must never pose a body.
    const start=()=>({planKey,resident:id,generation,revision:state.revision,pending:null,requested:false})
    let cursor
    function step(reply,status,expected=[],requested=false){
      const before=digest([state,cursor,reply,frames()])
      const out=orderChooseRoutine(human(0),state,cursor,reply,access.local)
      assert.equal(digest([state,cursor,reply,frames()]),before)
      assert.equal(out.status,status,out.reason??out.status)
      assert.equal(out.request,requested)
      assert.deepEqual(out.events,[])
      assert.deepEqual(out.updates.map(row=>row.revision),expected)
      trace.push([reply.result.receipt.revision,status,out.request])
      const held=cursor.pending
      cursor=out.next
      if(status==='queued'){
        assert.deepEqual(cursor.pending,reply)
        assert.notEqual(cursor.pending,reply)
      }
      for(const {revision,view} of out.updates){
        assert.equal(revision,state.revision+1)
        const packet=revision===reply.result.receipt.revision?reply:held
        const f=present(0,state,packet)
        if(f.visible){
          assert.equal(view.pose.resident,id)
          assert.equal(view.pose.activity,worker.entry.routine.activity)
          assert.equal(view.placement.clip,expectClip[worker.entry.routine.activity])
          assert.deepEqual([view.placement.x,view.placement.z],[f.root[0],f.root[2]])
        }else assert.equal(view,null)
        assert(!applied.includes(revision))
        applied.push(revision)
        state=packet.result.next
      }
      assert.equal(cursor.revision,state.revision)
      if(!requested)assert(out.ok,out.reason)
      if(status==='applied')assert.equal(cursor.pending,null)
      return out
    }
    // Only replace the pair from an authoritative save. Delayed and foreign
    // replies never supply the missing state or the checkpoint generation.
    async function recover(){
      const bytes=await saveWorld(world,{progress:{state,clock,last}})
      const checkpoint=await restoreWorld(bytes,options)
      assert.equal(checkpoint.world.seed,seed)
      assert.deepEqual(checkpoint.progress,{state,clock,last})
      state=checkpoint.progress.state
      cursor=start()
      return digest(bytes)
    }
    function reject(reply){
      const before=digest([state,cursor,frames()])
      const refused=orderChooseRoutine(human(0),state,cursor,reply,access.local)
      assert(!refused.ok)
      assert.equal(refused.reason,'invalid_delta')
      assert.equal(refused.next,cursor)
      assert.equal(refused.request,false)
      assert.deepEqual(refused.updates,[])
      assert.deepEqual(refused.events,[])
      assert.equal(digest([state,cursor,frames()]),before)
    }
    function crowd(){
      const scene=rig.check(20)
      const {mounted,visible}=scene
      assert.deepEqual([mounted,visible],[20,20])
      for(const p of bodies)assert.deepEqual(p.entry.routine,state.routines.find(r=>r.resident===p.entry.id))
      assert.equal(new Set(state.history.map(r=>r.receipt.commandId)).size,state.revision)
      return {scene,hash:digest(frames())}
    }
    try{
      if(!saved){
        const mid=DEPART+offset
        for(let i=1;i<=5;i++)neighbour(i,mid,'travel')
        cursor=start()
        step(issue(0,state,mid,'far','far'),'applied',[6])
        const distant=worker.entry.routine
        assert(!frame(worker).visible)
        const seven=issue(0,state,mid,'promote')
        step(seven,'applied',[7])
        const near=frame(worker)
        assert(near.visible)
        for(const k of ['resident','edge','side','elapsedMs','from','to'])
          assert.equal(worker.entry.routine[k],distant[k])
        assert(Math.abs(offset-(inputs[0].shift.start-DEPART)/2)<100)
        const eight=issue(0,state,mid+1500,'stride')
        const nine=issue(0,eight.result.next,9*HOUR,'arrive')
        const corrupt=structuredClone(nine)
        corrupt.result.receipt.wardrobe='invalid'
        step(corrupt,'queued')
        const fail=step(eight,'checkpoint',[],true)
        assert.equal(fail.ok,false)
        assert.equal(fail.reason,'hidden')
        assert.equal(fail.receipt.field,'visibility')
        assert.equal(cursor.requested,true)
        assert.equal(cursor.pending,null)
        for(const retry of [eight,nine,eight])step(retry,'checkpoint')
        assert.deepEqual(frame(worker),near)
        // The host checkpoint comes from the actual accepted owner at seven.
        // Reload its bytes independently of any queued transport data.
        const snapshot=await saveWorld(world,{progress:{state,context:seven.context}})
        const restored=await restoreWorld(snapshot,options)
        assert.equal(restored.world.seed,seed)
        assert.equal(await saveWorld(restored.world,{progress:restored.progress}),snapshot)
        assert.deepEqual(restored.progress.state,state)
        state=restored.progress.state
        cursor=start()
        const retry=chooseRoutine(state,inputs[0],restored.progress.context)
        assert.deepEqual(retry.events,[])
        assert.equal(retry.next,state)
        step({result:retry,context:restored.progress.context},'duplicate')
        // Lose event eight. The actual owner has already accepted it. After
        // reloading at eight or nine its retry returns the old receipt and no
        // event, never a new publication or the reader's missing predecessor.
        const retried=[]
        for(const accepted of [eight.result.next,nine.result.next]){
          step(nine,'queued')
          const original=digest(frames())
          const bytes=await saveWorld(world,{progress:{state:accepted,context:eight.context}})
          const {progress:owner}=await restoreWorld(bytes,options)
          assert.deepEqual(owner.state,accepted)
          const {context}=owner
          const result=chooseRoutine(owner.state,context.command.payload,context)
          assert(result.ok,result.reason)
          assert.deepEqual(result.events,[])
          assert.equal(result.next,owner.state)
          assert.deepEqual(result.receipt,eight.result.receipt)
          const receipt={context,result}
          const cut=step(receipt,'checkpoint',[],true)
          assert.equal(cursor.revision,7)
          assert.equal(cursor.requested,true)
          assert.equal(cursor.pending,null)
          for(const repeated of [receipt,nine,receipt])step(repeated,'checkpoint')
          assert.equal(digest(frames()),original)
          retried.push({host:owner.state.revision,bytes:digest(bytes),receipt:result.receipt.revision,
            reason:cut.reason,request:cut.request})
          // Fetch the last common owner checkpoint. Reconnect there and
          // drain the genuine retained replies, without reissuing commands.
          const anchor=await restoreWorld(snapshot,options)
          assert.deepEqual(anchor.progress.state,state)
          state=anchor.progress.state
          cursor=start()
        }
        step(nine,'queued')
        step(eight,'applied',[8,9])
        step(nine,'duplicate')
        assert.deepEqual(applied,[6,7,8,9])
        assert.deepEqual(worker.entry.routine,nine.result.receipt)
        assert.equal(worker.entry.routine.activity,'work')
        assert.equal(steps.length,2)
        const motion=compareMovement([steps[0]],[steps[1]],network,true)
        for(let i=1;i<20;i++)neighbour(i,9*HOUR,'duty')
        assert.equal(state.revision,28)
        assert.equal(bodies[19].entry.routine.activity,'visit')
        const poses=crowd()
        const bytes=await saveWorld(world,{progress:{state,clock,last}})
        reports.push({seed,routes,trace,applied,poses,motion,retried,checkpoint:digest(snapshot),reason:fail.reason})
        return {bytes,routes,tiles:digest(tileOrder),frames:frames()}
      }
      assert.equal(routes,saved.routes)
      assert.equal(digest(tileOrder.toReversed()),saved.tiles)
      for(const field of ['residents','edges','places'])assert.deepEqual(state[field],fresh.state[field])
      assert.equal(await saveWorld(world,{progress}),saved.bytes)
      assert.equal(last.length,20)
      for(const [i,context] of last.entries()){
        const result=chooseRoutine(state,inputs[i],context)
        assert(result.ok,result.reason)
        assert.equal(result.next,state)
        assert.deepEqual(result.events,[])
        const actual=present(i,state,{context,result})
        const [prior,routine]=saved.frames[i]
        assert.deepEqual(bodies[i].entry.routine,routine)
        const fixed=({points,skin,...rest})=>rest
        assert.deepEqual(fixed(actual),fixed(prior))
        const points=f=>[...f.points.flat(),...f.skin]
        const expected=points(prior)
        assert(points(actual).every((p,j)=>Math.abs(p-expected[j])<=1e-9))
      }
      const restored=crowd(),others=digest(frames().slice(1))
      const closed=inputs[0].destination
      state={...state,places:state.places.map(p=>p.id===closed?{...p,open:false}:p)}
      cursor=start()
      const divert=issue(0,state,12*HOUR,'closed')
      step(divert,'applied',[29])
      assert.equal(worker.entry.routine.place,inputs[0].fallback)
      assert(!state.routines.some(r=>r.place===closed))
      const home=issue(0,state,END,'return')
      const back=issue(0,home.result.next,END+1500,'back')
      step(back,'queued')
      // An intact envelope is still recoverable when its stored payload
      // ceased to be integer-only after queuing. Preserve all 20 old poses.
      const resting=crowd()
      cursor=JSON.parse(JSON.stringify(cursor))
      cursor.pending.result.receipt.gameMs+=.5
      const fault=step(home,'checkpoint',[],true)
      assert.equal(fault.ok,false)
      assert.equal(fault.reason,'invalid_cursor')
      assert.equal(fault.receipt.field,'cursor.pending')
      assert.equal(cursor.pending,null)
      for(const next of [home,back,home])step(next,'checkpoint')
      assert.deepEqual(crowd(),resting)
      const clean=await recover()
      step(back,'queued')
      step(home,'applied',[30,31])
      step(back,'duplicate')
      assert.equal(worker.entry.routine.activity,'return')
      assert.equal(digest(frames().slice(1)),others)
      const bystanders=digest(frames().slice(2))
      // The next global command is for another person. It remains invalid
      // on this reader, even when that exact revision is the missing one.
      const other=issue(1,state,22*HOUR,'sleep')
      const rest=issue(0,other.result.next,22*HOUR,'sleep')
      reject(other)
      const stale=structuredClone(rest)
      stale.context.generation++
      reject(stale)
      const gap=step(rest,'checkpoint',[],true)
      assert(gap.ok)
      assert.equal(cursor.pending,null)
      reject(other)
      step(rest,'checkpoint')
      const workerPose=frame(worker)
      present(1,state,other)
      state=other.result.next
      assert.equal(bodies[1].entry.routine.revision,32)
      assert.deepEqual(frame(worker),workerPose)
      const district=await recover()
      step(rest,'applied',[33])
      step(rest,'duplicate')
      assert.equal(worker.entry.routine.activity,'rest')
      assert.deepEqual(applied,[29,30,31,33])
      assert.equal(digest(frames().slice(2)),bystanders)
      reports.push({seed,restored,trace,applied,clean,district,sleep:crowd()})
    }finally{rig.close()}
  }
}
