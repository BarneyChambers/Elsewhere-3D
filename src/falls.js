import {add,at,basis,boxMid,clamp,dir,dot,hash,mix,normal,random,scale,sub,unit,TAU} from './geo.js'
import {T} from './mesh.js'
import {slab} from './talus.js'

const stone={granite:0x9a9589,sandstone:0xa47858,basalt:0x52555a}
// Fraction of the drop in free fall. A horsetail stays on the rock,
// while a plunge clears it and narrows in mid-air.
const arc={cascade:.58,plunge:1,horsetail:.09,tiered:.82,curtain:.76,drop:.43}

// Clipping the convex basin preserves a triangle fan. Keep texture
// coordinates anchored to the whole pool across all streaming sectors.
export function plungePool(tile,f,ring){
  if(ring.length<3)return
  const m=tile.base,fall=tile.ids.get(f.channel)?.cataract
  const centre=boxMid(f.box),radius=(f.box[2]-f.box[0])/2
  const u=fall?unit(sub(fall.foot,fall.lip)):[1,0],v=normal(u)
  const first=m.n
  for(const p of ring){
    const d=sub(p,centre)
    const i=m.vertex(at(p,f.level+.027),[0,1,0],dot(d,v)/radius,dot(d,u)/radius,T.basin,0x28585e)
    if(i>first+1)m.indices.push(first,i,i-1)
  }
}

function aprons(tile,fall,q){
  const {steps,head,width,radius}=fall
  const [x,y,w]=steps.at(-1)
  // Carry the brook across the rounded terrain cells at the crest.
  // At the toe the last edge submerges below the rippled pool.
  for(const side of [-1,1]){
    if(tile.owns(q(-1.4,side*width*.25)))
      tile.base.quad(at(q(-2.8,0),head-.01),at(q(-2.8,side*width*.48),head-.01),
        at(q(0,side*width*.5),head+.065),at(q(0,0),head+.065),0x2c535a,T.pool,1,1,[0,1,0])
    if(tile.owns(q(x+w*.2,side*w*.25)))
      tile.base.quad(at(q(x,0),y+.065),at(q(x,side*w*.5),y+.065),
        at(q(x+w*.43,side*w*.33),y+.009),at(q(x+w*.43,0),y+.009),
        0x28585e,T.basin,side*w*.5/radius,w*.43/radius,[0,1,0],0,-1)
  }
}

// At the resolution of the ground grid a steep face can occupy just two
// cells. Keep the ledges and the water in their surveyed coordinate frame.
function reach(tile,fall,q,a,b,r,elapsed){
  const run=b[0]-a[0],drop=a[1]-b[1],width=(a[2]+b[2])/2
  const rows=clamp(Math.ceil((run+drop)/1.4),3,24)
  const cols=clamp(Math.ceil(width*3),7,30)
  const duration=2*Math.hypot(run,drop)/(3+Math.sqrt(9+19.62*drop))
  const curve=drop<1?0:arc[fall.type]
  const phase=r(0,6),grain=r(7,12)
  const point=(t,x,lift=0)=>{
    const bow=4*t*(1-t),s=x*mix(a[2],b[2],t)
    const flute=Math.sin(x*width*grain+phase+.9*t)
    const ripple=bow*(.06*flute+.037*Math.sin(s*3.71-phase+t*3.6)+lift)
    const pinch=fall.type==='plunge'?1-.19*bow:1
    const p=q(a[0]+run*t+ripple*clamp(drop/run),s*pinch)
    return at(p,a[1]-drop*(t-curve*bow*.25)+.065+ripple*clamp(run/drop))
  }
  // Each quad and each stone has one world-space owner. Run the same
  // sequence of draws in every sector, even if the lip is outside it.
  const strip=(left,right,c,lift)=>{
    let u=point(0,left),v=point(0,right)
    for(let j=1;j<=rows;j++){
      const t=j/rows,l=point(t,left,lift),h=point(t,right,lift)
      if(tile.owns([(u[0]+h[0])/2,(u[2]+h[2])/2]))
        tile.base.quad(u,v,h,l,c,T.fall,width*(right-left),duration/rows,null,left*width,elapsed+duration*(j-1)/rows)
      u=l;v=h
    }
  }
  const dye=drop<1?0x427d81:0x68a4ac
  for(let j=0;j<cols;j++)
    strip(j/cols-.5,(j+1)/cols-.5,scale(dye,r(.79,1.16)),0)
  // Thin, independently bowed streamers break up the silhouette.
  for(let j=0;j<cols;j++){
    const x=(j+r(.06,.53))/cols-.5
    strip(x,x+r(.09,.4)/cols,r.pick([0xbbdcde,0x92cace,0xd2e5e2]),r(.068,.26))
  }
  return elapsed+duration
}

