import {at,basis,clamp,TAU} from './geo.js'
import {T} from './surfaces.js'

const signs=[-1,1]
const length=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/2.55

// All frame dimensions are in metres. The base ring keeps the original
// roof exclusion. Every support starts on the top of that same ring.
function frame(cap,base,face){
  const {p,u,bands,aspect:w,width:d,structure}=cap
  const q=basis(p,u),bottom=base+bands.at(-1)[0]
  const pt=(x,z,y)=>at(q(x,z),bottom+y)
  const panel=(a,b,c,d,colour,mat,near=false)=>face(a,b,c,d,colour,mat,length(a,b),length(a,d),near)
  const rect=(l,r,z,y,h=y,offset=0)=>[
    pt(l,offset-z,y),pt(l,offset+z,y),pt(r,offset+z,h),pt(r,offset-z,h)]
  const skin=(lo,hi,c,mat,near=false)=>{
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      panel(lo[i],lo[j],hi[j],hi[i],c,mat,near)
    }
    return hi
  }
  return {w,d,pt,panel,rect,skin,...structure}
}

// A circular opening pierces both sides of a chamfered sky hall.
// The lining, bronze reveal and luminous inner ring are separate from
// the opaque glass spandrels, so the sky stays visible through the middle.
export function moonHall(cap,base,face,detail){
  const {w,d,pt,panel,rect,skin,ink,trim,glass,light,step}=frame(cap,base,face)
  const rx=Math.min(w*.863,15.8),ry=clamp(.84*rx+1.7+step*.52,9.8,15.5)
  const r=Math.min(rx*.554,ry*.512),z=Math.min(d*.65,8.76)
  // Carry the outside lines of the building through the terrace. The
  // piers flare at their base and die into the solid shoulders, clear
  // of the circle even on a narrow parcel.
  for(const side of signs){
    const outer=Math.min(w*.895,rx+2.72),depth=Math.min(d*.849,z+2.81)
    const pier=(h,l,r,d)=>side<0?rect(-r,-l,d,h):rect(l,r,d,h)
    let ring=pier(0,.512*rx,outer,depth)
    ring=skin(ring,pier(1.22,.512*rx,outer,depth),ink,T.louver)
    ring=skin(ring,pier(1.57,.515*rx,outer,depth),trim,T.brass)
    ring=skin(ring,pier(ry*.476,.694*rx,rx*.998,z+.528),glass,T.curtain)
    skin(ring,pier(ry*.681,.782*rx,rx*.954,z-.583),trim,T.brass)
  }
  const section=(angle,s)=>{
    const x=Math.cos(angle),y=Math.sin(angle)
    const edge=1/Math.max(Math.abs(x),Math.abs(y),.618*(Math.abs(x)+Math.abs(y)))
    const corner=(scale,h)=>pt(rx*x*edge*scale,s*h,ry*(1+y*edge*scale))
    const circle=(width,h)=>pt(x*width,s*h,ry+y*width)
    return [corner(1,z-.255),corner(.956,z),circle(r+.719,z),
      circle(r+.396,z+.152),circle(r+.167,z+.152),circle(r,z-.296)]
  }
  const finishes=[[trim,T.brass],[glass,T.curtain],[trim,T.brass],[light,T.tube],[ink,T.metal]]
  let prev
  for(let i=0;i<=24;i++){
    const angle=(i%24)*TAU/24
    const next=signs.map(s=>section(angle,s))
    if(prev){
      const [l,r]=prev,[a,b]=next
      // The bottom facet already rests on the solid plinth.
      if(Math.max(r[0][1],b[0][1])>base+cap.bands.at(-1)[0]+.001)
        panel(r[0],l[0],a[0],b[0],ink,T.louver)
      panel(l[5],r[5],b[5],a[5],trim,T.brass)
      for(let k=0;k<5;k++){
        const [c,m]=finishes[k]
        panel(r[k],b[k],b[k+1],r[k+1],c,m)
        panel(a[k],l[k],l[k+1],a[k+1],c,m)
      }
      if(detail)for(const s of signs){
        const a=next[s===1?1:0],b=section(angle-.014*s,s)
        const lift=p=>[p[0]-cap.u[1]*s*.031,p[1],p[2]+cap.u[0]*s*.031]
        panel(lift(b[1]),lift(a[1]),lift(a[2]),lift(b[2]),ink,T.metal,true)
      }
    }
    prev=next
  }
}

