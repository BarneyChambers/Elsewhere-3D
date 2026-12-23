import {at,dist,dot,scale,sub,unit} from './geo.js'
import {outsideWall} from './facade-space.js'
import {T} from './surfaces.js'

// A service yard can face an entire approach road. Find the longest
// return parallel to the entrance, including on a stepped apartment plan.
function yardWall(f){
  const {p}=f
  const street=unit(sub(p[1],p[0]))
  let width=6.76,index=-1
  for(let i=2;i<p.length-1;i++){
    const length=dist(p[i],p[i+1])
    if(length>width&&dot(street,sub(p[i],p[i+1]))>.973*length){
      width=length
      index=i
    }
  }
  return index
}

function walkup(f,a,roof){
  const district=a.quarter,t=f.tags
  return district?.region==='ar'&&a.city?.lang==='ar'&&!a.glazed&&district.district==='hillside'&&district.form==='walkup'&&
    t.building==='apartments'&&t['roof:shape']==='flat'&&!t.shop&&!t.amenity&&
    !f.split&&!f.wing&&!f.holes?.length&&!roof?.main&&!roof?.rise&&!roof?.reservation&&!roof?.accent
}

// A pierced terrace wall shelters the washing above the service yard.
// Both ends of the deck stay open. The full width of the screen, even
// the back of its cornice, stands outside the walkable roof perimeter.
export function yardScreen(f,a,w){
  const {roof,levels,store,gap,index,len,top}=w
  if(levels<2||w.dy<3.08||store||w.dock||w.pitched||index<2||gap<1.22||!walkup(f,a,roof)||index!==yardWall(f))return
  const phase=((a.seed>>>11)+(a.block>>>7))%7
  if(!phase||roof?.utility&&phase%3===0)return
  const cold=a.city.frozen||a.city.mountain
  const timber=phase>=5||!cold&&(phase===4||f.tags['building:material']==='wood')
  const count=len<9.37||phase===1||cold&&phase===3?2:3
  const width=Math.min(len-2.48,count*(timber?2.174:cold?1.926:2.381))
  const from=phase===2||phase===4?.5:(a.seed&256)?.281:.719
  const l=(len-width)*from,r=l+width
  const back=.346,d=Math.min(gap*.437,cold?.779:.961)
  const high=top+(cold?2.279:2.45)+.139*(a.variant%3)
  const slope=cold?.243:.093
  const skew=timber?((a.seed&32)?1:-1)*.454/width:0
  const height=(x,z)=>high+skew*(x-(l+r)/2)-slope*(z-back)
  const thickness=timber?.148:.229
  const head=x=>height(x,d)-thickness
  const low=top-.146,sill=top+(timber?.611:cold?.964:.784)
  const post=timber?.178:cold?.343:.283,step=(width-post)/count
  const legs=Array.from({length:count+1},(_,i)=>l+i*step)
  const crown=head(l)-.083,spring=crown-Math.min((step-post)*.519,(crown-sill)*.662)
  const right=from<.5||from===.5&&a.seed%2
  const run=Math.min(2.683,(right?len-r:l)-.679)
  const wing=phase%3&&run>1.06?{
    l:right?r:l-run,r:right?r+run:l,d:d-.134,h:sill+(cold?.649:.811),right
  }:null
  return {l,r,low,sill,post,step,legs,spring,crown,back,d,height,head,cold,timber,wing,slope,skew}
}

// The spans between the piers are real openings, visible against the
// sky from a lower street. Turn the soffit around both halves of the arch.
function arch(tile,w,s,x,stone){
  const {q}=w,{step,post,d,back,spring,crown,head}=s
  const radius=(step-post)/2,halfway=x+radius
  const m=tile.base,n=tile.near,shadow=scale(stone,.651)
  for(const sign of [-1,1]){
    const curve=[[1,0],[.891,.442],[.548,.784],[0,1]]
      .map(([dx,y])=>[halfway+sign*radius*dx,spring+(crown-spring)*y])
    for(let j=0;j<curve.length-1;j++){
      const [a,h]=curve[j],[b,k]=curve[j+1]
      const point=(x,y,z)=>at(q(x,z),y)
      const p=point(a,h,d),r=point(b,k,d),i=point(a,h,back),t=point(b,k,back)
      m.quad(p,r,point(b,head(b),d),point(a,head(a),d),stone,T.ashlar,.331,.277)
      m.quad(p,i,t,r,shadow,T.ashlar,.273,.176)
      n.quad(i,t,point(b,head(b),back),point(a,head(a),back),stone,T.ashlar,.331,.277)
    }
  }
}

// Carry the whole assembly on a single limestone ledge. Its corbels
// never reach the window heads, including at the top fire landing.
function shelf(tile,w,s,a,lime){
  const {q,u}=w,{wing,back,low,legs,post}=s
  const l=Math.min(s.l,wing?.l??s.l)-.061,r=Math.max(s.r,wing?.r??s.r)+.061,d=s.d+.037
  const m=tile.base,n=tile.near,x=(l+r)/2,foot=low-.115
  m.wall(q(l,d),q(r,d),foot,low-foot,a.trim,T.ashlar)
  m.flat(q(x,d/2),u,foot,r-l,d,lime,T.ashlar)
  m.flat(q(x,d/2),u,low,r-l,d,a.trim,T.ashlar)
  for(const end of [l,r])m.wall(q(end),q(end,d),foot,low-foot,lime,T.ashlar)
  for(const start of legs){
    const x=start+post/2
    m.tri(at(q(x),foot-.237),at(q(x),foot),at(q(x,d-.093),foot),lime,T.ashlar)
  }
  if(!wing)return
  const {l:b,r:c,d:z,h,right}=wing,cap=h-.158,edge=right?c:b
  m.wall(q(b,z),q(c,z),low,cap-low,lime,T.ashlar)
  m.wall(q(b,z),q(c,z),cap,h-cap,a.trim,T.ashlar)
  m.wall(q(c,back),q(b,back),low,h-low,lime,T.ashlar)
  m.wall(q(edge,back),q(edge,z),low,h-low,lime,T.ashlar)
  m.flat(q((b+c)/2,(z+back)/2),u,h,c-b,z-back,a.trim,T.ashlar)
  n.panel(q((b+c)/2,z+.017),u,cap-.339,c-b-.178,.231,a.ink,T.fret,Math.round((c-b)/.319),1)
}

