import {add,at,basis,rect} from './geo.js'
import {T} from './surfaces.js'
import {arabianQuarter} from './arabian-street-fittings.js'

const sides=[-1,1],limestone=0xc2b59e,iron=0x42483f,oxide=0x984329,blue=0x20586c
const wash=0xeee2c6,jade=0x20584f,steel=0x737b76,ochre=0xd79332

// Close the top without including the duplicate UV seam in the fan.
function collar(m,p,y,h,r,c,t,n,top){
  const start=m.n+1
  m.pole(p,y,h,r,c,t,n,top,'base')
  for(let i=2;i<n;i++)m.indices.push(start,start+2*i-2,start+2*i)
}

// Cast uprights with a pierced web. Both ribs taper towards the beam.
// The spaces between the chamfered ties are open through to the next
// span, including in the mesh used before the porcelain skirts load.
function pierced(m,p,v,y,low,paint,hill){
  const c=hill?0xad9982:limestone,depth=.146
  m.box(p,low,.206,y+1.29-low,depth,wash,T.limewash,v)
  m.box(p,y+1.29,.206,.35,depth,paint,T.enamel,v)
  const a=y+1.64,b=y+7.692
  for(const s of sides){
    const foot=rect(add(p,v,s*.074),v,.058,depth)
    const top=rect(add(p,v,s*.058),v,.05,.119)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(at(foot[j],a),at(foot[i],a),at(top[i],b),at(top[j],b),c,T.concrete,.042,1.782)
    }
  }
  const ties=hill?5:4
  for(let i=1;i<=ties;i++){
    const h=a+(b-a)*i/(ties+1)
    m.beam(at(add(p,v,-.063),h),at(add(p,v,.063),h),.057,c,T.concrete,4)
  }
  m.box(p,y+7.82,.161,.31,.12,c,T.concrete,v)
}

// On a new avenue a forked steel head takes the place of the two
// concrete ribs. The wall-side leg can stand upright in a narrow gap.
function fork(m,p,y,low,paint){
  m.pole(p,low,y+.96-low,.133,wash,T.limewash,8,.122,false)
  m.pole(p,y+.96,.264,.122,paint,T.enamel,8,.119,false)
  m.pole(p,y+1.224,5.433,.119,0xb7b4a9,T.concrete,8,.081,false)
  collar(m,p,y+6.601,.207,.104,steel,T.metal,8,.104)
}

export function arabianMast(tile,p,v,y,pins,district=tile.district){
  const m=tile.base,n=tile.near,kind=arabianQuarter(tile,p,district)
  const hill=kind==='hillside',port=kind==='coastal',yard=kind==='depot'
  const old=hill||port||kind==='courts'||kind==='souk'
  const paint=yard?ochre:port?blue:hill||kind==='souk'?oxide:jade
  let low=y
  for(const r of rect(p,v,.27,.27))low=Math.min(low,tile.h(r))
  if(old)pierced(m,p,v,y,low-.036,paint,hill)
  else fork(m,p,y,low-.036,paint)

  // Positive offsets point towards buildings. The outer terminal may
  // move all the way to the street side. Keep the seat under every pin.
  const reach=Math.max(0,pins[3]),q=basis(p,v),frame=old?iron:yard?steel:paint
  m.box(q((reach-.72)*.5,0),y+7.692,.926+reach,.128,.146,frame,T.metal,v,true)
  for(const s of sides){
    const arm=s<0?-.72:reach
    if(old&&Math.abs(arm)<.24)continue
    m.beam(at(q(s*(old?.061:.034),0),y+(old?6.835:6.728)),at(q(arm*(old?.89:.732),0),y+7.751),
      old?.039:.059,frame,T.metal,4,old?.031:.05,'base')
  }
  // Seat the cable in the narrow waist between two glazed skirts.
  // Its contact is at 7.98 m, independent of slope and arm length.
  const glaze=port?0x3e989a:hill?0x875237:old?0x448072:0xd5d9c9
  for(const x of pins){
    const a=add(p,v,x)
    collar(m,a,y+7.803,.254,.044,glaze,T.ceramic,4,.034)
    n.pole(a,y+7.846,.086,.073,glaze,T.ceramic,4,.038,'base')
    n.pole(a,y+8.007,.041,.054,glaze,T.ceramic,4,.033,'base')
  }
}
