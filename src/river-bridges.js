import {gradeEase as ease} from '../Elsewhere/src/grade.js'
import {GRID,SIZE,add,at,bounds,clamp,dist,dot,hits,inShape,lane,lerp,middle,mix,normal,offset,pad,segDist2,sub,unit,width} from './geo.js'
import {T} from './mesh.js'
import {riverSample} from './riverbed.js'
import {supportPoint} from './levels.js'
import {quayBridge,carvedRail,cutwater} from './chinese-bridges.js'
import {shireCrossing,stoneParapet} from './shire-bridge.js'
import {adjoiningSpans,fitVault,buildVault} from './shire-bridge-vault.js'
import {vaultCeiling} from './shire-bridge-profile.js'
import {bridgeBanks} from './shire-bridge-banks.js'

const step=SIZE/GRID
const cream=0xccc2ac,steel=0x495552,stone=0x999384
const pavement=/\/pavement-?\d+$/

// Prevent a rising third-person or photo camera from passing through
// the overhead slab. Railings and supports already have ordinary walls.
export function riverCamera(space,p,y,q,dy,t){
  const spans=space.get?.(p)?.crossings
  if(!spans||dy<=0)return t
  for(const s of spans){
    for(let j=0;j<=8;j++){
      const k=t*j/8,point=lerp(p,q,k),h=supportPoint(s,point)
      if(h===undefined||y>h)continue
      const soffit=s.vault?Math.min(h-s.slab,vaultCeiling(s.vault,point)):h-s.slab
      const ceiling=(soffit-.2-y)/dy
      if(ceiling<k){t=Math.max(.01,Math.min(t,ceiling));break}
    }
  }
  return t
}

// Only legacy crossings have an estimated height. Explicit atlas surveys
// (canals, stations, dams and the abbey) already own their decks.
function section(f,rows){
  const p=f.p
  let length=0,channel,stream,confluence=false
  for(let i=1;i<p.length;i++){
    const span=dist(p[i-1],p[i])
    length+=span
    const count=Math.max(2,Math.ceil(span/1.5))
    for(let j=0;j<=count;j++){
      const s=riverSample(rows,...lerp(p[i-1],p[i],j/count))
      if(s&&s.gap<=0){
        if(stream&&stream!==s.row.id)confluence=true
        stream=s.row.id
      }
      if(s&&(!channel||s.gap<channel.gap))channel=s
    }
  }
  if(channel?.gap<=0&&length>.2)return {length,channel,confluence}
}

// Seat both ends on their original bearings. A steep crown can otherwise
// concentrate most of the climb into the first few metres. The two grade
// limits form an upper envelope that also tells us how much headroom a
// low bridge can gain without lifting either street or thinning the slab.
function fitShireCrown(surface,shire){
  const {path,heights}=surface.structure
  const low=shire.level+surface.slab,target=low+1.18,grade=.105
  const shallow=heights.every(y=>y>=low&&y<target)
  const stations=[0]
  for(let i=1;i<path.length;i++)stations.push(stations[i-1]+dist(path[i-1],path[i]))
  const run=stations.at(-1)
  if(Math.abs(heights[0]-heights.at(-1))>run*grade)return
  const fitted=stations.map((x,i)=>{
    if(!i||i===path.length-1)return heights[i]
    const ceiling=Math.min(heights[0]+grade*x,heights.at(-1)+grade*(run-x))
    return Math.min(ceiling,shallow?target:heights[i])
  })
  if(shallow&&!fitted.includes(target))return
  let previous
  for(let i=1;i<path.length;i++){
    // Do not trade a usable channel for a gentler slope.
    if(fitted[i]<heights[i]&&fitted[i]<target)return
    const slope=(fitted[i]-fitted[i-1])/(stations[i]-stations[i-1])
    if(!Number.isFinite(slope)||Math.abs(slope)>grade+.000001||
      shallow&&i>1&&Math.abs(slope-previous)>.08)return
    previous=slope
  }
  surface.structure.heights=fitted
}

