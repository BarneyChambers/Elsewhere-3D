import {at,scale} from './geo.js'
import {T} from './surfaces.js'

// Stone door surrounds in a lilong range from a dark tiled brow to
// cut-stone shoulders and a stepped or rounded head. The profiles
// describe the underside of the projecting coping in the wall plane.
const profiles=[
  [[-1,.286],[-.78,.286],[-.367,.614],[-.201,.766],[.201,.766],[.367,.614],[.78,.286],[1,.286]],
  [[-1,.277],[-.73,.277],[-.73,.472],[-.401,.472],[-.401,.761],[.401,.761],[.401,.472],[.73,.472],[.73,.277],[1,.277]],
  [[-1,.282],[-.657,.363],[-.392,.671],[-.174,.798],[.174,.798],[.392,.671],[.657,.363],[1,.282]],
  [[-1,.603],[-.736,.421],[-.45,.405],[.45,.405],[.736,.421],[1,.603]]
]
const sides=[-1,1]

// Reserve the full width of a garage button and the shutter housing on
// a shared pier. The two couplets stay on the stone, inside the number
// and evacuation sheet. The low address plate can still use the lintel.
export function stoneGate(tile,a,w){
  const {mid,dw,q,u,len,y,dy,top,bay}=w
  const m=tile.base,n=tile.near,{ink,trim,pattern}=a
  const limit=Math.min(mid,len-mid,bay?Math.abs(bay.offset)-bay.w*.5-.426:len)-.019
  const side=Math.min(limit-.014,dw*.5+.185)
  if(side<dw*.5+.114)return
  const jamb=side-dw*.5-.011
  const granite=scale(trim,.81),cream=scale(trim,1.092)
  const greeting=(a.seed>>>6)%3!==0
  for(const sign of sides){
    const x=mid+(side-jamb*.5)*sign
    m.box(q(x,.14),y+.023,jamb,2.363,.274,granite,T.ashlar,u)
    m.panel(q(x,.282),u,y+.367,jamb-.038,1.811,greeting?0x952114:trim,greeting?T.limewash:T.slab)
    if(greeting){
      const text=sign*w.flip>0?'福临吉祥地':'春到幸福家'
      tile.label?.(q(x,.295),u,y+.439,jamb-.045,1.614,text,0x952114,w.flip,{vertical:true,ink:0xffd28b})
    }else n.panel(q(x,.286),u,y+.427,jamb*.438,1.713,granite,T.slab)
    for(const h of [.029,2.244])n.box(q(x,.201),y+h,jamb+.018,h<1?.298:.128,.221,trim,T.slab,u)
  }
  const shelf=Math.min(side+.091,limit),seat=y+2.553
  m.panel(q(mid,.248),u,y+2.375,side*2,.178,granite,T.slab)
  const h=Math.min(.733,top-.303-seat-.114,y+dy+.331-seat-.114)
  if(h< -.069)return
  const thick=Math.min(.114,h+.114)
  m.box(q(mid,.234),seat,shelf*2,thick,.452,cream,T.slab,u,true)
  const radius=Math.min(limit,side+.146),z=seat+thick
  const gate=w.levels===1?{mid,half:radius}:undefined
  if(h<.186)return gate
  const shape=pattern.entrance,points=profiles[shape]
  const tiled=shape===3,face=tiled?a.roof:scale(a.trim,.691)
  const d=(tiled&&w.door?.fittedPortal)?.571:.389
  const pt=(x,k,v)=>at(q(mid+x*radius,v),z+k*h)
  const outer=.143,back=tiled?.292:outer
  for(let i=1;i<points.length;i++){
    const [l,p]=points[i-1],[r,b]=points[i]
    if(l===r){
      // A riser turns back in depth. A vertical run drawn as another
      // front strip would be four collinear points and leave a hole.
      m.quad(pt(l,p+outer,d),pt(l,b+outer,d),pt(l,b+back,.021),pt(l,p+back,.021),granite,T.ashlar)
      continue
    }
    const span=(r-l)*radius
    m.quad(pt(l,0,.232),pt(r,0,.232),pt(r,b,.232),pt(l,p,.232),tiled?ink:granite,tiled?T.wood:T.ashlar)
    m.quad(pt(l,p,d),pt(r,b,d),pt(r,b+outer,d),pt(l,p+outer,d),face,tiled?T.seam:T.slab,span/.27,1)
    m.quad(pt(l,p+outer,d),pt(r,b+outer,d),pt(r,b+back,.021),pt(l,p+back,.021),
      tiled?a.roof:cream,tiled?T.greyTile:T.slab,span/2.54,.209)
    n.quad(pt(l,p,.232),pt(r,b,.232),pt(r,b,d),pt(l,p,d),ink,T.wood)
  }
  const start=points[0][1]
  for(const s of sides){
    m.quad(pt(s,0,.021),pt(s,0,.232),pt(s,start,.232),pt(s,start,.021),granite,T.ashlar)
    n.quad(pt(s,start,.021),pt(s,start,d),pt(s,start+outer,d),pt(s,start+back,.021),face,T.slab)
  }
  // Cast fretwork against a recessed panel. A warm lamp is fixed in
  // the stone drip course of a few occupied addresses.
  m.panel(q(mid,.245),u,z+h*.022,radius*1.48,h*.229,ink,T.wood)
  n.panel(q(mid,.254),u,z+h*.046,radius*1.42,h*.181,cream,T.fret,8,1)
  if(!tiled){
    n.quad(pt(0,.263,.261),pt(.139,.481,.261),pt(0,.698,.261),pt(-.139,.481,.261),trim,T.stone)
    n.panel(q(mid,.269),u,z+h*.351,.152,h*.236,ink,T.screen)
  }
  if((a.seed>>>7)%4===0){
    m.panel(q(mid,.464),u,seat+.009,.471,.096,ink,T.metal)
    m.panel(q(mid,.469),u,seat+.026,.384,.061,0xd8a658,T.tube)
  }
  return gate
}
