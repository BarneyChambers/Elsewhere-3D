import {coachPlan} from '../coach/plan.js'
import {markers} from './pile-up.js'

const aqua='#8ae5de',amber='#ffbf59'

// Render beneath the transparent vehicle pass. Grid and both travelled
// paths use exactly the same projection as the 3D models.
export function ground(ctx,cut,pose,{project,scale},mode){
  const {width:w,height:h}=ctx.canvas
  const {car,bike}=pose
  const [x,z]=cut.point,y=cut.contact.bike.y,a=cut.contact.car.yaw
  const ux=Math.sin(a),uz=-Math.cos(a)
  const bed=(a,b)=>project(a,y+(a-cut.contact.bike.x)*cut.slope[0]+(b-cut.contact.bike.z)*cut.slope[1],b)
  const centre=bed(x,z)
  const line=(u,v)=>{ctx.moveTo(...u);ctx.lineTo(...v)}
  const stroke=(colour,width=1)=>{ctx.strokeStyle=colour;ctx.lineWidth=width;ctx.stroke()}
  const metre=n=>n<1?.5:n<2?1:n<5?2:n<10?5:n<20?10:20
  const tick=metre(w*.16/scale)
  ctx.save()
  ctx.globalCompositeOperation='destination-over'
  // Multiple overlapping contact patches taper gently under the wheels.
  function shadow(v,id){
    const p=coachPlan(id)
    const stamp=(along,side,length,width,opacity)=>{
      const [u,b]=v.u
      const x=v.x+u*along-b*(side+v.offset),z=v.z+b*along+u*(side+v.offset)
      const c=project(x,v.y,z),i=project(x+u*length,v.y,z+b*length),j=project(x-b*width,v.y,z+u*width)
      ctx.save()
      ctx.setTransform(i[0]-c[0],i[1]-c[1],j[0]-c[0],j[1]-c[1],...c)
      const grad=ctx.createRadialGradient(0,0,0,0,0,1)
      grad.addColorStop(0,'#040c14');grad.addColorStop(.47,'#040a0fbc');grad.addColorStop(1,'#040a0f00')
      ctx.globalAlpha=opacity;ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
    if(p.cycle){
      const lean=Math.sin(v.tip)
      stamp(0,lean*.38,p.L*.705,.52+Math.abs(lean)*.5,.77)
      if(p.sidecar)stamp(-.1,p.sideZ,1.3,.72,.68)
      for(const l of p.axles)stamp(l,lean*.25,.37,.22,.95)
    }else{
      for(const n of [-1,0,1])stamp(p.L*.26*n,0,p.L*.42,p.w*1.59,.63)
      for(const l of p.axles)for(const s of [-1,1])stamp(l,s*p.track,.52,.39,.93)
    }
  }
  if(mode!=='Bike')shadow(car,cut.car)
  if(pose.chain){
    for(const row of pose.chain)shadow(row.pose.bike,row.cut.bike)
  }else if(mode!=='Car')shadow(bike,cut.bike)

  // Recorded centres. Dots are separated by real tenths of a second.
  function trail(who,colour,track=cut,state=pose){
    const first=track.frames[0][who]
    const at=v=>project(v.x,v.y,v.z)
    const width=Math.max(1.4,h/228)
    ctx.beginPath();ctx.moveTo(...at(first))
    for(let i=1;i<=state.index;i++)ctx.lineTo(...at(track.frames[i][who]))
    ctx.lineTo(...at(state[who]));stroke(colour,width)
    let next=0
    ctx.fillStyle=colour
    for(const f of track.frames){
      if(f.t<next||f.t>state.t)continue
      const [px,py]=at(f[who])
      ctx.beginPath();ctx.arc(px,py,width*1.53,0,2*Math.PI);ctx.fill()
      next+=.1
    }
    if(mode!=='Track')return
    ctx.setLineDash([width*2,width*2.1])
    ctx.beginPath();ctx.moveTo(...at(state[who]))
    for(let i=state.index+1;i<track.frames.length;i++)ctx.lineTo(...at(track.frames[i][who]))
    stroke(colour+'92',width);ctx.setLineDash([])
  }
  if(pose.chain){
    for(const row of pose.chain)if(row.time>=0)trail('bike',row.colour,row.cut,row.pose)
  }else if(mode!=='Car')trail('bike',amber)
  if(mode!=='Bike')trail('car',aqua)
  const rad=Math.max(8,Math.min(scale*.35,h*.056))
  ctx.beginPath();ctx.arc(...centre,rad,0,Math.PI*2)
  for(const [u,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
    line([centre[0]+rad*.6*u,centre[1]+rad*.6*b],[centre[0]+rad*1.46*u,centre[1]+rad*1.46*b])
  }
  stroke('#ffebbc',Math.max(1,h/218))
  // Re-centre the ruler on the vehicles. The origin of the grid remains
  // the impact point even in the close camera following a long slide.
  const target=mode==='Car'?car:bike
  const u=(target.x-x)*ux+(target.z-z)*uz,v=(target.z-z)*ux-(target.x-x)*uz
  const unit=Math.max(1,tick/2)
  const reach=Math.ceil((w+h)*1.6/scale/unit)*unit
  const step=unit*Math.max(1,Math.floor(reach/unit/44))
  const i0=Math.round(u/step)*step,j0=Math.round(v/step)*step
  const grid=(i,j)=>bed(x+i*ux-j*uz,z+i*uz+j*ux)
  for(const major of [true,false]){
    ctx.beginPath()
    for(let k=-reach;k<=reach;k+=step){
      const i=i0+Math.round(k/step)*step,j=j0+Math.round(k/step)*step
      if((i%(5*step)===0)===major)line(grid(i,j0-reach),grid(i,j0+reach))
      if((j%(5*step)===0)===major)line(grid(i0-reach,j),grid(i0+reach,j))
    }
    stroke(major?'#b1d9d346':'#a6d5d521',major?1.65:1.12)
  }
  ctx.restore()
  const pins=pose.chain&&markers(ctx,pose.chain,project)
  return {length:tick,pc:tick*scale/w*100,pins}
}
