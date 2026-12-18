import {add,clamp,dist2,facing,lerp} from '../geo.js'
import {buildBoat,poseBoat,disposeBoat} from './build.js'
import {boatPoint} from './motion.js'

// Reuse a group until the boat leaves the draw range, changes its
// blueprint or crosses a hysteresis band. Sector ownership can change
// while the helm is moving. It does not own the boat's GPU resources.
export class BoatView{
  boats=new Map()
  clear(){
    for(const {root} of this.boats.values())disposeBoat(root)
    this.boats.clear()
  }
  sync(view,g){
    const limit=view.uniforms.drawLimit.value+20
    for(const [id,row] of this.boats){
      const b=g.boats?.get(id)
      if(!b||b.plan!==row.plan||!g.space.get(b.p)||dist2(b.p,g.p)>limit**2){
        disposeBoat(row.root);this.boats.delete(id)
      }
    }
    if(!g.boats?.size)return
    let builds=0
    for(const [id,b] of g.boats){
      const r=dist2(b.p,g.p),pilot=g.helm===b
      if(!pilot&&(r>limit**2||!g.space.get(b.p)))continue
      const old=this.boats.get(id)
      const s=Math.max(1,b.plan.length*.125)*(view.quality===0?.78:1)
      const near=(old?.lod===0?37:31)*s,far=(old?.lod===2?89:98)*s
      const lod=pilot||r<near*near?0:r<far*far?1:2
      let row=old
      if(lod!==old?.lod&&(pilot||r<17**2||builds<2)){
        builds++
        const root=buildBoat(b.plan,lod,view)
        if(old)disposeBoat(old.root)
        view.scene.add(root)
        this.boats.set(id,row={root,plan:b.plan,lod})
      }
      if(!row)continue
      const {root}=row
      view.pos(b.p,b.y,root.position)
      root.rotation.set(b.pitch,-b.yaw,b.roll,'YXZ')
      poseBoat(root,b)
    }
  }
}

export function helmCamera(view,g){
  const b=g.helm,plan=b.plan,cam=view.cam,u=view.uniforms
  const seat=plan.seats[g.helmSeat??0]??plan.helm
  const motion=view.settings.motion!==false
  const yaw=g.camYaw+(g.rearView?Math.PI:0)
  let first=!!(g.helmView??b.first)&&!g.rearView
  let pitch=clamp(g.pitch,-.7,1.13),p,y
  const reach=Math.max(6.7,plan.length*1.36,plan.beam*1.81/Math.max(.42,cam.aspect),plan.height*1.55)
  if(!first){
    const centre=b.waterY+Math.max(.79,plan.height*.39,plan.helm.eye[1]*.82)
    const target=centre+(motion?(b.y-b.waterY)*.39:0)
    const goal=add(b.p,facing(yaw),-reach*Math.cos(pitch))
    const high=Math.max(b.waterY+.78,g.space.height(goal,b.waterY)+.66,target+reach*Math.sin(pitch))
    const clear=g.space.cast(b.p,target,goal,high,.245,b.id)
    const ratio=clear<1?Math.max(0,clear-.026):1
    first=reach*ratio<plan.length*.61+.47
    if(!first){
      p=lerp(b.p,goal,ratio)
      y=target+(high-target)*ratio
      pitch=Math.atan2(y-target,reach*Math.cos(pitch)*ratio)
    }
  }
  if(first){
    const eye=boatPoint(b,seat.eye)
    p=[eye[0],eye[2]];y=eye[1]
    if(motion)pitch-=b.pitch*Math.cos(yaw-b.yaw)
  }
  view.eyeBlend=0;view.lastHeight=undefined;view.camDistance=first?0:reach
  view.pressure=view.screen.focus.value=0
  view.screen.portraitLens.value.set(4,0)
  if(view.player)view.player.root.visible=!first
  view.pos(p,y,cam.position)
  cam.rotation.set(-pitch,-yaw,motion?b.roll*(first?.79:.065)*Math.cos(yaw-b.yaw):0,'YXZ')
  cam.fov=clamp(view.settings.fov+(first?7:motion?Math.min(6,Math.abs(b.v)*.31):0),44,101)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  u.lampOrigin.value.copy(cam.position)
  const axis=cam.getWorldDirection(u.lampAxis.value)
  g.aim={p,y,axis:axis.toArray(),fov:cam.fov,aspect:cam.aspect}
  u.lightOn.value=0
  view.particles.visible=u.rain.value-u.snow.value>.033
}
