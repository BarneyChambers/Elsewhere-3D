import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {pointedArch} from './arabian-souk.js'

const sides=[-1,1],brass=0xc69153,bearing=.546

// The deck, posts, knees and approach belong to the garden. Tie the two
// knees to beams at their actual stations. Only the middle of the roof
// reaches the wall, leaving room for shutters, lamps and low gallery struts.
function frame(tile,g){
  const {q,u,y,edge,post,corner,width,paint,dy,wood,glaze}=g
  const m=tile.base,n=tile.near
  const start=Math.min(bearing,post-.529),rear=bearing+.068
  m.box(q(0,rear),y+2.466,width,.149,.136,wood,T.woodwork,u,true)
  m.box(q(0,post),y+2.437,width,.175,.204,paint,T.woodwork,u,true)
  for(const s of sides){
    const x=corner*s
    m.box(q(x,(start+post)*.5),y+2.421,.172,.173,post-start,wood,T.woodwork,u,true)
    n.panel(q(x,post+.11),u,y+2.444,.182,.148,glaze,T.azulejo)
  }
  // Preserve headroom above a number on a narrow lintel. A very low
  // balcony already shelters this short section of the approach.
  if(dy<3.19)return
  m.box(q(0,.312),y+2.548,edge*2,.074,.625,wood,T.boards,u,true)
  for(const s of sides){
    const p=(z,h)=>at(q(s*(edge-.079),z),y+h)
    n.beam(p(.279,2.433),p(.556,2.567),.047,paint,T.woodwork,4)
  }
}

// Coloured canvas strips sag between their battens and end in a scallop.
function sail(tile,{point,q,u,y,width,half,depth,post}){
  const m=tile.base,n=tile.near
  const count=Math.ceil(width/.369),step=width/count
  const middle=(depth+bearing)*.5
  for(let i=0;i<count;i++){
    const l=i*step-half,r=l+step
    const c=i%3===1?0xf8e2b8:i%3?0x1b5263:0x216763
    const panel=(a,b,h,t)=>m.quad(point(l,a,h),point(r,a,h),point(r,b,t),point(l,b,t),c,T.cloth)
    panel(bearing,middle,2.622,2.605)
    panel(middle,depth,2.605,2.651)
    panel(depth,depth+.026,2.651,2.339)
    const hem=(f,h)=>point(l+f*step,depth+.026,h)
    m.quad(hem(0,2.339),hem(1,2.339),hem(.789,2.258),hem(.211,2.258),c,T.cloth)
    n.tri(hem(.211,2.258),hem(.789,2.258),hem(.5,2.232),c,T.cloth)
  }
  m.box(q(0,bearing+.026),y+2.587,width-.012,.038,.049,0x1d4c51,T.woodwork,u,true)
  m.box(q(0,depth-.081),y+2.539,width,.114,.163,0x1d4c51,T.woodwork,u,true)
  n.panel(q(0,depth+.027),u,y+2.362,width,.024,brass,T.cloth)
  for(const s of sides)n.beam(point(s*(half-.046),post,2.533),point(s*(half-.046),depth,2.638),.036,brass,T.brass,5)
}

function reeds(tile,{q,u,y,width,half,depth,post,corner,point,wood,earth,glaze}){
  const m=tile.base,n=tile.near
  const count=Math.ceil(width/.278),step=(width-.157)/count
  const mat=earth?0xd69955:0xc39261
  m.flat(q(0,(bearing+depth)*.5),u,y+2.639,width,depth-bearing,mat,T.screen,2*count,6)
  for(let i=0;i<=count;i++){
    const x=i*step-half+.0785
    m.beam(point(x,depth+(i%2?.021:.052),2.611),point(x,bearing,2.609),.042,wood,T.wood,5,.054,'base')
  }
  // The knees run in the post centre plane with a .062 m radius.
  // Hang the screen from the outer lip, between the wider capital blocks.
  const z=post+.089,r=corner-.164
  m.panel(q(0,z),u,y+2.229,r*2,.219,glaze,T.fret,Math.ceil(width/.288),1)
  n.box(q(0,z),y+2.204,2*r+.039,.042,.044,wood,T.woodwork,u,true)
  for(const s of sides)n.box(q(s*r,z),y+2.233,.038,.216,.042,wood,T.woodwork,u)
  n.panel(q(0,post+.106),u,y+2.484,corner*2-.213,.081,mat,T.wood)
}

