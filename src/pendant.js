import {clamp} from './geo.js'

// Pendulum in the local cabin frame. The stop keeps loose objects clear
// of the mirror and dash. Gravity changes direction as the body banks.
export function swingMirror(v,dt){
  const s=v.swing??={x:0,z:0,u:0,w:0,twist:0}
  const gravity=clamp(9.81+(v.heaveSpeed||0)*1.84,3,17)
  const f=-(v.accel||0)-gravity*Math.sin(v.pitch||0)
  const r=-(v.corner||0)+gravity*Math.sin(v.bank||0)
  const length=v.charm==='dice'?.124:.105
  const damping=v.charm==='pine'?4.4:2.96
  const n=Math.max(1,Math.ceil(dt*120)),step=dt/n
  for(let j=0;j<n;j++){
    s.u+=step*((f*Math.cos(s.x)-gravity*Math.sin(s.x))/length-s.u*damping)
    s.w+=step*((r*Math.cos(s.z)-gravity*Math.sin(s.z))/length-s.w*damping)
    s.x+=s.u*step
    s.z+=s.w*step
    if(Math.abs(s.x)>.694){s.x=clamp(s.x,-.694,.694);s.u*=-.19}
    if(Math.abs(s.z)>.83){s.z=clamp(s.z,-.83,.83);s.w*=-.21}
    s.twist=clamp(s.twist+step*(s.w*.53-(v.spin||0)-s.twist*3.06),-.48,.48)
  }
}
