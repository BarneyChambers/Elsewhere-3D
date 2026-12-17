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

// Use the same skinned hands that grip the wheel in the outside view.
// Draw them with cabin depth, so the wheel rim can occlude the fingers.
export class Cockpit{
  prepare(view){
    this.fascia??=new Fascia(view)
    return this.fascia.material
  }
  sync(view,g){
    if(this.fascia?.mesh)this.fascia.mesh.visible=false
    this.active=atWheel(g)
    if(this.arms)this.arms.visible=false
    // Boarding gives us time to fit the sleeves and trim before the
    // driver presses V. Reuse them on every subsequent camera change.
    const car=g.driving&&g.vehicles[g.driving]
    if(!car)return
    this.prepare(view)
    this.fascia.fit(car.model||0,coachPlan(car))
    if(this.actor===view.player)return
    this.arms?.removeFromParent()
    this.arms?.geometry.dispose()
    this.actor=view.player
    const mesh=view.player.mesh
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
    this.fascia.update(view,g)
    this.arms.visible=true
    view.player.root.visible=view.gear.root.visible=false
  }
}
