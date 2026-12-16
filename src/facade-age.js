import {add,random,clamp} from './geo.js'
import {T} from './mesh.js'

// The layout salt survives streaming and reloads. Local construction quality
// affects the first stains, then growth advances every two to five days.
export function facadeAge(g,room){
  if(g.mode!=='survival'||g.benchmark||g.day<2||!room||room.ghost)return 0
  const salt=room.salt>>>0,first=3+(room.tier||0)+salt%3
  return clamp(1+Math.floor((g.day-first)/(2+((salt>>>8)%4))),0,3)
}

export function visibleWear(g,room){
  if(room.level)return 0
  const age=facadeAge(g,room)
  if(!age||!g.shelter)return age
  const site=g.shelter.find(s=>s.id===room.id)
  return site?Math.min(age,Math.ceil((100-site.condition)/12)):age
}

// Grow on solid masonry at the ends of walls. A garage, window, open
// passage or door can shorten the usable width but is never covered.
export function weatherFacade(m,room,stage){
  const r=random(room.salt^0x2c613d8a),walls=room.walls
  const start=walls.findIndex(w=>w.holes.some(h=>h.door))
  let patches=0
  for(let i=0;i<walls.length&&patches<3;i++){
    const w=walls[(Math.max(0,start)+i)%walls.length]
    let side=r()<.5?1:-1
    for(let j=0;j<2&&patches<3;j++,side=-side){
      let span=Math.min(w.len*.5,2.45)
      for(const h of w.holes)span=Math.min(span,(side>0?h.x:w.len-h.x)-h.w*.5)
      const width=span-.39
      if(width<.44)continue
      const p=add(w.a,w.u,side>0?span*.5:w.len-span*.5)
      const q=(x,z)=>add(add(p,w.u,x),w.inward,-z)
      const y=room.y
      m.panel(q(0,.074),w.u,y+.054,width,.27+.1*stage,0x564f38,T.grime)
      const green=r.pick([0x536734,0x6c753b,0x5a6b26,0x756029])
      const height=r(.56,.78),curl=r(-.13,.13)*width
      for(let k=0;k<stage;k++){
        const x=curl*(k-1),z=.092+.028*k,h=height*(k+1)
        m.panel(q(x,z),w.u,y+.054,width*(.68-.13*k),h,green,T.ivy)
        m.panel(q(x+side*width*.11,z+.012),w.u,y+h*.75,width*.34,.28,0x819043,T.leaf)
      }
      patches++
    }
  }
}
