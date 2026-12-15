// Stable mask in the save file. Left and right refer to the actor.
export const leftArm=1,rightArm=2,leftLeg=4,rightLeg=8,head=16,trunk=32
export const arms=leftArm|rightArm,legs=leftLeg|rightLeg
export const limbs=[leftArm,rightArm,leftLeg,rightLeg]
export const firstJoint={1:11,2:15,4:3,8:7,16:2}
export const crawling=z=>(z.missing&legs)===legs
export const disarmed=z=>(z.missing&arms)===arms
export const impaired=z=>!!(z.missing&legs)||disarmed(z)
export const heightOf=z=>crawling(z)?.39:z.missing&legs?1.02:1.24
export const mobility=z=>crawling(z)?disarmed(z)?.055:z.missing&arms?.148:.245:
  z.missing&legs?.358:disarmed(z)?.57:z.missing&arms?.802:1
export const disabled=[0,0,head,0,leftLeg,leftLeg,leftLeg,0,rightLeg,rightLeg,rightLeg,0,leftArm,leftArm,leftArm,0,rightArm,rightArm,rightArm]
export function region(name){
  if(name==='Head'||name==='head_end'||name==='headfront')return head
  if(/Arm|Hand/.test(name))return name.startsWith('Left')?leftArm:rightArm
  if(/Leg|Foot|Toe/.test(name))return name.startsWith('Left')?leftLeg:rightLeg
  return trunk
}
