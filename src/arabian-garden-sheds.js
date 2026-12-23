import {at,basis,normal,scale} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1],iron=0x293638,brass=0xcf9d58

// Outlines run across the short store. The shallow barrel protects
// merchants' shutters at the port. Exposed stone yards shed rain and
// snow over a pitched seam, while villa yards drain to a single side.
const vault=[[-1.28,2.237],[-1.059,2.47],[-.601,2.664],[0,2.712],[.601,2.664],[1.059,2.47],[1.28,2.237]]
const ridge=[[-1.28,2.174],[0,2.757],[1.28,2.174]]
const lean=[[-1.28,2.189],[1.28,2.592]]

function rainRoof({m,n,t,pt,q,u,y},shape){
  const edge=([x,h],s,drop=0)=>pt(x,s*1.169,h-drop)
  // End the infill on the wall, short of the exposed fascia. Continue
  // the roof slope through the same point so the returns meet the cover.
  const wall=shape.map(([x,h],i)=>{
    if(Math.abs(x)<1.187)return [x,h]
    const [next,top]=shape[i===0?1:i-1],side=Math.sign(x)*1.187
    return [side,h+(top-h)*(side-x)/(next-x)]
  })
  for(let i=1;i<shape.length;i++){
    const a=shape[i-1],b=shape[i]
    m.quad(edge(a,1),edge(b,1),edge(b,-1),edge(a,-1),t.cover,T.seam,1,3)
    for(const s of sides){
      m.quad(edge(a,s,.093),edge(b,s,.093),edge(b,s),edge(a,s),t.paint,T.woodwork)
      const [l,h]=wall[i-1],[r,k]=wall[i],z=s*1.038
      m.quad(pt(l,z,2.117),pt(r,z,2.117),pt(r,z,k),pt(l,z,h),t.wall,t.skin)
      n.beam(edge(a,s,.052),edge(b,s,.052),.018,t.trim,T.metal,4)
    }
  }
  for(const s of sides){
    const a=shape[s===1?shape.length-1:0]
    m.quad(edge(a,-1,.092),edge(a,1,.092),edge(a,1),edge(a,-1),t.paint,T.woodwork)
    const [x,h]=wall[s===1?wall.length-1:0]
    m.quad(pt(x,-1.038,2.117),pt(x,1.038,2.117),pt(x,1.038,h),pt(x,-1.038,h),t.wall,t.skin)
    m.box(q(0,s*1.051),y+2.129,.672,.168,.042,t.wood,T.woodwork,u,true)
    n.panel(q(0,s*1.082),u,y+2.147,.603,.131,iron,T.louver)
  }
  if(shape===ridge)m.beam(edge(ridge[1],-1),edge(ridge[1],1),.043,t.cover,T.metal,6)
}

// A flat limewashed roof with a shallow tile frieze and projecting
// drain spouts. Its four corner blocks finish below the old ridge.
function limeRoof({m,n,t,q,u,y,pt}){
  m.box(q(0,0),y+2.231,2.568,.244,2.287,t.trim,T.limewash,u,true)
  for(const s of sides){
    m.panel(q(0,s*1.148),u,y+2.275,2.516,.163,t.paint,T.azulejo,14,1)
    for(const z of sides)n.box(q(s*1.112,z*1.018),y+2.467,.327,.172,.225,t.wall,T.ashlar,u)
    n.beam(pt(s*.952,1.065,2.212),pt(s*.952,1.198,2.194),.042,t.wood,T.wood,5)
  }
}

function shutters({m,n,t,q,u,y}){
  const dark=scale(t.wood,.567)
  m.box(q(0,-1.069),y+.048,1.874,2.052,.099,t.trim,T.ashlar,u)
  m.panel(q(0,-1.128),u,y+.067,1.697,1.926,dark,T.wood)
  for(const s of sides){
    const x=s*.419
    m.panel(q(x,-1.139),u,y+.104,.799,1.856,t.paint,T.woodwork)
    n.panel(q(x,-1.15),u,y+.287,.634,.675,t.wood,T.boards)
    n.panel(q(x,-1.15),u,y+1.324,.636,.476,dark,T.louver)
    if(!t.hill)n.panel(q(x,-1.16),u,y+1.329,.608,.469,t.trim,T.screen,4,3)
    for(const h of [.167,1.843])n.panel(q(s*.616,-1.16),u,y+h,.41,.093,iron,T.metal)
  }
  // The hardware on the paired leaves faces the existing tool search.
  n.panel(q(0,-1.161),u,y+1.142,.41,.086,iron,T.metal)
  n.box(q(0,-1.176),y+1.103,.112,.115,.051,brass,T.brass,u,true)
}

export function gardenStore(tile,p,u,y,t){
  const m=tile.base,n=tile.near,v=normal(u),q=basis(p,u)
  const pt=(x,z,h)=>at(q(x,z),y+h),g={m,n,t,pt,q,u,y}
  const shape=t.coast?vault:t.hill?ridge:t.villa||t.wet?lean:null
  const h=shape?2.117:2.244
  m.box(p,y+.002,2.374,h-.002,2.076,t.wall,t.skin,u)
  if(shape)rainRoof(g,shape)
  else limeRoof(g)
  shutters(g)
  for(const s of sides){
    const x=s*1.197
    m.panel(q(x,0),v,y+1.022,1.234,.796,t.paint,T.woodwork)
    m.panel(q(s*1.209,0),v,y+1.096,1.084,.638,iron,T.louver)
    if(!t.hill)n.panel(q(s*1.221,0),v,y+1.115,1.027,.596,t.trim,T.screen,6,3)
    m.box(q(s*1.208,0),y+.977,.173,.091,1.329,t.wood,T.wood,u,true)
    for(const z of sides)n.panel(q(s*1.077,z*1.049),u,y+.081,.147,h-.084,t.trim,T.ashlar)
  }
}