function design(f,relief,rows,ids,fs){
  const crossing=section(f,rows)
  if(!crossing)return
  const {length,channel}=crossing,p=f.p,t=f.tags
  const rail=!!t.railway,foot=t.highway==='footway'||t.highway==='cycleway'
  const sidewalk=ids.has(f.id+'/pavement-1')||ids.has(f.id+'/pavement1')
  const half=width(t)*.5,r=half+(sidewalk?1.96:rail?.43:foot?.12:.27)
  const slab=foot?.32:rail?.61:clamp(.405+length*.0017,.44,.72)
  const crown=Math.min(length*.0115,rail?.22:.81)
  const y0=relief.height(...p[0]),y1=relief.height(...p.at(-1))
  const target=channel.level+slab+clamp(2.12+channel.width*.015,2.16,3.36)
  let lift=target-crown*.67-(y0+y1)*.5
  const path=[p[0]],heights=[y0]
  let s=0
  for(let i=1;i<p.length;i++){
    const span=dist(p[i-1],p[i]),n=Math.ceil(span/6)
    for(let j=1;j<=n;j++){
      const t=(s+span*j/n)/length
      path.push(j===n?p[i]:lerp(p[i-1],p[i],j/n))
      heights.push(mix(y0,y1,t)+4*t*(1-t)*crown)
    }
    s+=span
  }
  // The deepest point need not be the middle, especially at an oblique
  // crossing. Check all wetted stations, including a junction at either end.
  for(let i=0;i<path.length;i++){
    const s=riverSample(rows,...path[i])
    if(s&&s.gap<r+.85)lift=Math.max(lift,s.level+slab+2.12-heights[i])
  }
  lift=clamp(lift,.125,1.18)
  for(let i=0;i<heights.length;i++)heights[i]+=lift
  const seats=[p[0],p.at(-1)].map(q=>riverSample(rows,...q)?.gap??15)
  // Return to the local street elevation on a dry abutment. Keeping a
  // tall crown all the way to a doorway would leave a vertical kerb.
  for(const end of [0,1]){
    const k=end?heights.length-1:0
    const approach=dist(path[k],path[end?k-1:1])
    heights[k]-=Math.min(lift-.071,approach*.067)*ease((seats[end]-r-1.5)/3)
  }
  const surface={id:f.id,r,box:pad(f.box,r),p,overWater:true,slab,road:!foot&&!rail,structure:{path,heights}}
  const shire=shireCrossing(f,channel)
  if(shire&&crossing.confluence)shire.confluence=true
  if(shire&&surface.road&&!shire.confluence&&seats.every(gap=>gap>r))fitShireCrown(surface,shire)
  const quay=shire?undefined:quayBridge(f,fs,channel,length,r,heights)
  return {surface,half,sidewalk,foot,rail,length,joins:[],seats,quay,shire}
}

// A street can start on a bridge over a narrow channel. Keep the junction
// open, bring the side road up to it, and leave the water flowing beneath.
function joinSpans(a,b){
  if(a.rail!==b.rail||!hits(a.surface.box,b.surface.box))return
  if((a.shire||b.shire)&&!adjoiningSpans(a.surface,b.surface))return
  const overlap=[]
  let top=-Infinity
  for(const plan of [a,b]){
    const s=plan.surface,other=plan===a?b.surface:a.surface
    plan.joins.push(other)
    const {path,heights}=s.structure
    for(let i=0;i<path.length;i++){
      const p=path[i],h=supportPoint(other,p)
      if(h===undefined||Math.abs(h-heights[i])>1.34)continue
      top=Math.max(top,h,heights[i])
      overlap.push(p)
      if(i!==0&&i!==path.length-1)continue
      if(!other.p.some((q,j)=>j>0&&segDist2(p,other.p[j-1],q)<.12))continue
      const end=i?1:0
      plan.seats[end]=null
      s.openEnds=(s.openEnds||0)|(1<<end)
    }
  }
  if(!overlap.length)return
  for(const {surface:s,seats} of [a,b]){
    const {path,heights}=s.structure,other=s===a.surface?b.surface:a.surface
    const reach=Math.min(s.r,other.r)
    for(let i=0;i<path.length;i++){
      let d=18
      for(const p of overlap)d=Math.min(d,dist(p,path[i]))
      if(i===0||i===path.length-1){
        // Only adjacent ends share a level apron. An approach that
        // joins the middle of another deck must leave that deck's
        // separate ramp free to descend to the street.
        if(d<=reach&&Math.min(dist(path[i],other.p[0]),dist(path[i],other.p.at(-1)))<=reach)
          s.cornerEnds=(s.cornerEnds||0)|(i?2:1)
        else if(seats[i?1:0]>s.r+1.2)continue
      }
      heights[i]=mix(heights[i],top,ease((18-d)/12))
    }
  }
}

