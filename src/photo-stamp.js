import {clamp,hash,turn} from './geo.js'

export const printLimit=12
export function validPrint(jpeg){
  return typeof jpeg==='string'&&jpeg.length>60&&jpeg.length<=28000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/u.test(jpeg)
}

// Only optical settings travel with a thumbnail. No world target, camera
// transform, object reference, gear, lighting state or image is restored.
export const printTitle=text=>Array.from(String(text||'').replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu,' ')
  .replace(/\s+/gu,' ').trim()).slice(0,32).join('').trim()
const bounded=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
const rigs=['foot','wheel','deck','flight','glass']
const subjects=['free','portrait','companion','pair','ride']
const fields=['v','title','rig','subject','y','yaw','pitch','fov','distance','lift','blur','hide','aspect']
export function validPhotoFrame(f){
  if(!f||Array.isArray(f)||f.v!==1||typeof f.title!=='string'||f.title.length>64||printTitle(f.title)!==f.title||
    !rigs.includes(f.rig)||!subjects.includes(f.subject)||typeof f.hide!=='boolean')return false
  const ride=f.subject==='ride',glass=f.rig==='glass'
  if(f.rig!=='foot'&&f.subject!=='free'&&!(f.rig==='wheel'&&ride))return false
  if((glass||f.rig==='flight')&&(f.blur||f.hide))return false
  if(ride&&!(Object.hasOwn(f,'ride')&&Number.isInteger(f.ride)&&bounded(f.ride,0,0xffffffff)))return false
  if(glass&&!(Object.hasOwn(f,'power')&&Number.isInteger(f.power)&&bounded(f.power,2,10)))return false
  return Object.keys(f).length===fields.length+Number(ride||glass)&&fields.every(k=>Object.hasOwn(f,k))&&
    bounded(f.y,-12000,32000)&&bounded(f.yaw,-Math.PI,Math.PI)&&bounded(f.pitch,-1.57,1.57)&&
    bounded(f.fov,glass?1:12,89)&&bounded(f.distance,1.1,f.rig==='deck'?18:13)&&bounded(f.lift,.24,3.5)&&
    Number.isInteger(f.blur)&&bounded(f.blur,0,100)&&bounded(f.aspect,.01,100)
}
export const photoRig=(g,power)=>g.flight?'flight':g.helm?'deck':g.driving?'wheel':power?'glass':'foot'
export const photoHeight=g=>g.flight?.y??g.y
export const photoAspect=view=>view.cam.aspect||view.canvas?.width/view.canvas?.height||1
export const rideMark=v=>hash(v.id)>>>0
// Match the saved picture's horizontal extent on a narrower display,
// without moving the lens or narrowing it beyond the available optics.
export function matchLens(angle,aspect,nearest){
  const ratio=angle.aspect/aspect
  const fov=ratio>1.002?Math.ceil(Math.atan(Math.tan(angle.fov*Math.PI/360)*ratio)*360/Math.PI):angle.fov
  return {fov:clamp(fov,nearest,89),cropped:fov>89}
}
const round=(x,n=4)=>Number(x.toFixed(n))
export function stampFrame(photo,title){
  const {scene,game:g,subject,hide,fov,blur}=photo
  if(g.board||g.rideBoard||g.passenger||g.pilot||g.trainTrip||g.gunner?.sight)return
  const power=scene.glasses
  const frame={v:1,title:printTitle(title),rig:photoRig(g,power),subject,y:round(photoHeight(g),2),
    yaw:clamp(round(turn(0,scene.camYaw),6),-Math.PI,Math.PI),pitch:round(scene.pitch,6),fov:round(fov),
    distance:round(photo.distance),lift:round(photo.lift),blur,hide,aspect:round(photoAspect(photo.view)),
    ...(subject==='ride'&&photo.ride&&{ride:rideMark(photo.ride)}),...(power&&{power})}
  if(validPhotoFrame(frame))return frame
}
