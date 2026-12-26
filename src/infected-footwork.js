import {clamp,surface,turn} from './geo.js'
import {alertTurn,shuffle} from './infected-motion.js'

// Heel and forefoot on both boots, in millimetres. Sample the finished
// mesh so the authored toe weights and both pose-bank paths agree. This
// is CPU data only, shared by every actor wearing the same rig.
export function treadTable(live,bands){
  const {rows,stride,rigs}=live,data=live.texture.image.data
  const table=new Int16Array(rows*rigs.length*12)
  for(let model=0;model<rigs.length;model++){
    const {position:p,rigJoints:j}=bands[model*3].geometry.attributes
    const markers=[-1,-1,-1,-1]
    for(let i=0;i<p.count;i++){
      if(p.getY(i)>.006)continue
      const side=p.getX(i)>0?0:2
      if(j.getX(i)!==rigs[model].lookup[side?9:5])continue
      if(markers[side]<0||p.getZ(i)<p.getZ(markers[side]))markers[side]=i
      if(markers[side+1]<0||p.getZ(i)>p.getZ(markers[side+1]))markers[side+1]=i
    }
    for(let m=0;m<4;m++){
      const i=markers[m]
      if(i<0)continue
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=j.getZ(i)
      const foot=j.getX(i)*16,toe=j.getY(i)*16
      for(let row=model*rows;row<(model+1)*rows;row++)for(let k=0;k<3;k++){
        const a=row*stride+foot+k,b=row*stride+toe+k
        const heel=x*data[a]+y*data[a+4]+z*data[a+8]+data[a+12]
        const tip=x*data[b]+y*data[b+4]+z*data[b+8]+data[b+12]
        table[row*12+m*3+k]=Math.round((heel+(tip-heel)*w)*1000)
      }
    }
  }
  return table
}

// Follow actual travel around corners while keeping the simulation's
// collision centre, steering, attack clocks and cadence authoritative.
export function turnStep(track,z,time,lod,cue){
  let s=track.foot
  if(z.ragdoll||lod&&(!s?.active||lod===2)){
    track.foot=null
    return
  }
  const x=z.p[0],v=z.p[1],dt=s?time-s.time:0
  if(!s||dt<0||dt>.16||Math.abs(x-s.x)+Math.abs(v-s.z)>1.25){
    return track.foot={x,z:v,yaw:z.yaw,time,dt:0,ox:0,oy:0,oz:0,angle:0,wind:0,pivot:0,active:false,
      speed:0,brake:0,phase:z.blendPose?.stride??z.phase}
  }
  s.dt=dt
  if(!dt)return s
  const dx=x-s.x,dz=v-s.z,spin=turn(s.yaw,z.yaw)
  const speed=Math.sqrt(dx*dx+dz*dz)/dt
  const phase=z.blendPose?.stride??z.phase
  if(!lod&&speed<.11&&z.speed>.06&&Math.abs(phase-s.phase)<.002){
    if(s.speed>.41||s.brake)s.brake+=dt
  }else s.brake=0
  s.speed=speed;s.phase=phase
  s.x=x;s.z=v;s.yaw=z.yaw;s.time=time;s.dx=dx;s.dz=dz
  const free=!lod&&!cue&&z.hp>0&&!z.missing&&!z.press&&!z.vault&&!z.ingress&&!z.descent&&
    z.attack<=0&&z.stagger<=.02&&!z.notice&&!z.reaction&&!z.predictedReaction
  if(free&&speed<(s.pivot?.82:.21)&&z.speed<(s.pivot?.48:.119)&&z.stuck<.16){
    if(s.pivot&&time-s.at>=s.length)s.pivot=0
    s.wind=(s.wind+spin)*Math.exp(-dt*3.3)
    if(!s.pivot&&!track.gait&&Math.abs(s.wind)>.093&&Math.abs(spin)>dt*.95){
      s.pivot=time-s.at<.49?shuffle+(s.last===shuffle?1:0):shuffle+(s.wind>0?1:0)
      s.last=s.pivot;s.at=time;s.length=.326+.074*track.seed
    }
    if(s.pivot)s.wind=0
  }else s.wind=s.pivot=0
  let lead=0
  if(free&&speed>.53&&z.speed>.43){
    const bearing=turn(z.yaw,Math.atan2(dx,-dz))
    lead=clamp(bearing*.79,-.55,.55)*clamp((speed-.53)/1.44)*clamp((z.speed-.43)/1.16)*
      clamp((3.01-Math.abs(bearing))/.66)
  }
  s.angle+=clamp((lead-s.angle)*(1-Math.exp(-dt*16)),-4.32*dt,4.32*dt)
  if(Math.abs(s.angle)<.0005)s.angle=0
  s.plant=free&&(s.pivot||s.brake||Math.abs(s.angle)>.019||Math.abs(spin)>dt*.41)
  return s
}

function sample(table,k,a,f,b,t,w){
  const q=table[a+k]+(table[a+k+12]-table[a+k])*f
  return w?q+(table[b+k]+(table[b+k+12]-table[b+k])*t-q)*w:q
}

