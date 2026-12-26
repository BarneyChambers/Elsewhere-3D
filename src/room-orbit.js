import {clamp,lerp,segDist2,turn} from './geo.js'

// At a grazing angle the boom can stop short of the wall axis but
// still leave a corner of the near plane in a cabinet. Test the final
// lens, including headroom and bob, without changing any gameplay ray.
export function lensClearance(space,p,y,q,z,cam,fov,reach=1){
  const diagonal=Math.tan(fov*Math.PI/360)*Math.hypot(1,cam.aspect)
  const r=clamp(cam.near*Math.hypot(1,diagonal),.11,.2)
  // Probe the next whole search step as we ease out. Otherwise a
  // clear fraction of a step can alternate with the last blocked
  // step every frame on a stationary camera.
  const steps=1024,probe=Math.ceil(reach*steps)/steps
  const end=probe<1?lerp(p,q,probe):q,eye=y+(z-y)*probe
  let limit=reach
  space.each(end,r,s=>{
    if(s.guard||s.brace||eye<=s.y-r||eye>=s.y+s.h+r)return
    const radius=(s.r+r)**2
    if(segDist2(end,s.a,s.b)>=radius)return
    let lo=0,hi=probe*steps
    while(hi-lo>1){
      const mid=(lo+hi)>>1,t=mid/steps,h=y+(z-y)*t
      if(h<=s.y-r||h>=s.y+s.h+r||segDist2(lerp(p,q,t),s.a,s.b)>=radius)lo=mid
      else hi=mid
    }
    limit=Math.min(lo/steps,limit)
  },[end[0]-r,end[1]-r,end[0]+r,end[1]+r])
  return limit
}

// Soften the same end and side contacts tested by Space.cast. Grazing
// a jamb or just clearing a shelf can expose a metre of space at once.
function cornerReach(space,p,y,q,rise,arm,limit,preview=false){
  const dx=q[0]-p[0],dz=q[1]-p[1],length=Math.hypot(dx,dz)
  if(!space.each||length<.1||limit<.1||preview&&!rise)return limit
  const ux=dx/length,uz=dz/length
  function soften(s,t,gap){
    if(t<=0||t>=length*limit/arm)return
    const h=y+rise*t/length
    const lift=Math.max(s.y-h,h-s.y-s.h)-.21
    // Looking down past a tall shelf, a tiny turn can move the point
    // of contact from the end of its rounded cap to well below the top.
    const overhead=.072+Math.min(.12,.19*Math.max(0,h-y)/length)
    const blend=Math.max(gap/(.048+Math.min(t*.11,.12)),lift/overhead)
    if(blend<=0||blend>=1)return
    const touched=t*arm/length
    limit=Math.min(limit,touched+(arm-touched)*blend)
  }
  // Reuse the spatial index's packed extents. The pad covers the
  // solid radius and soft edge in both local axes, even on diagonals.
  const edge=preview?0:.17,pad=(.21+edge)*Math.SQRT2
  const bounds=[Math.min(p[0],q[0])-pad,Math.min(p[1],q[1])-pad,Math.max(p[0],q[0])+pad,Math.max(p[1],q[1])+pad]
  space.each(lerp(p,q,.5),length*.5+pad,s=>{
    if(s.guard||s.brace||s.y>y+Math.max(0,rise)+.41||s.y+s.h<y+Math.min(0,rise)-.41)return
    const ax=s.a[0]-p[0],az=s.a[1]-p[1],bx=s.b[0]-p[0],bz=s.b[1]-p[1]
    const va=ax*uz-az*ux,vb=bx*uz-bz*ux,r=s.r+.21
    if(Math.min(va,vb)>r+edge||Math.max(va,vb)<-r-edge)return
    const ta=ax*ux+az*uz,tb=bx*ux+bz*uz
    if(!preview){
      soften(s,ta-Math.sqrt(Math.max(0,r*r-va*va)),Math.abs(va)-r)
      soften(s,tb-Math.sqrt(Math.max(0,r*r-vb*vb)),Math.abs(vb)-r)
      if(va*vb<0)soften(s,ta+(tb-ta)*va/(va-vb)-r,0)
    }
    // At a shallow angle we can also descend onto the top of a long
    // worktop without ever crossing its centre line (and vice versa).
    const level=rise<0?s.y+s.h+.21:s.y-.21
    const t=rise?(level-y)*length/rise:0
    if(t>0&&t*arm<limit*length){
      const a=tb-ta,b=vb-va,u=clamp(((t-ta)*a-va*b)/(a*a+b*b||1))
      const d=Math.hypot(t-ta-a*u,va+b*u)
      const touched=t*arm/length
      if(d<=r)limit=touched
      else if(!preview)limit=Math.min(limit,touched+(arm-touched)*clamp((d-r)/.12))
    }
  },bounds)
  return limit
}

