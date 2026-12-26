import {clamp} from './geo.js'
import {armedVehicle} from './mount-core.js'

// The optical centre is on the stabilised bearing. Projecting from the
// pivot rather than the end of the barrel keeps the camera inside cover.
export function gunCamera(view,g){
  const v=armedVehicle(g),s=g.gunner
  if(!s?.sight||!s.barrel||!v?.mount||s.id!==v.id||g.photo)return false
  const {p,y}=s.barrel.pivot,{cam,uniforms:u}=view
  view.eyeBlend=0
  view.lastHeight=undefined
  view.pressure=view.screen.focus.value=0
  view.screen.portraitLens.value.set(4,0)
  view.pos(p,y,cam.position)
  cam.rotation.set(-v.mount.pitch,-v.mount.yaw,0,'YXZ')
  const base=clamp(view.settings.fov,46,98)
  const mag=s.zoom?3:1.5
  cam.fov=360/Math.PI*Math.atan(Math.tan(base*Math.PI/360)/mag)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  u.lampOrigin.value.copy(cam.position)
  const axis=cam.getWorldDirection(u.lampAxis.value)
  g.aim={p,y,axis:axis.toArray(),fov:cam.fov,aspect:cam.aspect}
  u.lightOn.value=0
  view.particles.visible=u.rain.value-u.snow.value>.033
  return true
}
