import {at,clamp,dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'

// The high fixed panes are part of the sealed factory wall. Fit their
// sills around the actual number board and the company's raised emblem.
// The glass cuts at walking height are untouched.
export function highLightSpan(w,x,span,low){
  const {factory,number,store,title,mid,len,y,bay,top}=w
  if(!factory&&(!number||store||!title||len<4.95||w.gap<.55))return span
  const b=y+(bay?2.82:2.573),h=Math.min(top-b-.048,.94)
  if(!factory&&(h<.383||top<=b+h+1.24||b+h+1.002<low-.14))return span
  const half=Math.min(6.41,len-.62)*.5+.22
  const centre=factory?mid:clamp(mid,half,len-half)
  return Math.min(span,2*(Math.abs(x-centre)-(factory?2.157:1.265)))
}

// A pierced parapet hides the feet of a workshop roof. Its entire depth
// is outside the roof deck. On a north-light or vaulted end leave every
// rake, fan bank and clerestory clear. The tall side of a skillion has a
// separate row of louvres that also needs the full width.
export function screenRun(f,w,frame){
  const {roof,q,u,out,len}=w
  if(w.index!==0||len<10.76||roof.parts)return
  if(roof.rise){
    if(!roof.shell||Math.abs(dot(u,roof.u))<.997)return
    if(roof.shell.shape==='skillion'&&Math.abs(dot(sub(roof.ps[3],q(0)),out))<.011)return
  }
  const {old,high,metal}=frame
  const span=clamp(len*(old?.392:metal?.302:.354),6.29,11.73)
  // A low company hall has its emblem on the canopy. Put the screened
  // shoulders on either side of the sign instead of behind the lettering.
  if(!roof.rise&&!high&&f.tags.building==='industrial'){
    if(len<17.32)return
    const side=clamp(len*.16,2.82,5.427)
    return [[1.074,1.074+side],[len-1.074-side,len-1.074]]
  }
  return [[(len-span)*.5,(len+span)*.5]]
}

// The pierced squares have real openings. Keep the web inside the
// frame section, with four contact points on the arrises of each bay.
// Use the ordinary mesh so the pattern persists across the whole lane.
function web(m,q,l,r,d,b,t,c,metal,index){
  const x=(l+r)*.5,y=(b+t)*.5
  const p=(u,h)=>at(q(u,d),h)
  if(metal){
    const w=(t-b)*.129
    if(index%2)m.quad(p(l,t-w),p(r,b),p(r,b+w),p(l,t),c,T.metal)
    else m.quad(p(l,b),p(r,t-w),p(r,t),p(l,b+w),c,T.metal)
    return
  }
  const ring=(dx,dy)=>[p(l+dx,y),p(x,t-dy),p(r-dx,y),p(x,b+dy)]
  const outer=ring(0,0),inside=ring((r-l)*.119,(t-b)*.124)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    m.quad(outer[i],outer[j],inside[j],inside[i],c,T.slab)
  }
}

// A solid bay left between the existing high windows can carry an
// exhaust grille. The dock need not be in the middle of an even wall.
export function exhaustSlot(w){
  const {front,mid,len,cols,dock,windows,top,y}=w
  if(!windows?.length||!cols||w.bay||w.store||w.factory||!front&&!dock||top-y<6.228)return
  if(front&&(!w.title||!w.number))return
  const dx=len/cols,x=front?mid:(dock.first+dock.last)*.5*dx
  let space=Math.min(x,len-x,2.832)
  const low=top-2.296
  for(const o of windows){
    if(o.level||o.retail)return
    if(front&&Math.abs(o.x-mid)-o.w*.5<1.096)continue
    const span=Math.min(dx-.659,o.w+.78)
    if(span<.89)continue
    const width=front&&w.glazing?.levels?.[0]?highLightSpan(w,o.x,span,low):span
    if(width>=.74)space=Math.min(space,Math.abs(x-o.x)-width*.5)
  }
  const b=Math.max(low+.217,y+(front?4.728:3.727)),t=top-.944
  if(space<1.076||t-b<.696)return
  return {x,span:2*(space-.179),b,t}
}

