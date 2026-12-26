import {add,clamp} from '../geo.js'
import {doorSwing} from '../interaction.js'
import {garageWalls} from '../garages.js'
import {floorMask} from '../floor-space.js'
import {lightCuts} from './cuts.js'
import {area,side} from './layout.js'

// Stamp boxes in their own frame. Keep a wall across at least one row of
// cells even on a large clinical floor with thin metal partitions.
function box(plan,p,u,w,d,solid,edge=true){
  const {step,x,z,block,paint}=plan
  const r=w*.5,s=d*.5,pad=.51+step
  const centerX=p[0]-x,centerZ=p[1]-z
  const a=u[0],b=u[1]
  const halfX=Math.abs(a)*r+Math.abs(b)*s+pad
  const halfZ=Math.abs(b)*r+Math.abs(a)*s+pad
  const i0=Math.max(1,Math.floor((centerX-halfX)/step))
  const i1=Math.min(side-1,Math.ceil((centerX+halfX)/step))
  const j0=Math.max(1,Math.floor((centerZ-halfZ)/step))
  const j1=Math.min(side-1,Math.ceil((centerZ+halfZ)/step))
  const radius=step*.512*(Math.abs(a)+Math.abs(b))
  for(let j=j0;j<j1;j++){
    const dz=(j+.5)*step-centerZ
    for(let i=i0;i<i1;i++){
      const dx=(i+.5)*step-centerX,k=j*side+i
      const along=Math.abs(dx*a+dz*b)-r,across=Math.abs(dz*a-dx*b)-s
      if(solid&&along<=radius&&across<=radius&&block[k]<solid)block[k]=solid
      if(!edge||along>.5||across>.5)continue
      const m=4*k
      const gap=Math.max(0,along,across)
      const dirt=clamp(1-gap*2)**2*(solid?1:.54)
      paint[m]=Math.max(paint[m],255*dirt)
    }
  }
}

// Signed distance lets a sagging door score a narrow arc even on a
// fairly coarse plan.
// The garage shutter and sliding panels have no rotating leaf.
function doorSweep(plan,p,u,w){
  const {x,z,step,paint}=plan,radius=w-.093
  const a=p[0]-x-u[0]*w*.5,b=p[1]-z-u[1]*w*.5
  const i0=Math.max(1,Math.floor((a-w-1)/step))
  const i1=Math.min(side-1,Math.ceil((a+w+1)/step))
  const j0=Math.max(1,Math.floor((b-w-1)/step))
  const j1=Math.min(side-1,Math.ceil((b+w+1)/step))
  for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
    const dx=(i+.5)*step-a,dz=(j+.5)*step-b
    const distance=Math.sqrt(dx*dx+dz*dz)-radius
    paint[(j*side+i)*4+3]=Math.round(255*clamp(.5+distance*.5))
  }
}

// A faded pool beneath the old sill and a widened, worn approach to a
// threshold are properties of the floor, independent of today's shutters.
function passage(plan,p,u,w,window=false){
  const {x,z,step,paint}=plan
  const centerX=p[0]-x,centerZ=p[1]-z,reach=window?2.1:2.47
  const rx=(w+.24)*.5,extent=rx+reach
  const i0=Math.max(1,Math.floor((centerX-extent)/step))
  const i1=Math.min(side-1,Math.ceil((centerX+extent)/step))
  const j0=Math.max(1,Math.floor((centerZ-extent)/step))
  const j1=Math.min(side-1,Math.ceil((centerZ+extent)/step))
  for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
    const dx=(i+.5)*step-centerX,dz=(j+.5)*step-centerZ
    const depth=(dz*u[0]-dx*u[1])/reach
    const width=(dx*u[0]+dz*u[1])/(rx+.28*Math.abs(depth))
    const amount=Math.max(0,1-depth*depth-width*width)
    const at=4*(j*side+i)+(window?2:1)
    paint[at]=Math.max(paint[at],255*amount*amount)
  }
}

const cabinets=new Set(['fridge','bookcase','shelf','wardrobe','market','mailboxes','files','rack','industrial'])
const porous=new Set(['glass','shoji','lattice','woven','mashrabiya','jali'])
export function floorPlan(room){
  const [l,b,r,t]=room.box
  const step=Math.max(.11,Math.max(r-l,t-b)/(side-6)),span=side*step
  const x=(l+r-span)*.5,z=(b+t-span)*.5
  const rings=[room.p,...(room.holes||[])]
  const inside=floorMask(rings,side,side,x+step*.5,z+step*.5,step)
  const block=new Uint8Array(area),paint=new Uint8Array(area*4)
  const plan={x,z,step,span,room,inside,block,paint,dividers:[],...lightCuts(room)}
  // Both sides of a re-entrant wall or courtyard can be inside the
  // bounding box. A lamp cannot reach the other wing across the void.
  for(const r of rings)for(let i=0;i<r.length;i++)
    plan.dividers.push({a:r[i],b:r[(i+1)%r.length],light:0})
  const divider=(p,u,w,light=0)=>plan.dividers.push({a:add(p,u,-w*.5),b:add(p,u,w*.5),light})
  for(let k=3;k<paint.length;k+=4)paint[k]=255
  for(const wall of room.walls)box(plan,add(wall.a,wall.u,wall.len*.5),wall.u,wall.len,.09,0)
  for(const port of plan.items){
    const {p,wall,cut,id}=port
    passage(plan,p,wall.u,cut.w,!cut.door)
    if(cut.door&&id===room.id){
      const u=room.u||wall.u,axis=add([u[0]*Math.cos(doorSwing),u[1]*Math.cos(doorSwing)],wall.inward,Math.sin(doorSwing))
      plan.leaf={port,u:axis,p:add(add(p,u,-cut.w*.5),axis,cut.w*.5)}
      doorSweep(plan,p,u,cut.w)
    }
  }
  for(const f of room.fittings){
    const panel=f.type==='partition'
    if(!panel&&(!cabinets.has(f.type)||f.h<.82))continue
    const solid=panel?porous.has(f.kind)?1:2:f.h>1.39?2:1
    box(plan,f.p,f.u,f.w,f.d,solid)
    if(panel)divider(f.p,f.u,f.w,solid===1?92:0)
  }
  if(room.garage)garageWalls(room.garage,(p,u,w)=>{
    box(plan,p,u,w,.13,2)
    divider(p,u,w)
  })
  for(const {f} of plan.panels)passage(plan,f.p,f.u,f.w)
  if(plan.panels.length||plan.leaf)plan.fixed=block.slice()
  return plan
}

export function fitPanels(plan){
  if(!plan.fixed)return
  plan.block.set(plan.fixed)
  const leaf=plan.leaf
  if(leaf?.port.source)box(plan,leaf.p,leaf.u,leaf.port.cut.w,.082,2,false)
  for(const {f,closed} of plan.panels){
    const offset=closed?0:f.travel
    box(plan,add(f.p,f.u,-offset*.5),f.u,f.w-offset,.074,2,false)
  }
}
