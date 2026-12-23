import {at,basis,normal,scale} from './geo.js'
import {T} from './surfaces.js'

const iron=0x303637,sides=[-1,1]

// A pair of broad hips finishes the short brick stores. The eave slopes
// start above the original pad, inside the measured garden prop bounds.
function hip(m,n,pt,t){
  const peak=s=>pt(0,s*.327,2.692),corner=(s,z)=>pt(s*1.296,z*1.191,2.141)
  for(const s of sides){
    const a=corner(s,-1),b=corner(s,1)
    m.quad(a,b,peak(1),peak(-1),t.roof,T.seam)
    m.tri(corner(-1,s),corner(1,s),peak(s),t.roof,T.seam)
    m.quad(pt(s*1.296,-1.191,2.041),pt(s*1.296,1.191,2.041),b,a,t.pale,T.metal)
    m.quad(pt(-1.296,s*1.191,2.041),pt(1.296,s*1.191,2.041),corner(1,s),corner(-1,s),t.pale,T.metal)
    for(const z of sides)n.beam(corner(s,z),peak(z),.018,t.dark,T.metal,4)
  }
  m.beam(peak(-1),peak(1),.045,t.dark,T.metal,4)
}

// The timber gable and single-pitch metal roofs share the same folded
// edge. Continue the pitch out to the drip line on both ends.
function foldedRoof(m,n,pt,t){
  const height=x=>t.wood?2.764-.61*Math.abs(x):2.383+x*.185
  const edge=(x,s,off=0)=>pt(x,s*1.182,height(x)+off)
  for(const s of sides){
    const x=s*1.294
    m.quad(edge(x,-1,-.091),edge(x,1,-.091),edge(x,1),edge(x,-1),t.paint,T.metal)
    if(t.wood)m.tri(pt(-1.17,s*1.046,2.05),pt(1.17,s*1.046,2.05),pt(0,s*1.046,2.753),t.stock,T.siding)
    else m.tri(pt(-1.17,s*1.046,2.166),pt(1.17,s*1.046,2.166),pt(1.17,s*1.046,2.596),t.stock,T.seam)
  }
  const segments=t.wood?[[-1.294,0],[0,1.294]]:[[-1.294,1.294]]
  for(const [l,r] of segments){
    m.quad(edge(l,1),edge(r,1),edge(r,-1),edge(l,-1),t.roof,T.seam)
    for(const s of sides){
      m.quad(edge(l,s,-.091),edge(r,s,-.091),edge(r,s),edge(l,s),t.paint,T.woodwork)
      n.beam(edge(l,s,-.049),edge(r,s,-.049),.022,t.pale,T.metal,4)
    }
  }
  if(t.wood)m.beam(edge(0,-1),edge(0,1),.042,t.dark,T.metal,4)
}

// These are searchable tool lockers. The hasp faces the original loot
// point, just beyond the doors. No object, collision or search is moved.
function leaves(m,n,q,pt,u,y,t){
  const wood=t.wood,skin=wood?T.woodwork:T.metal
  m.box(q(0,-1.072),y+.029,1.859,1.981,.09,t.pale,skin,u)
  m.panel(q(0,-1.121),u,y+.048,1.697,1.867,t.dark,skin)
  for(const s of sides){
    const c=s*.419
    m.panel(q(c,-1.133),u,y+.073,.809,1.821,t.paint,skin)
    if(wood){
      const br=(x,h)=>pt(s*x,-1.148,h)
      m.quad(br(.038,1.582),br(.792,.209),br(.792,.396),br(.038,1.769),t.pale,T.wood)
      for(let i=1;i<6;i++)n.panel(q(s*.139*i,-1.139),u,y+.083,.017,1.799,t.dark,T.wood)
    }else for(const z of [.221,1.037]){
      n.panel(q(c,-1.143),u,y+z,.632,.713,t.dark,T.metal)
      n.panel(q(c,-1.15),u,y+z+.049,.534,.618,scale(t.paint,1.19),T.metal)
    }
    for(const h of [.225,1.702]){
      if(wood)m.panel(q(c,-1.155),u,y+h,.799,.094,t.pale,T.wood)
      n.panel(q(s*.736,-1.167),u,y+h+.013,.338,.067,iron,T.metal)
    }
  }
  n.panel(q(0,-1.153),u,y+1.137,.343,.074,iron,T.metal)
  n.box(q(0,-1.165),y+1.068,.126,.109,.064,0xae8a4c,T.brass,u)
}

export function gardenStore(tile,p,u,y,t){
  const m=tile.base,n=tile.near,v=normal(u),q=basis(p,u)
  const pt=(x,z,h)=>at(q(x,z),y+h)
  const h=t.wood?2.05:t.panel?2.166:2.133
  const skin=t.panel?T.seam:t.skin
  m.box(p,y+.002,2.34,h-.002,2.092,t.stock,skin,u)
  if(t.panel)m.panel(q(1.17,0),v,y+h,2.092,.431,t.stock,T.seam)
  if(t.wood||t.panel)foldedRoof(m,n,pt,t)
  else hip(m,n,pt,t)
  leaves(m,n,q,pt,u,y,t)
  for(const s of sides){
    const x=s*1.184
    if(t.panel){
      for(let i=-3;i<=3;i++)
        n.panel(q(x,i*.307),v,y+.09,.073,h-.087+(s>0?.375:0),t.paint,T.metal)
    }else{
      m.panel(q(x,0),v,y+1.15,1.041,.691,t.pale,T.woodwork)
      for(const z of sides)n.panel(q(s*1.191,z*.229),v,y+1.222,.397,.541,0x41565b,T.frosted)
      n.box(q(x,0),y+1.112,.115,.078,1.139,t.paint,T.wood,u)
    }
    for(const z of sides)n.panel(q(s*1.097,z*1.059),u,y+.035,.126,h-.039,t.paint,T.woodwork)
  }
  if(t.wood){
    for(const z of sides){
      m.panel(q(0,z*1.065),u,y+2.143,.511,.302,t.pale,T.woodwork)
      n.panel(q(0,z*1.072),u,y+2.186,.429,.228,iron,T.louver)
    }
  }
}
