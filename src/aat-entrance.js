import {entrancePlan} from '../Elsewhere/src/entrance.js'
import {at,hash,roll,scale} from './geo.js'
import {Batch,T} from './mesh.js'
import {doorHandle,doorHeight} from './interaction.js'
import {clearance} from './aat-facades.js'

const brass=0xc89851,iron=0x363938,sides=[-1,1]
const woods={panel:0x784634,studded:0x60361e,louver:0x407067,grille:0x864f2f,modern:0x455c68}

// Hinge-local geometry, shared across instances. Rails and stiles form the
// actual leaf. In particular there is no solid slab behind the vent blades.
export function entranceLeaf(kind){
  const m=new Batch(),u=[1,0],w=1.42,c=w/2,wood=woods[kind],dark=scale(wood,.7)
  const box=(x,y,b,h,d,tone=wood,z=0,t=T.woodwork)=>m.box([x,z],y,b,h,d,tone,t,u,true)
  const door={a:[0,0],out:[0,1],u,y:0,w}
  const studded=kind==='studded',modern=kind==='modern'
  box(.084,.016,.168,doorHeight-.016,.087)
  box(w-.084,.016,.168,doorHeight-.016,.087)
  for(const [y,h] of [[.016,.183],[1.043,.201],[2.198,doorHeight-2.198]])
    box(c,y,w-.336,h,.086)
  box(c,0,w-.014,.03,.096,iron,0,T.solid)
  box(c,.199,.086,.844,.076)
  for(const s of sides)box(c+s*.2925,.199,.499,.844,.048,dark)
  if(kind==='louver'){
    for(let i=0;i<12;i++){
      const y=1.25+i*.078
      // Sloping, overlapping rain baffles, mitred into both stiles.
      for(const t of [0,.012])
        m.quad([.168,y+t,.052],[1.252,y+t,.052],[1.252,y+t+.071,-.052],[.168,y+t+.071,-.052],i%2?wood:dark,T.woodwork)
      box(c,y,1.084,.012,.009,wood,.052)
    }
  }else if(kind==='grille'){
    for(let i=1;i<9;i++)box(.168+i*1.084/9,1.244,.032,.954,.036)
    for(const y of [1.346,1.58,1.793,2.064])box(c,y,1.084,.025,.056,dark)
  }else if(studded){
    for(let i=0;i<6;i++)box(.168+(i+.5)*1.084/6,1.244,.18065,.954,.06,i%2?wood:dark)
  }else{
    const div=modern?3:2,b=1.084/div
    for(let i=0;i<div;i++){
      box(.168+(i+.5)*b,1.244,b,.954,.037,modern?0x647780:dark,0,modern?T.frosted:T.woodwork)
      if(i)box(.168+i*b,1.244,.056,.954,.072)
    }
  }
  for(const s of sides){
    for(const a of [.225,1.085,2.072]){
      m.pole([.018,.05*s],a,.127,.019,iron,T.metal,6)
      box(studded?.231:.061,a+.033,studded?.422:.085,.059,.019,iron,.049*s,T.metal)
    }
    if(studded){
      for(const y of [.463,.874,1.81])for(const x of [.294,.568,.852,1.126])
        m.beam([x,y,s*.021],[x,y,s*.074],.043,brass,T.brass,7,.023,true)
    }
    if(modern)box(c,.032,w-.06,.15,.013,0xb3b9b2,.047*s,T.metal)
    const {p:[x,v],y}=doorHandle(door,0,s),pivot=x+.066
    box(pivot,y-.156,.089,.23,.018,brass,.051*s,T.brass)
    m.panel([pivot,s*.061],u,y-.114,.012,.033,iron)
    m.beam([pivot,y,s*.06],[pivot,y,v],.031,brass,T.brass,6,.023)
    m.beam([pivot+.016,y,v],[x-.085,y,v],.023,0xe0b570,T.brass,6,.018,true)
  }
  return m.bake()
}

// Trace the outer edge of the existing portal. The spring line and the
// quantised course count match aat-facades, including short storeys.
function arch(n,w,d,seed,radius,ink){
  const {q,mid:x,y,dy,dw}=w,half=dw/2+.061
  const rise=Math.min(.493+roll(seed,12)*.214,dy-.276-2.545)
  const fan=d.portal==='fanlight',point=d.portal==='pointed'
  const count=fan?10:point?8:9,r=(half*half+rise*rise)/(2*rise),a=Math.asin(half/r)
  const p=(i,offset)=>{
    const t=2*i/count-1
    const dx=point?t*(1.42-.42*Math.abs(t)):fan?Math.sin(t*Math.PI*.5):Math.sin(t*a)*r/half
    const h=point?1-.76*Math.abs(t)-.24*t*t:fan?Math.cos(t*Math.PI*.5):1-(1-Math.cos(t*a))*r/rise
    return at(q(x+dx*(radius-offset),fan?.27:.295),y+2.545+h*(rise-offset))
  }
  for(let i=0;i<count;i++)n.quad(p(i,0),p(i+1,0),p(i+1,.033),p(i,.033),ink,T.wood)
  if(d.portal==='segmental'){
    const h=y+2.545+rise
    const corners=[[-.076,-.131],[.076,-.131],[.118,.042],[-.118,.042]]
    const v=(i,z)=>at(q(x+corners[i][0],z),h+corners[i][1])
    n.quad(v(0,.351),v(1,.351),v(2,.351),v(3,.351),0xd7bc90,T.ashlar)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      n.quad(v(i,.28),v(j,.28),v(j,.351),v(i,.351),0xab906c,T.ashlar)
    }
  }
}

