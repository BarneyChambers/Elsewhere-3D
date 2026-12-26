import {basis,bounds,inShape,surface} from './geo.js'

// Same local axes and paved floor as militarySite. These open structures
// shelter people from precipitation without becoming mission rooms.
// Keep the apron and side doors under cover, but leave the aisles wet.
const hangar={
  ring:[[-13.38,-13],[13.38,-13],[13.38,9],[-13.38,9]],top:11.92,
  ceiling:x=>2.8+9.12*Math.sqrt(1-(x/13.82)**2)
}
const vault={
  ring:[[-9.75,-10.25],[9.75,-10.25],[9.75,4.5],[8.5,4.5],[8.5,9.05],
    [-8.5,9.05],[-8.5,4.5],[-9.75,4.5],[-9.75,-4.63],[-10.87,-4.63],[-10.87,-6.91],[-9.75,-6.91]],
  top:5.32,ceiling:(x,z)=>x< -9.75?2.78:z>=7&&z<=7.84?4.91:z>=6.21?5.22:5.32
}
const office={
  ring:[[-6.16,-7.16],[6.16,-7.16],[6.16,3.5],[2.965,3.5],[2.965,5.305],
    [-2.965,5.305],[-2.965,3.5],[-6.16,3.5]],
  top:4.1,ceiling:(x,z)=>z>=3.5?3.13:z>3.16?3.07:4.1
}
const tent={
  ring:[[-3.26,-10.5],[3.26,-10.5],[3.26,4.5],[1.41,4.5],[1.41,7.14],
    [-1.41,7.14],[-1.41,4.5],[-3.26,4.5]],
  top:3.925,
  ceiling(x,z){
    if(z>4.5)return 2.67-.114*(z-4.5)/2.64
    const r=Math.abs(x)/3.34,bay=(z+10.5)/3.75
    const sag=.242*Math.abs(bay-Math.round(bay))
    return 3.925-1.455*r-.33*r*(1-r)-sag*(1-.7*r)
  }
}
const profiles={hangar,bunker:vault,control:office,signals:office,shelter:tent,triage:tent}
const sectors=new WeakMap()

function footprints(d){
  const roofs=[]
  for(const {p,u,type} of d.garrison.lots){
    const shape=profiles[type]
    if(!shape)continue
    const floor=surface(d.heights,d.origin,...p),line=basis(p,u)
    for(const offset of shape===tent?[-10,0,10]:[0]){
      const center=line(offset,0),q=basis(center,u),ring=shape.ring.map(([x,z])=>q(x,z))
      roofs.push({military:true,p:ring,box:bounds(ring),floor,top:floor+shape.top,center,u,shape})
    }
  }
  sectors.set(d,roofs)
  return roofs
}

function ceiling(r,p){
  const x=p[0]-r.center[0],z=p[1]-r.center[1],[a,b]=r.u
  return r.floor+r.shape.ceiling(a*x+b*z,a*z-b*x)
}

// A ray can cross the skin from either side, even over an open hangar.
export function militaryCeiling(d,p){
  if(!d?.garrison?.lots)return
  for(const r of sectors.get(d)||footprints(d))if(inShape(p,r))return ceiling(r,p)
}

// Only the precipitation renderer may follow the trailing camera.
// Clothing and cold exposure always use the survivor's feet.
export function militaryRoof(g,d=g.p&&g.space?.get?.(g.p),camera=false){
  if(!d?.garrison?.lots||g.flight||g.pilot||g.helm||g.trainTrip||g.swimming)return
  let trailing
  for(const r of sectors.get(d)||footprints(d)){
    if(g.y<r.floor-.25||g.y>=r.top)continue
    if(inShape(g.p,r)){
      if(g.y<ceiling(r,g.p))return r
    }else if(camera&&g.aim?.p&&g.aim.y>=r.floor&&inShape(g.aim.p,r)&&g.aim.y<ceiling(r,g.aim.p))trailing=r
  }
  return trailing
}
