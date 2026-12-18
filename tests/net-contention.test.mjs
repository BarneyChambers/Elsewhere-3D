import test from 'node:test'
import assert from 'node:assert/strict'
import {contest} from '../tools/net-contention.mjs'

function clients(){
  const order=[]
  const group=Array.from({length:3},(_,i)=>({i,seq:0,act(command){
    this.seq++
    assert.equal(command.cmd,'rideAlong')
    order.push(i)
  }}))
  return {group,order,score:group.map(()=>({ride:0}))}
}

test('repeated claims rotate the first sender and ignore stale and duplicate decisions',async()=>{
  const {group,order,score}=clients()
  let index=0
  const {observe,compete}=contest(async check=>{
    assert(!check())
    for(const c of group)observe(c,[[c.seq-1,true]])
    assert(!check())
    for(const c of group.toReversed()){
      observe(c,[[c.seq,c.i===index]])
      observe(c,[[c.seq,!c.i]])
    }
    assert(check())
  },score)
  for(let i=0;i<4;i++){
    index=(i+1)%3
    const winner=await compete('ride',group,{cmd:'rideAlong'})
    assert.equal(winner,group[index])
  }
  assert.deepEqual(order,[0,1,2,1,2,0,2,0,1,0,1,2])
  assert.deepEqual(score.map(s=>s.ride),[1,2,1])
})

test('both a missing award and multiple successful claims fail the exercise',async()=>{
  for(const ok of [true,false]){
    const {group,score}=clients()
    const {observe,compete}=contest(async check=>{
      for(const c of group)observe(c,[[c.seq,ok]])
      assert(check())
    },score)
    await assert.rejects(compete('ride',group,{cmd:'rideAlong'}),/Expected one ride/)
    assert(score.every(s=>s.ride===0))
  }
})