export function screenAboveYard(tile,f,a,w){
  const s=yardScreen(f,a,w)
  if(!s)return
  const {l,r,low,sill,post,step,legs,back,d,height,head,cold,timber}=s
  const {q,u}=w,m=tile.base,n=tile.near,width=r-l,x=(l+r)/2
  const lime=scale(a.trim,.878),shade=scale(lime,.719)
  const trim=timber?a.ink:a.trim,tex=timber?T.woodwork:T.ashlar
  shelf(tile,w,s,a,lime)
  m.wall(q(l,d),q(r,d),low,sill-low,lime,T.ashlar)
  m.wall(q(r,back),q(l,back),low,sill-low,lime,T.ashlar)
  for(const end of [l,r])m.wall(q(end,back),q(end,d),low,sill-low,lime,T.ashlar)
  m.flat(q(x,(d+back)/2),u,sill,width,d-back,trim,tex)
  n.panel(q(x,d+.012),u,sill-.163,width,.147,a.ink,cold?T.woodwork:T.fret,Math.ceil(width/.237),1)
  const point=(x,z,y)=>at(q(x,z),y)
  for(const start of legs){
    const end=start+post
    for(const z of [d,back])m.quad(point(start,z,sill),point(end,z,sill),
      point(end,z,head(end)),point(start,z,head(start)),trim,tex,.143,.794)
    for(const x of [start,end])m.wall(q(x,back),q(x,d),sill,head(x)-sill,trim,tex)
    if(!timber)n.panel(q(start+post/2,d+.014),u,s.spring-.091,post+.123,.099,a.trim,T.ashlar)
    if(start===l)continue
    const left=start-step+post
    if(!timber)arch(tile,w,s,left,lime)
    else{
      const run=step-post,centre=(left+start)/2
      m.panel(q(centre,d-.053),u,sill,run,.487,a.ink,T.screen,Math.round(run/.226),2)
      n.panel(q(centre,d-.034),u,sill+.482,run,.078,trim,T.woodwork)
      for(const sign of [-1,1]){
        const x=sign>0?left:start,b=x+sign*run*.227
        m.tri(point(x,d,head(x)-.51),point(b,d,head(b)),point(x,d,head(x)),a.ink,T.woodwork)
      }
    }
  }
  const lid=(x,z)=>point(x,z,height(x,z)),beam=(x,z)=>point(x,z,head(x))
  const nY=1/Math.hypot(1,s.slope,s.skew),component=i=>nY*(s.slope*w.out[i]-s.skew*u[i])
  m.quad(lid(l,back),lid(r,back),lid(r,d),lid(l,d),trim,tex,width,d-back,[component(0),nY,component(1)])
  m.quad(beam(l,d),beam(r,d),beam(r,back),beam(l,back),shade,tex,width,d-back)
  for(const z of [back,d])m.quad(beam(l,z),beam(r,z),lid(r,z),lid(l,z),trim,tex,width,.134)
  for(const x of [l,r])m.quad(beam(x,back),beam(x,d),lid(x,d),lid(x,back),trim,tex)
}

// Keep the same spring, crown and coping corners in the horizon.
// Three triangles follow the two sides of each arched opening.
export function yardOutline(f,a,frame,levels,blocks,origin,vertex,indices){
  if(!walkup(f,a,frame.roof))return
  const i=yardWall(f)
  if(i<0)return
  const w=outsideWall(f,i,levels,blocks),id=f.id+'/business'
  const s=yardScreen(f,a,{...w,...frame,store:blocks?.some(g=>g.kind==='point'&&g.id===id)})
  if(!s)return
  const {l,r,low,sill,post,step,legs,spring,crown,back,d,height,head,timber}=s
  const trim=timber?a.ink:a.trim
  const point=(x,y,z=d,c=trim)=>{
    const p=w.q(x,z)
    return vertex(p[0]-origin[0],y,p[1]-origin[1],c,78)
  }
  const face=(i,j,k,m)=>indices.push(i,j,k,k,m,i)
  const first=point(l,sill),last=point(r,sill),lime=scale(a.trim,.878)
  face(point(l,low,d,lime),point(r,low,d,lime),last,first)
  if(s.wing){
    const {l,r,h,d}=s.wing
    face(point(l,low,d,lime),point(r,low,d,lime),point(r,h,d,lime),point(l,h,d,lime))
  }
  let start,prev
  for(const x of legs){
    const end=x+post,i=point(x,head(x)),j=point(end,head(end))
    const left=x===l?first:point(x,sill),right=x===legs.at(-1)?last:point(end,sill)
    face(left,right,j,i)
    if(x===l)start=i
    else if(!timber){
      const p=x-step+post,b=point((x+p)/2,crown)
      indices.push(point(p,spring),b,prev,prev,b,i,b,point(x,spring),i)
    }
    prev=j
  }
  const topL=point(l,height(l,d)),topR=point(r,height(r,d))
  face(start,prev,topR,topL)
  face(topL,topR,point(r,height(r,back),back),point(l,height(l,back),back))
}
