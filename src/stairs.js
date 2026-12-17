import {add,sub,dot,dist,unit,normal,inShape,area,clamp,centroid,hash} from './geo.js'
import {T} from './mesh.js'

import {beneath,local,onStair,inWell,wellOpening,arc,spiralPoint,flightList,windClear,braceFrame,turnTravel,lowerRise} from './stair-frame.js'
import {ceilingHoles,galleryFloor,galleryStructure} from './gallery.js'
import {layFloor} from './room-style.js'
import {walkingGrid} from './floor-space.js'
import {dressStair,stairProposals,stairFinish} from './aat-stairs.js'
import {flight} from './stair-parts.js'
import {guardFlight} from './stair-rails.js'
import {stairLanding,landingEdge} from './stair-landing.js'
import {spiral} from './stair-wind.js'

export {local,onStair,inWell,wellOpening}
export {reserved} from './stair-frame.js'
function fits(s,f,e){
  const [dx,dz]=local(s,e.p)
  if(dx> -1.897&&dx<s.length+1.74&&Math.abs(dz)<s.half+1.59)return false
  // Reject concave cuts and courtyard edges, even if all four corners fit.
  const a=-1.755,b=s.length+(s.kind==='straight'?1.755:.225),w=s.half+(s.kind==='elbow'?1.755:.257)
  if(![a,0,b].every(x=>[-w,w].every(z=>inShape(onStair(s,x,z),f))))return false
  for(const ring of [f.p,...(f.holes||[])]){
    for(let i=0;i<ring.length;i++){
      const [x,z]=local(s,ring[i]),[xx,zz]=local(s,ring[(i+1)%ring.length])
      if(Math.max(x,xx)<=a||Math.min(x,xx)>=b||Math.max(z,zz)<=-w||Math.min(z,zz)>=w)continue
      const test=[-(zz-z),xx-x]
      const mid=(a+b)*.5
      if(Math.abs((x-mid)*test[0]+z*test[1])<=.5*(b-a)*Math.abs(test[0])+w*Math.abs(test[1]))return false
    }
  }
  return true
}
export function fitStairs(f,e,y,levels,rise,seed,hall=null,business){
  if(!Number.isInteger(levels)||levels<2||rise<2.98||rise>(hall?8.2:4.28)||Math.abs(area(f.p))<39)return null
  for(const proposal of stairProposals(f,y,levels,rise,seed,hall,business)){
    // A double return needs room on both sides for a queue. Reserve a
    // fifth of the usable floor at most for the stair and its apron.
    if(proposal.kind==='fork'&&(proposal.length+1.864)*2*proposal.half>
      .2*(Math.abs(area(f.p))-(f.holes||[]).reduce((a,h)=>a+Math.abs(area(h)),0)))continue
    // An attached garage consumes both floor area and the side entrance.
    // In a narrow bay keep the upstairs landing over the front lobby.
    if(f.parkingArea&&['straight','elbow'].includes(proposal.kind)&&
      (proposal.length+3.728)*2*proposal.half>.11*(Math.abs(area(f.p))-f.parkingArea))continue
    if(fitWell(f,e,proposal,hall))return dressStair(proposal,f)
  }
  return null
}
function fitWell(f,e,s,hall){
  const {seed}=s
  const offer=(p,u)=>{
    s.p=p;s.u=u;s.v=normal(u)
    if(!fits(s,f,e))return false
    if(f.wing)for(let d=0;d<f.wing.depth;d+=.27){
      if(inWell(s,add(e.p,e.out,-d),.92))return false
    }
    // A stair that fills the short wing of an L can leave its lobby on
    // the wrong side of the flight. Reject that orientation while fitting.
    return walkingGrid({...f,stairs:s},add(e.p,e.out,-.87)).walk([])
  }
  const u=e.out.map(v=>-v),v=normal(u)
  const depth=Math.max(...f.p.map(p=>dot(sub(p,e.p),u)))
  const far=depth-s.length-(s.kind==='straight'?1.916:.343)
  // Prefer a direct sightline from the threshold on a floor with wings.
  // Regular footprints can also run a flight along a side or rear wall.
  const style=hall?0:hash(f.id+'/staircase',seed)%5
  const offsets=style===1?[2.413,.692,-2.413,-.692,0]:style===2?[-2.413,2.413,-.692,.692,0]:[-.692,.692,-2.413,2.413,0]
  if(hall&&e.w>17)offsets.unshift(.37*e.w,-.37*e.w)
  const straight=()=>{
    for(const lateral of offsets){
      for(const x of [far,Math.min(far,4.416),2.889]){
        if(x>2.3&&offer(add(add(e.p,u,x),v,lateral),u))return true
      }
    }
  }
  const bearing=s.kind==='straight'&&s.design.frame==='folded'
  const direct=!bearing&&(style<3||f.p.length>4)
  if(direct&&straight())return s
  // Recesses, L-shaped houses, long shops and buildings with courtyards.
  const ps=f.p,sign=area(ps)>0?1:-1
  for(let k=0;k<ps.length;k++){
    const i=(k+(style===3?1:style===4?2:0))%ps.length
    const a=ps[i],b=ps[(i+1)%ps.length],len=dist(a,b)
    if(len<s.length+2.11)continue
    const along=unit(sub(b,a)),inside=normal(along).map(x=>sign*x)
    for(const t of bearing?[-sign]:[1,-1]){
      const axis=along.map(x=>x*t),wall=t>0?a:b
      for(const q of [len-s.length-.34,2.1,(len-s.length+1.8)/2]){
        if(offer(add(add(wall,axis,q),inside,s.half+.372),axis))return s
      }
    }
  }
  if(!direct&&straight())return s
  const p=centroid(f.p)
  for(const axis of [u,v,u.map(a=>-a),v.map(a=>-a)]){
    if(offer(add(p,axis,-1.083),axis))return s
  }
  return null
}
export function stairBarriers(tile,s){
  const p=(x,z)=>onStair(s,x,z)
  const {half:w,run:r,length:l,rise,levels,turn:b,split:t}=s
  const bottom=s.y,top=s.y+(levels-1)*rise
  const block=(a,c,y=bottom,h=top+1.09-y,radius=.068)=>tile.solid(a,c,y,h,null,radius)
  const mask=(a,c,A,B,C=A,D=B,y=bottom,radius=.068)=>{
    block(a,c,y,top+1.09-y,radius)
    const wall=tile.solids?.at(-1)
    if(wall&&A!=null)wall.guard={floor:bottom,rise,levels,a:A,b:B,c:C,d:D}
  }
  // Stop feet at the rail. The headroom above the last landing is open.
  const cap=(a,c)=>block(a,c,top,1.071)
  const end=(a,c)=>{
    block(a,c,bottom,s.bay?1.887:rise-.438)
    const brace=braceFrame(s),wall=tile.solids?.at(-1)
    if(brace&&wall)wall.brace=brace
  }
  const bay=s.bay||0,high=bottom+2.121,mid=lowerRise(s)
  const d=s.design
  if(s.kind==='wind'){
    const q=(angle,radius=w)=>spiralPoint(s,angle,radius)
    const k=windClear(s),angle=i=>arc*(1-2*i/s.steps)
    for(let i=0;i<s.steps;i++){
      const a=rise*i/s.steps,b=rise*(i+1)/s.steps
      mask(q(angle(i)),q(angle(i+1)),a,b,a,b,i>=k?high:bottom)
    }
    block(p(w-.003,0),p(w+.003,0),bottom,top+1.081-bottom,s.core)
    // A capsule on the climb projects over the screen by almost two
    // goings. End its collision below that shoe, clear of the pitch.
    block(q(angle(k),s.core),q(angle(k)),bottom,k*rise/s.steps-.492)
    cap(q(arc,s.core),q(arc))
    return
  }
  if(s.roundStart)block(p(.011,w),p(r/s.steps-.021,w),bottom,.201,.142)
  const solidLow=d.frame==='timber'?s.wallLow:d.side==='lined'
  const solidHigh=d.frame==='timber'?s.wallHigh:d.side==='lined'||d.side==='screen'
  const outer=(a,b,low,end,solid,raised=false)=>{
    if(solid)block(a,b)
    else mask(a,b,low,end,low,end,raised?high:bottom)
  }
  // Split a side at the headroom limit so actors can walk under the
  // return without stepping through the edge of a tread above them.
  const flank=(from,to,low,upper,solid)=>{
    const a=from(),b=to()
    if(!bay||solid)return outer(a,b,low,upper,solid)
    const q=from(bay),h=low+(upper-low)*bay/r
    outer(a,q,low,h,false,true)
    outer(q,b,h,upper,false)
  }
  if(s.kind==='straight'){
    for(const sign of [-1,1]){
      flank((x=0)=>p(r-x,sign*w),()=>p(0,sign*w),rise,0,sign===1&&solidLow)
    }
    end(p(l-bay,-w),p(l-bay,w))
    cap(p(0,-w),p(0,w))
    return
  }
  if(s.kind==='fork')flank((x=0)=>p(x,w),()=>p(r,w),rise,mid,solidHigh)
  else outer(p(0,w),p(r,w),0,mid,solidLow)
  outer(p(r,w),p(l,w),mid,mid,solidLow||d.side==='screen')
  if(s.kind==='elbow'){
    block(p(l,w),p(l,w-b))
    if(s.winders)block(p(r,w-b),p(r+.001,w-b),bottom,rise+.01,s.core)
    outer(p(0,w-b),p(r,w-b),0,mid,false)
    for(const x of [r,l])flank((z=0)=>p(x,-w+z),()=>p(x,w-b),rise,rise-mid,x===l&&solidHigh)
    end(p(r,-w+bay),p(l,-w+bay))
    cap(p(0,w-b),p(0,w))
    return
  }
  block(p(l,w),p(l,-w))
  flank((x=0)=>p(x,-w),()=>p(r,-w),rise,mid,solidHigh)
  outer(p(r,-w),p(l,-w),mid,mid,solidHigh)
  if(s.kind==='fork'){
    for(const sign of [-1,1]){
      mask(p(0,t*sign),p(r,t*sign),0,mid,rise,mid)
      end(p(bay,t*sign),p(bay,w*sign))
    }
    cap(p(0,-t),p(0,t))
    return
  }
  // Inset the capsule ends so a larger guard at the open well cannot
  // protrude through the light switch on the newel.
  const gap=s.gap||0
  mask(p(gap,0),p(r-gap,0),0,mid,rise,mid,bottom,.068+gap)
  end(p(bay,-w),p(bay,0))
  cap(p(0,0),p(0,w))
}
export function storey(s,ref){
  return Number.isFinite(ref)?clamp(Math.round((ref-s.y)/s.rise),0,s.levels-1):0
}
export function stairHeight(s,p,ref,stepped=false){
  if(beneath(s,p,ref))return s.y
  const [x,z]=local(s,p),w=s.half
  const outside=()=>s.y+storey(s,ref)*s.rise
  if(x<0||x>s.length||Math.abs(z)>w)return outside()
  let t,first=true,full=false
  if(s.kind==='wind'){
    const dx=x-w
    if(dx*dx+z*z>w*w||dx+Math.abs(z)<0)return outside()
    t=(arc-Math.atan2(z,dx))/(arc*2)
    full=true
  }else if(s.kind==='elbow'){
    if(x<s.run&&z<w-s.turn)return outside()
    if(s.winders){
      const [along]=turnTravel(s,x,z),count=s.steps*2+s.winders
      const k=along*s.steps/s.run
      return s.y+s.rise*clamp((stepped?Math.floor(k)+1:k)/count)
    }
    first=z>=w-s.turn
    t=first?Math.min(x/s.run,1):(z+w)/s.run
  }else{
    full=s.kind==='straight'
    first=full||(s.kind==='fork'?Math.abs(z)<s.split:z>=0)
    t=Math.min(x/s.run,1)
  }
  if(stepped)t=clamp((Math.floor(t*s.steps)+(first?1:0))/s.steps)
  const fraction=full?t:first?t*.5:1-t*.5
  // At a half-landing the two adjacent flights are equally far from
  // a whole-floor reference. Resolve the tie independently of rounding
  // after subtracting the world altitude.
  const target=((ref??s.y)-s.y)/s.rise-fraction
  const start=clamp(Math.round(target+((full?t<.5:first)?1:-1)*1e-9),0,s.levels-2)
  return s.y+(start+fraction)*s.rise
}
// A ceiling changes height at the lip of the opening. Constraining the
// endpoint alone misses the slab between a high lens and a lower subject.
export function stairCamera(s,p,y,q,dy,ref,limit=1){
  if(!s||!inWell(s,p,2.19))return limit
  const n=Math.max(5,Math.ceil(dist(p,q)*limit/.089))
  const ceiling=s.ceiling||2.92,top=s.y+s.rise*(s.levels-1)+ceiling
  let h=ref,t=0
  for(let i=1;i<=n;i++){
    const k=i*limit/n
    const a=[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k]
    const inside=inWell(s,a)
    h=stairHeight(s,a,h)
    const lens=y+k*dy,roof=inside?Math.min(top,h+s.rise-.239):h+ceiling
    if(lens>roof-.163||lens<h+.236)return Math.max(.02,t)
    t=k
  }
  return limit
}
export function stairMesh(m,room,stock,outline,range){
  const s=room.stairs,level=room.level||0,y=room.y,top=level===s.levels-1
  const ceiling=s.ceiling||2.92,c=stairFinish(s)
  if(level){
    const hole=wellOpening(s)
    layFloor(m,room,[...galleryFloor(room),hole])
    if(room.gallery?.deck)galleryStructure(m,room)
    m.poly(room.p,y+ceiling,0xc7c5b9,T.ceiling,[...ceilingHoles(room),...(top?[]:[hole])])
    const edge=m.n
    landingEdge(m,hole,y,s.rise-ceiling,c)
    m.stairMark?.(edge,'landing')
  }
  // Inspect just the stair. A view of the upper slab alone must fail.
  const first=m.n
  if(range){range.first=first;range.start=m.indices.length}
  if(s.kind==='wind'){
    spiral(m,s,y,c,level)
    if(!top)m.stairMark?.(first,'flight')
  }else{
    stairLanding(m,room,c,stock)
    if(!top)for(const f of flightList(s)){
      const start=m.n
      flight(m,s,f,y,c)
      m.stairMark?.(start,'flight')
      const rail=m.n
      guardFlight(m,s,f,y,c,level===s.levels-2)
      m.stairMark?.(rail,'railing')
    }
  }
  if(range){range.last=m.n;range.end=m.indices.length}
  if(outline)for(let i=first;i<m.n;i++)outline.push(i)
}
