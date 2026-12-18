import {add,at,basis,centroid,dist,lerp,normal,sub,unit} from './geo.js'
import {T} from './mesh.js'

const white=0xeee8d9

// The airport has a single surveyed elevation. Own the complete island
// by its centre so a sector seam never doubles an edge or opens the cap.
function island(tile,f){
  const centre=f.rotary.centre||centroid(f.p)
  if(!tile.owns(centre))return
  const m=tile.base,y=tile.h(centre),large=f.rotary.role==='centre'
  const inset=large?.976:.84
  const inner=f.p.map(p=>lerp(centre,p,inset))
  if(large){
    // A flush maintenance entrance on the east side leaves a way out
    // for a player or a vehicle saved at the old junction.
    m.poly(f.p,y+.022,0x779259,T.grass)
    m.poly(f.p.map(p=>lerp(centre,p,.78)),y+.033,0x607b4d,T.grass)
  }else m.poly(f.p,y+.178,0xc7bba2,T.slab)
  for(const [i,a] of f.p.entries()){
    const j=(i+1)%f.p.length,b=f.p[j]
    const flush=large&&unit(sub(lerp(a,b,.5),centre))[0]>.97
    const height=flush?.036:.204
    const tint=i%2===0?0xd9cfb9:0xbeb6a5
    m.wall(a,b,y-.06,height+.06,tint,T.slab)
    m.quad(at(a,y+height),at(b,y+height),at(inner[j],y+height),at(inner[i],y+height),
      tint,T.slab,dist(a,b)*.5,.17,[0,1,0])
    m.wall(inner[j],inner[i],y+.018,height-.018,0x9e998b,T.slab)
    if(!flush)tile.solid(a,b,y-.06,height+.06,null,.065)
  }
}

// Direction and signposts follow the surveyed driving side, including
// when the entire terminal layout has been mirrored across its approach.
function pointer(tile,p,u){
  const q=basis(p,u),m=tile.base
  m.drape(tile,q(-.46,0),u,.027,1.66,.19,white)
  const vertex=(x,z)=>at(q(x,z),tile.h(q(x,z))+.027)
  m.tri(vertex(.36,-.51),vertex(.36,.51),vertex(1.37,0),white)
}

function yieldBoard(tile,p,u){
  const v=normal(u),m=tile.base,y=tile.h(p)
  m.pole(p,y,2.77,.051,0x606a71,T.metal)
  // An inverted white triangle with a red reflective border.
  for(const [offset,size,ink] of [[0,.74,0xb53529],[.018,.51,white]]){
    const q=add(p,u,offset)
    const corner=(x,h)=>at(add(q,v,x*size),y+2.25+h*size)
    m.tri(corner(0,-1),corner(-.866,.5),corner(.866,.5),ink,T.metal)
  }
  tile.solid(p,p,y,2.8,null,.06)
}

function arm(tile,f){
  const {axis,inbound,crossing:x}=f.rotary,m=tile.base,v=normal(axis)
  const u=inbound?axis.map(n=>-n):axis
  const arrow=add(x,axis,5.1)
  if(tile.owns(arrow))pointer(tile,arrow,u)
  const post=add(add(x,axis,-6),v,inbound?-3.05:3.05)
  if(inbound){
    const teeth=basis(add(x,axis,-8.5),axis)
    if(tile.owns(teeth(0,0)))for(let i=-3;i<=3;i++){
      const p=(d,z)=>at(teeth(d,i*.53+z),tile.h(teeth(d,i*.53+z))+.024)
      m.tri(p(0,-.21),p(0,.21),p(.64,0),white)
    }
    if(tile.owns(post))yieldBoard(tile,post,axis)
  }else if(tile.owns(post)){
    const y=tile.h(post),blue=0x194579
    m.pole(post,y,2.82,.057,0x69787f,T.metal)
    m.box(post,y+2.13,2.24,.78,.09,blue,T.metal,v,true)
    tile.label(add(post,axis,-.052),v,y+2.19,2.14,.64,'↑ '+f.tags.destination,blue,1)
    tile.solid(post,post,y,2.91,null,.061)
  }
}

export function terminalRoundabout(tile,f){
  if(f.rotary.kind==='island')island(tile,f)
  if(f.rotary.kind==='arm')arm(tile,f)
  if(f.rotary.kind==='ring'){
    // Place a white arrow midway along each of the visibly curved arcs.
    const {centre,arrows}=f.rotary
    for(const p of arrows){
      if(tile.owns(p))pointer(tile,p,normal(unit(sub(centre,p))))
    }
  }
}
