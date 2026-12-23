import {add,at,normal} from './geo.js'
import {T} from './surfaces.js'
import {metroArcade,metroLantern} from './arabian-metro-arches.js'
import {metroPavilion,metroVault} from './arabian-metro-vaults.js'

const blue=0x113853,cream=0xffeac0,copper=0xbf8346

// A pierced eight-point rosette carries the network name in enamel.
// The public directory below it still owns the surveyed line badges.
function rosette(b,x,z,h,r,blade=false){
  const {q,y,m,n,tile,words}=b,p=q(x,z),u=blade?b.u:b.v,v=normal(u)
  const tip=(i,d,inner=false)=>{
    const a=i*Math.PI/8,k=r*(i%2?.72:1)*(inner?.615:1)
    return at(add(add(p,u,Math.cos(a)*k),v,d),y+h+Math.sin(a)*k)
  }
  for(let i=0;i<16;i++){
    for(const d of [-.046,.046]){
      m.quad(tip(i,d),tip(i+1,d),tip(i+1,d,true),tip(i,d,true),i%2?0x197e7e:0x156264,T.display)
    }
    for(const k of [false,true])m.quad(tip(i,-.046,k),tip(i+1,-.046,k),
      tip(i+1,.046,k),tip(i,.046,k),copper,T.brass)
  }
  m.box(p,y+h-r*.397,r*2.63,r*.794,.128,blue,T.enamel,u,true)
  for(const sign of [-1,1]){
    n.box(p,y+h+sign*r*.389-.012,r*2.62,.024,.136,copper,T.brass,u)
    if(blade||sign===1)tile.label(add(p,v,sign*.067),u,y+h-r*.349,r*2.494,r*.698,
      words.metro,blue,sign,{ink:cream,glow:true,metro:'badge',rtl:true})
  }
}

export function arabianMetro(b,bays){
  const badge=(...args)=>rosette(b,...args)
  if(b.type==='lantern')return metroLantern(b,badge)
  if(b.type==='arcade')return metroArcade(b,badge)
  // Retain the glazed windbreaks and their original approach. The light
  // channel also carries the two physical trays installed by the station.
  bays(b.type==='pavilion')
  for(const z of [0,2]){
    b.box(4,z,2.933,8.142,.145,.116,b.iron)
    if(z)b.box(4,z,2.917,8.041,.076,.026,b.bright,T.light,b.n)
  }
  if(b.type==='pavilion')metroPavilion(b,badge)
  else metroVault(b,badge)
}