// The two plant shafts lean away from an open slot. A narrow enclosed
// bridge joins the fixed inner walls beneath the opposing sloped caps.
export function twinShafts(cap,base,face,detail){
  const {w,d,pt,panel,rect,skin,top,ink,trim,light,glass,flip}=frame(cap,base,face)
  const gap=w*.156,join=top*.303
  for(const side of signs){
    const h=top*(side===flip?1:.738)
    const ring=(y,x,z,lean=0)=>side<0?rect(-w*x,-gap,d*z,y,y-lean):rect(gap,w*x,d*z,y-lean,y)
    let prev=ring(0,.901,.829)
    const course=(y,x,z,c,m,tilt)=>{
      prev=skin(prev,ring(y,x,z,tilt),c,m)
    }
    course(1.05,.883,.797,ink,T.louver)
    const mid=join*.5+2.13
    for(const [height,c,m] of [[mid-.23,glass,T.curtain],[mid+.23,ink,T.metal]]){
      const t=(height-1.05)/(join+3.21-1.05)
      course(height,.883-.026*t,.797-.076*t,c,m)
    }
    course(join+3.21,.857,.721,glass,T.curtain)
    course(join+3.63,.857,.721,trim,T.brass)
    course(h-2.28,.809,.548,glass,T.curtain,h*.221)
    course(h-.876,.809,.548,ink,T.louver,h*.221)
    course(h-.473,.823,.569,trim,T.brass,h*.221)
    course(h-.196,.823,.569,light,T.tube,h*.221)
    course(h,.806,.542,ink,T.metal,h*.221)
    panel(...prev,ink,T.metal)
    if(detail)for(const s of signs){
      const seam=(r,z,y)=>pt(side*(gap+.107+r),s*(d*z+.036),y)
      const l=side===s?0:.126,r=.126-l
      for(const [lo,hi,z,b] of [[1.05,join+3.21,.797,.721],[join+3.63,h*.779-2.28,.721,.548]])
        panel(seam(l,z,lo),seam(r,z,lo),seam(r,b,hi),seam(l,b,hi),trim,T.brass,true)
    }
  }
  const z=d*.338
  for(const s of signs){
    const rail=(a,b,c,m)=>panel(pt(-s*gap,s*z,join+a),pt(s*gap,s*z,join+a),
      pt(s*gap,s*z,join+b),pt(-s*gap,s*z,join+b),c,m)
    rail(0,.165,trim,T.brass)
    rail(.165,.352,light,T.tube)
    rail(.352,2.93,glass,T.curtain)
    rail(2.93,3.21,trim,T.brass)
  }
  panel(...rect(-gap,gap,z,join).reverse(),ink,T.metal)
  panel(...rect(-gap,gap,z,join+3.21),ink,T.metal)
}

// A recessed core and four free-standing columns carry the lifted tips
// of the sun roof. Two sides of the shaded gallery are open to the sky.
export function skyPavilion(cap,base,face,detail){
  const {w,d,panel,rect,skin,ink,trim,glass,light,step}=frame(cap,base,face)
  const podium=3.97+step*.52,roof=podium+3.8
  const box=(h,x,z)=>rect(-w*x,w*x,d*z,h)
  let ring=box(0,.82,.81)
  ring=skin(ring,box(podium-.614,.82,.81),glass,T.curtain)
  ring=skin(ring,box(podium-.297,.87,.855),ink,T.metal)
  ring=skin(ring,box(podium,.87,.855),trim,T.brass)
  panel(...ring,ink,T.metal)
  skin(box(podium,.372,.471),box(roof,.372,.471),glass,T.curtain)
  const edge=y=>box(podium+y,.821,.802)
  const sill=skin(edge(0),edge(.246),ink,T.metal)
  const rail=edge(1.01)
  const railTop=skin(rail,edge(1.132),trim,T.brass)
  skin(railTop,box(podium+1.132,.81,.79),trim,T.brass)
  for(const s of signs)for(const t of signs){
    const post=y=>rect(s*w*.821-.083,s*w*.821+.083,.083,podium+y,podium+y,t*d*.802)
    skin(post(0),post(1.107),ink,T.metal)
  }
  if(detail)for(let k=0;k<4;k++){
    const j=(k+1)%4
    face(sill[k],sill[j],rail[j],rail[k],trim,T.iron,Math.round(length(sill[k],sill[j])*18),1,true)
  }
  for(const s of signs)for(const t of signs){
    const x=s*w*.56,z=t*d*.676
    const post=(y,r)=>rect(x-r,x+r,r,y,y,z)
    const shoulder=skin(post(podium,.23),post(roof-.69,.23),ink,T.metal)
    skin(shoulder,post(roof,.55),trim,T.brass)
  }
  if(step===2){
    // The upper lantern bears on the core below the flat centre panel.
    const top=roof+.894
    let upper=skin(box(top,.362,.44),box(top+2.26,.362,.44),glass,T.curtain)
    upper=skin(upper,box(top+2.78,.517,.64),trim,T.brass)
    upper=skin(upper,box(top+2.97,.517,.64),light,T.tube)
    upper=skin(upper,box(top+3.12,.511,.632),ink,T.metal)
    upper=skin(upper,box(top+4.39,.278,.316),ink,T.seam)
    panel(...upper,trim,T.metal)
  }
  const tip=1.25+.29*step
  const eaves=[[-.894,tip],[-.62,0],[.62,0],[.894,tip]]
  for(let i=0;i<3;i++){
    const [a,lo]=eaves[i],[b,hi]=eaves[i+1]
    const deck=dy=>rect(a*w,b*w,d*.892,roof+lo+dy,roof+hi+dy)
    panel(...deck(0).reverse(),trim,T.brass)
    panel(...deck(.894),ink,T.metal)
    for(const [start,end,c,m] of [[0,.292,ink,T.louver],[.292,.481,light,T.tube],[.481,.894,trim,T.brass]]){
      const l=deck(start),r=deck(end)
      for(const k of [0,1,2,3]){
        if(k===0&&i>0||k===2&&i<2)continue
        const j=(k+1)%4
        panel(l[k],l[j],r[j],r[k],c,m)
      }
    }
  }
}

