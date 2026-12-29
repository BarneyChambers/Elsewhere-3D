import assert from 'node:assert/strict'
import {presentChooseRoutine} from '../../src/world-depth/life/client/present.js'

// Exercise the product boundary without replacing the renderer or changing
// the scene. Keep only detached observations for the two-day comparison.
export function routinePresentation(street){
  const observations=[]
  function display(human,state,result,context){
    const decision=presentChooseRoutine(state,result,context,street,human)
    if(!decision.ok)return decision
    const {pose,receipt}=decision
    assert(pose.text.includes(receipt.resident)&&pose.text.includes(receipt.wardrobe))
    assert.equal(pose.resident,human.entry.id)
    assert.equal(pose.seconds,receipt.gameMs/6000)
    assert(human.entry.clips[pose.clip])
    assert(Number.isFinite(pose.sample)&&pose.at.every(Number.isFinite))
    if(receipt.edge!==null){
      assert(pose.durationMs>0)
      assert.equal(pose.progress,receipt.elapsedMs/pose.durationMs)
      assert(pose.progress>=0&&pose.progress<1)
    }else assert.equal(pose.progress,null)
    observations.push([receipt.commandId,pose.activity,pose.clip,pose.visible,pose.at,pose.text])
    return decision
  }
  function finish(report,digest){
    report.deliveries=observations.length
    report.projections=digest(observations)
    report.clips=Object.fromEntries(observations.map(([,activity,clip])=>[activity,clip]))
    report.shown=observations.filter(row=>row[3]).length
    assert.equal(report.deliveries-report.shown,20)
    const clips={travel:'walk',return:'walk',work:'PickUp_Table',visit:'Idle_Talking_Loop',rest:'LayToIdle'}
    if(report.day===2)clips.recover='Standing'
    assert.deepEqual(report.clips,clips)
  }
  return {display,finish}
}
