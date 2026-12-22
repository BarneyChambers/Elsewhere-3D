import {add,at,basis,boxMid,clamp,dir,dot,hash,mix,normal,random,scale,sub,unit,TAU} from './geo.js'
import {T} from './mesh.js'
import {slab} from './talus.js'

const stone={granite:0x9a9589,sandstone:0xa47858,basalt:0x52555a}
// Fraction of the drop in free fall. A horsetail stays on the rock,
// while a plunge clears it and narrows in mid-air.
const arc={cascade:.58,plunge:1,horsetail:.09,tiered:.82,curtain:.76,drop:.43}
const hasSteps=fall=>fall.type==='cascade'||fall.type==='tiered'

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

// Each stepped lip sends the current around one or two projecting spurs.
// Split only on existing column boundaries. A separate random sequence
// keeps the spray and the two banks independent of the number of spurs.
function chutes(tile,fall,q,a,b,cols,phase){
  const r=random(hash(phase,tile.seed))
  const spur=(t,x,size,relief)=>{
    const p=q(mix(a[0],b[0],t),mix(a[2],b[2],t)*x)
    if(!tile.owns(p))return
    const rand=random(hash(p.join('/'),tile.seed))
    const y=mix(a[1],b[1],t)-size*.63
    const axis=dir(rand(0,TAU)),c=scale(stone[fall.rock],rand(.6,.86))
    slab(tile.base,p,y,rand,axis,size,relief,c,size<.7,x=>tile.h(x))
  }
  const cut=(lo,hi)=>Math.round(cols*r(lo,hi))
  const cuts=cols>9&&r()<.63?[cut(.22,.38),cut(.6,.8)]:[cut(.31,.7)]
  const lanes=[]
  for(const end of [...cuts,cols]){
    const lane={mid:(lanes.length+end)/(2*cols)-.5,bend:r(-.11,.11),throw:r(.04,.5),phase:r(0,TAU),pinch:r(.22,.51)}
    while(lanes.length<end)lanes.push(lane)
    if(end===cols)break
    const x=end/cols-.5,size=Math.min(.96,a[2]*r(.17,.25))
    spur(.12,x,size,size*1.62)
    spur(.4,x+r(-.07,.07),size*1.13,size*1.35)
  }
  for(const side of [-1,1])spur(r(.28,.57),side*.49,r(.59,1.03),r(.9,1.5))
  return lanes
}

// At the resolution of the ground grid a steep face can occupy just two
// cells. Keep the ledges and the water in their surveyed coordinate frame.
function reach(tile,fall,q,a,b,r,elapsed,landing){
  const run=b[0]-a[0],drop=a[1]-b[1],width=(a[2]+b[2])/2
  const rows=clamp(Math.ceil((run+drop)/1.4),landing?7:3,24)
  const cols=clamp(Math.ceil(width*3),7,30)
  const duration=2*Math.hypot(run,drop)/(3+Math.sqrt(9+19.62*drop))
  const curve=drop<1?0:arc[fall.type]
  const phase=r(0,6),grain=r(7,12)
  const lanes=landing?chutes(tile,fall,q,a,b,cols,phase):null
  const point=(t,x,lane,lift=0,drift=0)=>{
    const bow=4*t*(1-t),span=mix(a[2],b[2],t)
    let s=x*span,forward=0,sink=0
    if(lane){
      // Narrow the separate arcs as they accelerate, then spread again
      // on the shelf. Leave the two banks fixed at every survey station.
      const open=Math.sqrt(bow),wave=Math.sin(lane.phase+7*t+x*5)
      s+=span*(lane.mid-x)*lane.pinch*open+bow*(lane.bend+.11*wave+drift)
      // The ragged toe must finish under the following shelf or pool.
      const toe=t**4*(1-4*x*x)
      const extension=toe*(.34+.28*Math.sin(x*width*6+phase))
      forward=bow*(lane.throw+.14*wave)+extension
      sink=toe*.17+extension*landing.slope
    }
    const flute=Math.sin(x*width*grain+phase+.9*t)
    const ripple=bow*(.06*flute+.037*Math.sin(s*3.71-phase+t*3.6)+lift)
    const pinch=fall.type==='plunge'?1-.19*bow:1
    const p=q(a[0]+run*t+forward+ripple*clamp(drop/run),s*pinch)
    return at(p,a[1]-drop*(t-curve*bow*.25)+.065+ripple*clamp(run/drop)-sink)
  }
  // Each quad and each stone has one world-space owner. Run the same
  // sequence of draws in every sector, even if the lip is outside it.
  const strip=(j,left,right,c,lift)=>{
    const lane=lanes?.[j]
    // Give both edges of a thin streamer the same deflection. Outside
    // strands glance off the bank and land wide of the main chute.
    const edge=j===0?-1:j===cols-1?1:0
    let drift=0
    if(lane&&lift)drift=edge?edge*(.25+lift):lift*.63*Math.sin(left*width*7)
    let u=point(0,left,lane),v=point(0,right,lane)
    for(let k=1;k<=rows;k++){
      const t=k/rows,l=point(t,left,lane,lift,drift),h=point(t,right,lane,lift,drift)
      if(tile.owns([(u[0]+h[0])/2,(u[2]+h[2])/2]))
        tile.base.quad(u,v,h,l,c,T.fall,width*(right-left),duration/rows,null,left*width,elapsed+duration*(k-1)/rows)
      u=l;v=h
    }
  }
  const dye=drop<1?0x427d81:0x68a4ac
  for(let j=0;j<cols;j++)
    strip(j,j/cols-.5,(j+1)/cols-.5,scale(dye,r(.79,1.16)),0)
  // Thin, independently bowed streamers break up the silhouette.
  for(let j=0;j<cols;j++){
    const x=(j+r(.06,.53))/cols-.5
    strip(j,x,x+r(.09,.4)/cols,r.pick([0xbbdcde,0x92cace,0xd2e5e2]),r(.068,landing?.35:.26))
  }
  return elapsed+duration
}

