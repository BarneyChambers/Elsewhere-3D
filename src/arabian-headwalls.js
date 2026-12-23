import {at,clamp,dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {outsideWall} from './facade-space.js'
import {aatProfile} from './aat-roofs.js'

const homes=new Set(['house','detached','semidetached_house'])
const sweeps=new Set(['saltbox','skillion','bonnet','gambrel'])

// The end of the main hall can sit several turns round a T-shaped house.
// Match each exposed wall to the edge of the measured roof.
// Keep the dormer side of a surveyed cottage open along the full gutter.
function hall(f,a,roof){
  const d=a.quarter,t=f.tags
  return d?.region==='ar'&&a.city?.lang==='ar'&&!a.glazed&&
    (d.district==='courts'&&d.form==='row'||d.district==='villas'&&d.form==='villa')&&
    homes.has(t.building)&&!t.shop&&!t.amenity&&!t.historic&&!f.wing&&!f.split&&!f.holes?.length&&
    roof?.rise>1.04&&!roof.main&&!roof.reservation&&roof.ps?.length===4&&
    // A pyramidal roof or short ridge leaves no longitudinal hall.
    (roof.shell?sweeps.has(roof.shell.shape):roof.span-2*roof.inset>=roof.depth/3)
}

function section(w,f){
  const {roof,gap,len,q,u,out,index}=w
  if(gap<.792||len<5.37)return
  const start=q(0),{ps,shell}=roof
  const station=p=>{
    const v=sub(p,start)
    if(Math.abs(dot(v,out))<.003)return dot(v,u)
  }
  for(let i=0;i<4;i++){
    const end=i%2
    if(!end&&(index||f.tags['elsewhere:fabric']&&!shell))continue
    const x=station(ps[i]),z=station(ps[(i+1)%4])
    if(x==null||z==null)continue
    const l=Math.max(0,Math.min(x,z))+.106,r=Math.min(len,Math.max(x,z))-.106
    if(r-l<5.15)continue
    const high=shell?.shape==='skillion'||shell?.shape==='saltbox'
    if(!end&&high)continue
    // A saltbox and a single fall meet their high point off centre.
    const offset=high?aatProfile(roof,roof.parts?.[0]??roof).stations.find(p=>p[1]===1)[0]:.5
    const t=high?(i===3?1-offset:offset):.5
    const run={l,r,end,axis:x+(z-x)*t,limit:[l,r],height:[Infinity,Infinity]}
    // On a bent house the lower kitchen wing sometimes continues the
    // gable wall. Stop its shoulder below its own (much shorter) ridge.
    if(end&&roof.parts)for(let k=1;k<roof.parts.length;k++){
      const part=roof.parts[k]
      if(part.ps.length!==4||part.rise<.691)continue
      for(let j=0;j<4;j++){
        const p=station(part.ps[j]),q=station(part.ps[(j+1)%4])
        if(p==null||q==null)continue
        const a=Math.min(p,q),b=Math.max(p,q)
        if(Math.abs(b-l+.106)<.003){
          run.limit[0]=Math.max(0,a)+.106
          run.height[0]=part.rise-.125
        }else if(Math.abs(a-r-.106)<.003){
          run.limit[1]=Math.min(len,b)-.106
          run.height[1]=part.rise-.125
        }
      }
    }
    return run
  }
}

// The arched group belongs to the central hall. The garden facade has a
// wider shaded opening. Taller shoulders shelter the shutters in snow.
export function hallHead(f,a,w){
  if(!hall(f,a,w.roof))return
  const s=section(w,f)
  if(!s)return
  const {l,r,axis,end}=s,width=r-l
  const villa=a.quarter.district==='villas',cold=a.city.mountain||a.city.frozen
  const timber=f.tags['building:material']==='wood'
  const family=((a.block>>>7)+(a.seed>>>9)%3)%4
  const peak=Math.min(w.roof.rise-.117,width*.428,cold?3.83:3.13)
  const h=peak*(end?1:family%2?.81:.679)
  const span=Math.min(width*(end?.466+.061*family:.397),villa?7.38:6.45)
  const mid=end?axis:l+width*((a.seed&16)?.359:.641)
  const left=clamp(mid-span/2,l+.52,r-span-.52),right=left+span
  const shoulder=h*(cold?.571:timber?.329:.414+.059*(family%3))
  const step=end?0:h*.127
  const arch=end&&(!timber||cold||family!==3)
  return {l:s.limit[0],r:s.limit[1],left,right,h,lo:Math.min(s.height[0],shoulder-step),
    hi:Math.min(s.height[1],shoulder+step),cold,timber,villa,arch}
}

function loftShutters(tile,w,bay,body,grille,cap){
  const {l,r,sill,head,count,ink,timber,cold,wall,arch}=bay
  const {q,u}=w,m=tile.base,n=tile.near
  const width=r-l,step=width/count,h=head-sill,x=(l+r)/2
  const pier=Math.min(.277,step*.19),rise=Math.min(h*.547,step*.593)
  const stone=timber?T.woodwork:T.ashlar
  m.wall(q(l,grille),q(r,grille),sill,h,ink,T.louver,count,1)
  for(const end of [l,r])m.wall(q(end,grille),q(end,body),sill,h,cap,stone)
  for(const y of [sill,head])m.flat(q(x,(body+grille)/2),u,y,width,body-grille,cap,stone)
  // The carved arch texture is a ring. Close the two spandrels behind
  // each ring in stone so that only its inner curve reveals the shutter.
  if(arch){
    const point=(x,y)=>at(q(x,body-.027),y)
    for(let i=0;i<=count;i++){
      const edge=l+i*step
      m.tri(point(Math.max(l,edge-step/2),head),point(edge,head-rise),
        point(Math.min(r,edge+step/2),head),wall,stone)
    }
  }
  for(let i=0;i<count;i++){
    const start=l+i*step
    if(i)m.panel(q(start,body),u,sill,pier,h,cap,stone)
    const center=start+step/2
    if(arch)m.panel(q(center,body-.012),u,head-rise,step,rise,cap,T.arch)
    else n.panel(q(center,body-.013),u,head-rise,step,rise,cap,T.fret,Math.ceil(step/.249),1)
    if(!cold)n.panel(q(center,grille+.013),u,sill,step,h*.333,cap,T.screen,Math.ceil(step/.17),2)
    if(arch&&i)n.panel(q(start,body+.01),u,head-rise-.068,pier+.115,.102,cap,stone)
  }
}

// A continuous projecting course supports the raised screen clear of
// the .122 m ridge timbers. All of it stays outside the roof plane.
export function hallWall(f,a,w,tile,far){
  const s=hallHead(f,a,w)
  if(!s)return
  const {q,u,top}=w,{l,r,left,right,h,lo,hi,cold,timber,villa,arch}=s
  const d=.362,back=.147,grille=.235,low=top-.029,high=top+h
  const wall=timber?a.c:scale(a.trim,cold?.842:.894)
  const cap=timber?scale(a.ink,1.427):a.trim,ink=scale(a.ink,.62)
  const count=arch?(right-left>4.103&&h>1.058?3:2):Math.max(3,Math.ceil((right-left)/1.54))
  const span=Math.min((right-left)*(villa?.817:.755),count*(cold?1.412:1.637))
  const x=(right+left)/2,b=x-span/2,c=x+span/2
  const sill=top+h*(cold?.267:.171),head=high-Math.min(.328,h*.239)
  if(far){
    // Share the sill and reveal corners between the recessed face and
    // its four framing courses. No coplanar dark decal at long range.
    const {point,face}=far
    const p=(x,y,z=d,col=wall)=>point(q(x,z),y,col)
    const i=p(left,low),j=p(right,low),k=p(right,high),m=p(left,high)
    const v=p(b,sill,grille),t=p(c,sill,grille)
    const a0=p(b,head,grille),a1=p(c,head,grille)
    face(i,j,t,v)
    face(j,k,a1,t)
    face(k,m,a0,a1)
    face(m,i,v,a0)
    face(p(b,sill,grille,ink),p(c,sill,grille,ink),p(c,head,grille,ink),p(b,head,grille,ink))
    face(p(l,low),i,p(left,top+lo),p(l,top+lo))
    face(j,p(r,low),p(r,top+hi),p(right,top+hi))
    return
  }
  const m=tile.base,n=tile.near,tex=timber?T.woodwork:T.ashlar
  const front=(l,r,b,t,col)=>m.wall(q(l,d),q(r,d),b,t-b,col,tex,(r-l)*.491,(t-b)*.491)
  const course=(l,r,y,opening=false)=>{
    const t=top+y,lip=t-Math.min(.174,y*.246)
    if(opening){
      front(l,r,low,sill,wall)
      front(l,b,sill,head,wall)
      front(c,r,sill,head,wall)
      front(l,r,head,lip,wall)
    }else front(l,r,low,lip,wall)
    front(l,r,lip,t,cap)
    m.flat(q((l+r)/2,(d+back)/2),u,t,r-l,d-back,cap,tex)
    m.wall(q(r,back),q(l,back),low,t-low,wall,tex)
  }
  course(l,left,lo)
  course(left,right,h,true)
  course(right,r,hi)
  const cheek=(x,b,t)=>m.wall(q(x,back),q(x,d),b,t-b,wall,tex)
  cheek(l,low,top+lo)
  cheek(r,low,top+hi)
  cheek(left,top+lo,high)
  cheek(right,top+hi,high)
  m.flat(q((l+r)/2,d/2),u,low,r-l,d,cap,tex)
  loftShutters(tile,w,{l:b,r:c,sill,head,count,ink,timber,cold,wall,arch},d,grille,cap)
  // A projecting drip edge falls away from the crest. Keep the shade
  // deeper on the hot elevations, with shorter caps in the snow belt.
  const reach=Math.min(w.gap*.485-d,cold?.117:a.city.hot?.343:.241)
  const slope=cold?.241:.104,up=1/Math.hypot(1,slope)
  const edge=d+reach,tip=high-reach*slope,lip=Math.min(.127,h*.152)
  const cover=timber?cap:scale(a.trim,.984)
  const point=(x,z,y)=>at(q(x,z),y)
  const normal=s=>[w.out[0]*slope*s,s,w.out[1]*slope*s]
  m.quad(point(left,d,high),point(right,d,high),point(right,edge,tip),point(left,edge,tip),
    cover,tex,right-left,reach,normal(up))
  m.wall(q(left,edge),q(right,edge),tip-lip,lip,cover,tex)
  n.quad(point(left,d,high-lip),point(right,d,high-lip),point(right,edge,tip-lip),point(left,edge,tip-lip),
    scale(cover,.744),tex,right-left,reach,normal(-up))
  for(const x of [left,right])n.quad(point(x,d,high-lip),point(x,edge,tip-lip),point(x,edge,tip),point(x,d,high),cover,tex)
  n.panel(q(x,d+.013),u,sill-.114,span+.326,.108,cap,tex)
}

export function hallOutline(f,a,levels,roof,top,blocks,origin,vertex,indices){
  if(!hall(f,a,roof))return
  const point=(p,y,c)=>vertex(p[0]-origin[0],y,p[1]-origin[1],c,78)
  const face=(i,j,k,l)=>indices.push(i,j,k,k,l,i)
  for(let i=0;i<f.p.length;i++){
    const w=outsideWall(f,i,levels,blocks)
    if(w)hallWall(f,a,{...w,top,roof},null,{point,face})
  }
}
