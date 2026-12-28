import {test} from 'node:test'
import assert from 'node:assert/strict'
import {auditMotion} from '../tools/human/motion-audit.mjs'

test('retargeted bodies retain segment lengths and the drawn sole follows grounded clips',async()=>{
  const only=['Standing','walk','run','Sprint_Loop','Crouch_Idle_Loop','Jump_Start','Jump_Land','Hit_Chest',
    'Pistol_Aim_Neutral','Sword_Regular_A','ClimbUp_1m','Swim_Fwd_Loop','Driving_Loop','Sitting_Idle_Loop',
    'Fixing_Kneeling','Death01','Idle_Talking_Loop','Interact','Dodge_Right','Walking_Backwards']
  const report=await auditMotion({only,samples:4})
  assert.equal(report.frames,only.length*3*3*4)
  assert.equal(report.invalid,0)
  assert.ok(report.largestStretch<1e-5)
  assert.ok(report.contactErrorMm.max<.2,JSON.stringify(report.worst))
})
