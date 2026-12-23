import {fabricFor} from '../Elsewhere/src/fabric.js'
import {at,TAU} from './geo.js'
import {T} from './surfaces.js'

const iron=0x384249,soot=0x242323,rust=0x924937,primer=0xad3d2d,white=0xe1d9be,zinc=0x98a59f
const gallery=.68

// Reuse a surveyed extraction curb. A steel replacement boiler can vent
// through paired independent flues on the same foundation.
export function foundryPlant(f,a,t){
  if(t.kind==='vent')return {type:'lantern',hood:a.roof,working:(a.seed>>>10)%3!==0}
  const year=fabricFor(f.tags)?.year
  if(a.tex===T.brick&&year<1956)return {type:'brick'}
  if(a.tex===T.seam||year>=1996)return {type:'twin'}
  return {type:'concrete'}
}

// Each course ends at a fraction of the flue height. Bearings, warning
// paint and the outward corbel at the mouth share both draw distances.
const courses={
  brick:[[0,1.06],[.151,.956,rust],[.185,.946,white],[.693,.704,rust],[.757,.676,white],
    [.917,.601,rust],[.971,.719,rust],[1,.719,0x532e2a]],
  concrete:[[0,1.009],[.144,.863,0x88877a],[.536,.709,0xada996],[.629,.673,primer],[.722,.64,white],
    [.816,.608,primer],[.908,.577,white],[.985,.552,primer],[1,.584,iron]],
  twin:[[0,.437],[.545,.371,zinc],[.686,.356,primer],[.827,.34,white],[.973,.337,primer],[1,.36,iron]]
}

function flue(t,base,point,draw,x,height){
  const {type}=t.foundry,twin=type==='twin',n=twin?6:8
  const skin=twin?T.metal:type==='brick'?T.brick:T.concrete
  let last
  const ring=(h,r,c,tex)=>{
    const next=[]
    for(let i=0;i<n;i++){
      const a=TAU*(i+.5)/n
      next.push(point(x+r*Math.cos(a),r*Math.sin(a),base+h))
    }
    if(last)for(let i=0;i<n;i++){
      const j=(i+1)%n
      draw(last[i],last[j],next[j],next[i],c,tex)
    }
    last=next
  }
  for(const [a,r,c] of courses[type])ring(height*a,r,c,skin)
  const bore=courses[type].at(-1)[1]*.571
  ring(height-.123,bore,soot,T.metal)
  for(let i=1;i<n-2;i+=2)draw(last[0],last[i],last[i+1],last[i+2],0x161719,T.dark)
}

// The two glazed cheeks stand over the existing louvered inlet. The
// folded hood sheds snow down either side and closes both ends.
function lantern(t,base,point,draw,block){
  const {w,d,height,foundry:{hood,working}}=t
  const half=w*.5-.146,depth=d*.5-.116
  const low=base+.436,high=base+height-.423,top=base+height
  block(0,0,half*2,depth*2,base,low,iron,T.louver)
  for(const s of [-1,1]){
    const edge=s*depth,x=s*half
    const a=point(-half,edge,low),b=point(half,edge,low)
    const c=point(half,edge,high),e=point(-half,edge,high)
    if(working){
      const l=point(-half+.935,edge,low),h=point(-half+.935,edge,high)
      draw(a,l,h,e,0x966f48,T.tube)
      draw(l,b,c,h,0x547481,T.frosted)
    }else draw(a,b,c,e,0x53717c,T.frosted)
    draw(point(x,-depth,low),point(x,depth,low),point(x,depth,high),point(x,-depth,high),iron,T.louver)
    draw(point(-w*.5,s*d*.5,high),point(w*.5,s*d*.5,high),
      point(w*.5,s*.146,top),point(-w*.5,s*.146,top),hood,T.seam)
    const end=s*w*.5
    draw(point(end,-d*.5,high),point(end,d*.5,high),point(end,.146,top),point(end,-.146,top),hood,T.seam)
  }
  // The underside spans the reveal between the posts and the drip edge.
  draw(point(-w*.5,-d*.5,high),point(w*.5,-d*.5,high),point(w*.5,d*.5,high),point(-w*.5,d*.5,high),iron,T.metal)
  draw(point(-w*.5,-.146,top),point(w*.5,-.146,top),point(w*.5,.146,top),point(-w*.5,.146,top),zinc,T.metal)
}