// The broken crests at the toe roll back into the shelf or plunge pool.
// Keep a bright core under the translucent mist even at grazing angles.
function boil(tile,q,step,x,energy,w,i,landing){
  const [distance,y]=step
  const len=Math.min(energy,landing.run*.42)
  const edge=(s,t,h)=>at(q(distance+len*s,x+w*t),y+energy*h-len*s*landing.slope)
  const a=edge(-.13,-.47,.02),b=edge(.04,.51,.01)
  const c=edge(.6,.36,.22+.11*Math.sin(i*3.9)),d=edge(.78,-.44,.28+.11*Math.sin(i*4))
  const e=edge(1.67+.61*Math.sin(i*7),.52,-.12),f=edge(1.74,-.16,-.18)
  tile.base.quad(a,b,c,d,0xe6fff9,T.fall,w,.24,[0,1,0],x,0)
  tile.base.quad(d,c,e,f,0xf6fffe,T.fall,w,.64,[0,1,0],x,.24)
}

function spray(tile,q,u,step,drop,r,landing){
  const [distance,level,width]=step,y=level+.088
  const energy=clamp(Math.sqrt(drop)*.38,.5,1.95)
  const across=normal(u),count=Math.ceil(width/.75)
  for(let i=0;i<count;i++){
    const x=width*((i+r(.27,.73))/count-.5)
    const p=q(distance+r(.08,landing?.89:.47)*energy,x)
    const h=r(.65,1.4)*energy,w=r(.66,1.21)
    const mist=h*(landing?1.72:1)
    if(tile.owns(p)){
      if(landing){
        boil(tile,q,step,x,h,w,i,landing)
        const front=q(distance+h*1.04,x)
        tile.glass.panel(front,across,y-h*.6,w*2.4,h*2.1,0xfafffe,T.foam,2,2,-1,-1)
      }
      // A horizontal boil and two crossed plumes share the transparent pass.
      tile.glass.flat(p,across,y+i*.003,w*2,h*2,0xe5f6ef,T.foam,2,2,-1,-1)
      for(const axis of [across,u])
        tile.glass.wall(add(p,axis,-w),add(p,axis,w),y-mist*.68,mist*1.94,0xcde2e5,T.foam,2,2,-1,-1)
    }
    for(let j=0;j<12;j++){
      const b=q(distance+r(.04,landing?.8:.31),x+r(-.28,.28)),size=r(.008,.035)
      const angle=Math.atan2(u[1],u[0])+r(-1.45,1.45),apex=energy*r(.11,1.18)
      if(tile.owns(b))
        tile.near.wall(add(b,across,-size),add(b,across,size),y,size*2.74,0xd1e7e9,T.spray,0,0,angle,apex)
    }
  }
}

function banks(tile,fall,q,u,r){
  const {steps,rock,pool,radius,head}=fall
  const outcrop=(p,size,relief)=>{
    if(!tile.owns(p)||hasSteps(fall)&&size<.04)return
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
    // Gravel flats at the outlet leave the crossing and the following
    // camera clear. Keep the high fragments on the sides of the pool.
    const flat=hasSteps(fall)?clamp(dot(sub(centre,pool),u)/(radius*.38)):0
    const fragment=size*mix(1,.25,flat)
    outcrop(centre,fragment,fragment*mix(r(.38,.84),.32,flat))
    for(let j=0;j<6;j++){
      const s=fragment*r(.07,.42)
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
    // The shelf between two flights can drop over a metre on high
    // cascades. Only a widening reach is a new flight.
    const next=steps[i+1]
    const landing=hasSteps(fall)&&b[2]>a[2]?{
      run:next?next[0]-b[0]:fall.radius,
      slope:next?(b[1]-next[1])/(next[0]-b[0]):0
    }:null
    elapsed=reach(tile,fall,q,a,b,r,elapsed,landing)
    if(i===steps.length-1||drop>1&&fall.type!=='horsetail')spray(tile,q,u,b,drop,r,landing)
  }
  aprons(tile,fall,q)
  banks(tile,fall,q,u,r)
}
