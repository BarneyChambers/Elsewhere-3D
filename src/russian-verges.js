import {at,dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {sweptCottage,sweptEnds} from './russian-eaves.js'

export const timberHome=q=>q?.region==='ru'&&q.district==='timber'&&(q.form==='cottage'||q.form==='court')

// Painted frame houses and hewn logs share a workshop's carving pattern.
// Retain the stone or brick of older houses inherited by a timber street.
const enamel=[0x2b6467,0x305f86,0x46604e,0x7e4030,0x2c495f,0x1e615e]
const dry=[0x744929,0x634732,0x875635,0x876948,0x99613d]
export function timberPaint(block,seed){
  return enamel[((block>>>10)+(seed>>>19)%3)%enamel.length]
}
export function joinery(a,d){
  const {block,seed}=a
  const log=d?.structure==='log',frame=log||a.tex===T.siding
  const plain=!frame&&d?.ornament!=='fret'
  const pattern=((block>>>5)+(seed%5?0:1))%4
  const paint=timberPaint(block,seed)
  const stock=log&&!d.renovated&&seed%4!==1?dry[(seed>>>9)%dry.length]:a.c
  const pale=scale(a.trim,1.067-(d?.wear??.22)*.118)
  return {pattern,log,plain,crest:(seed>>>7)%4,paint,pale,stock,dark:scale(paint,.576)}
}

// Only extend a real, exposed gable. A folded roof may divide one wall
// between two pitched wings. An internal valley has no street verge.
export function verges(w,roof,a){
  const ends=[]
  if(!roof?.rise||roof.shell||roof.main||w.gap<=.581)return ends
  const start=w.q(0)
  for(const part of roof.parts||[roof]){
    if(part.inset||part.rise<1.14||part.depth<3.8)continue
    const [b,c,d,e]=part.ps
    for(const [p,r] of [[b,e],[c,d]]){
      const l=sub(p,start),h=sub(r,start)
      if(Math.abs(dot(w.out,l))>.012||Math.abs(dot(w.out,h))>.012)continue
      const x=dot(l,w.u),y=dot(h,w.u)
      if(Math.min(x,y)<-.013||Math.max(x,y)>w.len+.013)continue
      const span=Math.abs(y-x),mid=(x+y)*.5
      const depth=Math.min(w.gap*.422,.417+.043*a.variant)
      const lift=part.rise>1.94?.39+.091*((a.block>>>8)%4):.12
      ends.push({span,mid,depth,rise:part.rise,lift})
    }
  }
  return ends
}

// Trace the projecting roof edge at both distances. Keep the sloping cap,
// pale bargeboards and finial in the panorama, with the soffit in town.
function outline(w,g,top,t,face,put){
  const {span,rise,mid,depth,lift}=g
  const q=(x,h,d)=>at(w.q(x,d),top+h)
  // Two painted surfaces meet at the ridge. Each keeps its own colour
  // but both slopes share the ridge corners in the horizon mesh.
  const peak=q(mid,rise+.077,depth)
  const apex=put(peak,t.dark),back=put(q(mid,rise+.077,0),t.dark)
  const front=put(peak,t.pale),base=put(q(mid,rise-.142,depth),t.pale)
  for(const s of [-1,1]){
    const x=mid+s*(span*.5-.024)
    const end=q(x,.077,depth)
    face(put(q(x,.077,0),t.dark),put(end,t.dark),apex,back,t.dark,T.seam)
    face(put(q(x,-.142,depth),t.pale),base,front,put(end,t.pale),t.pale,T.woodwork)
  }
  const h=rise+lift
  const tip=(x,y)=>put(q(mid+x,y,depth+.041),t.paint)
  face(tip(-.092,rise-.33),tip(.092,rise-.33),tip(.056,h),tip(-.056,h),t.paint,T.wood)
}

export function timberOutline(w,roof,a,top,origin,vertex,indices){
  const t=joinery(a)
  const put=(p,c)=>vertex(p[0]-origin[0],p[1],p[2]-origin[1],c,78)
  const face=(i,j,k,l)=>indices.push(i,j,k,k,l,i)
  if(sweptCottage(a,roof))return sweptEnds(w,roof,a,t,top,put,face)
  for(const g of verges(w,roof,a))outline(w,g,top,t,face,put)
}

// A radiating fan is cut from boards below the ridge. Its lower edge is
// above the original vent, whose opening remains between the two stiles.
function fan(n,w,g,t){
  const {depth,mid,rise,span}=g
  const radius=Math.min(rise*.224,span*.126,.978),z=depth-.128
  const y=w.top+rise-radius*Math.hypot(1,2*rise/span)-.154
  if(y<w.top+rise*.27+.822)return
  const point=(a,r,d=0)=>at(w.q(mid+Math.cos(a)*r,z+d),y+Math.sin(a)*r)
  const rays=t.pattern%2?9:13
  const inc=Math.PI/rays
  for(let i=0;i<rays;i++){
    const a=inc*i
    n.quad(point(a,.079),point(a,radius),point(a+inc,radius),point(a+inc,.079),
      i%2?t.paint:t.pale,T.woodwork,.113,.71)
  }
  n.box(w.q(mid,z*.5),y-.052,2*radius+.11,.091,z+.042,t.pale,T.woodwork,w.u,true)
  n.panel(w.q(mid,z+.025),w.u,y-.094,.192,.192,t.paint,T.woodwork)
}

// Tie boards and turned pendants give neighbouring gables different
// profiles. Each hanging piece starts on its own sloping bargeboard.
function pendants(n,w,g,t){
  const {mid,depth:d,span,rise}=g
  const limit=w.top+rise*.27+.74
  const y=w.top+rise,z=d-.069
  const spacing=Math.min(.673,span*.061)
  const tie=t.crest===2
  const count=t.crest===3?0:2
  const lift=tie?.67:.77
  const bottom=w.top+rise*lift
  if(tie){
    const reach=span*(1-lift)*.5
    n.box(w.q(mid,z),bottom,2*reach,.133,.14,t.paint,T.woodwork,w.u,true)
    n.panel(w.q(mid,z+.076),w.u,bottom-.178,2*reach,.181,t.pale,T.fret,Math.ceil(6*reach),1)
  }
  for(let i=-count;i<=count;i++){
    const x=mid+i*spacing
    const top=y-2*rise*Math.abs(i)*spacing/span-.055
    const end=tie?bottom+.09:Math.max(limit,top-(i===0?.974:Math.abs(i)===1?.737:.536))
    if(top-end<.224)continue
    n.box(w.q(x,z),end,.122,top-end,.104,t.pale,T.woodwork,w.u,true)
    const p=(a,h)=>at(w.q(x+a,z+.062),end+h)
    if(!tie)n.quad(p(-.121,.058),p(0,-.159),p(.121,.058),p(0,.243),t.paint,T.woodwork)
  }
}

export function timberVerge(tile,w,g,t){
  const {depth:d,rise,span,mid,lift}=g
  const m=tile.base,n=tile.near,{q,u,top}=w
  outline(w,g,top,t,(a,b,c,d,colour,mat)=>m.quad(a,b,c,d,colour,mat,span*.22,.17),p=>p)
  for(const s of [-1,1]){
    const x=mid+s*(span*.5-.024)
    const point=(a,b,z)=>at(q(a,z),top+(a===mid?rise:0)+b)
    m.quad(point(x,-.142,.013),point(mid,-.142,.013),point(mid,-.142,d),point(x,-.142,d),t.dark,T.wood,span*.19,.24)
    m.quad(point(x,-.337,d),point(mid,-.337,d),point(mid,-.142,d),point(x,-.142,d),t.pale,T.lace,Math.ceil(span*1.88),1)
    n.quad(point(x,-.079,d+.016),point(mid,-.079,d+.016),point(mid,-.024,d+.016),point(x,-.024,d+.016),
      t.paint,T.woodwork,span*.19,.063)
    n.wall(q(x,.008),q(x,d),top-.142,.219,t.dark,T.wood)
  }
  const h=top+rise+lift
  n.box(q(mid,d-.014),h-lift-.318,.144,lift+.317,.11,t.paint,T.wood,u,true)
  n.panel(q(mid,d+.056),u,h-.128,.187,.096,t.pale,T.woodwork)
  if(lift>.23){
    const p=(x,y)=>at(q(mid+x,d+.065),h+y)
    n.quad(p(-.129,-.25),p(0,-.403),p(.129,-.25),p(0,-.098),t.pale,T.woodwork)
  }
  if(rise<1.35||span<=4)return
  const bottom=top+rise*.27
  for(const side of [-1,1])m.panel(q(mid+side*.461,.108),u,bottom,.111,.555,t.pale,T.woodwork)
  m.panel(q(mid,.118),u,bottom-.074,1.216,.116,t.pale,T.woodwork)
  m.panel(q(mid,.118),u,bottom+.528,1.196,.107,t.pale,T.woodwork)
  if(rise>2.18){
    if(t.crest===0)fan(n,w,g,t)
    else pendants(n,w,g,t)
  }
}