// Roads, roofs, station decks and room floors can cover a hillside.
// Follow terrain only while it agrees with the actor's selected floor.
function incline(space,z,y){
  const d=space.get(z.p)
  if(!d?.heights||!d.origin)return
  const {heights:h,origin:o}=d,[x,v]=z.p
  if(Math.abs(surface(h,o,x,v)-y)>.012)return
  if(Math.abs(surface(h,o,x+.41,v)-y)>.009||Math.abs(surface(h,o,x,v+.41)-y)>.009)return d
}

// Counter the part of a turn that would drag a loaded foot sideways.
// Compare the same material point in successive poses. A heel can lift
// away cleanly while the toe still holds. Release through the flight.
export function plantStep(s,track,z,table,space,y){
  if(!s)return
  const tilt=track.roll||track.sway||0,push=track.shove||0
  const leaning=!track.lod&&!track.steps&&(tilt||push)
  if(!s.dt&&!leaning)return
  const dt=s.dt,a=track.last*12,b=track.from*12,w=track.blend
  // Stair contacts already solve both boots. A second correction here
  // can read a tiny cross-lane shift as an intentional sidestep.
  const settling=track.left&&track.source>0&&!track.lod&&!z.missing&&
    (!track.clip||track.clip===shuffle||track.clip===shuffle+1)
  const launch=track.launch&&s.speed>.42
  const plant=!track.steps&&(s.plant||launch||settling)
  const hill=!track.lod&&z.floorY===undefined&&!z.support&&!z.missing&&z.hp>0&&
    (track.clip<=5||track.clip>=alertTurn)&&incline(space,z,y)
  let sum=0,x=0,v=0,hold=0,rise=0
  if((plant||hill||leaning)&&a+23<table.length&&(!w||b+23<table.length)){
    const old=s.tread??=new Float32Array(12)
    const f=track.fraction,t=track.fromFraction,yaw=z.yaw+s.angle-track.roll*1.83
    const fx=Math.sin(yaw)*z.scale*.001,fz=-Math.cos(yaw)*z.scale*.001
    const sin=leaning&&Math.sin(tilt),cos=leaning&&Math.cos(tilt)
    const dip=push&&Math.sin(push),level=push?Math.cos(push):1
    const first=launch&&track.source===0&&w>.9
    let low=Infinity,clearance=Infinity
    for(let k=0;k<12;k+=3){
      let u=sample(table,k,a,f,b,t,w),h=sample(table,k+1,a,f,b,t,w),l=sample(table,k+2,a,f,b,t,w)
      low=Math.min(low,h)
      // Account for the same rigid lean as a blow or a reach through
      // glass. Preserve the pre-lean height of the lowest support.
      if(leaning){
        const up=u*sin+h*cos
        u=u*cos-h*sin
        h=up*level-l*dip
        l=l*level+up*dip
      }
      const px=fz*u+fx*l,pz=fz*l-fx*u
      const floor=hill?surface(hill.heights,hill.origin,s.x+s.ox+px,s.z+s.oz+pz):y
      clearance=Math.min(clearance,y+h*.001*z.scale-floor)
      if(plant&&(s.loaded||first)&&(!s.pivot||(s.pivot===shuffle)===(k>=6))){
        const weight=clamp((28-Math.max(h,s.loaded?old[k+1]:h))/16)
        sum+=weight
        hold=Math.max(hold,weight)
        x+=((s.loaded?old[k]-px:0)-s.dx)*weight
        v+=((s.loaded?old[k+2]-pz:0)-s.dz)*weight
      }
      old[k]=px;old[k+1]=h;old[k+2]=pz
    }
    if(hill||leaning)rise=clamp(low*.001*z.scale-clearance+(hill?.005:0)+.045*Math.abs(tilt),-.086,.109)
    s.loaded=true
  }else s.loaded=false
  const gain=hold/(sum||1),ease=Math.exp(-dt*(15-13.8*hold))
  const travel=dt*(launch||settling?2.46:1.72)
  x=s.ox*ease+clamp(x*gain,-travel,travel)
  v=s.oz*ease+clamp(v*gain,-travel,travel)
  const limit=z.scale*(s.pivot?.091:.073),r=x*x+v*v
  const scale=r>limit*limit?limit/Math.sqrt(r):1
  s.ox=r<.00000016?0:x*scale
  s.oz=r<.00000016?0:v*scale
  s.oy=dt?s.oy+clamp(rise-s.oy,-1.18*dt,1.53*dt):rise
  s.active=!!(s.angle||s.ox||s.oy||s.oz)
}

// Sample the same rigid offset in actor space for hits and detachment.
export function stepMatrix(track,z,m,lean){
  const s=track?.foot
  if(!s?.active&&!track?.roll&&!track?.shove&&!track?.sway)return
  m.makeRotationY((track.roll||0)*1.83-(s?.angle||0))
  if(track.roll)m.multiply(lean.makeRotationZ(track.roll))
  if(track.shove||track.sway)m.multiply(lean.makeRotationX(track.shove)).multiply(lean.makeRotationZ(track.sway))
  if(s?.active){
    const fx=Math.sin(z.yaw)/z.scale,fz=-Math.cos(z.yaw)/z.scale
    m.setPosition(fz*s.ox-fx*s.oz,s.oy/z.scale,fx*s.ox+fz*s.oz)
  }
  return m
}
