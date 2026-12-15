// Distance along a unit view ray to a capsule, in local coordinates with
// the eye at the origin. The same routine works for upright and prone actors.
export function capsuleDepth(v,a,b,r){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]
  const ll=x*x+y*y+z*z,lv=x*v[0]+y*v[1]+z*v[2],la=x*a[0]+y*a[1]+z*a[2]
  const va=v[0]*a[0]+v[1]*a[1]+v[2]*a[2],aa=a[0]*a[0]+a[1]*a[1]+a[2]*a[2]-r*r
  const A=ll-lv*lv,B=ll*va-lv*la,C=ll*aa-la*la,D=B*B-A*C
  if(A>1e-10&&D>=0){
    const d=(B-Math.sqrt(D))/A,t=d*lv-la
    if(d>=0&&t>=0&&t<=ll)return d
  }
  const cap=(u,t)=>{
    const h=u*u-t
    return h>=0&&u>=0?Math.max(0,u-Math.sqrt(h)):Infinity
  }
  return Math.min(cap(va,aa),cap(va+lv,aa+2*la+ll))
}
export function pointOnRay(aim,d){
  const [x,y,z]=aim.axis
  return {p:[aim.p[0]+x*d,aim.p[1]+z*d],y:aim.y+y*d}
}
