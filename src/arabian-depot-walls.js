import {at,dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {aatProfile} from './aat-roofs.js'
import {outsideWall} from './facade-space.js'

// Company depots share a structural survey. Unrelated yard sheds, docks
// and equipment annexes in the same sector keep their own construction.
export function arabianDepot(f,a){
  const t=f?.tags
  return a?.works==='ar'&&a.quarter?.district==='depot'&&a.quarter.region==='ar'&&
    a.quarter.form==='works'&&a.city?.lang==='ar'&&
    (t?.building==='warehouse'||t?.building==='industrial')&&!t.aeroway&&!t.historic&&
    !f.airportId&&!f.waystation&&!f.highwayStop&&!f.port&&!f.polder&&!f.campus&&!f.hydro&&!f.ghost&&!f.abbey&&
    !f.split&&!f.wing&&!f.holes?.length
}

// Find the portion of the measured roof on this wall. A return on a
// bent wing can lie under a lower slope, or beside a courtyard opening.
function support(w){
  const {roof,q,u,out}=w,p=q(0)
  let best
  for(const part of roof.parts||[roof]){
    const {ps}=part
    if(ps.length!==4)continue
    for(let i=0;i<4;i++){
      const a=sub(ps[i],p),b=sub(ps[(i+1)%4],p)
      if(Math.abs(dot(a,out))>.003||Math.abs(dot(b,out))>.003)continue
      const x=dot(a,u),z=dot(b,u)
      const l=Math.max(.257,Math.min(x,z)+.257),r=Math.min(w.len-.257,Math.max(x,z)-.257)
      if(r-l<6.8||best&&best.r-best.l>=r-l)continue
      best={part,l,r,i,along:s=>i===3?z+(x-z)*s:x+(z-x)*s}
    }
  }
  return best
}

// Air intakes are carried on the outward edge of the steel ring beam.
// Neither their feet nor their shades occupy any of the walkable roof.
// Carry the ventilation rhythm across a shed even when there is no plant.
export function depotIntakes(f,a,w){
  const {roof,gap,top}=w
  if(!arabianDepot(f,a)||roof?.shell?.cover!=='metal'||!roof.rise||roof.main||
    roof.reservation||gap<.882||w.len<7.4)return
  const site=support(w)
  if(!site)return
  const {part,l,r,i,along}=site,{form,hip,stations}=aatProfile(roof,part)
  if(hip)return
  const cold=a.city.frozen||a.city.mountain
  const rise=Math.min(part.rise,roof.rise)-.104,span=r-l
  const end=i%2,seed=(a.seed>>>9)+w.index
  const depth=Math.min(gap*.452,cold?.672:a.city.hot?.934:.826)
  const bays=[]
  const add=(a,b,h)=>{
    const left=Math.max(l,Math.min(a,b)),right=Math.min(r,Math.max(a,b))
    if(right-left<1.268||h<.79)return
    bays.push({l:left,r:right,low:top-.028,peak:top+h,depth,cold})
  }
  if(end&&form==='sawtooth'){
    // End each intake before the glazed return and leave the valley open.
    for(let j=1;j<stations.length;j+=2){
      const x=stations[j-1][0],z=stations[j][0]
      const stride=stations.length>13?3:stations.length>7?2:1
      if(((j-1)/2+seed+(i===3?1:0))%stride)continue
      add(along(x+(z-x)*.096),along(x+(z-x)*.931),rise*(cold?.737:.924))
    }
  }else if(end&&form==='skillion'){
    const steps=Math.min(3,Math.floor(span/3.65))
    for(let j=0;j<steps;j++){
      if(i===3&&j+1<steps)continue
      const start=(j+.114)/steps,finish=(j+.961)/steps
      add(along(start),along(finish),rise*finish*.93)
    }
  }else if(!end&&form==='skillion'&&i===2){
    const count=Math.min(3,Math.max(2,Math.floor(span/10))),step=span/count
    for(let j=0;j<count;j++)add(l+j*step+.127,l+(j+1)*step-.127,rise*.798)
  }else if(end){
    // Leave the factory's central high light unobstructed. The two
    // shoulders sit outboard of the monitor glass and the barrel louver.
    const width=Math.min(5.07,span*.181)
    const height=Math.min(4.874,rise*(form==='monitor'?.855:cold?.624:.746))
    add(l,l+width,height)
    add(r-width,r,height)
  }else if(form==='barrel'||form==='pointed-barrel'||form==='monitor'&&a.city.hot){
    const width=Math.min(5.14,span*.236),height=Math.min(3.449,rise*(cold?.438:.565))
    if(seed%2)add(l,l+width,height)
    else add(r-width,r,height)
  }
  return bays.length?bays:undefined
}

function intake(w,bay,a,tile,far){
  const {q,u}=w,{l,r,low,peak,depth:d,cold}=bay
  const span=r-l,c=(l+r)/2,h=peak-low,back=.186
  const post=Math.min(.381,span*.117),left=l+post,right=r-post
  const cap=peak-Math.min(.243,h*.194),sill=low+h*(cold?.417:.28),grille=d-.117
  const body=scale(a.trim,cold?.891:.951),shadow=scale(a.edge,.629),dark=scale(a.ink,.519)
  if(far){
    const {point,face}=far
    const row=(x,z)=>[point(q(x,z),low,body),point(q(x,z),peak,a.trim)]
    const [i,j]=row(l,d),[k,m]=row(r,d)
    const b=point(q(l,back),peak,a.trim),t=point(q(r,back),peak,a.trim)
    face(i,j,b)
    face(k,t,m)
    face(j,m,t,b)
    const vent=(x,y)=>point(q(x,grille),y,dark)
    const v=vent(left,sill),s=vent(right,sill),h=vent(right,cap),p=vent(left,cap)
    face(i,k,s,v)
    face(i,v,p,j)
    face(k,m,h,s)
    face(p,h,m,j)
    face(v,s,h,p)
    return
  }
  const m=tile.base,n=tile.near
  const wall=(l,r,b,t,col)=>m.wall(q(l,d),q(r,d),b,t-b,col,T.precast,(r-l)*.447,(t-b)*.447)
  wall(l,r,low,sill,body)
  wall(l,left,sill,cap,body)
  wall(right,r,sill,cap,body)
  wall(l,r,cap,peak,a.trim)
  m.wall(q(r,back),q(l,back),low,h,body,T.precast,span*.38,h*.38)
  for(const x of [l,r])m.wall(q(x,back),q(x,d),low,h,body,T.precast)
  m.flat(q(c,(d+back)/2),u,peak,span,d-back,a.trim,T.slab)
  m.flat(q(c,(d+back)/2),u,low,span,d-back,shadow,T.slab)
  m.wall(q(left,grille),q(right,grille),sill,cap-sill,dark,T.louver,
    Math.ceil((right-left)/1.28),(cap-sill)*1.23)
  for(const x of [left,right])n.wall(q(x,grille),q(x,d),sill,cap-sill,shadow,T.metal)
  for(const y of [sill,cap])n.flat(q(c,(d+grille)*.5),u,y,right-left,d-grille,shadow,T.metal)
  const band=Math.min(.121,(peak-cap)*.503)
  m.panel(q(c,d+.013),u,cap+.029,span,band,a.ink,T.enamel)
  for(const x of [left,right])n.tri(at(q(x,.219),low-.168),at(q(x,.219),low),at(q(x,d),low),shadow,T.metal)
  const count=Math.ceil((right-left)/1.517)
  for(let k=1;k<count;k++){
    const x=left+k*(right-left)/count
    n.panel(q(x,d-.068),u,sill,.081,cap-sill,body,T.metal)
  }
  if(!cold){
    const point=(x,z,b)=>at(q(x,z),b)
    for(let y=sill+.138;y<cap;y+=.283)n.quad(point(left,grille,y),point(right,grille,y),
      point(right,d+.028,y-.067),point(left,d+.028,y-.067),a.edge,T.metal)
  }
}

export function depotWall(tile,f,a,w){
  const bays=depotIntakes(f,a,w)
  if(bays)for(const bay of bays)intake(w,bay,a,tile)
}

export function depotOutline(f,a,levels,roof,top,blocks,origin,vertex,indices){
  if(!roof?.shell||!arabianDepot(f,a))return
  const point=(p,y,c)=>vertex(p[0]-origin[0],y,p[1]-origin[1],c,78)
  const face=(i,j,k,l)=>{
    indices.push(i,j,k)
    if(l!==undefined)indices.push(k,l,i)
  }
  for(let i=0;i<f.p.length;i++){
    const w=outsideWall(f,i,levels,blocks)
    if(!w)continue
    const bays=depotIntakes(f,a,{...w,top,roof})
    if(bays)for(const bay of bays)intake(w,bay,a,null,{point,face})
  }
}