function exhaust(tile,a,w,frame,{x,span,b,t},crowned){
  const {q,u}=w,m=tile.base,n=tile.near
  const {old,metal}=frame,l=x-span*.5,r=x+span*.5
  const trim=metal?a.trim:frame.body,ink=old?0x304c43:scale(a.edge,.533)
  const count=Math.max(2,Math.round(span/(metal?1.43:1.061))),dx=span/count
  // The deep grille sits over the existing concrete pilasters, which
  // may pass through its centre line. Its short returns meet the wall.
  const shell=.236,face=.293,lip=.412
  m.panel(q(x,shell),u,b,span,t-b,ink,T.louver,span/1.752,(t-b)/.963)
  for(const h of [b-.062,t-.054])m.panel(q(x,face),u,h,span+.096,.116,trim,T.slab)
  const cap=frame.cap
  m.flat(q(x,lip*.5),u,t+.126,span+.216,lip,cap,T.seam,span*.5,.206)
  m.panel(q(x,lip),u,t+.062,span+.216,.064,cap,T.enamel)
  for(let i=0;i<=count;i++){
    const p=l+i*dx
    m.panel(q(p,face),u,b+.054,.096,t-b-.108,trim,T.slab)
    if(!crowned&&i<count)web(m,q,p+.048,p+dx-.048,face,b+.054,t-.054,trim,metal,i)
  }
  for(const p of [l-.048,r+.048])n.wall(q(p),q(p,face),b-.062,t-b+.124,trim,T.slab)
  for(const p of [l-.108,r+.108])n.wall(q(p),q(p,lip),t+.062,.064,cap,T.metal)
  const soffit=(left,right,z,h,c)=>{
    const p=(x,d)=>at(q(x,d),h)
    n.quad(p(left,z),p(left,0),p(right,0),p(right,z),c,T.slab,1,1,[0,-1,0])
  }
  soffit(l-.048,r+.048,face,b-.062,trim)
  soffit(l-.108,r+.108,lip,t+.062,cap)
}

export function millScreens(f,a,w,frame,tile,far){
  const runs=screenRun(f,w,frame)
  if(tile&&frame.high){
    const slot=exhaustSlot(w)
    if(slot)exhaust(tile,a,w,frame,slot,!!runs)
  }
  if(!runs)return
  const {top,q,u}=w,{old,metal,cap,body}=frame
  const m=tile?.base,n=tile?.near
  const colour=metal?a.trim:body
  const row=(l,r,z,b,t,c,skin)=>{
    if(tile)m.wall(q(l,z),q(r,z),b,t-b,c,skin)
    else{
      const v=(x,y)=>far.point(q(x,z),y,c)
      far.face(v(l,b),v(r,b),v(r,t),v(l,t))
    }
  }
  const block=(l,r,z,b,t,c,skin=T.slab,betweenPosts=false)=>{
    const back=.046
    row(l,r,z,b,t,c,skin)
    if(!tile){
      if(!far.far){
        const v=(x,d)=>far.point(q(x,d),t,c)
        far.face(v(l,z),v(r,z),v(r,back),v(l,back))
      }
      return
    }
    m.flat(q((l+r)*.5,(back+z)*.5),u,t,r-l,z-back,c,skin)
    m.wall(q(r,back),q(l,back),b,t-b,c,skin)
    if(!betweenPosts)for(const x of [l,r])n.wall(q(x,back),q(x,z),b,t-b,c,skin)
    const p=(x,d)=>at(q(x,d),b)
    n.quad(p(l,z),p(l,back),p(r,back),p(r,z),c,skin,1,1,[0,-1,0])
  }
  for(const [l,r] of runs){
    const short=r-l<6
    const b=top+.257,t=b+(short?.711:old?1.053:metal?.906:1.176)
    const post=short?.281:old?.516:.393
    const raised=metal?.083:old?.443:.347
    // The first course rests on the existing folded beam.
    block(l,r,.352,top-.083,b,colour)
    block(l+post,r-post,.388,t,t+.214,cap,T.enamel,true)
    for(const x of [l,r-post]){
      block(x,x+post,.417,b,t+.214+raised,body,old?T.brick:T.precast)
      block(x-.091,x+post+.091,.494,t+.214+raised,t+.372+raised,cap,T.seam)
    }
    if(!tile&&far.far)continue
    const clear=r-l-2*post,count=Math.max(2,Math.round(clear/(metal?1.762:1.282))),dx=clear/count
    for(let j=0;j<count;j++){
      const x=l+post+j*dx
      if(j)row(x-.071,x+.071,.292,b,t,colour,T.slab)
      if(tile)web(m,q,x+(j?.071:0),x+dx-(j<count-1?.071:0),.292,b,t,colour,metal,j)
    }
  }
}
