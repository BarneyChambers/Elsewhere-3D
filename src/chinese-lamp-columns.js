import {at,basis,TAU} from './geo.js'
import {socket} from './lamp-impact.js'
import {T} from './surfaces.js'

// The door lands on a flat side, facing the road. Painting courses into
// the tapered shell keeps a single surface, even across the oblique band.
const section=Array.from({length:8},(_,i)=>{
  const a=(i-.5)*TAU/8
  return [Math.cos(a),-Math.sin(a)]
})
const blue=0x245f9b,porcelain=0xe5e6d9,bronze=0xc18c48,iron=0x373b3b

export function chineseColumn(tile,p,u,y,h,city){
  const m=tile.base,n=tile.near,q=basis(p,u),v=[u[1],-u[0]]
  const avenue=city.chinese==='avenue',canal=city.chinese==='wharf'
  const paint=avenue?blue:canal?0x265f58:0x7c3124,trim=avenue?porcelain:bronze
  // A folded steel pedestal in larger towns. Cast sleeves and a brass
  // shoulder carry the shorter decorative arms along lanes and canals.
  let bottom=socket,r=.159,slope=0,last
  function course(top,radius,c,tilt=0){
    last=m.n
    for(let i=0;i<8;i++){
      const [a,b]=section[i],norm=[a*u[0]-b*u[1],(r-radius)/(top-bottom),a*u[1]+b*u[0]]
      m.vertex(at(q(a*r,b*r),y+bottom+b*slope),norm,i/8,0,T.enamel,c)
      m.vertex(at(q(a*radius,b*radius),y+top+b*tilt),norm,i/8,top-bottom,T.enamel,c)
      const k=last+2*i,l=last+2*((i+1)%8)
      m.indices.push(k,l,l+1,l+1,k+1,k)
    }
    bottom=top
    r=radius
    slope=tilt
  }
  course(.351,.116,avenue?blue:iron)
  const split=avenue?.083:0
  course(.996,.116,paint,split)
  course(1.116,.116,trim,split)
  course(avenue?1.508:1.233,.097,paint)
  course(avenue?1.611:1.315,.084,trim)
  course(h,.054,avenue?0xd1d6d2:canal?iron:paint)
  for(let i=2;i<8;i++)m.indices.push(last+1,last+2*i-1,last+2*i+1)

  // Flush service hatch and the key recess. Keep the complete panel
  // inside the radius of the octagon and above the immovable socket.
  n.panel(q(.109,0),v,y+.421,.074,.392,0x252a2b,T.metal)
  n.panel(q(.111,0),v,y+.433,.061,.365,paint,T.enamel)
  n.panel(q(.113,0),v,y+.726,.021,.023,trim,T.metal)
  n.pole(p,y+h-.198,.112,.072,trim,T.enamel,8,.049,'base')
}
