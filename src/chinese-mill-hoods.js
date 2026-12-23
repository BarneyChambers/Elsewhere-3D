import {at,clamp,dot,intersection,scale,segDist2,street,sub,width} from './geo.js'
import {T} from './surfaces.js'
import {awningBlocked} from './chinese-eaves.js'
import {millBuilding} from './chinese-mill-ends.js'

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

// A receiving shutter occupies a whole bay even where the stock door
// is narrower. Leave room for its steel awning, struts and display.
function reserved(w,l,r){
  const {front,mid,len,cols,bay,dock}=w
  const overlap=(x,b)=>l<x+b&&r>x-b
  if(front){
    // A company with a bespoke display records its actual awning after
    // the windows have been drawn. Use its final centre and span.
    const sign=w.factory&&w.door?.awning
    if(sign){
      const x=dot(sub(sign.p,w.q(0)),w.u)
      if(overlap(x,sign.span*.5+.209))return true
    }else{
      const half=Math.min(6.41,len-.62)*.5+.22
      if(overlap(clamp(mid,half,len-half),half))return true
    }
  }
  if(bay&&overlap(mid+bay.offset,bay.w*.5+.49))return true
  const dx=len/cols
  if(dock&&l<dock.last*dx+.317&&r>dock.first*dx-.317)return true
  return w.glazing.piers?.some(p=>overlap(p.x,p.half+.036))||false
}

// Leave the entire pedestrian opening clear on the uphill side and
// stay outside traffic, even on an oblique turn in a loading lane.
function clear(tile,w,s){
  const {l,r,h,depth}=s
  if(awningBlocked(tile,w,s))return false
  const a=w.q(l,depth*.5),b=w.q(r,depth*.5)
  for(const road of tile.paths){
    if(!street(road.tags)||road.tags.bridge||road.tags.tunnel)continue
    const clearance=(width(road.tags)*.5+depth*.5+.269)**2
    for(let i=1;i<road.p.length;i++){
      const p=road.p[i-1],q=road.p[i]
      if(segDist2(p,a,b)<clearance||segDist2(q,a,b)<clearance||
        segDist2(a,p,q)<clearance||segDist2(b,p,q)<clearance||intersection(a,b,p,q))return false
    }
  }
  const steps=Math.ceil((r-l)/.87)
  for(let j=0;j<=steps;j++){
    const x=l+(r-l)*j/steps
    const high=Math.max(tile.h(w.q(x,0)),tile.h(w.q(x,depth*.5)),tile.h(w.q(x,depth)))
    if(high>h-.604-2.234)return false
  }
  return true
}

function hood(tile,a,w,s){
  const {l,r,h,depth:d,bend,seam}=s,{q,u,out}=w,m=tile.base,n=tile.near
  const flip=u[0]*out[1]<u[1]*out[0]
  const left=flip?r:l,right=flip?l:r,axis=flip?[-u[0],-u[1]]:u
  const shed=seam?a.roof:scale(a.edge,1.13)
  const steel=scale(a.edge,.68),lip=seam?a.ink:a.roof
  const front=h-(bend?.251:.213),bottom=front-(bend?.163:.192)
  const p=(x,z,b)=>at(q(x,z),b)
  const row=(z,b)=>[p(left,z,b),p(right,z,b)]
  const [i,j]=row(0,h),[k,g]=row(d,front),[o,t]=row(d,bottom),[b,c]=row(0,h-.098)
  const width=r-l
  if(bend){
    const [a,b]=row(d*.667,h-.071)
    m.quad(j,i,a,b,shed,T.seam,width/2,d*.667)
    m.quad(b,a,k,g,shed,T.seam,width/2,d*.333,null,0,d*.667)
    m.tri(i,k,a,shed,T.metal)
    m.tri(j,b,g,shed,T.metal)
  }else m.quad(j,i,k,g,shed,T.seam,width/2,d)
  m.quad(i,b,o,k,shed,T.metal)
  m.quad(j,g,t,c,shed,T.metal)
  m.quad(b,c,t,o,steel,T.metal,width/2,d)
  m.quad(o,t,g,k,lip,T.enamel,width/2,.094)
  n.panel(q((l+r)*.5,d+.009),axis,bottom+.023,width,.047,a.trim,T.metal)
  // The gussets finish on the pitched underside. Fit the middle one
  // over the joint between panes, including when one pane is boarded.
  const arm=d*.811,seat=h-.098+(bottom-h+.098)*.811
  for(const x of s.posts){
    n.tri(p(x,0,h-.604),p(x,arm,seat),p(x,0,h-.098),a.edge,T.metal)
    n.quad(p(x-.067,0,h-.604),p(x+.067,0,h-.604),
      p(x+.038,arm,seat),p(x-.038,arm,seat),steel,T.metal)
  }
}

function fit(tile,a,w){
  const {windows,gap,len,cols}=w,dx=len/cols
  const {frozen,mountain,port,humid}=a.city,cold=frozen||mountain
  const seam=a.tex!==T.brick
  const pair=seam&&!cold&&(a.block>>>7)%4!==1
  const bend=!cold&&(a.tex===T.seam||port||(a.block>>>11)%2===1)
  const depth=Math.min(gap-.104,cold?.626:port||humid?.931:pair?.817:.741)
  const h=Math.min(w.y+2.943,w.top-.456)
  if(depth<.433||h<w.y+2.84)return
  const available=o=>o&&!o.level&&!o.retail&&o.w>1.04&&o.base+o.h+.714<h&&
    w.glazing.levels[0].some(c=>!c.door&&c.x===o.x&&c.w===o.w)
  const attempt=(first,last)=>{
    const width=Math.min((dx-first.w)*.5-.312,pair?.547:.417)
    if(width<.216)return false
    const l=first.x-first.w*.5-width,r=last.x+last.w*.5+width
    if(l<.459||r>len-.459||reserved(w,l,r))return false
    const posts=first===last?[l+.146,r-.146]:[l+.146,(first.x+last.x)*.5,r-.146]
    const s={l,r,h,depth,posts,bend,seam}
    if(!clear(tile,w,s))return false
    hood(tile,a,w,s)
    return true
  }
  for(let i=0;i<windows.length;i++){
    const first=windows[i],next=windows[i+1]
    if(!available(first))continue
    if(pair&&!(first.k%2)&&available(next)&&next.k===first.k+1&&attempt(first,next))i++
    else attempt(first,first)
  }
}

// Deferring the group lets late trees, sign panels and service poles
// take priority in both normal generation and the near replay pass.
export function millHoods(tile,f,a,w){
  if(!millBuilding(f,a)||!w.out||!w.glazing?.levels?.[0]||!tile.h)return false
  if(!w.store&&w.gap>.54&&w.windows.length){
    ;(tile.exteriorDetails??=[]).push(t=>fit(t,a,w))
  }
  return true
}
