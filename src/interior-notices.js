import {at,basis} from './geo.js'
import {T} from './surfaces.js'
import {captionUV} from './ticket-captions.js'

// Join four strips on the old sheet's plane. A fallen sheet is read
// from above, with the foot nearest the viewer, so the type stays upright.
export function interiorNotice(m,p,u,y,w,h,stock,flat=false){
  const title=m.words?.('EVACUATION')
  const signal=m.words?.('FOLLOW THE SIGNAL')
  const radio=m.words?.('EMERGENCY RADIO')
  if(!title||!signal||!radio){
    if(m.words)m.unprinted=true
    if(flat)return m.flat(p,u,y,w,h,stock,T.paper)
    return m.panel(p,u,y,w,h,stock,T.paper)
  }

  const q=basis(p,u)
  const point=flat?(x,b)=>at(q(x,h*.5-b),y):(x,b)=>at(q(x,0),y+b)
  const strip=(bottom,top,cell)=>{
    const a=point(-w*.5,bottom),b=point(w*.5,bottom),c=point(w*.5,top),d=point(-w*.5,top)
    if(!cell)return m.quad(a,b,c,d,stock,T.paper)
    const [s,t,x,z]=captionUV(cell)
    m.quad(a,b,c,d,0xffffff,T.sign,s,t,null,x,z)
  }
  const head=h-Math.min(h*.24,w/title.aspect)
  const body=head-Math.min(h*.16,w/signal.aspect)
  const foot=Math.min(h*.15,w/radio.aspect)
  strip(0,foot,radio)
  strip(foot,body)
  strip(body,head,signal)
  strip(head,h,title)
}