export function plantHull(t,base,point,draw,block){
  const {height:h,foundry:{type}}=t
  if(type==='lantern')return lantern(t,base,point,draw,block)
  const twin=type==='twin',top=base+h
  const deck=(w,d,y,h)=>{
    block(0,0,w,d,y,y+h,iron,T.metal)
    draw(point(-w/2,-d/2,y),point(w/2,-d/2,y),point(w/2,d/2,y),point(-w/2,d/2,y),iron,T.metal)
  }
  if(twin){
    const a=base+.131*h,b=base+.388*h,c=base+.648*h
    block(0,0,2.329,1.576,base,a,0x62776f)
    for(const y of [b,c])deck(2.091,.927,y-.098,.196)
    for(const z of [-.411,.411]){
      const web=(l,r,y,t)=>draw(point(l,z,y),point(l+.166,z,y),point(r+.166,z,t),point(r,z,t),iron,T.metal)
      web(-.947,.781,a,b)
      web(.781,-.947,b,c)
    }
    flue(t,base,point,draw,-.596,h*.892)
    flue(t,base,point,draw,.596,h)
  }else{
    flue(t,base,point,draw,0,h)
    if(type==='concrete')deck(2.188,2.028,base+h*gallery,.14)
  }
  // Keep the original one obstruction beacon and its top elevation.
  const x=twin?.843:type==='brick'?.526:.432
  block(x,0,.12,.12,top-.091,top+.104,0x9e281f,T.red)
}

export function plantFittings(tile,t,base,q){
  const {w,d,u,height:h,foundry:{type}}=t,n=tile.near
  if(type==='lantern'){
    const span=w-.292,count=Math.ceil((span-.935)/1.087)
    for(const s of [-1,1]){
      for(let i=0;i<=count+1;i++){
        const x=-span*.5+(i?.935+(i-1)*(span-.935)/count:0)
        n.box(q(x,s*(d*.5-.104)),base+.232,.066,h-.626,.078,zinc,T.metal,u)
      }
      n.box(q(0,s*(d*.5-.04)),base+h-.472,w,.132,.078,iron,T.metal,u,true)
    }
    return
  }
  const line=(x,z,b,xx,zz,t,r=.031)=>n.beam(at(q(x,z),base+b),at(q(xx,zz),base+t),r,iron,T.metal,4)
  if(type==='concrete'){
    const floor=h*gallery+.14
    for(const s of [-1,1]){
      for(const k of [-1,1])line(s*1.039,k*.97,floor,s*1.039,k*.97,floor+.878)
      for(const y of [floor+.423,floor+.878]){
        // Leave a gap in the guard directly over the ladder.
        if(s<0)line(-1.039,-.97,y,1.039,-.97,y)
        else for(const k of [-1,1])line(1.039*k,.97,y,.206*k,1.05,y)
        line(s*1.039,-.97,y,s*1.039,.97,y)
      }
      line(s*1.014,-.87,floor-.131,s*.42,-.45,floor-1.194,.062)
      line(s*1.014,.87,floor-.131,s*.42,.45,floor-1.194,.062)
    }
  }
  if(type==='twin'){
    for(const s of [-1,1]){
      line(s*.933,.411,h*.131,s*.933,.411,h*.648,.066)
      line(s*.933,-.411,h*.131,s*.933,-.411,h*.648,.066)
      line(s*.933,-.411,h*.131,s*.933,.411,h*.388,.044)
      line(s*.933,.411,h*.388,s*.933,-.411,h*.648,.044)
    }
    return
  }
  // The masonry ladder hugs the taper. A concrete stack has a landing and
  // an outboard ladder with two handholds above the inspection level.
  const brick=type==='brick',start=.192,end=brick?h*.903:h*gallery+.14
  const z=y=>brick?1.059-.415*(y-start)/(end-start):1.05
  if(brick){
    const ring=(r,i)=>q(r*Math.cos(TAU*i/8),r*Math.sin(TAU*i/8))
    for(const frac of [.236,.415,.597,.801,.877]){
      const sections=courses.brick,k=sections.findIndex(b=>b[0]>=frac)
      const [a,b]=sections[k-1],[c,d]=sections[k]
      const r=b+(d-b)*(frac-a)/(c-a)+.014
      for(let i=0;i<8;i++)n.wall(ring(r,i+.5),ring(r,i+1.5),base+h*frac,.061,iron,T.metal)
    }
  }
  for(const sign of [-1,1]){
    const side=sign*.206
    line(side,z(start),start,side,z(end),brick?end:end+.878)
    for(let k=0;k<=4;k++){
      const y=start+k*(end-start)/4
      line(side,z(y),y,side,brick?z(y)-.254:.48,y)
    }
  }
  for(let y=start+.16;y<end;y+=.351)line(-.206,z(y),y,.206,z(y),y,.023)
}
