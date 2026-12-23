import {at,scale} from './geo.js'
import {T} from './surfaces.js'

// The opening is rectangular right up to its structural lintel. Set the
// arched fanlight and cut stones entirely in the masonry above that line.
function fanlight(tile,w,t,radius,spring,rise,depth,hood){
  const {q,mid}=w
  const m=tile.base,n=tile.near,count=11
  const p=(i,z,edge=0)=>{
    const r=Math.PI*i/count
    return at(q(mid-Math.cos(r)*(radius+edge),z),spring+Math.sin(r)*(rise+edge))
  }
  const centre=at(q(mid,depth-.027),spring)
  const frame=hood?t.iron:t.trim
  for(let i=0;i<count;i++){
    const key=i===5,border=key?.177:.122
    const z=depth+(key?.025:0)
    m.tri(centre,p(i,depth-.027),p(i+1,depth-.027),0x4b6168,T.frosted)
    m.quad(p(i,z),p(i+1,z),p(i+1,z,border),p(i,z,border),
      key?t.trim:!hood&&i%2?scale(frame,.857):frame,hood&&!key?T.metal:T.slab)
    m.quad(p(i,.026,.122),p(i+1,.026,.122),p(i+1,depth,.122),p(i,depth,.122),
      hood?t.iron:t.shadow,hood?T.seam:T.slab)
    if(i>0&&i%2){
      const left=at(q(mid-.021,depth-.012),spring),right=at(q(mid+.021,depth-.012),spring)
      n.quad(left,right,p(i+.073,depth-.012),p(i-.073,depth-.012),0xb49a6d,T.brass)
    }
  }
}

function jambs(tile,w,t,width,h){
  const {q,u,mid,dw,y}=w
  const m=tile.base,n=tile.near
  for(const s of [-1,1]){
    const c=mid+s*(dw*.5+width*.5+.015)
    const outer=c+s*width*.5
    m.wall(q(outer,.011),q(outer,.249),y,h,t.shadow,T.slab)
    m.panel(q(c,.249),u,y,width,h,t.trim,T.ashlar,.21,3)
    n.panel(q(c,.259),u,y+.357,width*.526,h-.693,t.shadow,T.slab)
    for(const b of [.065,h-.184])n.panel(q(c,.279),u,y+b,width+.013,.175,t.trim,T.slab)
  }
}

// On homes without a fitted portal the garden can enlarge the canopy.
// Its existing posts and clear path still belong to the garden simulation.
function rainCover(tile,cover){
  const {q,u,y,mid,width,depth:d,t}=cover
  const m=tile.base,n=tile.near
  m.flat(q(mid,d*.5),u,y+2.557,width,d,t.iron,T.seam,width*.79,d)
  m.panel(q(mid,d+.011),u,y+2.536,width,.091,t.iron,T.metal)
  n.panel(q(mid,d+.019),u,y+2.543,width,.018,0xa99b72,T.brass)
  for(const s of [-1,1]){
    const a=mid+s*width*.5
    m.wall(q(a,.006),q(a,d),y+2.538,.086,t.iron,T.metal)
    const x=mid+s*.818
    n.beam(at(q(x,.248),y+2.167),at(q(x,Math.min(d-.039,.794)),y+2.547),.031,t.iron,T.metal,5)
  }
  if(!t.plain)fanlight(tile,cover,t,.762,y+2.612,Math.min(.511,cover.dy-2.955),d-.008,true)
}

export function streetPortal(tile,w,t){
  const {q,u,y,mid,dw,dy,len,gap,door}=w
  const free=Math.min(mid,len-mid,w.bay?Math.abs(w.bay.offset)-w.bay.w*.5:len)
  if(free<dw*.5+.203||dy<3.13)return
  jambs(tile,w,t,.169,2.546)
  const width=Math.min(2*free-.089,2.476)
  const arched=!t.plain&&door?.fittedPortal&&w.fabric?.portal!=='canopy'
  if(arched||gap<1.052){
    fanlight(tile,w,t,dw*.5+.047,y+2.557,Math.min(.577,dy-2.923),.282,false)
  }else{
    const depth=Math.min(.466*gap,.77+(t.shop?.115:0))
    const cover={q,u,y,mid,dy,t,depth,width,paint:t.iron,stain:t.base,draw:rainCover}
    if(door&&!door.fittedPortal)(tile.porchCovers??=new Map()).set(door,cover)
    else rainCover(tile,cover)
  }
}

// This is the inside face of a surveyed ring house. The player can walk
// through the original 1.64 m gap, including when the front door is shut.
export function courtArch(tile,w,t){
  if(w.dy<3.07)return
  const {q,u,y,mid}=w
  jambs(tile,w,t,.157,2.506)
  tile.base.panel(q(mid,.271),u,y+2.487,1.994,.065,t.shadow,T.slab)
  fanlight(tile,w,t,.839,y+2.539,Math.min(.676,w.dy-2.889),.282,false)
}
