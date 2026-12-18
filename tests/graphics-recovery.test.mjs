import {test} from 'node:test'
import assert from 'node:assert/strict'
import {GraphicsRecovery,linkedPrograms} from '../src/graphics-recovery.js'

const frame=()=>Promise.resolve()
test('a lost context cannot publish a new checkpoint until a replacement frame survives presentation',async()=>{
  const state=new GraphicsRecovery(frame),order=[]
  await state.present(()=>order.push('first'))
  state.suspend()
  const arriving=state.present(()=>order.push('destination')).then(()=>order.push('checkpoint'))
  await frame()
  assert.deepEqual(order,['first'])
  const first=state.restore(()=>order.push('stale'))
  state.suspend()
  assert.equal(await first,false)
  assert.equal(await state.restore(()=>order.push('linked')),true)
  await arriving
  assert.deepEqual(order,['first','linked','destination','checkpoint'])
  assert.equal(state.waiters.size,0)
  assert.equal(await state.restore(()=>assert.fail()),false)
})

test('a second loss between draw and display discards the frame and replays once',async()=>{
  const state=new GraphicsRecovery(frame)
  let n=0
  await state.present(()=>{
    if(++n===1){
      state.suspend()
      void state.restore(()=>{})
    }
  })
  assert.equal(n,2)
  assert.equal(state.lost,false)
})

test('a timeout keeps the old checkpoint available and a late restore releases no stale waiters',async()=>{
  const state=new GraphicsRecovery(frame)
  state.suspend()
  await assert.rejects(state.wait(1),/last saved game/)
  assert.equal(state.waiters.size,0)
  const err=Error('compile failed')
  await Promise.all([
    assert.rejects(state.present(()=>assert.fail()),err),
    assert.rejects(state.restore(()=>{throw err}),err)
  ])
  assert.equal(state.waiters.size,0)
})

test('cancelling an arrival during restoration removes only its waiter and cannot replace a checkpoint',async()=>{
  const state=new GraphicsRecovery(frame),abort=new AbortController(),draws=[]
  state.suspend()
  const cancelled=state.present(()=>draws.push('cancelled'),abort.signal)
  const current=state.present(()=>draws.push('current'))
  assert.equal(state.waiters.size,2)
  abort.abort()
  await assert.rejects(cancelled,{name:'AbortError'})
  assert.equal(state.waiters.size,1)
  await state.restore(()=>{})
  await current
  assert.deepEqual(draws,['current'])
  assert.equal(state.waiters.size,0)
  await assert.rejects(state.present(assert.fail,abort.signal),{name:'AbortError'})
})

test('cancelling after draw and before presentation still suppresses the checkpoint',async()=>{
  const abort=new AbortController(),state=new GraphicsRecovery(async()=>abort.abort())
  let draws=0
  await assert.rejects(state.present(()=>draws++,abort.signal),{name:'AbortError'})
  assert.equal(draws,1)
  assert.equal(state.waiters.size,0)
})

test('a superseded graphics program is never polled against a replacement context',async()=>{
  let ready=false,reads=0,paints=0
  const gl={info:{programs:[{isReady(){reads++;return ready}}]}}
  const state=new GraphicsRecovery(frame)
  state.suspend()
  assert.equal(await state.restore(current=>linkedPrograms(gl,current,()=>{
    paints++
    state.suspend()
  })),false)
  assert.equal(reads,1)
  assert.equal(state.lost,true)
  assert.equal(await state.restore(current=>linkedPrograms(gl,current,()=>{paints++;ready=true})),true)
  assert.equal(reads,3)
  assert.equal(paints,2)
  assert.equal(state.lost,false)
})
