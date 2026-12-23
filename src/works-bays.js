import {millHoods,highLightSpan} from './chinese-mill-hoods.js'
import {at,dot,scale} from './geo.js'
import {T} from './surfaces.js'

const dark=0x263c46,glass=0x6591a1,milk=0x95b3bc

// These high windows and ventilators sit in the sealed part of an
// industrial hall. The row below already contains breakable windows.
function lights(m,w,x,y,b,h,z,c){
  const {q,u}=w
  m.panel(q(x,z),u,y,b,h,dark,T.metal)
  const count=Math.max(2,Math.round(b/.88)),dx=(b-.062)/count
  for(let i=0;i<count;i++)
    m.panel(q(x-b*.5+.031+(i+.5)*dx,z+.013),u,y+.064,dx-.046,h-.119,i%3?c:scale(c,.813),T.frosted)
  m.panel(q(x,z+.025),u,y+h*.566,b,.051,dark,T.metal)
}

// The alternating stone headers are a segmental arch, not a rectangle
// printed over the window. Divide the clear opening with radial glazing bars.
function fan(m,w,x,y,b,h,z,c,arch){
  const {q}=w
  const pivot=at(q(x,z),y),n=b>3.8?10:8
  const point=(i,dr=0,d=0)=>{
    const t=Math.PI*i/n
    return at(q(x+Math.cos(t)*(b*.5+dr),z+d),y+Math.sin(t)*(h+dr))
  }
  for(let i=0;i<n;i++){
    m.tri(pivot,point(i),point(i+1),i%3?glass:milk,T.frosted)
    m.quad(point(i),point(i,.156,.062),point(i+1,.156,.062),point(i+1),i%3?arch:c,T.slab)
    if(i%2===1)m.beam(at(q(x,z+.031),y),point(i,0,.024),.045,dark,T.metal,4)
  }
}

// Soft fabric spans the steel end brackets with a sag in the middle.
// Never put a support into the loading apron or onto the traffic surface.
function shade(tile,a,w,x,y,b,depth,i){
  const {q,u}=w,m=tile.base,n=tile.near
  const d=depth-.053,c=i%3?a.trim:scale(a.ink,1.16)
  const end=t=>at(q(x+b*t,d),y-.385+.857*t*t)
  const back=t=>at(q(x+b*t,.08),y+.037)
  for(const l of [-.5,-.1667,.1667]){
    const r=l<-.2?-.1667:l>0?.5:.1667
    m.quad(back(l),back(r),end(r),end(l),c,T.cloth,b*.486,.53)
    n.beam(end(l),end(r),.035,a.edge,T.metal,4)
  }
  for(const side of [-.5,.5]){
    const p=x+b*side
    n.beam(end(side),at(q(p,.064),y-.64),.046,a.edge,T.metal,4)
    n.beam(end(side),back(side),.054,a.ink,T.metal,4)
  }
  n.panel(q(x,.071),u,y-.615,b*.86,.51,0x715037,T.screen,Math.floor(b/.217),2)
}

export function worksBays(tile,a,w,f){
  const {q,len,front,mid,windows,cols,u,gap,top,y}=w,m=tile.base,n=tile.near
  const dx=len/cols,ru=a.works==='ru',ar=a.works==='ar'
  const upper=top-y>5.329,mill=a.works==='zh'&&millHoods(tile,f,a,w)
  for(const {k,x,w:b,base,h,retail} of windows){
    if(retail)continue
    const head=base+h,span=Math.min(dx-.659,b+.78),side=front?Math.abs(x-mid)-b*.5:Infinity
    if(side<.442||span<.89)continue
    n.box(q(x,.12),base-.146,b+.273,.118,.304,a.trim,T.slab,u,true)
    if(ru){
      const h=Math.min(.62,top-head-.681)
      if(side>1.24&&h>.29&&dx>3.14)fan(n,w,x,head+.097,b,h,.105,a.trim,a.edge)
      n.box(q(x,.131),head+.019,b+.327,.114,.291,a.trim,T.slab,u,true)
    }else{
      n.panel(q(x,.103),u,head+.066,b+.244,.194,a.ink,T.louver,Math.ceil(b/.67),1)
      if(ar&&gap>1.014&&side>3.54){
        shade(tile,a,w,x,Math.min(top-.449,head+1.54),span,Math.min(1.758,gap-.053),k)
      }else if(!ar&&!mill&&gap>.54&&side>3.43){
        m.box(q(x,.222),head+.771,b+.304,.096,.568,a.edge,T.seam,u,true)
        n.panel(q(x,.516),u,head+.733,b+.277,.079,a.ink,T.enamel)
      }
    }
    if(!upper||side<1.096)continue
    const low=top-2.296
    if(ru){
      lights(n,w,x,low-.292,span-.3,1.055,.089,milk)
      fan(n,w,x,low+.763,span-.3,.779,.102,a.trim,a.edge)
    }else if(ar){
      m.panel(q(x,.071),u,low,span-.116,1.589,dark,T.louver,span/2.25,1.4)
      n.panel(q(x,.163),u,low-.048,span,1.71,a.trim,T.screen,Math.ceil(span/.32),5)
      for(const yy of [low-.132,low+1.641])n.box(q(x,.124),yy,span+.11,.087,.258,a.trim,T.slab,u,true)
    }else{
      const width=mill&&front?highLightSpan(w,x,span,low):span
      if(width<.74)continue
      lights(m,w,x,low,width,1.528,.092,milk)
      n.box(q(x,.094),low-.113,width+.07,.118,.26,a.edge,T.metal,u)
    }
  }
}

// The base of a monitor is much narrower than a barrel at the same
// elevation. Fit the louver to the solid end wall and skip a sawtooth's
// glass return, where even a small projecting grille would float in space.
export function worksGable(tile,a,w){
  const {q,u,roof,top,len,gap}=w
  if(!roof.shell||roof.parts||gap<.436||Math.abs(dot(roof.u,u))>.004||roof.rise<1.68)return
  const shape=roof.shell.shape,monitor=shape==='monitor'
  if(!monitor&&shape!=='pointed-barrel'&&shape!=='barrel')return
  const x=len*.5,b=Math.min(monitor?len*.209:len*.569,9.5)
  if(b<1.17)return
  const y=top+.19,h=Math.min(2.12,roof.rise*(monitor?.672:.573)-.29)
  const n=tile.near,m=tile.base
  if(a.works==='ru'&&!monitor){
    fan(m,w,x,y,b,h,.102,a.trim,a.edge)
  }else if(a.works==='ar'){
    m.box(q(x,.055),y,b,h,.118,a.edge,T.louver,u)
    n.panel(q(x,.156),u,y,b,h,a.trim,T.screen,Math.round(b/.25),Math.max(2,Math.ceil(h/.26)))
    m.box(q(x,.186),y+h,b+.12,.096,.411,a.ink,T.metal,u,true)
  }else{
    lights(m,w,x,y,b,h,.097,glass)
    n.box(q(x,.127),y+h,b+.166,.116,.364,a.edge,T.seam,u,true)
  }
  m.box(q(x,.102),y-.123,b+.388,.131,.259,a.trim,T.slab,u)
}
