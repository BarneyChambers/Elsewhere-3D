import {clamp} from './geo.js'

// Capsule walls against an oriented footprint. Test the car axes and the
// segment normal. The support point gives an off-centre strike its torque.
export function bodyContact(p,u,s,halfLength=2.164,halfWidth=.89){
  const dx=s.a[0]-p[0],dz=s.a[1]-p[1],ex=s.b[0]-p[0],ez=s.b[1]-p[1]
  const a=dx*u[0]+dz*u[1],b=dz*u[0]-dx*u[1]
  const c=ex*u[0]+ez*u[1],d=ez*u[0]-ex*u[1]
  const r=s.r||0,l=halfLength+r,w=halfWidth+r
  const x0=Math.min(a,c),x1=Math.max(a,c),z0=Math.min(b,d),z1=Math.max(b,d)
  if(x0>=l||x1<=-l||z0>=w||z1<=-w)return
  let nx=-1,nz=0,depth=l-x0
  if(l+x1<depth){nx=1;depth=l+x1}
  if(w-z0<depth){nx=0;nz=-1;depth=w-z0}
  if(w+z1<depth){nx=0;nz=1;depth=w+z1}
  const len=Math.hypot(d-b,c-a)
  if(len>.00001){
    const x=(b-d)/len,z=(c-a)/len,h=a*x+b*z
    const penetration=halfLength*Math.abs(x)+halfWidth*Math.abs(z)+r-Math.abs(h)
    if(penetration<=0)return
    if(penetration<depth){nx=h<0?x:-x;nz=h<0?z:-z;depth=penetration}
  }
  // A segment lying wholly outside a flank can only touch the safety
  // radius there. At a grazing corner, choosing a slightly shorter axis
  // down the bonnet makes the first millimetre of overlap a head-on hit.
  // Push off the side in this narrow shell regardless of frame phase.
  if(z0>=halfWidth){depth=w-z0;nx=0;nz=-1}
  else if(z1<=-halfWidth){depth=w+z1;nx=0;nz=1}
  const ax=-halfLength*clamp(nx*5,-1,1),az=-halfWidth*clamp(nz*6,-1,1)
  const first=nz*a-nx*b,last=nz*c-nx*d
  const arm=clamp(nz*ax-nx*az,Math.min(first,last),Math.max(first,last))
  const h=halfLength*Math.abs(nx)+halfWidth*Math.abs(nz)
  const x=-h*nx+nz*arm,z=-h*nz-nx*arm
  return {nx,nz,depth,arm,x,z,entity:s.entity}
}