// Some mapped side roads join at a point over water, or the cut that
// separates a road and a bridge lies in the shallows. Support the wet end
// of that same centreline as far as the dry shoulder. Never change the
// atlas path, route ID, tags or where the junction is.
function continuations(decks,relief,fs,rows,ids){
  const main=[...decks.values()].filter(d=>d.surface.road)
  if(!main.length)return
  for(const f of fs){
    const t=f.tags
    if(f.kind!=='line'||t.bridge||t.tunnel||t.covered||!lane(t)||f.structure||f.transit||f.hydro||f.port||f.polder||f.abbey)continue
    for(const end of [0,1]){
      const first=f.p.at(-end),s=riverSample(rows,...first)
      if(!s||s.gap>width(t)*.5+.42||!main.some(b=>supportPoint(b.surface,first)!==undefined))continue
      const path=end?f.p.slice().reverse():f.p
      const p=[first],shoulder=width(t)*.5+2.7
      let finished=false
      for(let i=1;i<path.length&&!finished;i++){
        const a=path[i-1],b=path[i],n=Math.ceil(dist(a,b)/3)
        for(let j=1;j<=n;j++){
          const q=j===n?b:lerp(a,b,j/n)
          if((riverSample(rows,...q)?.gap??Infinity)>shoulder||dist(first,q)>135){
            p.push(q);finished=true;break
          }
        }
        if(!finished)p.push(b)
      }
      if(p.length<2)continue
      const plan=design({...f,p,box:bounds(p)},relief,rows,ids)
      if(!plan)continue
      plan.extension=true
      decks.set(f.id+'/approach/'+end,plan)
      if(!finished)break
    }
  }
}

export function riverCrossings(relief,fs,rows,box){
  if(!rows.length)return
  const candidates=fs.filter(f=>f.kind==='line'&&f.tags.bridge&&!f.tags.tunnel&&!f.tags.covered&&(f.tags.highway||f.tags.railway==='rail')&&
    !f.structure&&!f.transit&&!f.abbey&&!f.polder&&!f.hydro&&!f.port&&hits(box,f.box))
  const ids=new Set(candidates.map(f=>f.id))
  const decks=new Map()
  for(const f of candidates){
    if(pavement.test(f.id)&&ids.has(f.id.replace(pavement,'')))continue
    const plan=design(f,relief,rows,ids,fs)
    if(plan)decks.set(f.id,plan)
  }
  if(!decks.size)return
  continuations(decks,relief,fs,rows,ids)
  const plans=[...decks.values()]
  for(let i=0;i<plans.length;i++)for(let j=0;j<i;j++)joinSpans(plans[i],plans[j])
  for(const plan of plans)if(plan.shire)fitVault(plan)
  // Sidewalks are mapped as separate ways. Carry both on one slab, with
  // railings only on its outer edges. Keep all three navigation IDs.
  for(const id of ids)if(pavement.test(id)&&decks.has(id.replace(pavement,'')))decks.set(id,null)
  return decks
}

