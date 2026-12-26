import {add,clamp,dir,dot,normal,sub} from './geo.js'
import {T,STRIDE} from './mesh.js'
import {tiltAt,tiltRange} from './topple.js'

const treeKey=(d,s)=>d.key+'/tree/'+s.a.map(n=>Math.round(n*64).toString(36)).join(',')

// Both shear area and leverage rise with trunk size. The contact solver
// compares this work to energy normal to the trunk at the actual bumper.
export const treeWork=s=>1800+450000*s.r*s.r*(.6+2*s.r)

// Aim down the impact normal. If the trunk would cross a building or
// another tree, deflect it toward the nearest clear strip. When boxed in,
// let the crown crumple against the obstruction at the end of the swing.
function landing(sp,s,v,out,p,y0){
  const length=s.tree.h*1.22,start=Math.atan2(out[1],out[0])
  const side=dot(normal(out),sub(p,v.p))>0?1:-1
  let yaw=start,reach=0
  for(const offset of [0,.2,-.2,.43,-.43,.76,-.76,1.09,-1.09,1.39,-1.39,Math.PI/2,-Math.PI/2]){
    const a=start+side*offset,q=add(p,dir(a),length)
    const y=sp.get(q)?sp.height(q):y0
    const open=sp.cast(p,y0+.39,q,y+.39,Math.max(.24,s.r*1.31),v.id)
    if(open>reach){yaw=a;reach=open}
    if(open===1)break
  }
  return [yaw,reach]
}

function startFall(d,s,record,at,speed=1){
  const [yaw,reach,life,dx,dz,base,low,mid,top,crossSlope]=record,u=dir(yaw),l=s.tree
  const lean=u[0]*l.lx+u[1]*l.lz
  // Fit the tapered, already leaning trunk to the uphill contact with
  // the ground. Foliage will settle on the profile beneath it.
  const slope=Math.max((low-base-s.r*.24)/(.36*l.h)+.36*lean,
    (mid-base-s.r*.55)/(.72*l.h)+.72*lean,(top-base-s.r*.75)/(1.08*l.h)+lean)
  const angle=Math.PI/2-Math.atan(slope+.012)
  s.snapped=true
  l.fall={u,angle,at,life,dx,dz,kick:1.27/speed,limit:reach*l.h*1.22,crossSlope,floor:[base,low,mid,top]}
  d.felled??=[]
  d.felled.push(s)
}

export function fellTree(g,d,s,v,speed,out,halfWidth){
  s.snapped=true // The trunk itself must not stop the landing casts.
  // An uprooted stem slides off the nearer corner of the bonnet. Don't
  // leave the hinge in the middle of the windscreen as the car passes.
  const sp=g.space,side=normal(v.u),offset=dot(side,sub(s.a,v.p))
  const sign=Math.sign(Math.abs(offset)>.04?offset:side[0]*s.tree.lx+side[1]*s.tree.lz)||1
  const slip=clamp(halfWidth+1.6*s.r+.16-Math.abs(offset),0,1.6)
  const q=add(add(s.a,side,sign*slip),out,.93)
  const free=sp.cast(s.a,s.y+.39,q,s.y+.39,Math.max(.26,s.r*1.32),v.id)
  const root=add(s.a,sub(q,s.a),free)
  const base=sp.get(root)?clamp(sp.height(root)-s.y,-.55,.55):0
  const [yaw,reach]=landing(sp,s,v,out,root,s.y+base),u=dir(yaw)
  const life=clamp(.47+.24*Math.sqrt(s.tree.h)-.013*speed,.52,1.47)
  const record=[yaw,reach,life,root[0]-s.a[0],root[1]-s.a[1],base]
  // Save the slope and relative heights, so reloading a sector does not depend
  // on the order in which its neighbours stream in.
  let grade=0
  for(let i=1;i<=3;i++){
    const x=.36*i*s.tree.h,p=add(root,u,x)
    if(sp.get(p))grade=clamp((sp.height(p)-s.y-base)/x,-.44,.44)
    record.push(base+grade*x)
  }
  const middle=add(root,u,s.tree.h*.55),cross=normal(u)
  const left=add(middle,cross,-1.7),right=add(middle,cross,1.7)
  record.push(sp.get(left)&&sp.get(right)?clamp((sp.height(right)-sp.height(left))/3.4,-.44,.44):0)
  startFall(d,s,record,g.time,speed)
  g.breaks.set(treeKey(d,s),record)
  g.tipping.add(s)
}

