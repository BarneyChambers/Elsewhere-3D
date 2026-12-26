import {Vector3} from 'three'
import {coachPlan} from '../coach/plan.js'
import {facing,turn} from '../geo.js'
import {sample,marks} from './playback.js'

// All times are relative to first contact, including the exact substep
// when a wheel or bar touched down. Hold each bike at its final sample.
export function timeline(cuts){
  const from=Math.min(...cuts.map(c=>c.frames[0].t))
  const end=Math.max(...cuts.map(c=>c.end))
  const metres=Math.max(.01,...cuts.map(c=>c.metres))
  const times=Array.from(new Set(cuts.flatMap(c=>c.frames.map(f=>f.t)))).sort((a,b)=>a-b)
  if(cuts.length===1)return {from,end,times,metres,jumps:marks(cuts[0])}
  const jumps=from<0?[['Approach',from],['Impact',0]]:[['Impact',0]]
  const land=Math.min(...cuts.map(c=>c.landing??Infinity))
  if(land>0&&land<end)jumps.push(['First landing',land])
  if(end>1.1&&Math.abs(land-1)>.08)jumps.push(['1 second',1])
  if(end>0)jumps.push([cuts.every(c=>c.ended==='At rest')?'Last stop':'Last frame',end])
  jumps.sort((a,b)=>a[1]-b[1])
  return {from,end,times,metres,jumps}
}
export function stepTime(times,t,forward){
  let left=0,right=times.length
  while(left<right){
    const i=(left+right)>>1
    if(forward?times[i]<=t+1e-7:times[i]<t-1e-7)left=i+1
    else right=i
  }
  return times[forward?Math.min(times.length-1,left):Math.max(0,left-1)]
}

// Translate and turn the recorded pose into the approaching car's
// frame. Do not normalise fall angle, spin, size or elapsed time.
export function linePoses(list,t){
  return list.map(cut=>{
    const {car:driver,bike,metres}=sample(cut,t)
    const {car}=cut.contact,prior=cut.frames[0].car
    const along=(car.x-prior.x)*Math.sin(car.yaw)-(car.z-prior.z)*Math.cos(car.yaw)
    const back=cut.trial?cut.trial.speed<0:cut.reverse??(along<0)
    const heading=car.yaw+(back?Math.PI:0)
    bike.yaw=turn(heading,bike.yaw)
    bike.u=facing(bike.yaw)
    return {cut,bike,metres,heading,driver}
  })
}

const colours=['#ffbf59','#8ae5de','#e2b4ff']
export function lineCamera(camera,rows,w,h,angle,pitch,stacked){
  const c=Math.cos(angle),s=Math.sin(angle),r=Math.cos(pitch),d=Math.sin(pitch)
  const right=new Vector3(s,0,-c),up=new Vector3(-c*d,r,-s*d)
  camera.up.copy(up)
  camera.position.set(c*r,d,s*r).multiplyScalar(640)
  camera.lookAt(0,0,0)
  const count=rows.length,cellW=stacked?w:w/count,cellH=stacked?h/count:h
  let length=0,height=0
  for(const {cut} of rows){
    const plan=coachPlan(cut.bike)
    length=Math.max(length,Math.hypot(plan.L,2*(plan.sidecar?plan.left:Math.max(.95,plan.w))))
    height=Math.max(height,plan.payload.top+.21)
  }
  const scale=Math.min(cellW*(stacked?.72:.9)/length,cellH*(stacked?.86:.72)/(length*d+height*r))
  camera.right=w/(2*scale);camera.left=-camera.right
  camera.top=h/(2*scale);camera.bottom=-camera.top
  camera.updateMatrixWorld();camera.updateProjectionMatrix()
  for(const [i,row] of rows.entries()){
    const x=stacked?w*.54:cellW*(i+.5)
    const y=(stacked?h-cellH*(i+.5):h*.49)-height*.38*r*scale
    const base=right.clone().multiplyScalar((x-w*.5)/scale).addScaledVector(up,(y-h*.5)/scale)
    row.origin=base
    row.cx=x;row.cy=y
  }
  return {cellW,cellH,scale,c,s,d,r,stacked}
}

// One combined readback for up to three bikes. Each has a matching
// coloured marker, a ground shadow and a ruler moving under its wheels.
export function lineGround(ctx,rows,{cellW,cellH,scale,c,s,d,r,stacked}){
  ctx.save()
  ctx.globalCompositeOperation='destination-over'
  for(const [i,{cut,bike,metres,heading,cx,cy}] of rows.entries()){
    const left=stacked?0:i*cellW,bottom=stacked?ctx.canvas.height-(i+1)*cellH:0
    const plan=coachPlan(cut.bike),a=Math.sin(heading),b=Math.cos(heading)
    const [dx,dz]=cut.slope
    const mark=(x,z)=>{
      const y=dx*(b*x-a*z)+dz*(a*x+b*z)
      return [cx+scale*(s*x-c*z),cy+scale*(r*y-d*(c*x+s*z))]
    }
    ctx.save()
    ctx.beginPath();ctx.rect(left,bottom,cellW,cellH);ctx.clip()
    const [u,v]=bike.u
    const pad=(offset,len,width)=>{
      const [x,y]=mark(-v*offset,u*offset)
      const p=mark(u*len-v*offset,v*len+u*offset)
      const q=mark(-v*(width+offset),u*(width+offset))
      ctx.save()
      ctx.setTransform(p[0]-x,p[1]-y,q[0]-x,q[1]-y,x,y)
      const wash=ctx.createRadialGradient(0,0,0,0,0,1)
      wash.addColorStop(0,'#00090ecb');wash.addColorStop(1,'#00090e00')
      ctx.fillStyle=wash;ctx.fillRect(-1,-1,2,2);ctx.restore()
    }
    pad(.4*Math.sin(bike.tip),plan.L*.69,.55+.41*Math.abs(Math.sin(bike.tip)))
    if(plan.sidecar)pad(plan.sideZ,1.23,.68)
    const span=Math.min(cellW/scale,cellH/(scale*d))*.46
    ctx.beginPath()
    for(let n=-2;n<=2;n++){
      const x=n*.5
      ctx.moveTo(...mark(x,-span));ctx.lineTo(...mark(x,span))
    }
    ctx.strokeStyle='#c4d9db39';ctx.lineWidth=1.25;ctx.stroke()
    const start=Math.ceil(metres-span),end=Math.floor(metres+span)
    ctx.beginPath()
    for(let k=start;k<=end;k++){
      const z=metres-k
      ctx.moveTo(...mark(-1,z));ctx.lineTo(...mark(1,z))
    }
    ctx.strokeStyle=colours[i]+'60';ctx.stroke()
    ctx.fillStyle=colours[i]
    ctx.fillRect(left+cellW*.1,bottom+3,cellW*.8,3)
    ctx.restore()
  }
  ctx.restore()
}
