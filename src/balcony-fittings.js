import {at,scale} from './geo.js'
import {T} from './surfaces.js'

const laundry=[0x4980a3,0xd8dcd2,0x973e34,0x66a28c,0xe7c684,0x384a65,0xaa8e95]
const iron=0x40494b
// Everything on the rack attaches to one of the same two brackets. Hang
// cloth on the rail below the sill. Leave the opening and its corners free.
export function dryingRack(tile,w,x,base,width,depth,seed){
  const n=tile.near,{q}=w
  const half=Math.min(width*.431,1.261)
  const count=Math.min(4,Math.floor(half/.286))
  if(count<1)return
  const eye=(d,h=0)=>at(q(x+d,depth),base+.686-h)
  for(const s of [-1,1]){
    n.beam(at(q(x+s*half,depth-.216),base+.411),eye(s*half),.018,iron,T.metal,4)
    n.beam(at(q(x+s*half,depth-.216),base+.693),eye(s*half),.016,iron,T.metal,4)
  }
  n.beam(eye(-half-.035),eye(half+.035),.018,0xa0a2a1,T.metal,4)
  for(let i=0;i<count;i++){
    const k=(seed+i*13)>>>0,x0=(i+.5)*half*2/count-half
    const colour=laundry[k%laundry.length],b=.137+k%4*.013
    const h=.388+(k%6)*.044
    const a=(t,d,z=0)=>at(q(x+x0+t,depth+.017+z+d*.078),base+.695-d)
    const c=k%4
    if(c<2){
      // Alternating ridges stop a folded towel looking like a flat label.
      n.quad(a(-b,0),a(.017,0),a(.019,h,.049),a(-b-.022,h,.016),colour,T.cloth)
      n.quad(a(.017,0),a(b,0),a(b-.013,h,.002),a(.019,h,.049),scale(colour,.837),T.cloth)
    }else{
      const toe=a(0,h,.093)
      if(c===2){
        n.quad(a(-b,0),a(b,0),a(b+.012,h,.037),a(.023,h,.058),colour,T.cloth)
        n.quad(a(-b,0),a(.026,.09),a(-.031,h,.104),a(-b-.017,h,.053),colour,T.cloth)
        n.tri(a(-b,0),a(b,0),a(0,.24),colour,T.cloth)
      }else{
        for(const s of [-1,1]){
          n.quad(a(0,0),a(b*s,0),a((b+.015)*s,h,.01),toe,colour,T.cloth)
          n.quad(a(b*s,0),a((b+.083)*s,.074),a((b+.078)*s,.209),a(b*s,.147),colour,T.cloth)
        }
      }
    }
  }
}

// Cooling equipment sits on a pad below the opening. The far batch gets
// the metal casing, while the flexible hose and grille come in up close.
export function condenser(tile,w,x,y,seed){
  const {q,u}=w,n=tile.near,m=tile.base
  const body=seed%2?0xd9d6c5:0xb8b9ad,d=.463,side=seed%3?-1:1
  m.panel(q(x,d),u,y,.921,.511,body,T.metal)
  m.flat(q(x,d*.5),u,y,.921,d,0x585d59,T.metal)
  n.flat(q(x,d*.5),u,y+.511,.921,d,body,T.metal)
  for(const s of [-.46,.46])m.wall(q(x+s,.035),q(x+s,d),y,.511,scale(body,.762),T.metal)
  n.panel(q(x+.136*side,d+.01),u,y+.04,.454,.436,0x42474b,T.condenser)
  n.panel(q(x-.286*side,d+.009),u,y+.344,.154,.07,seed%2?0xaa3c34:0x316487,T.enamel)
  n.panel(q(x-.214*side,d+.014),u,y+.067,.255,.182,0x797e7e,T.louver)
  n.beam(at(q(x-.461*side,.187),y+.192),at(q(x-.604*side,.027),y+.071),.032,0x999f97,T.cloth,4)
}
