// Fixed observation points in the shipped Arcades world. Never silently
// move a blocked view to another room and report incomparable timings.
const scenes={
  clinic:{label:'Clinic',id:'p0/0/0/ward/2t~bbaaaba/lot6-2',p:[14.704,125.945],yaw:.18},
  cafe:{label:'Café',id:'p0/0/0/ward/2t~bbaabb/lot2-1',p:[-15.067,120.992],yaw:.048},
  tailor:{label:'Clothing shop',id:'p0/0/0/ward/2t~bbaabb/lot2-2',p:[-30.606,119.556],yaw:1.661}
}

export function interiorRun(key){
  if(Object.hasOwn(scenes,key))return {seed:'Salt-1XQQGTC',point:[10.348199007958826,135.59859704339453],
    mode:'explore',nonce:47,benchmark:true,interior:key}
}

export function positionInterior(g,key){
  if(!g.benchmark||g.mode!=='explore'||!Object.hasOwn(scenes,key))throw Error('Expected a workplace benchmark')
  const {label,p,id,yaw}=scenes[key]
  let room
  for(const sector of g.space.sectors.values()){
    room=sector.rooms.find(r=>r.id===id)
    if(room)break
  }
  if(!room?.workplace||g.space.room(p,room.y)?.id!==id||g.space.solid(p,room.y,.36))
    throw Error('Reference room missing or blocked · '+label)
  g.interiorTest={key,label,id,p:p.slice(),yaw,fittings:room.fittings.length,layout:room.layout}
  g.p=p.slice();g.y=room.y;g.room=room
  g.camYaw=g.yaw=g.skyYaw=yaw;g.pitch=.13
  g.updateContext()
}

// The sweep only belongs to an unattended run. A look during warm-up
// also takes control, and releasing the button never resumes the sweep.
export function takeCamera(run,dx,dy){
  if(run&&(dx||dy))run.manualLook=true
}

export function benchmarkCamera(g,run,elapsed){
  if(g.interiorTest&&g.room?.id!==g.interiorTest.id)run.flag('Left reference room')
  if(run.manualLook||elapsed<0)return
  if(g.interiorTest){
    g.camYaw=g.interiorTest.yaw+1.25*Math.sin(elapsed*Math.PI*.2)
    g.pitch=.122+.111*Math.sin(elapsed*.89)
    return
  }
  g.camYaw=g.skyYaw+.39+Math.sin(elapsed*.78)*.33
  g.pitch=.235+Math.sin(elapsed*.35)*.064
}