// Ease the road into the bearing seat on dry ground. Use original endpoints
// and a compact support radius so adjoining sectors compute the same ramp.
export function bridgeApproaches(tile,heights,fixed){
  const {crossings,box,riverDepth}=tile
  if(!crossings)return
  const priority=crossings.length>1?new Float32Array(heights.length):null
  for(const {structure:{path,heights:top},r,openEnds,cornerEnds} of crossings){
    for(const side of [0,-1]){
      if(openEnds&(side?2:1))continue
      const p=path.at(side),u=unit(sub(p,path.at(side? -2:1))),v=normal(u)
      // Carry the level apron across the full lane of the adjoining
      // deck before easing back into the street on dry ground.
      const corner=cornerEnds&(side?2:1)
      const margin=r+19
      const left=Math.max(0,Math.ceil((p[0]-margin-box[0])/step)),right=Math.min(GRID,Math.floor((p[0]+margin-box[0])/step))
      const begin=Math.max(0,Math.ceil((p[1]-margin-box[1])/step)),end=Math.min(GRID,Math.floor((p[1]+margin-box[1])/step))
      for(let j=begin;j<=end;j++)for(let i=left;i<=right;i++){
        const k=i+j*(GRID+1)
        const delta=[box[0]+i*step-p[0],box[1]+j*step-p[1]]
        const along=dot(delta,u),across=Math.abs(dot(delta,v))
        const weight=ease((r+4.6-across)/3.7)*ease((along+4.7)/3.2)*ease((16-along)/(corner?9:14))
        if(!weight)continue
        if(riverDepth?.[k]>0&&along< -1.7)continue
        const h=heights[k]
        // A building's foundation has an extra diagonal of apron. Meet
        // the centre of the dry lane on this apron without ever altering
        // the footprint itself. Closely spaced streets share the strongest
        // ramp here, independent of which one was painted last.
        if(fixed[k]===2){
          if(Math.abs(along)>2.23||across>r-.57||Math.abs(top.at(side)-h)>.61)continue
          const q=add(p,delta)
          if(tile.fs.some(f=>f.kind==='area'&&f.tags.building&&inShape(q,f)))continue
        }
        if(priority){
          const score=corner?weight:weight/(1+.16*Math.abs(along)+.024*across)
          if(score<=priority[k])continue
          priority[k]=score
        }
        heights[k]=mix(h,top.at(side)-.025,weight)
        if(riverDepth?.[k])riverDepth[k]+=h-heights[k]
      }
    }
  }
}

function pier(tile,p,u,h,surface,quay,shire){
  const m=tile.base,{r}=surface
  const under=h-.44
  m.box(p,under,1.41,.47,2*r-.28,shire?.stone??stone,shire?T.limestone:T.precast,u,true)
  for(const side of [-1,1]){
    const q=add(p,normal(u),side*r*.56)
    if(quay)cutwater(tile,q,h,quay.stone)
    else{
      m.box(q,h-12,1.13,11.61,.85,shire?.stone??stone,shire?T.limestone:T.precast,u)
      m.box(q,h-1.03,1.27,.67,1.13,shire?.cap??0x7f827b,shire?T.dressedStone:T.concrete,u)
    }
    tile.solid(q,q,h-12,11.59,null,.6)
    if(surface.road)tile.solids.at(-1).underBridge=surface.id
  }
}

// Seat the deck on the dry shoulder. The wing walls retain the approach
// fill, and flare out at the landward end to expose a little concrete coping.
function abutment(tile,p,q,y,z,surface,bank,quay,shire){
  const m=tile.base,u=unit(sub(q,p)),v=normal(u),{r,slab}=surface
  const reach=Math.min(dist(p,q),clamp(.61*bank,.46,5.47))
  const b=add(p,u,reach),h=mix(y,z,reach/dist(p,q))-slab
  if(!shire)tile.near.box(p,y-.011,.137,.021,2*r-.423,0x353837,T.metal,u)
  const finish=shire?T.limestone:quay?T.ashlar:T.precast,wall=shire?.stone??quay?.stone??stone
  m.box(b,h-4.43,.85,4.14,2*r+.25,wall,finish,u)
  m.box(b,h-.39,1.13,.42,2*r+.42,shire?.cap??0xb5ad9d,shire?T.dressedStone:T.concrete,u,true)
  tile.solid(add(b,v,-r),add(b,v,r),h-4.43,4.41,null,.445)
  if(surface.road)tile.solids.at(-1).underBridge=surface.id
  for(const side of [-1,1]){
    const inner=add(p,v,(r+.65)*side),outer=add(b,v,(r+.044)*side)
    const axis=unit(sub(outer,inner)),length=dist(inner,outer)
    const c=middle(inner,outer)
    m.box(c,h-3.5,length+.25,3.45,.26,wall,finish,axis)
    m.box(c,h-.15,length+.31,.23,.37,shire?.cap??cream,shire?T.dressedStone:T.concrete,axis)
    tile.solid(inner,outer,h-3.5,3.58,null,.16)
  }
}

