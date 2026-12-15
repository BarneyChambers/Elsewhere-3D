import {clamp} from './geo.js'
import {T,STRIDE} from './mesh.js'

// Apply a single impulse, an accelerating swing and two damped rebounds.
// Keep the clock running past contact so the rebound can finish and the
// renderer can release the source vertices, even after a skipped frame.
export function tiltAt(time,b,hard=true){
  const t=(time-b.at)/b.life,a=clamp(t),k=clamp((t-1)/.39)
  const f=hard?a*(.52+.48*a):1-(1-a)*Math.exp(-6*a)*Math.cos(10*a)
  const from=b.from||0
  const angle=from+(b.angle-from)*f-(hard?.113*Math.abs(Math.sin(k*6.283))*(1-k)**2:0)
  return {a,angle,complete:k>=1}
}

// Positions and normals share the rotation, but only positions translate.
// Hold just this object's original range while it's in motion. Nearby
// trees, terrain, fixtures and ground cover stay in their static batch.
export function tiltRange(buf,start,count,backup,px,py,pz,u,c,s,c2=1,s2=0){
  const ar=buf.array,first=start*STRIDE,len=count*STRIDE
  const a=backup||ar.slice(first,first+len)
  const x=u[0],z=u[1]
  for(let j=0;j<len;j+=STRIDE){
    const k=first+j
    for(let n=0;n<=3;n+=3){
      const dx=a[j+n]-(n?0:px),dy=a[j+n+1]-(n?0:py),dz=a[j+n+2]-(n?0:pz)
      const rx=dx*c2-dz*s2,rz=dz*c2+dx*s2
      const proj=rx*x+rz*z,shift=(c-1)*proj+s*dy
      ar[k+n]=rx+x*shift+(n?0:px)
      ar[k+n+1]=dy*c-proj*s+(n?0:py)
      ar[k+n+2]=rz+z*shift+(n?0:pz)
    }
    if(a[j+8]===T.light||a[j+8]===T.signal){ar[k+8]=T.metal;ar[k+9]=0x484238}
  }
  buf.addUpdateRange(first,len)
  buf.needsUpdate=true
  return a
}
