import * as T from 'three'
import {clamp,turn} from './geo.js'
import {coachPlan} from './coach/plan.js'
import {sightHeight} from './coach/mounts.js'
import {Fascia} from './fascia.js'
import {carRotation} from './driver.js'
import {sleeveGeometry} from './eye-view.js'

// The seats and wheel use body coordinates, +X through the windscreen.
// Compose head movement on top of the sprung chassis. Reusing the orbit
// camera's interpolated height would move the wheel through the driver.
export function atWheel(g){
  return !!(g.cockpit&&g.driving&&g.vehicles[g.driving]&&!g.vehicles[g.driving].tumble&&!g.board&&!g.dead&&!g.photo&&!g.flight&&!g.rearView&&!g.talking)
}
export function driverEye(cam,g,view,kick){
  const v=g.vehicles[g.driving]
  const plan=coachPlan(v),{hip}=plan
  const yaw=clamp(turn(v.yaw,g.camYaw),-1.65,1.65)
  const motion=view.settings.motion!==false
  const brake=motion?clamp(-(v.accel||0)/11,-1,1):0
  const sway=motion?clamp((v.corner||0)*.0025,-.028,.028):0
  const pitch=clamp(g.pitch,-.42,.873)-.012+.024*brake+.079*kick
  cam.quaternion.setFromEuler(carRotation(v))
  if(plan.cycle){
    const reach=plan.low?-.076:plan.upright?-.096:-.069
    const level=Math.min(hip[1]+.614,plan.barY+(plan.low?.464:.409))
    cam.position.set(hip[0]+reach+.027*brake,level-.019*brake,-sway)
    cam.position.applyQuaternion(cam.quaternion)
    cam.position.x+=v.p[0]-view.origin[0]
    cam.position.y+=v.y+(v.ride||0)
    cam.position.z+=v.p[1]-view.origin[1]
    // The rider keeps their eyes nearer the horizon than the frame.
    cam.quaternion.setFromEuler(new T.Euler((v.bank||0)*(motion?.37:0),-Math.atan2(v.u[1],v.u[0]),v.pitch||0,'YZX'))
    cam.rotateY(-Math.PI*.5-yaw);cam.rotateX(-pitch-.075)
    cam.fov=clamp(view.settings.fov+18,72,88)+(motion?clamp(g.speed/45)*3:0)
    return
  }
  cam.position.set(hip[0]-.016+.026*brake+.021*kick,sightHeight(plan)-.013*brake,hip[2]-sway+.029*Math.sin(yaw))
  cam.position.applyQuaternion(cam.quaternion)
  cam.position.x+=v.p[0]-view.origin[0]
  cam.position.y+=v.y+(v.ride||0)
  cam.position.z+=v.p[1]-view.origin[1]
  cam.rotateY(-Math.PI*.5-yaw)
  cam.rotateX(-pitch)
  cam.rotateZ(sway*.31+kick*.025)
  cam.fov=clamp(view.settings.fov+16,65,86)+(motion?clamp(g.speed/40)*3:0)
}

// A tucked rider's shoulders are in front of the wide-angle camera.
// Retain the real hand and finger poses on the grips, turning just the
// two sleeve segments towards the bottom corners of the rider's view.
class RiderSleeves{
  constructor(actor){
    const source=actor.clothes.skeleton
    this.skin=source.clone()
    const copy=bone=>{
      const proxy=new T.Bone()
      this.skin.bones[source.bones.indexOf(bone)]=proxy
      return proxy
    }
    this.frames=actor.driver.arms.map(({upper,wrist,hand,side})=>({
      hand,wrist,upper,lower:copy(wrist),sleeve:copy(upper),
      down:new T.Vector3(-.781,-.571,side*.251).normalize()
    }))
  }
  fit(car){
    const q=new T.Quaternion().setFromEuler(carRotation(car))
    for(const {hand,wrist,upper,lower,sleeve,down} of this.frames){
      const here=new T.Vector3().setFromMatrixPosition(hand.matrixWorld)
      const elbow=new T.Vector3().setFromMatrixPosition(wrist.matrixWorld)
      const a=elbow.clone().sub(here).normalize()
      const b=down.clone().applyQuaternion(q)
      const pivot=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(a,b))
      pivot.setPosition(here.clone().sub(here.clone().applyMatrix4(pivot)))
      lower.matrixWorld.multiplyMatrices(pivot,wrist.matrixWorld)
      // Continue down the same line after the elbow, preserving the
      // original segment lengths. The shoulder cut is now off screen.
      const back=new T.Vector3().setFromMatrixPosition(upper.matrixWorld).sub(elbow).normalize()
      const rot=new T.Quaternion().setFromUnitVectors(back,b)
      const dest=new T.Vector3().setFromMatrixPosition(lower.matrixWorld)
      const matrix=new T.Matrix4().makeRotationFromQuaternion(rot)
      matrix.setPosition(dest.sub(elbow.applyMatrix4(matrix)))
      sleeve.matrixWorld.multiplyMatrices(matrix,upper.matrixWorld)
    }
    return this.skin
  }
}

// Use the same skinned hands that grip the wheel in the outside view.
// Draw them with cabin depth, so the wheel rim can occlude the fingers.
export class Cockpit{
  prepare(view){
    this.fascia??=new Fascia(view)
    return this.fascia.material
  }
  sync(view,g){
    if(this.fascia?.mesh)this.fascia.mesh.visible=false
    const mesh=view.player.clothes
    this.active=atWheel(g)&&!!mesh
    if(this.arms)this.arms.visible=false
    // Boarding gives us time to fit the sleeves and trim before the
    // driver presses V. Reuse them on every subsequent camera change.
    const car=g.driving&&g.vehicles[g.driving]
    if(!car)return
    this.prepare(view)
    const plan=coachPlan(car)
    this.riding=plan.cycle
    if(!this.riding)this.fascia.fit(car.model||0,plan)
    if(!mesh||this.skin===mesh)return
    this.arms?.removeFromParent()
    this.arms?.geometry.dispose()
    this.sleeves?.skin.dispose()
    this.sleeves=null
    this.actor=view.player
    this.skin=mesh
    const arms=this.arms=new T.SkinnedMesh(sleeveGeometry(mesh),mesh.material)
    arms.bindMode=T.DetachedBindMode
    arms.bind(mesh.skeleton,mesh.bindMatrix)
    arms.frustumCulled=false
    arms.matrixAutoUpdate=arms.visible=false
    arms.matrix.copy(mesh.bindMatrix)
    arms.matrixWorldNeedsUpdate=true
    view.scene.add(arms)
  }
  sit(view,g){
    if(!this.active)return
    if(!this.riding)this.fascia.update(view,g)
    if(this.riding){
      this.sleeves??=new RiderSleeves(this.actor)
      this.arms.skeleton=this.sleeves.fit(g.vehicles[g.driving])
    }else this.arms.skeleton=this.skin.skeleton
    this.arms.visible=true
    view.player.root.visible=view.gear.root.visible=false
  }
}
