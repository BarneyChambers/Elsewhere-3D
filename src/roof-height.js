import {add,contains,inside,segDist2} from './geo.js'
import {shireSupport} from './shire-roofs.js'
import {roofPlan,skyline} from './roofline.js'
import {aatHorizon} from './aat-roofs.js'
import {terminalPlan} from './terminal-roof.js'
import {northlightEave,roofBays} from './roof-works.js'

// The worker sends the roof recipe, never another copy of the mesh. Only
// rooms visited from above need their sloping sections in the physics world.
const sections=new WeakMap()
function panels(room){
  let cached=sections.get(room)
  if(cached)return cached
  const roof=room.roof,faces=[],glass=[],plant=[]
  const points=[],indices=[]
  const vertex=(p,h,colour,skin)=>points.push([p[0],p[1],h,skin])-1
  const panel=(a,b,c,d,h,k,glazed)=>{
    const i=points.length,skin=glazed?'glass':null
    vertex(a,h,0,skin);vertex(b,h,0,skin);vertex(c,k,0,skin);vertex(d,k,0,skin)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  if(roof.shape==='shire')shireSupport(room,vertex,indices)
  else if(roof.shape==='farm'){
    const q=(x,z)=>add(add(roof.p,roof.u,x),roof.v,z)
    for(const {x,z,depth,profile} of roof.bays){
      const near=z-depth/2,far=z+depth/2
      for(let j=1;j<profile.length;j++){
        const [a,h]=profile[j-1],[b,k]=profile[j]
        panel(q(x+a,near),q(x+a,far),q(x+b,far),q(x+b,near),h,k)
      }
    }
  }else if(roof.shape==='terminal'){
    const layout=terminalPlan(room)
    for(const {sections,p,service} of layout.roof){
      if(!sections){
        plant.push([p,layout.axis,service?9.2:10,service?4.65:4.18])
        continue
      }
      for(let j=1;j<sections.length;j++){
        const a=sections[j-1],b=sections[j]
        panel(a.a,a.b,b.b,b.a,a.h,b.h,j===4||j===5)
      }
    }
  }else if(roof.shape==='northlight'){
    roofBays(roof,(a,b,l,h,c,d,rise)=>{
      panel(b,a,l,h,northlightEave,rise)
      panel(c,d,h,l,northlightEave,rise,true)
    })
  }else{
    const tags={building:roof.building,'roof:shape':roof.shape,'roof:material':roof.cover,'roof:height':roof.height}
    const plan=roofPlan({id:room.id,p:room.p,holes:room.holes,tags})
    // A tower, bell or chimney is an obstruction on top of the deck.
    plan.main=plan.utility=undefined
    if(plan.shell)aatHorizon(plan,vertex,indices)
    else skyline(plan,0,[0,0],(x,y,z)=>points.push([x,z,y])-1,indices)
  }
  for(let i=0;i<indices.length;i+=3){
    const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]]
    const skin=a[3]
    if(skin==='soffit'||skin==='wall'||skin==='timber')continue
    // Retain even a vertical glazed clerestory for collision. It cannot
    // contribute any horizontal area to the supporting roof.
    if(skin==='glass')glass.push([a,b,c])
    const x=b[0]-a[0],z=b[1]-a[1],u=c[0]-a[0],v=c[1]-a[1],det=x*v-z*u
    if(Math.abs(det)>1e-8)faces.push({a,x:x/det,z:z/det,u:u/det,v:v/det,h:b[2]-a[2],k:c[2]-a[2]})
  }
  cached={faces,glass,plant}
  sections.set(room,cached)
  return cached
}

function footprint(room,p){
  return room.p?.length>=3&&(!room.box||inside(p,room.box))&&contains(p,room.p)&&!room.holes?.some(h=>contains(p,h))
}

// Absolute support height. Do not erase structural support under a glazed
// bay or a rooftop machine when a player walks up against its edge.
export function roofHeight(room,p){
  if(!Number.isFinite(room.top)||!footprint(room,p))return
  const {roof,top}=room
  if(!roof)return top
  if(roof.shape==='wing'){
    const d=(p[1]-roof.p[1])*roof.u[0]-(p[0]-roof.p[0])*roof.u[1]
    return top+roof.rise*d/roof.depth
  }
  if(roof.shape==='island'){
    const d=(p[0]-room.center[0])*roof.cross[0]+(p[1]-room.center[1])*roof.cross[1]
    return top+roof.rise-(roof.rise+.075)*Math.abs(d)/roof.half
  }
  if(roof.shape==='hangar'){
    // Interpolate the twelve actual chord panels, not a continuous arch.
    const d=(p[0]-roof.p[0])*room.u[0]+(p[1]-roof.p[1])*room.u[1]
    const x=roof.steps*(.5+d/roof.w),i=Math.floor(x),t=x-i,a=i*2/roof.steps-1,b=a+2/roof.steps
    return top+roof.rise*(1-a*a*(1-t)-b*b*t)
  }
  let rise=0
  for(const f of panels(room).faces){
    const dx=p[0]-f.a[0],dz=p[1]-f.a[1]
    const b=dx*f.v-dz*f.u,c=dz*f.x-dx*f.z
    if(b>=-1e-7&&c>=-1e-7&&b+c<=1.0000001)rise=Math.max(rise,f.a[2]+f.h*b+f.k*c)
  }
  return top+rise
}

function nearEdge(p,ring,r){
  for(let i=0,j=ring.length-1;i<ring.length;j=i++)if(segDist2(p,ring[j],ring[i])<=r*r)return true
  return false
}
function obstructed(p,r,items){
  for(const [c,u,w,d] of items){
    const x=p[0]-c[0],z=p[1]-c[1]
    const dx=Math.max(0,Math.abs(x*u[0]+z*u[1])-w),dz=Math.max(0,Math.abs(z*u[0]-x*u[1])-d)
    if(dx*dx+dz*dz<=r*r)return true
  }
  return false
}

// Test the whole sole circle, including corners of skylights and courts.
export function roofClear(room,p,r=.4){
  if(!Number.isFinite(room.top)||!footprint(room,p))return false
  if(r>0&&(nearEdge(p,room.p,r)||room.holes?.some(h=>nearEdge(p,h,r))))return false
  // Walking can cross an eave. Keep the body clear of roof equipment
  // even when the caller has disabled the landing margin at the perimeter.
  r=Math.max(.33,r)
  if(room.roofObstacles&&obstructed(p,r,room.roofObstacles))return false
  const shape=room.roof?.shape
  const detail=shape&&shape!=='island'&&shape!=='wing'&&shape!=='hangar'&&panels(room)
  if(detail){
    if(obstructed(p,r,detail.plant))return false
    for(const g of detail.glass)if(contains(p,g)||nearEdge(p,g,r))return false
  }
  return true
}
