import {Vector3} from 'three'
import {coachPlan} from '../coach/plan.js'
import {turn,facing} from '../geo.js'

// Each lane has its bike at the origin at impact. Positive distance along
// the car's approach goes to the right. Cache only for the life of a clip.
const plans=new WeakMap()
function extent(){
  return {x0:0,x1:0,y0:0,y1:0}
}
function grow(box,a){
  box.x0=Math.min(box.x0,a.x0);box.x1=Math.max(box.x1,a.x1)
  box.y0=Math.min(box.y0,a.y0);box.y1=Math.max(box.y1,a.y1)
}
function frame(plan,v,angle,u,center){
  const dx=v.x-center.x,dz=v.z-center.z
  const yaw=turn(angle,v.yaw),front=dx*u[0]+dz*u[1],side=dz*u[0]-dx*u[1]
  const co=Math.cos(yaw),si=Math.sin(yaw)
  const along=plan.L*.5+.15
  const across=plan.cycle?Math.max(plan.sidecar?plan.left:.93,plan.w):plan.w+.13
  const w=Math.abs(co)*along+Math.abs(si)*across,h=Math.abs(si)*along+Math.abs(co)*across
  const x=front-si*(v.offset||0),y=side+co*(v.offset||0)
  return {x,y,yaw,t:v.t,x0:x-w,x1:x+w,y0:y-h,y1:y+h}
}
function route({cut,heading}){
  const list=cut.frames,prior=plans.get(cut)
  if(prior?.heading===heading&&prior.end===list.at(-1))return prior
  const u=facing(heading),box=extent()
  const tracks={}
  for(const k of ['car','bike']){
    const plan=coachPlan(cut[k])
    const locate=v=>frame(plan,v,heading,u,cut.contact.bike)
    const points=list.map(p=>{
      const f=locate(p[k])
      f.t=p.t
      grow(box,f)
      return f
    })
    tracks[k]={points,locate,plan}
  }
  const data={...tracks,box,end:list.at(-1),heading}
  plans.set(cut,data)
  return data
}

// One orthographic camera, one scale and one readback for all six bodies.
// Use local metres even on the far side of the atlas.
export function pathCamera(camera,rows,w,h,density,follow=false){
  const box=extent()
  const lanes=rows.map(row=>{
    const r=route(row)
    // The Together view has already aligned the bike, but not the driver.
    const bike=r.bike.locate({...row.bike,yaw:row.bike.yaw+row.heading}),car=r.car.locate(row.driver)
    if(follow){grow(box,bike);grow(box,car)}
    else grow(box,r.box)
    return {row,r,bike,car}
  })
  const header=30*density,footer=21*density
  const left=35*density,right=10*density,lane=(h-header-footer)/rows.length
  const scale=Math.max(.01,Math.min((w-left-right)/Math.max(5,box.x1-box.x0),(lane-11*density)/Math.max(3,box.y1-box.y0)))
  const zero=(w+left-right-(box.x1+box.x0)*scale)/2
  const offset=(box.y1+box.y0)*.5
  camera.up.set(-1,0,0)
  camera.position.set(0,640,0)
  camera.lookAt(0,0,0)
  camera.right=w/(2*scale);camera.left=-camera.right
  camera.top=h/(2*scale);camera.bottom=-camera.top
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  for(const [i,l] of lanes.entries()){
    l.top=header+i*lane
    l.origin=l.top+lane/2-offset*scale
    for(const k of ['car','bike']){
      const p=l[k]
      p.cx=zero+scale*p.x;p.cy=l.origin+scale*p.y
      p.origin=new Vector3((p.cy-h*.5)/scale,k==='car'?.08:0,(w*.5-p.cx)/scale)
      const v=k==='car'?l.row.driver:l.row.bike
      p.body={...v,yaw:p.yaw,u:facing(p.yaw)}
    }
  }
  return {lanes,scale,density,zero,lane,w,h,header,footer}
}

function interval(span){
  const factor=10**Math.floor(Math.log10(span))
  return (span<factor*2?1:span<factor*5?2:5)*factor
}

const ink=['#ffbf59','#8ae5de','#e2b4ff']
export function pathGround(ctx,{lanes,scale,density,zero,lane,w,h,header,footer}){
  const gap=interval(64*density/scale)
  const step=gap*scale
  const unit=interval(.23*w/scale)
  ctx.save()
  // The replay canvas displays WebGL's bottom row first.
  ctx.translate(0,h);ctx.scale(1,-1)
  ctx.globalCompositeOperation='destination-over'
  const stroke=(p,q,c,width=density)=>{
    ctx.beginPath();ctx.strokeStyle=c;ctx.lineWidth=width;ctx.moveTo(...p);ctx.lineTo(...q);ctx.stroke()
  }
  for(const [i,l] of lanes.entries()){
    const {r,top,origin}=l
    ctx.save()
    ctx.beginPath();ctx.rect(0,top,w,lane);ctx.clip()
    for(const k of ['bike','car']){
      const current=l[k],paint=k==='bike'?ink[i]:'#c2d5d8'
      const {points,plan}=r[k]
      const tiny=scale*plan.L<10*density
      if(tiny){
        ctx.beginPath()
        ctx.arc(current.cx,current.cy,4*density,0,Math.PI*2)
        ctx.fillStyle=paint;ctx.fill()
      }
      ctx.beginPath()
      ctx.moveTo(zero+points[0].x*scale,origin+points[0].y*scale)
      let j=1
      for(;j<points.length&&points[j].t<=current.t;j++)ctx.lineTo(zero+points[j].x*scale,origin+points[j].y*scale)
      ctx.lineTo(current.cx,current.cy)
      ctx.lineWidth=density*(k==='bike'?2.3:1.35)
      ctx.strokeStyle=paint;ctx.stroke()
      ctx.beginPath();ctx.moveTo(current.cx,current.cy)
      for(;j<points.length;j++)ctx.lineTo(zero+points[j].x*scale,origin+points[j].y*scale)
      ctx.setLineDash([4*density,4*density]);ctx.strokeStyle=paint+'8c';ctx.stroke()
      ctx.setLineDash([])
      ctx.save()
      ctx.translate(current.cx,current.cy);ctx.rotate(current.yaw)
      ctx.beginPath();ctx.ellipse(0,1.5*density,.52*plan.L*scale,scale*(k==='car'?plan.w:.54),0,0,Math.PI*2)
      ctx.fillStyle='#03151688';ctx.fill();ctx.restore()
    }
    stroke([0,top+1],[w,top+1],ink[i]+'8f')
    stroke([zero,top],[zero,top+lane],ink[i]+'bc',1.6*density)
    for(let x=zero%step;x<w;x+=step)stroke([x,top],[x,top+lane],'#d3ffff22')
    ctx.setLineDash([10*density,7*density])
    stroke([0,origin],[w,origin],'#e7f2f14d')
    ctx.fillStyle=i%2?'#253d40':'#192f35';ctx.fillRect(0,top,w,lane)
    ctx.restore()
  }
  stroke([0,h-footer],[w,h-footer],'#d0e6e45c')
  ctx.fillStyle='#0e2129';ctx.fillRect(0,0,w,header);ctx.fillRect(0,h-footer,w,footer)
  ctx.restore()
  return {group:true,paths:true,pc:unit*scale*100/w,length:Number(unit.toPrecision(3))}
}