// Folded plates meet over a glazed clerestory. The long ridge changes
// position between addresses, leaving a distinct narrow end elevation.
export function foldedHall(cap,base,face,detail){
  const {w,d,pt,panel,rect,skin,ink,trim,light,glass,step,flip}=frame(cap,base,face)
  const h=9.6+step*1.37,ridge=w*(.14+.082*step)*flip,z=.742*d
  const a=w*.836
  const profile=[[-a,flip<0?4.5:2.68],[ridge,h],[a,flip>0?4.5:2.68]]
  skin(rect(-a,a,z,0),rect(-a,a,z,1.13),ink,T.louver)
  for(let i=0;i<2;i++){
    const [x,lo]=profile[i],[y,hi]=profile[i+1]
    for(const s of signs){
      const [l,bottom]=profile[s>0?i:i+1],[r,top]=profile[s>0?i+1:i]
      const wall=(u,v)=>pt(u,s*z,v)
      panel(wall(l,1.13),wall(r,1.13),wall(r,top),wall(l,bottom),glass,T.curtain)
      for(const [b,t,c,m] of [[0,.411,trim,T.brass],[.411,.612,light,T.tube],[.612,.913,ink,T.metal]])
        panel(wall(l,bottom+b),wall(r,top+b),wall(r,top+t),wall(l,bottom+t),c,m)
      if(detail){
        const count=Math.ceil((y-x)/2.78)
        for(let k=1;k<count;k++){
          const at=x+(y-x)*k/count,top=lo+(hi-lo)*k/count-.106
          const r=(u,v)=>pt(u,s*(z+.038),v)
          panel(r(at-s*.047,1.13),r(at+s*.047,1.13),r(at+s*.047,top),r(at-s*.047,top),ink,T.metal,true)
        }
      }
    }
    panel(...rect(x,y,z,lo+.913,hi+.913),ink,T.metal)
    const [end,peak]=profile[2*i]
    const p=(s,h)=>pt(end,(i===0?s:-s)*z,h)
    panel(p(-1,1.13),p(1,1.13),p(1,peak+.913),p(-1,peak+.913),ink,T.louver)
  }
}

// Secondary towers have a low screened mechanical deck. The ventilator
// banks sit behind the roof edge and step down towards a service walkway.
export function screenedPlant(cap,base,face){
  const {w,d,rect,panel,skin,ink,trim,light,glass,step,flip}=frame(cap,base,face)
  const h=4.2+step*.58,dz=d*.687,roof=y=>rect(-w*.814,w*.814,dz,y)
  let ring=skin(roof(0),roof(h*.64),glass,T.curtain)
  ring=skin(ring,roof(h-.414),ink,T.louver)
  ring=skin(ring,roof(h-.19),light,T.tube)
  ring=skin(ring,roof(h),trim,T.metal)
  panel(...ring,ink,T.metal)
  const n=3+step
  for(let i=0;i<n;i++){
    const z=d*(i+.5-n*.5)*1.17/n
    const l=w*(flip===1?-.647:-.368),r=w*(flip===1?.368:.647)
    const blade=y=>rect(l,r,d*.423/n,y,y,z)
    const upper=h+1.61+i*.472
    const grate=skin(blade(h),blade(upper),ink,T.louver)
    panel(...skin(grate,blade(upper+.15),trim,T.metal),ink,T.metal)
  }
}
