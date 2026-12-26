import {Vector3} from 'three'
import {coachPlan} from '../coach/plan.js'

// A metric workshop view. Use the actual vehicle envelopes rather than
// their centre points. Orthographic framing keeps the scale independent of
// height, even when the driver crosses a slope while the bike settles.
export function frameCamera(camera,cut,pose,w,h,options){
  const {mode,angle,pitch}=options
  const top=mode==='Track',s=Math.sin(angle),c=Math.cos(angle)
  const d=top?1:Math.sin(pitch),r=top?0:Math.cos(pitch)
  const up=new Vector3(-c*d,r,-s*d),right=new Vector3(s,0,-c)
  const normal=new Vector3(c*r,d,s*r)
  const base=cut.contact.bike.y
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
  function fit(x,y,z,pad=0){
    const u=x*s-z*c,v=y*r-(x*c+z*s)*d
    x0=Math.min(x0,u-pad);x1=Math.max(x1,u+pad)
    y0=Math.min(y0,v-pad);y1=Math.max(y1,v+pad)
  }
  const inset=(v,id)=>{
    const spec=coachPlan(id),x=v.x-cut.point[0],z=v.z-cut.point[1]
    const roof=spec.payload.top+.1
    const left=spec.sidecar?spec.left:spec.w
    const over=spec.cycle&&!spec.sidecar?Math.abs(Math.sin(v.tip))*.83:0
    const lo=-left-(v.tip<0?over:0),hi=spec.w+(v.tip>0?over:0)
    const ux=Math.sin(v.yaw),uz=-Math.cos(v.yaw)
    for(const l of [-spec.L/2,spec.L/2])for(const j of [lo,hi]){
      const a=x+ux*l-uz*(v.offset+j),b=z+uz*l+ux*(v.offset+j)
      fit(a,v.y-base,b)
      fit(a,v.y-base+roof,b)
    }
  }
  if(top){
    for(const f of cut.frames)for(const v of [f.bike,f.car])fit(v.x-cut.point[0],0,v.z-cut.point[1],v===f.car?2.3:1.25)
  }
  if(mode!=='Bike')inset(pose.car,cut.car)
  if(pose.chain){
    for(const row of pose.chain)inset(row.pose.bike,row.cut.bike)
  }else if(mode!=='Car')inset(pose.bike,cut.bike)
  const cx=(x0+x1)/2,cy=(y0+y1)/2
  const centre=new Vector3().addScaledVector(up,cy).addScaledVector(right,cx)
  const scale=Math.min(w*.88/(x1-x0),h*.79/(y1-y0))
  camera.left=-w/(2*scale);camera.right=-camera.left
  camera.bottom=-h/(2*scale);camera.top=-camera.bottom
  camera.position.copy(centre).addScaledVector(normal,640)
  camera.up.copy(up);camera.lookAt(centre)
  camera.updateMatrixWorld();camera.updateProjectionMatrix()
  // Canvas readback has its origin in the lower left, just like the GPU.
  function project(x,y,z){
    x-=cut.point[0];z-=cut.point[1];y-=base
    return [w*.5+scale*(x*s-z*c-cx),h*.5+scale*(y*r-(x*c+z*s)*d-cy)]
  }
  return {project,scale}
}
export function startAngle(cut){
  const {car}=cut.contact,end=cut.frames.at(-1).car
  const ahead=(end.x-car.x)*Math.sin(car.yaw)-(end.z-car.z)*Math.cos(car.yaw)
  return car.yaw+(ahead<0?Math.PI:0)+.33
}