export function restoreTree(g,d,s){
  const r=g.breaks.get(treeKey(d,s))
  if(!Array.isArray(r)||r.length!==10||!r.every(Number.isFinite)||Math.abs(r[0])>5||
     r[1]<0||r[1]>1||r[2]<.5||r[2]>1.5||Math.hypot(r[3],r[4])>2.54||
     Math.abs(r[5])>.55||Math.abs(r[9])>.44||r.slice(6,9).some(h=>Math.abs(h-r[5])>s.tree.h*.5))return
  startFall(d,s,r,-Infinity)
}

export function landTree(g,s,b){
  const p=add(add(s.a,[b.dx,b.dz]),b.u,Math.min(b.limit,s.tree.h*.73*Math.sin(b.angle)))
  const y=g.space.height(p)
  g.sound('landing',p,.62+s.r*1.5,y)
  g.sound('brush',p,.88,y)
  g.horde.hear(p,23+s.r*55,1.04,false,y)
}

function swing(geometry,start,count,source,s,px,pz,phase){
  const l=s.tree,b=l.fall,[x,z]=b.u,py=s.y+s.r*1.23
  const buf=geometry.attributes.position.data
  // Include the sideways swing in frustum culling without scanning the
  // whole tile again for a new bounding sphere every frame.
  const sphere=geometry.boundingSphere
  if(!source&&sphere){
    const c=sphere.center
    sphere.radius=Math.max(sphere.radius,Math.hypot(c.x-px,c.y-py,c.z-pz)+l.h*1.48+2.54)
  }
  const ar=buf.array,first=start*STRIDE
  // A restored tree needs one final in-place rotation and no backup.
  if(!source&&phase.complete)source=ar.subarray(first,first+count*STRIDE)
  const a=tiltRange(buf,start,count,source,px,py,pz,b.u,Math.cos(phase.angle),Math.sin(phase.angle))
  for(let i=0;i<a.length;i+=STRIDE){
    const k=first+i,mat=a[i+8]
    if(mat===T.leaf||mat===T.frond)ar[k+8]=mat+.25*phase.a
    // The crown lags the root kick, then swings down under gravity.
    const lag=clamp((a[i+1]-py)/l.h-.24)*.85*(1-phase.a)
    const slide=phase.kick*(1-lag)
    ar[k]+=b.dx*slide;ar[k+2]+=b.dz*slide
    ar[k+1]+=phase.kick*b.floor[0]
    const dx=ar[k]-px-b.dx*phase.kick,dz=ar[k+2]-pz-b.dz*phase.kick
    let along=dx*x+dz*z
    const excess=along-b.limit+.35
    if(excess>0){
      const shift=excess*excess/(excess+.35)*phase.a
      ar[k]-=x*shift;ar[k+2]-=z*shift
      along-=shift
    }
    // Soften contact rather than flattening all low branches to one
    // plane. Roots, leaves and twigs follow the same ground profile.
    const t=along/(.36*l.h),j=clamp(t|0,0,2)
    const floor=s.y+b.floor[j]+(t-j)*(b.floor[j+1]-b.floor[j])+(dz*x-dx*z)*b.crossSlope
    const depth=floor+.18-ar[k+1]
    if(depth>0)ar[k+1]+=phase.a*depth*depth/(depth+.18)
  }
  return a
}

export function bendTrees(t,time,detailOnly=false){
  const d=t.d
  if(!d.felled||!detailOnly&&t.restingTrees===d.felled.length)return
  let resting=0
  for(const s of d.felled){
    const l=s.tree,b=l.fall
    if(b.complete&&!detailOnly){resting++;continue}
    const phase=tiltAt(time,b)
    const k=clamp((time-b.at)/b.kick)
    phase.kick=k*(2-k)
    const x=s.a[0]-d.origin[0],z=s.a[1]-d.origin[1]
    if(!detailOnly)b.main=swing(t.base.geometry,l.base,l.n,b.main,s,x,z,phase)
    if(t.near)b.detail=swing(t.near.geometry,l.near,l.m,b.detail,s,x,z,phase)
    if(detailOnly){if(phase.complete)b.detail=null;continue}
    if(phase.complete){
      b.complete=true;resting++
      b.main=b.detail=null
    }
  }
  if(resting===d.felled.length)t.restingTrees=resting
}
