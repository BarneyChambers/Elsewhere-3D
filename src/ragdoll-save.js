import {Vector3 as V} from 'three'
import {attachRagdoll,parts,Ragdoll} from './ragdoll.js'

// A pose is exactly 19 triples, or 608 base64 characters. Keep the
// simulation's double precision even at the most distant world addresses.
// Only bodies in motion need velocities. Only rising bodies need goals.
const bytes=parts.length*24
const fields=new Set('floor age elapsed quiet speed side movingFor joints velocity sleep car indoor raised stance pose rise start target shift'.split(' '))
const within=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi
function pack(points){
  const view=new DataView(new ArrayBuffer(bytes))
  for(let i=0;i<parts.length;i++){
    const p=points[i]
    view.setFloat64(i*24,p.x)
    view.setFloat64(i*24+8,p.y)
    view.setFloat64(i*24+16,p.z)
  }
  return btoa(String.fromCharCode(...new Uint8Array(view.buffer)))
}
function unpack(text,x,y,z,r,h,load){
  if(typeof text!=='string'||text.length!==bytes*4/3||/[^A-Za-z0-9+/]/.test(text))return
  const raw=atob(text),view=new DataView(new ArrayBuffer(bytes))
  for(let i=0;i<bytes;i++)view.setUint8(i,raw.charCodeAt(i))
  const points=load?[]:null
  for(let i=0;i<bytes;i+=24){
    const a=view.getFloat64(i),b=view.getFloat64(i+8),c=view.getFloat64(i+16)
    if(!within(a,x-r,x+r)||!within(b,y-h,y+h)||!within(c,z-r,z+r))return
    if(points)points.push(new V(a,b,c))
  }
  return points||true
}

export function knockdownSnapshot(z,row){
  const b=z.ragdoll
  if(!(b instanceof Ragdoll))return
  const {age,elapsed,quiet,speed,side,movingFor}=b
  const d=row.knockdown={floor:b.origin.y,age,elapsed,quiet,speed,side,movingFor,joints:pack(b.joints)}
  if(b.sleeping)d.sleep=true
  else d.velocity=pack(b.velocity)
  if(b.indoor)d.indoor=true
  if(b.raised)d.raised=true
  if(b.carId)d.car=b.carId
  if(b.stance)d.stance=pack(b.stance)
  const pose=b.source?.sample||b.recordedPose
  if(pose)d.pose=pose.slice()
  if(b.gettingUp&&z.hp>0){
    d.rise=b.gettingUp.at
    d.start=pack(b.gettingUp.start)
    d.target=pack(b.gettingUp.target)
    if(b.gettingUp.shift)d.shift=b.gettingUp.shift.slice()
  }
}

function sample(value){
  if(!Array.isArray(value)||value.length!==7)return false
  const [rows,end,row,f,from,previous,blend]=value
  return Number.isInteger(rows)&&Number.isInteger(end)&&within(end,1,65536)&&within(rows,1,end)&&
    Number.isInteger(row)&&within(row,0,end-2)&&Number.isInteger(from)&&within(from,0,end-2)&&
    within(f,0,1)&&within(previous,0,1)&&within(blend,0,1)
}
function read(z,d,load=false){
  if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!fields.has(k)))return
  const {floor,age,elapsed,quiet,speed,side,movingFor,car,indoor,pose,sleep,rise,raised,shift}=d
  if(!within(z.scale,.25,3)||!within(floor,-12000,32000)||!within(speed,0,256)||side!==-1&&side!==1||
    !within(age,0,1e7)||!within(quiet,0,age+.001)||!within(elapsed,0,1)||!within(movingFor,0,age+3)||
    indoor!==undefined&&indoor!==true||pose!==undefined&&!sample(pose)||
    car!==undefined&&(typeof car!=='string'||!car.trim()||car.length>512||car==='prototype'||Object.hasOwn(Object.prototype,car)))return
  if(sleep!==undefined&&(sleep!==true||z.hp>0||z.fall!==1||d.velocity!==undefined))return
  if(raised!==undefined&&(raised!==true||z.floorY!==floor))return
  if(shift!==undefined&&(!Array.isArray(shift)||shift.length!==3||rise===undefined||
    !within(shift[0],-2,2)||!within(shift[1],-2,2)||!within(shift[2],-.32,1.361)))return
  if(rise!==undefined?(z.hp<=0||!within(rise,Math.max(0,age-1),age+(shift?.4:0))):d.start!==undefined||d.target!==undefined)return
  const bodyFrame=text=>unpack(text,z.p[0],floor,z.p[1],6,256,load)
  const joints=bodyFrame(d.joints)
  const velocity=!sleep&&unpack(d.velocity,0,0,0,96,96,load)
  const stance=d.stance!==undefined&&unpack(d.stance,0,0,0,3,3,load)
  if(!joints||!sleep&&!velocity||d.stance!==undefined&&!stance)return
  const start=rise!==undefined&&bodyFrame(d.start),target=rise!==undefined&&bodyFrame(d.target)
  if(rise!==undefined&&(!start||!target))return
  if(!load)return true
  // Rebuild constraints from the sampled stance. Never infer their lengths
  // from a collision pose, replay a hit or keep references to the checkpoint.
  const body=new Ragdoll(z,floor,null,null,{speed,side,resume:{stance,joints,velocity}})
  Object.assign(body,{age,elapsed,quiet,movingFor,carId:car,indoor,raised,sleeping:!!sleep,recordedPose:pose?.slice()})
  if(start)body.gettingUp={at:rise,start,target,shift:shift?.slice(),forward:new V(0,0,1).applyQuaternion(body.rotation)}
  return body
}
export const validKnockdown=z=>read(z,z.knockdown)===true
export function resumeKnockdown(z,d){
  const body=read(z,d,true)
  if(body)attachRagdoll(z,body)
}
