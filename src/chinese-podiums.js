import {at,scale} from './geo.js'
import {posterSpace} from './shopfronts.js'
import {T} from './surfaces.js'

// The stone piers are infill between the surveyed cuts. Shallow pieces
// sit behind house numbers and notices. Keep the existing display glass,
// signboard, canopy, call button, rain line and light anchors.
export function chinesePodium(tile,w,finish,gap){
  const {q,u,y,front,mid,dw,len,cols,levels,dy,windows,store,towerLobby,door}=w
  if(gap<.31||len<2.8||!windows?.length||w.dock||w.bay)return
  const {form,ink,stone,trim}=finish
  const m=tile.base,n=tile.near,high=levels>=20
  const width=len/cols,brass=form==='terraces'?T.metal:T.brass
  // Return both slab edges to the face of the breakable glass. At a
  // shallow angle a bare gap here reveals the sky past the window sill.
  for(const v of windows){
    if(!v.level||v.k!==0)continue
    for(const h of [v.base-.003,v.base+v.h+.003]){
      n.quad(at(q(0),h),at(q(len),h),at(q(len,.066),h),at(q(0,.066),h),ink,T.metal)
    }
  }
  const cuts=windows.filter(v=>!v.level)
  if(front)cuts.push({x:mid,w:dw,door:true})
  cuts.sort((a,b)=>a.x-b.x)
  const poster=front&&store&&posterSpace(cuts,len)
  const lintel=y+2.67
  const pier=(l,r)=>{
    const span=r-l,x=(l+r)*.5
    if(span<.075)return
    const backing=front&&!store?.036:.064
    m.panel(q(x,backing),u,y+.021,span,2.668,stone,T.dressedStone,span*.77,2)
    m.panel(q(x,.088),u,y+.022,span,.214,ink,T.metal)
    if(span<.36)return
    for(const k of [1,2])n.panel(q(x,backing+.009),u,y+.238+k*.803,span,.015,ink,T.metal)
    if(!front||!towerLobby||span<.926)return
    // A narrow openwork plaque on the inner return of each lobby pier.
    const side=x>mid?1:-1,t=side===1?l+.224:r-.224
    if(poster&&Math.abs(t-poster.centre)<poster.w*.5+.264)return
    if(!store&&side===1)return
    m.panel(q(t,.108),u,y+.362,.344,1.943,ink,T.metal)
    n.panel(q(t,.124),u,y+.393,.319,1.879,trim,T.screen,1,6)
    for(const s of [-1,1])n.panel(q(t+s*.184,.13),u,y+.312,.038,2.044,trim,brass)
  }
  let left=0
  for(const v of cuts){
    const edge=v.door?.236:.093
    pier(left,v.x-v.w*.5-edge)
    left=v.x+v.w*.5+edge
    if(v.door)continue
    const h=v.base-y-.164
    if(h<.145)continue
    m.panel(q(v.x,.178),u,y+.025,v.w,h,scale(stone,.712),T.dressedStone,v.w*.681,h)
    n.panel(q(v.x,.186),u,y+h-.028,v.w,.044,trim,brass)
  }
  pier(left,len)
  const lobby=front&&towerLobby&&door?.awning
  const first=lobby?Math.floor((mid-lobby.span*.5)/width):-1
  const last=lobby?Math.ceil((mid+lobby.span*.5)/width):-1
  const top=y+(high?2:1)*dy-.38
  for(let k=0;k<=cols;k++){
    const jamb=k===0||k===cols
    const x=k===0?.073:k===cols?len-.073:k*width
    const span=jamb?.133:.262
    const feature=lobby&&(k===first||k===last)
    const clear=cuts.every(v=>Math.abs(x-v.x)>v.w*.5+span*.5+(v.door?.301:.101))
    const start=clear?y+.028:y+dy+.285
    if(start>=top-.12)continue
    const d=feature?.282:.219
    m.panel(q(x,d),u,start,span,top-start,ink,T.metal)
    for(const s of [-1,1]){
      const e=x+s*span*.5
      m.wall(q(e,.041),q(e,d),start,top-start,scale(ink,.68),T.metal)
      if(!jamb&&high)n.panel(q(x+s*.084,d+.008),u,start,.028,top-start,trim,brass)
    }
    if(feature){
      const h=y+dy+.28,depth=Math.min(.672,gap-.044)
      if(depth>d+.024){
        const r=jamb?.056:.111
        for(const s of [-1,1]){
          const e=x+s*r
          m.wall(q(e,d),q(e,depth),h,top-h,trim,brass)
        }
        m.panel(q(x,depth),u,h,2*r,top-h,trim,brass)
        n.panel(q(x,depth+.009),u,h+.037,.086,top-h-.073,ink,T.metal)
      }
    }
  }
  if(!high||front&&!lobby)return
  // A perforated bronze frieze fits in the dark band between the retail
  // lintels and mezzanine glass. Each length is cut to one real bay.
  const rail=y+dy+.367
  m.panel(q(len*.5,.138),u,lintel,len,rail-lintel,ink,T.metal)
  for(const v of windows){
    if(v.level!==1)continue
    const h=rail-.284
    n.panel(q(v.x,.173),u,h,v.w,.24,trim,T.screen,Math.round(v.w/.256),1)
    n.panel(q(v.x,.176),u,h-.044,v.w,.036,trim,brass)
  }
  if(lobby)lobbyHead(tile,w,lobby,finish,first,last)
}

// The lower canopy carries the tenant. A broader folded metal head ties
// its ends to the mezzanine piers, with a recessed light under either wing.
function lobbyHead(tile,w,{depth,span},{form,ink,trim,light},first,last){
  const {q,u,y,len,cols,mid,dw,dy}=w,m=tile.base,n=tile.near
  const x=(first+last)*len/(2*cols),width=(last-first)*len/cols
  if(width<span+.31||depth<.62)return
  const d=depth-.047,base=y+3.133
  const plate=form==='terraces'?T.metal:T.brass
  m.box(q(x,d*.5),base,width,.137,d,ink,T.metal,u,true)
  m.box(q(x,d*.5),base+.137,width,.068,d+.049,trim,plate,u,true)
  n.panel(q(x,d+.007),u,base+.031,width-.131,.041,light,T.tube)
  for(const sign of [-1,1]){
    const post=x+sign*(width*.5-.131),edge=mid+sign*span*.5
    const wing=Math.abs(post-edge)
    if(wing>.321){
      n.flat(q((post+edge)*.5,d*.62),u,base-.006,wing-.12,d*.451,trim,T.screen,
        Math.max(1,Math.round(wing/.231)),2)
      n.beam(at(q(post,d-.063),base+.199),at(q(post,.102),y+dy+.451),.037,trim,plate,5)
    }
    const inner=mid+sign*(dw*.5+.118)
    n.panel(q(inner,.238),u,y+1.623,.049,.601,light,T.tube)
  }
}
