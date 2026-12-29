import assert from 'node:assert/strict'
import {intentChooseRoutine} from '../../src/world-depth/life/client/intent.js'

// Each person has a separate request history. A fresh fit may consume the
// same acknowledged routine, but must never dispatch it or append an event.
export function routineRequests(state,people,inputs,digest){
  const first=new Map()
  const rows=state.residents.map((person,i)=>({
    id:person.resident,job:inputs[i].destination,
    identity:digest([state.planKey,person,inputs[i],people[i].look]),
    sent:0,resumed:0,ack:0,reused:0,retry:0,activities:[],receipts:[]
  }))
  function issue(prior,ctx,saved){
    const input=ctx.command.payload
    const held=saved?.command.id===ctx.command.id
    const initial=intentChooseRoutine(prior,input,ctx,held?saved:null)
    assert.equal(initial.status,held?'waiting':'send',ctx.command.id)
    assert.equal(initial.dispatch,!held)
    assert.equal(initial.presentation,undefined)
    assert.deepEqual(initial.request,ctx)
    assert.deepEqual(initial.events,[])
    const waiting=intentChooseRoutine(prior,input,ctx,initial.request)
    assert.equal(waiting.status,'waiting')
    assert.equal(waiting.dispatch,false)
    assert.equal(waiting.presentation,undefined)
    assert.equal(waiting.receipt.commandId,ctx.command.id)
    assert.deepEqual(waiting.request,ctx)
    assert.deepEqual(waiting.events,[])
    return {pending:waiting.request,held}
  }
  function deliver(i,prior,ctx,owner,issued){
    const row=rows[i],input=ctx.command.payload
    const ready=issued?intentChooseRoutine(prior,input,ctx,issued.pending,owner)
      :intentChooseRoutine(prior,input,ctx)
    assert.equal(ready.status,issued?'acknowledged':'reused',ctx.command.id)
    assert.equal(ready.dispatch,false)
    assert.equal(ready.receipt.resident,row.id)
    assert.deepEqual(ready.receipt,owner.receipt)
    assert.deepEqual(ready.presentation,ctx)
    assert.notEqual(ready.presentation,ctx)
    assert.deepEqual(ready.events,[])
    if(issued){
      row[issued.held?'resumed':'sent']++
      assert.equal(owner.events.length,1)
      const retry=intentChooseRoutine(owner.next,input,ctx)
      assert.equal(retry.status,'reused')
      assert.equal(retry.dispatch,false)
      assert.deepEqual(retry.events,[])
      assert.deepEqual(retry.receipt,ready.receipt)
      assert.deepEqual(retry.presentation,ready.presentation)
      row.retry++
      row.ack++
      row.activities.push(ready.receipt.activity)
      row.receipts.push([ctx.command.id,ready.receipt.revision,digest(ready.receipt)])
      if(!first.has(i))first.set(i,{ctx,receipt:ready.receipt})
    }else{
      assert.deepEqual(owner.events,[])
      row.reused++
    }
    return ready.presentation
  }
  function observe(i,frame,decision,person,ctx){
    const row=rows[i]
    assert.equal(row.id,frame.id)
    assert.equal(row.id,decision.receipt.resident)
    assert.equal(frame.look,people[i].look)
    assert.equal(row.identity,digest([state.planKey,person,inputs[i],frame.look]))
    assert.equal(decision.pose.visible,frame.visible)
    if(decision.pose.visible)assert.deepEqual(decision.pose.at,frame.root)
    if(decision.receipt.activity==='rest'){
      const tag=ctx.command.id.split('/')[0]
      if(tag==='0-sleep'||tag==='1-sleep'){
        const key=tag==='0-sleep'&&state.revision>0?'reopened':'sleep'
        assert.equal(frame.visible,true)
        assert.equal(frame.blink,1)
        row[key]=digest([frame.id,frame.look,frame.bones,frame.root,frame.blink,decision.receipt])
      }
    }
  }
  function finish(report,committed){
    assert.equal(rows.length,20)
    for(const [i,row] of rows.entries()){
      const {ctx,receipt}=first.get(i)
      const old=intentChooseRoutine(committed,ctx.command.payload,ctx)
      assert.equal(old.status,'historical',ctx.command.id)
      assert.equal(old.dispatch,false)
      assert.equal(old.presentation,undefined)
      assert.equal(old.pose,null)
      assert.deepEqual(old.events,[])
      assert.deepEqual(old.receipt,receipt)
      assert.equal(row.ack,row.retry)
      assert.equal(row.ack,row.sent+row.resumed)
      assert.equal(row.ack,report.day===1?8:i<2?10:9)
      assert.equal(row.resumed,report.day===2&&i===0?1:0)
      assert.equal(row.reused,report.day===2?(i<2?2:1):0)
      assert.equal(new Set(row.receipts.map(([id])=>id)).size,row.ack)
      row.receipts=digest(row.receipts)
      assert(row.sleep)
    }
    assert.equal(new Set(rows.map(r=>r.id)).size,20)
    assert.equal(new Set(rows.map(r=>r.identity)).size,20)
    assert.equal(rows.reduce((total,row)=>total+row.ack,0),report.commands)
    report.residents=rows
  }
  return {issue,deliver,observe,finish}
}

export function continuity(before,after){
  return before.residents.map((a,i)=>{
    const b=after.residents[i]
    for(const key of ['id','job','identity'])assert.equal(a[key],b[key])
    assert.equal(a.sleep,b.reopened,a.id)
    return [a.id,a.identity,a.sleep,b.reopened,a.ack,b.ack,b.resumed,b.reused,a.retry+b.retry]
  })
}
