import {add,at,clamp,dir,gridHash,hash,mix,normal,scale,TAU} from './geo.js'
import {minus,norm,plus,T} from './mesh.js'

// A street or walk is planted in one run. Keep some mixed rows, and
// leave hot climate shade trees, conifers and unplanted woodland alone.
export function avenueSpecies(tile,avenue,mode){
  const city=tile.district
  if(city?.lang!=='ru'||city.hot||city.humid||!['broad','garden','green'].includes(mode))return
  const run=hash(avenue,tile.seed)%7
  if(run===6)return
  return !city.frozen&&run<(city.large?4:2)?'poplar':'birch'
}

const silver=0xe6e0ce,slate=0x43423e,ash=0x686554,rootBark=0x80776b,lime=0xd5cfb8
const birchLeaves=[0xb69c37,0xc6a435,0xa99936,0x9fa13c,0x929934]
const poplarLeaves=[0x7b8739,0x78833d,0x878f3d,0x99963c,0x71803c]
const radial=Array.from({length:8},(_,i)=>dir(i*TAU/8))
const between=(a,b,t)=>plus(a,minus(b,a),t)

// Birch bark breaks into horizontal lenticels above its rough collar.
// Trace each mark on the same tapered face, including on leaning stems.
function markings(n,a,b,c,d,side,seed,low){
  const u=dir((side+.5)*TAU/8),lift=[u[0]*.003,0,u[1]*.003]
  const spot=(x,h)=>plus(between(between(a,b,x),between(d,c,x),h),lift)
  if(low&&side%3!==2){
    const k=(gridHash(seed,side,4)>>>0)%11
    n.tri(spot(.042,.004),spot(.976,.002),spot(.27+.046*k,.043+.011*k),rootBark,T.bark)
  }
  for(let i=0;i<3;i++){
    const v=gridHash(seed,side,i)>>>0
    const w=.27+(v%54)*.01,x=.016+(v>>>8)%31*.029*(.93-w)
    const h=low&&i===0?.176+.011*(v%8):(i+.154+.0028*((v>>>16)%192))/3,t=v%13?.012:.056
    n.quad(spot(x,h),spot(x+w,h-.007),spot(x+.842*w,h+t*.531),spot(x+.13*w,h+t),slate,T.bark)
  }
}

// Limewash on the avenue poplars stops just above waist height. The
// lower end is closed so the cut face survives a vehicle impact.
function stem(tile,trunk,h,rad,poplar,seed){
  const m=tile.base,n=tile.near
  const levels=[[-.024,1.28],[poplar?1.176/h:.064,1.061],[.362,.806],[.708,.417],[1,.087]]
  const ring=([t,r])=>radial.map(([x,z])=>plus(trunk(t),[x,0,z],r*rad))
  let lower=ring(levels[0])
  for(let j=1;j<levels.length;j++){
    const upper=ring(levels[j]),length=h*(levels[j][0]-levels[j-1][0])
    const bark=poplar?(j===1?lime:ash):j===1?rootBark:silver
    for(let i=0;i<8;i++){
      const k=(i+1)%8,a=lower[i],b=lower[k],c=upper[k],d=upper[i]
      m.quad(b,a,d,c,bark,T.bark,.125,length*.61,null,i*.125)
      if(j===1)m.tri(trunk(levels[0][0]),a,b,slate,T.bark)
      if(!poplar&&(j===2||j===3))markings(n,a,b,c,d,i,seed+j,j===2)
    }
    lower=upper
  }
}