function arcade(tile,g,rain){
  const {q,u,y,corner,post,width,stone,wood,glaze}=g
  const colour=rain?wood:stone
  pointedArch(tile,q,0,corner-.076,post+.074,post+.142,y+2.123,.274,colour,glaze,.048)
  const span=corner*2-.273
  tile.near.panel(q(0,post+.109),u,y+2.471,span,.097,glaze,T.azulejo,Math.ceil(span/.146),1)
  tile.base.box(q(0,post+.01),y+2.568,width,.069,.229,colour,rain?T.woodwork:T.limewash,u,true)
}

function slats(tile,g){
  const {q,u,y,width,depth,stone,glaze}=g
  const span=depth-bearing,count=Math.ceil(span/.166)
  for(let i=0;i<count;i++){
    const z=bearing+span*(i+.5)/count
    tile.base.box(q(0,z),y+2.588,width-.049,.098,span/count*.763,stone,T.woodwork,u,true)
  }
  tile.near.panel(q(0,depth-span/count*.118+.005),u,y+2.601,width-.076,.046,glaze,T.enamel)
}

function rainRoof(tile,g){
  const {q,u,y,width,half,depth,corner,post,point,cold,wood,glaze}=g
  const m=tile.base,n=tile.near
  const metal=cold?0x3b4b54:0x2c6860,top=Math.min(2.749,2.636+.122*(depth-bearing))
  const sheet=(x,s)=>point(x,s?depth:bearing,s?2.619:top)
  m.quad(sheet(-half,0),sheet(half,0),sheet(half,1),sheet(-half,1),metal,T.seam,width*.927,depth*.8)
  for(const s of sides){
    const x=s*(half-.008)
    m.quad(sheet(x,0),sheet(x,1),point(x,depth,2.564),point(x,bearing,2.564),metal,T.metal)
  }
  m.panel(q(0,bearing+.009),u,y+2.593,width,top-2.593,wood,T.woodwork)
  m.box(q(0,depth-.023),y+2.521,width,.104,.107,metal,T.metal,u,true)
  n.panel(q(0,depth+.035),u,y+2.587,width,.024,brass,T.brass)
  for(const s of sides){
    const p=q(s*corner,depth-.023)
    n.beam(at(p,y+2.428),at(p,y+2.537),.05,metal,T.metal,6,.071,'base')
  }
  if(!cold)return arcade(tile,g,true)
  const bays=Math.max(3,Math.ceil(corner/.525)),z=post+.089,r=corner-.168
  const w=r*2/bays
  for(let i=0;i<=bays;i++){
    const x=i*w-r
    if(i<bays)m.panel(q(x+w*.5,z),u,y+2.249,w-.044,.203,glaze,T.screen,5,1)
    n.box(q(x,z),y+2.226,.052,.228,.043,wood,T.woodwork,u,true)
  }
  m.box(q(0,z),y+2.211,r*2+.055,.041,.046,wood,T.woodwork,u,true)
}

export function arabianPortico(tile,cover){
  const {mid,y,width,depth,district,humid,finish}=cover
  const q=(x,z)=>cover.q(mid+x,z),point=(x,z,h)=>at(q(x,z),y+h)
  const g={...cover,...finish,point,q,half:width*.5,post:depth-.174,corner:width*.5-.224}
  frame(tile,g)
  if(g.cold)return rainRoof(tile,g)
  if(district==='coastal')return sail(tile,g)
  if(humid)return rainRoof(tile,g)
  if(district==='courts')return reeds(tile,g)
  arcade(tile,g,false)
  slats(tile,g)
}