function spray(tile,q,u,step,drop,r){
  const [distance,level,width]=step,y=level+.088
  const energy=clamp(Math.sqrt(drop)*.38,.5,1.95)
  const across=normal(u),count=Math.ceil(width/.75)
  for(let i=0;i<count;i++){
    const x=width*((i+r(.27,.73))/count-.5)
    const p=q(distance+r(.08,.47)*energy,x)
    const h=r(.65,1.4)*energy,w=r(.66,1.21)
    if(tile.owns(p)){
      // A horizontal boil and two crossed plumes share the transparent pass.
      tile.glass.flat(p,across,y+i*.003,w*2,h*2,0xe5f6ef,T.foam,2,2,-1,-1)
      for(const axis of [across,u])
        tile.glass.wall(add(p,axis,-w),add(p,axis,w),y-h*.68,h*1.94,0xcde2e5,T.foam,2,2,-1,-1)
    }
    for(let j=0;j<12;j++){
      const b=q(distance+r(.04,.31),x+r(-.28,.28)),size=r(.008,.035)
      const angle=Math.atan2(u[1],u[0])+r(-1.45,1.45),apex=energy*r(.11,1.18)
      if(tile.owns(b))
        tile.near.wall(add(b,across,-size),add(b,across,size),y,size*2.74,0xd1e7e9,T.spray,0,0,angle,apex)
    }
  }
}

function banks(tile,fall,q,u,r){
  const {steps,rock,pool,radius,head}=fall
  const outcrop=(p,size,relief)=>{
    if(!tile.owns(p))return
    const rand=random(hash(p.join('/'),tile.seed)),c=scale(stone[rock],rand(.78,1.21))
    const y=Math.min(tile.h(p)-relief*.12,head+.26-relief*1.24)
    slab(size<.31?tile.near:tile.base,p,y,rand,dir(rand(0,Math.PI)),size,relief,c,size<.42)
  }
  for(let i=1;i<steps.length;i++){
    const a=steps[i-1],b=steps[i],drop=a[1]-b[1]
    const count=Math.ceil((b[0]-a[0]+drop*.4)/1.31)
    for(const side of [-1,1])for(let j=0;j<count;j++){
      const t=r(),edge=mix(a[2],b[2],t)/2
      const x=mix(a[0],b[0],t),size=r(.41,1.76)
      const height=r(.41,.89)*size+drop/count*r(.24,.87)
      const offset=edge+size*r(.57,1.94)
      outcrop(q(x,side*offset),size,height)
      if(r()<.69)
        outcrop(q(x+r(-1.05,1.05),side*(offset+r(.72,2.6))),size*r(.45,1.22),height*r(.58,1.18))
    }
  }
  const facing=Math.atan2(u[1],u[0])
  // A few small fans of broken rock, with fines scattered into the shallows.
  for(const side of [-1,1])for(let i=0;i<8;i++){
    const angle=facing+side*r(.59,2.61),size=r(.33,i<4?1.6:.85)
    const centre=add(pool,dir(angle),radius+r(-.48,1.73))
    outcrop(centre,size,size*r(.38,.84))
    for(let j=0;j<6;j++){
      const s=size*r(.07,.42)
      outcrop(add(centre,dir(r(0,TAU)),r(.51,2.33)*size),s,s*r(.46,.98))
    }
  }
}

export function waterfall(tile,f){
  const {fall}=f,{steps,foot,lip}=fall
  const u=unit(sub(foot,lip)),q=basis(lip,u),r=random(hash(f.id,tile.seed))
  let elapsed=0
  for(let i=1;i<steps.length;i++){
    const a=steps[i-1],b=steps[i],drop=a[1]-b[1]
    elapsed=reach(tile,fall,q,a,b,r,elapsed)
    if(i===steps.length-1||drop>1&&fall.type!=='horsetail')spray(tile,q,u,b,drop,r)
  }
  aprons(tile,fall,q)
  banks(tile,fall,q,u,r)
}