// Four uneven ridges ease the root collar into the actual grade.
// Close the seam using the same first spoke, even when it is uphill.
function roots(tile,root,rad,gap,washed,r){
  const n=tile.near,values=[r(),r(),r(),r()],y=tile.h(root)
  const colour=washed?lime:rootBark
  for(let i=0;i<=12;i++){
    const j=i%12,k=values[Math.floor(j/3)],ridge=j%3===1
    const u=dir(TAU*(j+.473*k)/12)
    const reach=Math.min(gap*.889,rad*(ridge?2.27+.5*k:1.31+.15*k))
    const toe=add(root,u,reach),foot=Math.min(y+rad*.28,tile.h(toe))-.051
    const join=y+rad*(ridge?1.54+.429*k:.61+.31*k)
    const uv=i/12,start=n.n
    const axis=b=>norm([u[0],b,u[1]])
    n.vertex(at(toe,foot),axis(1.08),uv,0,T.bark,scale(rootBark,.743))
    n.vertex(at(add(root,u,rad*(ridge?1.64:1.191)),mix(foot,join,.39)),axis(.535),uv,.19,T.bark,scale(colour,.91))
    n.vertex(at(add(root,u,rad*.983),join),axis(.099),uv,.46,T.bark,colour)
    if(i)n.indices.push(start-3,start-2,start+1,start-3,start+1,start,
      start-2,start-1,start+2,start-2,start+2,start+1)
  }
}

// Use the ordinary ornamental tree's draw sequence for the roots,
// eight branches, three sprays per branch and the leader. This keeps
// the surrounding verge weeds unchanged when a tree gets a new crown.
export function russianTree(tile,avenue,mode,trunk,r,h,rad,gap,tint,spray){
  const species=avenueSpecies(tile,avenue,mode)
  if(!species||h<4.8||gap<.68)return false
  const poplar=species==='poplar',bark=poplar?ash:0xbab5a5
  const m=tile.base,n=tile.near,base=trunk(0),root=[base[0],base[2]]
  const seed=gridHash(tile.seed,Math.round(root[0]*4),Math.round(root[1]*4))>>>0
  const crown=(poplar?poplarLeaves:birchLeaves)[((tint>>>8)+seed)%5]
  stem(tile,trunk,h,rad,poplar,seed)
  roots(tile,root,rad,gap,poplar,r)
  const floor=base[1]+2.356,top=base[1]+1.082*h
  const span=Math.min(gap*.339,h*(poplar?.109:.219))
  const first=Math.max(2.374/h,poplar?.206:.279)
  const clip=p=>{p[1]=clamp(p[1],floor,top);return p}
  for(let i=0;i<8;i++){
    const t=(i+.37)/8,u=dir(i*2.399+r(-.32,.32)),v=normal(u)
    const level=mix(first,.837,t),a=trunk(level)
    const length=span*r(.864,1.076)*(poplar?1-.466*t*t:1.096-.821*t*t)
    const rise=h*r(.89,1.11)*(poplar?.283-.144*t:.152-.097*t)
    const joint=(x,z,lift)=>plus(a,[x*u[0]+z*v[0],lift,x*u[1]+z*v[1]])
    const elbow=joint(length*(poplar?.63:.47),0,rise*(poplar?.377:.792))
    const tip=joint(length,0,rise)
    m.beam(a,elbow,rad*(1-level)*.61,bark,T.bark,4,rad*.19)
    n.beam(elbow,tip,rad*.207,bark,T.bark,3,.013)
    for(let j=-1;j<=1;j++){
      const side=length*j*.467
      const shoulder=clip(joint(length,side,rise*(1+r(-.144,.207))))
      const sweep=r(.782,1.18),colour=scale(crown,r(.81,1.125)*(.726+.328*t)),twist=r(-.5,.5)+j*1.019
      const high=rise+length*(poplar?.751:.243)*sweep
      const end=clip(joint(length*1.162,side,high))
      const start=between(a,elbow,.352)
      if(j)n.beam(elbow,shoulder,rad*.157,bark,T.bark,3,.008)
      spray(m,start,end,length*(poplar?1.663:1.505),colour,twist,floor,top)
      const tail=poplar?clip(joint(length*.427,side*.827,high+length*.581)):
        clip(joint(length*1.321,side*1.143,high-sweep*length*.977))
      spray(n,shoulder,tail,length*.946,colour,-twist,floor,top)
    }
  }
  spray(m,trunk(.697),trunk(1.067),span*(poplar?.884:1.269),crown,r(-1,1),floor,top)
  return true
}