// Ease the orbit in ahead of the corner. The ordinary collision test is
// always authoritative, even if the player reverses a turn or stops.
export function roomReach(space,prev,room,shot,bound,last,dt){
  const {center:p,smoothY:y,desired,high,arm:length,h,pitch,offset}=shot
  const limit=cornerReach(space,p,y,desired,high,length,bound)
  const active=prev.room===room&&prev.offset*offset>0
  prev.offset=offset;prev.active=active
  if(!active)prev.fade=0
  const dh=active?turn(prev.h,h):0,dp=active?pitch-prev.pitch:0
  const change=Math.hypot(dh,dp)
  prev.room=room;prev.h=h;prev.pitch=pitch;prev.close=limit<.8
  if(!(dt>0&&dt<=.1)||change<.04*dt||change>.45||limit<.08){
    prev.until=0;prev.travel=0
    return limit
  }
  // A mouse nudge can end after one frame. Only extend the preview
  // as the player continues in the same direction.
  const continuing=prev.travel&&prev.dx*dh+prev.dy*dp>0
  prev.travel=(continuing?prev.travel:0)+change
  prev.dx=dh;prev.dy=dp
  if(!continuing||prev.travel<.009){
    prev.until=0
    return limit
  }
  const lead=Math.min(.141/dt,.55/change)
  const heading=h+dh*lead,tilt=clamp(pitch+dp*lead,-1.2,1.27)
  const c=Math.cos(heading),s=Math.sin(heading),arm=length*Math.cos(tilt)
  const to=[p[0]+offset*c-arm*s,p[1]+offset*s+arm*c]
  const rise=length*Math.sin(tilt)
  const fraction=space.cast(p,y,to,y+rise,.21)
  // A shallow orbit can cross a cabinet's top before it hits a side.
  // Anticipate the actual crossing. Keep the soft clearance on the
  // current lens only, so a near miss still leaves the survivor visible.
  let aim=cornerReach(space,p,y,to,rise,length,length*fraction,true)
  // Repeated hits at the same height must count down to contact too.
  // Restarting the lead every frame causes a late snap and a false
  // fade at high refresh rates. Release immediately on a reversal.
  if(prev.until>0&&prev.dh*dh+prev.dp*dp>0&&prev.aim<=aim+1e-6){
    prev.until-=change
    aim=prev.aim
  }else{
    prev.dh=dh;prev.dp=dp
    prev.until=change*lead
    prev.aim=aim
  }
  if(aim>=limit)return limit
  prev.close=aim<.8
  const step=clamp(1.85*change/Math.max(change,prev.until+change))
  return Math.min(limit,Math.max(last-15.5*dt,last+(aim-last)*step))
}

// The companion already uses opaque coverage. Use the same transition
// for the last part of a tight camera move, keeping hand props solid.
export function settleSight(state,player,g,distance,dt){
  const last=state.distance,leaving=state.leaving
  state.distance=distance
  state.leaving=false
  if(g.equip.gun||g.equip.blade||g.torch||player.grip?.enabled||player.service?.visible||player.blade||g.effects?.toss)return state.fade=0
  const fade=state.fade??0
  // Tiny mouse steps can cross the hide distance without a lead-in.
  // Finish that fade inside the remaining safe space. Never bring an
  // already hidden body back on a room change or when stowing a prop.
  if(distance<=.8){
    // A raised lens can still see over the pack a little longer.
    const near=.56-.15*clamp(state.pitch*2)
    if(!state.active||distance<=near||!(leaving||last>.8)||!(dt>=0))return state.fade=1
    state.fade=Math.max(clamp((.62-distance)/(.62-near)),Math.min(1,fade+14*dt))
    state.leaving=state.fade<1
    return state.fade
  }
  if(!state.active||!(dt>0))return fade
  const incoming=last>distance+.001&&(state.close||distance-(last-distance)*.105/dt<.8)
  const target=clamp((1.63-distance)/.83)
  state.fade=incoming?Math.min(fade+14*dt,Math.max(fade,target)):Math.max(0,fade-11*dt)
  return state.fade
}