function rainHood(n,w,d,seed,radius,ink){
  const {q,u,y,mid:x}=w,existing=d.portal==='canopy'
  const depth=existing?.72+roll(seed,16)*.337:.635+roll(seed,19)*.23
  const high=existing?2.712:2.796,low=existing?2.49:2.632
  const p=(s,z,h)=>at(q(x+s*radius,z),y+h)
  const plane=(offset,tone,t)=>n.quad(p(-1,depth,low-offset),p(1,depth,low-offset),
    p(1,.012,high-offset),p(-1,.012,high-offset),tone,t)
  if(!existing){
    plane(0,0x627671,T.seam)
    n.box(q(x,depth),y+low-.077,2*radius,.079,.044,ink,T.wood,u,true)
    for(const s of sides)n.beam(p(s,.042,2.253),p(s,depth-.067,low-.053),.044,ink,T.wood,4)
  }
  plane(.052,ink,T.woodwork)
  for(const s of sides)n.quad(p(s,.012,high),p(s,depth,low),p(s,depth,low-.054),p(s,.012,high-.054),ink,T.wood)
  // Pierced fringe with spaces for daylight below the leading edge.
  const count=d.renovated?5:9
  for(let i=0;i<count;i++){
    const dx=(2*i+1-count)*radius/count
    n.tri(at(q(x+dx-.068,depth),y+low-.045),at(q(x+dx+.068,depth),y+low-.045),
      at(q(x+dx,depth+.026),y+low-.113),brass,T.brass)
  }
}

export function entranceDetail(tile,f,d,style,w,holes=[]){
  const {q,u,y,dy,mid:x,dw,len,windows}=w
  const a=entrancePlan(d)
  if(!a||!w.front||w.store||w.bay||w.dock||dy<2.9||w.top-y<2.9||!clearance(tile,f,w))return
  const half=dw/2+.061,radius=Math.min(half+.18,x-.01,len-x-.01)
  if(radius<half+.102||holes.some(h=>!h.door&&Math.abs(h.x-x)<h.w/2+radius))return
  const seed=hash(f.id+'/aat/'+w.index,tile.seed)
  const n=tile.near,ink=scale(style.trim,.64+.18*roll(seed,10)),stone=a.bands>0
  const count=a.bands||1,width=.154/count,tex=stone?T.ashlar:T.wood
  for(let j=0;j<count;j++){
    const z=.22+j*.023,offset=dw/2+.022+(j+.5)*width
    for(const s of sides){
      n.box(q(x+s*offset,z-j*.0115),y+.012,width-.005,2.523,.053+j*.023,ink,tex,u)
      n.panel(q(x+s*(offset+width*.21),z+.029),u,y+.016,.013,2.518,style.trim,tex)
    }
  }
  if(stone){
    // Indian lintel block. Keep the numbered fascia below it exposed.
    n.box(q(x,.283),y+2.553,.274,.137,.091,style.trim,T.ashlar,u,true)
    n.beam(at(q(x,.324),y+2.619),at(q(x,.362),y+2.619),.063,ink,T.ashlar,8,.043,true)
  }
  if(a.curved)arch(n,w,d,seed,radius,ink)
  if(a.shade){
    n.box(q(x,d.portal==='canopy'?.23:.312),y+2.547,1.781,.06,.061,style.trim,T.wood,u,true)
    rainHood(n,w,d,seed,radius,ink)
  }
  // External high-level sun fins for the nearest bare residential light.
  // Respect the actual cuts and skip existing shutters, screens and shops.
  if(!['sash','casement','plain'].includes(d.window))return
  let win
  for(const h of windows)if(!h.level&&!h.retail&&h.w>.56&&Math.abs(h.x-x)>h.w/2+1.14&&
    (!win||Math.abs(h.x-x)<Math.abs(win.x-x)))win=h
  if(!win)return
  const head=win.base+win.h
  if(head+.204>y+dy-.214)return
  for(const s of sides)n.box(q(win.x+s*(win.w/2-.031),.19),head+.026,.035,.175,.38,ink,T.metal,u)
  for(let i=0;i<3;i++){
    const z=.103+i*.121,b=head+.188-i*.027
    const p=(s,t)=>at(q(win.x+s*win.w/2,z+t*.058),b-t*.031)
    n.quad(p(-1,1),p(1,1),p(1,-1),p(-1,-1),style.trim,T.woodwork)
  }
}