export function buildRiverBridge(tile,plan,crop){
  if(!plan)return
  const {surface:{structure:{path,heights},r,slab,vault},half,sidewalk,foot,rail,length,quay,shire}=plan
  const m=tile.base,n=tile.near
  if(quay&&tile.riverDepth&&hits(pad(tile.box,17),plan.surface.box))(tile.quayBridges??=[]).push(quay)
  if(vault)buildVault(tile,plan)
  if(shire&&tile.riverDepth)bridgeBanks(tile,plan)
  const sides=offset(path,1).map((p,i)=>sub(p,path[i]))
  const point=(j,w,h=0)=>at(add(path[j],sides[j],w),heights[j]+h)
  const roadPoint=(j,w)=>[...add(path[j],sides[j],w),heights[j]]
  const count=Math.ceil(length/29)
  let progress=0,next=1
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],len=dist(a,b),u=unit(sub(b,a))
    const y=heights[i-1],z=heights[i],s=progress
    progress+=len
    const support=next<count&&progress>=length*next/count
    if(support)next++
    // Clip only the running surface. Its UVs now address the same splat as
    // the approach, so all road finishes, dividers and puddles match for
    // every number of lanes, at no additional draw call or texture cost.
    if(!rail&&!foot){
      const w=sidewalk?half:r-.246
      const face=crop([roadPoint(i-1,-w),roadPoint(i,-w),roadPoint(i,w),roadPoint(i-1,w)],tile.box)
      if(face.length>=3)(tile.riverRoad??=[]).push(face)
    }
    if(!tile.owns(middle(a,b)))continue
    // Miter every strip against the same cross section, including the
    // concrete soffit, so a bend can't open a crack over the river.
    const band=(l,h,k,g,c,mat)=>{
      const d=Math.hypot(k-l,g-h)
      m.quad(point(i-1,l,h),point(i,l,h),point(i,k,g),point(i-1,k,g),c,mat,len/3,d/3)
    }
    if(!vault)band(-r,-slab,r,-slab,0x686963,shire?T.limestone:T.precast)
    if(foot||rail)band(-r,0,r,0,shire?.cap??(foot?0x977b59:0x696560),shire?T.paving:foot?T.boards:T.gravel)
    for(const side of [-1,1]){
      const edge=(r-.115)*side
      const l=add(a,sides[i-1],edge),q=add(b,sides[i],edge)
      if(plan.joins.some(s=>[l,q,middle(l,q)].some(x=>Math.abs(supportPoint(s,x)-y)<1.34))){
        // Finish the side and dropped kerb across the open junction.
        band(side*r,-slab,side*r,0,shire?.stone??stone,shire?T.limestone:T.precast)
        band(side*(sidewalk?half:r-.25),0,side*r,0,0xb3aca0,T.paving)
        continue
      }
      if(shire){
        stoneParapet(tile,plan,sides,i,side,s)
        continue
      }
      band(side*r,-slab,side*r,.096,quay?.stone??stone,quay?T.ashlar:T.precast)
      band(side*r,.096,edge-side*.136,.096,cream,T.concrete)
      band(edge-side*.136,.096,edge-side*.136,0,stone,T.precast)
      band(side*(r+.009),-.127,side*(r+.009),-.29,steel,quay?T.slab:T.metal)
      if(sidewalk){
        band(side*half,.071,side*(r-.245),.071,0xb3aca0,T.paving)
        band(side*half,.071,side*half,0,stone,T.concrete)
      }
      if(rail){
        const w=.73*side
        m.beam(point(i-1,w,.079),point(i,w,.079),.078,steel,T.metal,5)
      }
      if(quay)carvedRail(tile,l,q,y,z,quay,i,i===path.length-1)
      else{
        for(const h of [.526,1.04])m.beam(at(l,y+h),at(q,z+h),h>.6?.069:.045,steel,T.metal,5)
        const posts=Math.ceil(len/2.65)
        for(let j=0;j<posts+(i===path.length-1?1:0);j++){
          const p=lerp(l,q,j/posts),h=mix(y,z,j/posts)
          m.box(p,h+.051,.126,1.014,.12,steel,T.metal,u)
          if(j===0)n.box(p,h+.742,.142,.141,.131,0xc69543,T.mark,u)
        }
      }
      tile.solid(l,q,Math.min(y,z)-slab,1.09+slab+Math.abs(z-y),null,.108)
    }
    if(vault)continue
    if(support)pier(tile,b,u,z-slab,plan.surface,quay,shire)
    for(const j of [i-1,i]){
      if(j!==0&&j!==path.length-1)continue
      if(plan.seats[j?1:0]===null)continue
      const k=j?j-1:j+1
      abutment(tile,path[j],path[k],heights[j],heights[k],plan.surface,plan.seats[j?1:0],quay,shire)
    }
  }
}
