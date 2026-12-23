import {buildingHeight} from '../Elsewhere/src/grade.js'
import {at,dist2,dot,scale,sub} from './geo.js'
import {aatProfile} from './aat-roofs.js'
import {outsideWall} from './facade-space.js'
import {T} from './surfaces.js'
import {millEaves} from './chinese-mill-eaves.js'
import {millScreens} from './chinese-mill-screens.js'

const sections=new Set(['barrel','pointed-barrel','monitor','skillion','sawtooth'])

// Corrugated edge flashings and exhaust cabinets are fixed to the solid
// gable, outside the walkable roof. No supports on the delivery apron.
export function millBuilding(f,a){
  const t=f?.tags
  return a?.works==='zh'&&a.city?.lang==='zh'&&a.quarter?.district==='mill'&&
    a.quarter.region==='zh'&&a.quarter.form==='works'&&
    (t?.building==='warehouse'||t?.building==='industrial')&&!t.aeroway&&!t.historic&&
    !f.airportId&&!f.waystation&&!f.highwayStop&&!f.port&&!f.polder&&!f.campus&&!f.hydro&&
    !f.ghost&&!f.abbey&&!f.split&&!f.wing&&!f.holes?.length
}

// A raised edge above the back of a mono-pitch shed and the two short
// ends are the only solid places to attach the equipment. A folded wing
// must land in its entirety on the outside face.
function ends(a,w,draw){
  const {roof,q,u,out,gap,len}=w
  if(!out||gap<.56||len<6.24||roof?.shell?.cover!=='metal'||
    !sections.has(roof.shell.shape)||roof.main||roof.reservation)return
  const origin=q(0)
  for(const part of roof.parts||[roof]){
    if(part.rise<1.31||part.depth<5.74)continue
    const {ps}=part,axis=dot(part.u,out)
    const high=Math.abs(axis)<.001
    if(high&&roof.shell.shape!=='skillion'||!high&&Math.abs(axis)<.9999)continue
    const i=axis>0?1:0
    const start=sub(ps[high?3:i],origin),end=sub(ps[high?2:3-i],origin)
    if(Math.abs(dot(start,out))>.011||Math.abs(dot(end,out))>.011)continue
    const x=dot(start,u),z=dot(end,u)
    if(Math.min(x,z)<-.011||Math.max(x,z)>len+.011||Math.abs(z-x)<6.24)continue
    const {form,hip,stations}=aatProfile(roof,part)
    if(hip)continue
    section(a,w,part,x,z,high,form,stations,draw)
  }
}

// A sill, folded drip edge and transverse mullions surround each shutter.
// Warm-climate plants also have axial fans behind galvanized guards.
function ventilator(a,w,draw,l,r,b,h,fan){
  const {q,u,out}=w,{tile,face,point}=draw,c=scale(a.edge,.533)
  const flip=u[0]*out[1]<u[1]*out[0]
  const width=r-l,centre=(l+r)*.5,top=b+h,lip=top+.142
  const pane=(l,r,d,y,z,colour,t)=>{
    if(tile)tile.base.wall(q(flip?r:l,d),q(flip?l:r,d),y,z-y,colour,t,(r-l)/1.112,(z-y)/1.363)
    else face(point(q(l,d),y,colour),point(q(r,d),y,colour),point(q(r,d),z,colour),point(q(l,d),z,colour))
  }
  pane(l,r,.123,b,top,c,T.louver)
  pane(l-.082,r+.082,.42,top+.026,lip,a.roof,T.seam)
  if(!tile)return
  const m=tile.base,n=tile.near,trim=a.trim,front=flip?[-u[0],-u[1]]:u
  m.box(q(centre,.111),b-.109,width+.131,.109,.221,a.edge,T.metal,u,true)
  m.flat(q(centre,.21),u,lip,width+.164,.42,a.roof,T.seam,width/2,.206)
  const soffit=(x,d)=>at(q(x,d),top+.026)
  m.quad(soffit(l-.082,0),soffit(r+.082,0),soffit(r+.082,.42),soffit(l-.082,.42),a.edge,T.slab,1,1,[0,-1,0])
  m.wall(q(l,.123),q(r,.123),top,.026,a.edge,T.metal)
  for(const x of [l-.082,r+.082])m.wall(q(x),q(x,.42),top+.026,.116,a.roof,T.metal)
  const nBays=Math.max(1,Math.round(width/(fan?h:1.857))),pitch=width/nBays
  for(let j=0;j<=nBays;j++){
    const x=l+j*pitch
    if(!j||j===nBays)m.wall(q(x),q(x,.144),b,h+.026,a.edge,T.metal)
    n.panel(q(x,.159),front,b,.083,h+.026,trim,T.metal)
    if(!fan||j===nBays||nBays>3&&j&&j<nBays-1)continue
    const radius=Math.min(h,pitch)*.423,z=b+h/2
    const p=(i,r,d)=>at(q(x+pitch*.5+Math.cos(i*Math.PI/6)*r,d),z+Math.sin(i*Math.PI/6)*r)
    for(let i=0;i<12;i++){
      n.quad(p(i,radius,.154),p(i+1,radius,.154),
        p(i+1,radius*.84,.161),p(i,radius*.84,.161),trim,T.metal)
      if(!(i%2))n.tri(p(0,0,.147),p(i,radius*.79,.147),p(i+1,radius*.79,.147),0x8b9fa3,T.metal)
    }
  }
}

