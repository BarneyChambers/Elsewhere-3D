import assert from 'node:assert/strict'
import {visibilityChooseRoutine} from '../../src/world-depth/life/client/visibility.js'

const hidden={ok:false,events:[],reason:'hidden',receipt:{field:'visibility'}}
const motion={travel:'walk',return:'walk',work:'work',visit:'visit',recover:'rest',rest:'sleep'}

// Issue independent, ephemeral references alongside the actual local human.
// Keep these and the private oracle out of the world checkpoint.
export function residentVisibility(local,people,fresh,digest){
  const {state,clock,inputs}=fresh
  const grants=state.residents.map(({resident})=>({
    resident,planKey:state.planKey,generation:state.generation,ownerId:state.owner,local:{},owner:{}
  }))
  const peopleRows=people.map(({entry,look},i)=>{
    const person=state.residents[i]
    assert.equal(person.resident,entry.id)
    return {resident:person.resident,look,identity:digest([person,inputs[i],look]),frames:[]}
  })
  function readers(i,prior,result,ctx){
    const access=grants[i],human={...local(i),access}
    const ask=reader=>visibilityChooseRoutine(human,prior,result,ctx,reader)
    const shared=ask()
    if(i===0||i===19){
      for(const foreign of [structuredClone(access.owner),grants[(i+1)%20].local,
        grants[(i+1)%20].owner,{authority:'host',owner:prior.owner}]){
        assert.deepEqual(ask(foreign),shared)
      }
    }
    return {shared,local:ask(access.local),owner:ask(access.owner)}
  }
  function observe(i,prior,result,ctx,decision,seen){
    const {pose,receipt}=decision
    const {resident,activity,wardrobe,revision,redirected,shift,place,side}=receipt
    const views=readers(i,prior,result,ctx)
    const expected=motion[activity]
    assert.equal(peopleRows[i].resident,resident)
    assert.equal(seen.look,peopleRows[i].look)
    assert.equal(seen.visible,pose.visible)
    assert.deepEqual(views.owner,{ok:true,events:[],reason:null,
      receipt:{revision,resident,activity,redirected,shift}})
    assert.deepEqual(views.shared,pose.visible&&activity!=='rest'?
      {ok:true,events:[],reason:null,motion:expected}:hidden)
    if(!pose.visible)assert.deepEqual(views.local,hidden)
    else{
      const [x,,z]=seen.root
      const {entry}=local(i)
      assert.deepEqual(views.local,{ok:true,events:[],reason:null,
        pose:{resident,wardrobe,activity,motion:expected},
        placement:{x,z,heading:entry.mount.rotation.y,clip:pose.clip}})
    }
    const {id,revision:priorRevision}=ctx.command
    const frame={id,priorRevision,revision,gameMs:ctx.clock.gameMs,tier:ctx.tier,weather:ctx.weather,
      published:result.events.length,activity,place,side,views,pose:digest(seen),receipt:digest(receipt)}
    peopleRows[i].frames.push(frame)
  }
  function denied(i,prior,result,ctx){
    const views=readers(i,prior,result,ctx)
    assert.deepEqual(views.shared,hidden)
    assert.deepEqual(views.local,hidden)
    assert.deepEqual(views.owner,{ok:false,events:[],reason:'incompatible_role',
      receipt:{field:'input.purpose'},action:{kind:'choose_visit'}})
  }
  function finish(report){
    assert.equal(peopleRows.length,20)
    for(const [i,person] of peopleRows.entries()){
      const updates=person.frames.filter(row=>row.published===1)
      assert.equal(updates.length,report.residents[i].ack)
      assert.deepEqual(updates.map(row=>row.activity),report.residents[i].activities)
      const activity=updates.map(row=>row.activity)
      for(const name of ['travel',i===19?'visit':'work','return','rest'])assert.ok(activity.includes(name))
      if(i===19)assert(!activity.includes('work'))
      if(i===0&&report.day===2)assert(activity.includes('recover'))
      assert.equal(updates.find(row=>row.activity==='rest').place,state.residents[i].home)
    }
    const rows=peopleRows.flatMap(row=>row.frames)
    const published=rows.filter(row=>row.published===1)
    assert.equal(published.length,report.commands)
    assert.equal(new Set(published.map(row=>row.id)).size,report.commands)
    report.visibility={people:peopleRows,initial:report.day===1?{state,clock,inputs}:null,
      summary:{people:peopleRows.length,public:rows.filter(row=>row.views.shared.ok).length,
        hidden:rows.filter(row=>!row.views.shared.ok).length,local:rows.filter(row=>row.views.local.ok).length,
        owner:rows.filter(row=>row.views.owner.ok).length,trace:digest(peopleRows)}}
  }
  return {observe,denied,finish}
}
