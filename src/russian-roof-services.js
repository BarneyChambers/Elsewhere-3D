import {at,basis,normal,rect,scale} from './geo.js'
import {T} from './surfaces.js'

const lead=0x434f57,iron=0x28353b,zinc=0x9aabae
const render=[0xcbbfa8,0xded8c9,0xbebdb6,0xdedacc]
const tilework=[0x79473b,0x477387,0x657e77,0x91553c]

// A warm-climate cottage still needs its mapped air shaft. A folded
// metal hood covers four louvres, within the old cap and finial height.
export function cottageIntake({base:m,near:n},p,u,y,tall,code){
  const q=basis(p,u),top=y+tall,paint=tilework[code>>>8&3],wall=render[code>>>12&3]
  m.box(p,y-.08,1.15,tall-1.22,1.15,wall,T.plaster,u)
  m.box(p,top-1.30,1.224,.105,1.224,paint,T.seam,u,true)
  m.box(p,top-1.195,1.037,.873,1.037,iron,T.louver,u)
  m.box(p,top-.322,1.332,.086,1.332,zinc,T.metal,u,true)
  const corners=rect(p,u,1.332,1.332).map(v=>at(v,top-.236))
  const peak=at(p,top+.27)
  for(let i=0;i<4;i++)m.tri(corners[(i+1)%4],corners[i],peak,paint,T.seam)
  for(const x of [-1,1])for(const z of [-1,1])
    n.box(q(x*.502,z*.502),top-1.195,.134,.873,.134,wall,T.woodwork,u)
}

// The pressure tank and feed are inside the insulated core. Keep the
// original service disk, including the top of its tallest exhaust or
// aerial. Use one set of corners for the walking mesh and the horizon.
function casing(t,box){
  const {r,apex,h,russian}=t
  const pair=russian==='slab',aerial=!pair&&russian!=='point'&&(h&64)
  const form=pair?2:aerial?1:0,sign=h&128?-1:1
  const wall=render[h>>>9&3],trim=tilework[h>>>12&3]
  const deck=apex-r*[1.19,1.482,1.013][form]
  box(0,0,0,deck-.106*r,1.754,1.252,wall,T.precast)
  box(0,0,deck-.106*r,deck,1.887,1.383,lead,T.seam,true)
  if(pair){
    // Separate cowls over the two risers, with sky between the caps.
    for(const s of [-1,1]){
      const top=s===sign?apex:apex-r*.217
      box(.407*s,0,deck,top-.176*r,.589,.912,wall,T.slab)
      box(.407*s,0,top-.176*r,top-.06*r,.542,.863,iron,T.louver,true)
      box(.407*s,0,top-.06*r,top,.683,1.016,trim,T.metal,true)
    }
  }else if(aerial){
    // A common television dipole grows from a short duct on a walk-up.
    box(0,0,deck,deck+.361*r,1.297,.827,trim,T.wallTile)
    box(0,0,deck+.361*r,deck+.466*r,1.371,.91,lead,T.seam,true)
    box(.248*sign,0,deck+.466*r,apex-.061*r,.073,.073,iron,T.metal)
    box(.248*sign,0,apex-.061*r,apex,1.191,.092,zinc,T.metal)
  }else{
    // A stair-step in the casing keeps a separate service flue clear.
    box(-.198*sign,0,deck,apex-.363*r,1.143,1.031,trim,T.wallTile)
    box(-.198*sign,0,apex-.363*r,apex-.271*r,1.244,1.103,lead,T.metal,true)
    box(.611*sign,0,deck,apex-.124*r,.252,.643,wall,T.slab)
    box(.611*sign,0,apex-.124*r,apex,.351,.725,iron,T.louver,true)
  }
  return {deck,wall,trim,aerial,sign}
}

function fittings(tile,t,q,base,{deck,wall,trim,aerial,sign}){
  const {u,r,apex}=t,v=normal(u),m=tile.base,n=tile.near
  const high=base+deck,band=high-.437*r
  for(const s of [-1,1]){
    m.panel(q(0,s*.631),u,band,1.753*r,.326*r,trim,T.wallTile,1.753*r,.326*r)
    m.panel(q(s*.883,0),v,band,1.067*r,.257*r,iron,T.louver,3,1)
    m.panel(q(-s*.258,s*.637),u,band+.038*r,.952*r,.202*r,iron,T.louver,3,1)
    if(!aerial&&t.russian!=='slab'){
      m.panel(q(-.198*sign,s*.521),u,base+apex-.827*r,.875*r,.283*r,iron,T.louver,4,1)
    }
    n.panel(q(0,s*.634),u,base+.077,1.754*r,.275,scale(wall,.61),T.slab)
    n.panel(q(s*.619,.637),u,base+.351,.038,deck-.437*r-.351,scale(wall,.63),T.slab)
    n.box(q(s*.884,0),band-.042,.079,.042,1.149*r,zinc,T.metal,u)
  }

  // The inspection ladder stops beside the raised casing, with two
  // attachment straps at each rail. Leave the far service hatch alone.
  for(const x of [.211,.511]){
    n.pole(q(x,-.804),base+.117,deck+.481,.034,lead,T.metal,5)
    for(const y of [base+.32,high-.156])
      n.box(q(x,-.713),y,.055,.069,.193,zinc,T.metal,u)
  }
  for(let y=base+.299;y<high;y+=.339)n.box(q(.361,-.804),y,.321*r,.042,.049,zinc,T.metal,u)
  if(aerial){
    const x=.248*sign
    for(const side of [-1,1]){
      n.box(q(x+side*.479,0),base+apex-.048*r,.032*r,.035*r,.519*r,lead,T.metal,u)
      n.box(q(x+side*.25,0),base+apex-.046*r,.021*r,.032*r,.442*r,zinc,T.metal,u)
    }
    n.box(q(x,0),high+.446*r,.19*r,.194*r,.228*r,iron,T.metal,u)
  }
}

export function coveredTank(tile,t,base){
  const local=basis(t.p,t.u),q=(x,z)=>local(x*t.r,z*t.r)
  const plan=casing(t,(x,z,b,top,w,d,c,skin)=>{
    tile.base.box(q(x,z),base+b,w*t.r,top-b,d*t.r,c,skin,t.u)
  })
  fittings(tile,t,q,base,plan)
}

// A lip, louvre and slab on one shaft occupy a fraction of a pixel at
// distance. Connect the original bottom ring to its real cap, keeping
// separate shafts, the gap between them and the thin dipole silhouette.
export function coveredTankOutline(t,point,indices){
  const local=basis(t.p,t.u)
  let foot,head
  function close(){
    if(!foot)return
    const upper=head.ring.map(p=>point(p,head.y,head.c))
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      indices.push(foot[i],foot[j],upper[j],upper[j],upper[i],foot[i])
    }
    indices.push(upper[3],upper[2],upper[1],upper[1],upper[0],upper[3])
  }
  casing(t,(x,z,b,top,w,d,c,skin,lip)=>{
    const ring=rect(local(x*t.r,z*t.r),t.u,w*t.r,d*t.r)
    if(!lip){
      close()
      foot=ring.map(p=>point(p,b,c))
    }
    head={ring,y:top,c}
  })
  close()
}