function section(a,w,part,x,z,high,form,stations,draw){
  const {top,q}=w,{tile,point,face}=draw,{rise}=part
  const saw=form==='sawtooth',monitor=form==='monitor',mono=form==='skillion'
  const span=Math.abs(z-x),atX=t=>x+t*(z-x)
  const width=Math.min(.338,rise*(monitor?.066:.081))
  // The production hall keeps its central high light from worksGable.
  // Its hood projects through the return on some short rises.
  const existing=!saw&&!mono&&!w.roof.parts&&rise>=1.68
  const opening=Math.min(w.len*(monitor?.209:.569),9.5)
  const head=top+.306+Math.min(2.12,rise*(monitor?.672:.573)-.29)
  if(existing&&!tile){
    const l=q((w.len-opening)*.5,.097),r=q((w.len+opening)*.5,.097)
    const glass=0x587986
    face(point(l,top+.19,glass),point(r,top+.19,glass),point(r,head-.116,glass),point(l,head-.116,glass))
  }
  const reverse=(z-x)*(w.u[0]*w.out[1]-w.u[1]*w.out[0])<0
  const fan=!a.city.frozen&&!a.city.mountain&&(a.seed>>>4)%3!==1
  const bank=(s,e,height,base)=>{
    const left=atX(s),right=atX(e),b=top+base
    const h=Math.min(height-width-.314-base,1.594)
    if(h>.43&&Math.abs(right-left)>1.379)
      ventilator(a,w,draw,Math.min(left,right),Math.max(left,right),b,h,fan&&h>1.074)
  }
  // A standing return below each exposed roof sheet follows the same
  // facets as the mapped shell. Leave glazing and the gutter valleys open.
  const rake=(l,r,h,k)=>{
    const low=width+.25
    if(Math.max(h,k)<=low||r-l<.0001)return
    if(h<low){l+=(r-l)*(low-h)/(k-h);h=low}
    if(k<low){r-=(r-l)*(low-k)/(h-k);k=low}
    if((r-l)*span<.116)return
    const a0=atX(reverse?r:l),a1=atX(reverse?l:r)
    const p=q(a0,.156),t=q(a1,.156),y=top+(reverse?k:h)-.078,b=top+(reverse?h:k)-.078
    if(existing){
      const c=w.len*.5,half=opening*.5+.109
      const left=Math.max(c-half,Math.min(a0,a1)),right=Math.min(c+half,Math.max(a0,a1))
      const height=x=>y+(b-y)*(x-a0)/(a1-a0)
      if(right>left&&Math.min(height(left),height(right))-width<head+.024)return
    }
    if(!tile){
      face(point(p,y-width,a.roof),point(t,b-width,a.roof),point(t,b,a.roof),point(p,y,a.roof))
      return
    }
    const m=tile.base,n=tile.near
    m.quad(at(p,y-width),at(t,b-width),at(t,b),at(p,y),a.roof,T.seam,span*(r-l)/2,.142)
    m.quad(at(p,y),at(t,b),at(q(a1),b),at(q(a0),y),a.roof,T.metal)
    n.quad(at(p,y-width),at(q(a0),y-width),at(q(a1),b-width),at(t,b-width),a.edge,T.metal)
    const f=.78*width
    n.quad(at(q(a0,.165),y-f),at(q(a1,.165),b-f),at(q(a1,.165),b-width),
      at(q(a0,.165),y-width),a.trim,T.metal)
  }
  if(high){
    rake(0,1,rise,rise)
    const count=Math.max(1,Math.min(4,Math.floor(span/7)))
    for(let i=0;i<count;i++)bank((i+.128)/count,(i+.872)/count,rise,rise*.428)
    return
  }
  for(let i=1;i<stations.length;i++){
    const [l,h]=stations[i-1],[r,k,skin]=stations[i]
    if(skin==='glass'||r<=l)continue
    rake(l,r,h*rise,k*rise)
    if(saw)bank(l+(r-l)*.541,l+(r-l)*.932,rise*.541,.208)
  }
  if(saw)return
  if(mono){
    const count=Math.max(1,Math.min(3,Math.floor(span/6.48)))
    for(let j=0;j<count;j++){
      const start=.244+.723*j/count
      bank(start,start+.65/count,rise*start,.169+rise*start*.262)
    }
    return
  }
  // Leave the actual central gable light, sill and hood untouched.
  if(monitor)return
  const inner=.5-(Math.min(span*.569,9.5)*.5+.51)/span
  const outer=.121
  // Measure the lowest support along either curved shoulder.
  const i=stations.findIndex(([x])=>x>=outer)
  const [l,b]=stations[i-1],[r,h]=stations[i]
  const available=rise*(b+(h-b)*(outer-l)/(r-l))
  for(const [s,e] of [[outer,inner],[1-inner,1-outer]]){
    if(e>s)bank(s,e,available,.219+rise*.038)
  }
}

export function millEnd(tile,f,a,w){
  if(!millBuilding(f,a))return
  const frame=millEaves(f,a,w,tile)
  if(frame)millScreens(f,a,w,frame,tile)
  ends(a,w,{tile})
}

export function millOutline(f,a,levels,roof,top,blocks,origin,vertex,indices,height){
  if(!millBuilding(f,a)||!roof)return
  const range=dist2(f.p[0],origin)
  if(range>856**2)return
  height??=buildingHeight(f.tags)
  const point=(p,h,c)=>vertex(p[0]-origin[0],h,p[1]-origin[1],c,78)
  const face=(i,j,k,l)=>indices.push(i,j,k,k,l,i)
  const far={point,face,far:range>493**2}
  for(let i=0;i<f.p.length;i++){
    const w=outsideWall(f,i,levels,blocks)
    if(!w||dot(sub(origin,f.p[i]),w.out)<=-324)continue
    w.roof=roof;w.top=top;w.y=top-height
    const frame=millEaves(f,a,w,null,far)
    if(frame)millScreens(f,a,w,frame,null,far)
    ends(a,w,far)
  }
}
