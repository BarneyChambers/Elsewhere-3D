import {add,at,dist,dot,lerp,scale,segDist2,sub} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1],brass=0xc89448

// Select each crossing once, from the positive row. A court can cross a
// sector boundary. Test the whole strip against the shared clear circle
// and each side of the square before accepting a pair of roof bearers.
export function facingStall(plan,node,gates){
  if(node.row!==1)return
  const {p,u}=node
  const peer=plan.nodes.find(o=>o.type==='stall'&&o.row===-1&&o.group===node.group&&
    Math.abs(dot(u,sub(p,o.p)))<.13)
  if(!peer)return
  const span=dist(p,peer.p),offset=Math.abs(dot(u,sub(plan.p,p)))
  if(span>25||offset>10.6||Math.hypot(offset+2.119,span/2)>plan.room)return
  if(gates.some(g=>Math.abs(dot(u,sub(g.p,p)))<4.111))return
  if(plan.nodes.some(o=>o!==node&&o!==peer&&segDist2(o.p,p,peer.p)<(o.r+2.246)**2))return
  return peer
}

// Tuck both mast feet into the existing stall roofs. The centre seam
// sags a little farther than the two bound selvages. Keep the entire
// footway open and leave a gap over the fountain between facing sails.
export function crossingShade(tile,plan,node,gates,style){
  if(style.cold)return
  const peer=facingStall(plan,node,gates)
  if(!peer)return
  const {p,u,group}=node,target=peer.p,span=dist(p,target)
  const m=tile.base,n=tile.near
  const low=tile.h(p),high=tile.h(target)
  if(Math.abs(low-high)>1.284)return
  const corner=(x,b)=>b+5.041+.387*group*x
  const sag=.271+span*.038
  const point=(x,k)=>{
    const t=k/12,pull=4*t*(1-t)
    const z=add(lerp(p,target,t),u,x*(2.032-.249*pull))
    const h=corner(x,low+(high-low)*t)-pull*(sag+.232*(1-x*x))
    return at(z,h)
  }
  for(let k=0;k<=12;k++)for(const x of [-1,0,1]){
    const [a,y,b]=point(x,k)
    if(y<tile.h([a,b])+3.452)return
  }
  const {wood,glaze,medina}=style
  const edge=group===1?glaze:medina?0xa64224:0xa45c32
  const fabric=group===1?0xe5bc78:0xf0d7a1
  const start=medina?3.453:2.701
  for(const s of sides){
    for(const [p,b] of [[node.p,low],[target,high]]){
      const foot=add(p,u,s*2.032),h=corner(s,b)
      m.pole(foot,b+start,h-b-start+.061,.057,wood,T.woodwork,6,.046)
      n.pole(foot,h+.053,.144,.073,brass,T.brass,6,.018)
    }
  }
  const seams=[-1,-.83,-.754,0,.754,.83,1]
  for(let k=0;k<12;k++){
    for(let i=0;i<seams.length-1;i++){
      const l=seams[i],r=seams[i+1]
      const c=i===0||i===5?edge:i===1||i===4?0xffe6b8:fabric
      const tint=k%3===0?scale(c,.933):c
      m.quad(point(l,k),point(r,k),point(r,k+1),point(l,k+1),tint,T.cloth,1,.821)
    }
    for(const x of sides)n.beam(point(x,k),point(x,k+1),.029,wood,T.wood,4)
  }
  for(const i of [0,12])m.beam(point(-1,i),point(1,i),.047,wood,T.wood,5)
}
