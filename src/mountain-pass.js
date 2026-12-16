import {portalLength} from './road-profile.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {walkSurface,supportPoint} from './levels.js'
import {add,along,at,bounds,clamp,dist,dist2,length,nearest,GRID,HALF,inside,lerp,mix,normal,pad,segments,segDist2,SIZE,sub,unit,width} from './geo.js'
import {T} from './mesh.js'
import {railing,ribbon,sections} from './isle-craft.js'

// Surface approaches, viaducts and bores share a surveyed datum. Keep
// height separate from the hill so a hiker above the tunnel can stay there.
export function mountainFloors(fs){
  const floors=[]
  for(const f of fs)if(f.pass){
    const r=width(f.tags)*.5+.44
    const kind=f.tags.tunnel?'tunnel':f.tags.bridge?'viaduct':'mountain'
    floors.push({...walkSurface(f,true),r,box:pad(f.box,r),round:true,pass:true,kind,
      ...(f.tags.tunnel&&{portal:f.pass})})
  }
  return floors
}

// Town speed limits and water crossings can introduce new end vertices.
// Interpolate them on the same original survey as the atlas inspector.
export function gradedWay(f){
  const path=f.p
  if(f.structure.path===path)return f
  return {...f,structure:{path,heights:path.map(p=>structureAt(f.structure,p))}}
}

// A bore needs rock over the lining, a viaduct needs daylight under its
// deck. Use the same two-metre samples at either side of a sector boundary.
// Leave the landscape beyond the walls, and the river under a span, intact.
export function shapePasses(tile){
  const step=SIZE/GRID,x0=tile.box[0],z0=tile.box[1]
  for(const f of tile.fs){
    const bore=f.tags.tunnel
    if(!f.pass||(!bore&&!f.tags.bridge))continue
    const r=width(f.tags)*.5+2.4
    const road=gradedWay(f),ys=road.structure.heights
    segments(f,pad(tile.box,r+5),(a,b,u,v,s,e,len,k)=>{
      const lo=add(a,u,s),hi=add(a,u,e)
      const left=Math.max(0,Math.ceil((Math.min(lo[0],hi[0])-r-x0)/step))
      const right=Math.min(GRID,Math.floor((Math.max(lo[0],hi[0])+r-x0)/step))
      const top=Math.max(0,Math.ceil((Math.min(lo[1],hi[1])-r-z0)/step))
      const bottom=Math.min(GRID,Math.floor((Math.max(lo[1],hi[1])+r-z0)/step))
      const start=k===1&&f.pass.entrance,end=k===f.p.length-1&&f.pass.exit
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
        const x=x0+i*step-a[0],z=z0+j*step-a[1],along=x*u[0]+z*u[1]
        if(start&&along<0||end&&along>len)continue
        const at=clamp(along,0,len)
        if((x-u[0]*at)**2+(z-u[1]*at)**2>r*r)continue
        const y=mix(ys[k-1],ys[k],at/len),q=i+j*(GRID+1),h=tile.heights[q]
        if(bore){
          const into=Math.min(start?along:Infinity,end?len-along:Infinity)
          // Bench the lip on the lintel so terrain can continue across
          // the roof without a vertical sheet across the open mouth.
          tile.heights[q]=mix(y+7.55,Math.max(h,y+7.55),clamp((into-5)/7))
        }else tile.heights[q]=Math.min(h,y-.095)
      }
    })
    if(!bore)continue
    for(const start of [true,false]){
      if(!(start?f.pass.entrance:f.pass.exit))continue
      const p=f.p.at(start?0:-1)
      if(!inside(p,pad(tile.box,r+4)))continue
      const u=unit(sub(f.p.at(start?1:-2),p))
      ;(tile.openings??=[]).push({p:sub(p,tile.origin),u,r})
    }
  }
}

// Only a sector containing a portal needs a different index buffer.
// Remove triangles straddling the opening. The concrete apron, arch and
// wing walls overlap the grid beyond this rectangle on all four sides.
export function portalIndices(indices,openings){
  if(!openings?.length)return indices
  const out=new Uint16Array(indices.length),r=GRID+1,step=SIZE/GRID
  let cursor=0
  for(let j=0;j<indices.length;j+=3){
    const k=indices[j],off=(j%6?2:1)/3
    const x=(k%r+(j%6?-1:0)+off)*step-HALF,z=(Math.floor(k/r)+off)*step-HALF
    if(openings.some(({p,u,r})=>{
      const a=x-p[0],b=z-p[1]
      return Math.abs(a*u[0]+b*u[1])<2.15&&Math.abs(a*u[1]-b*u[0])<r-.85
    }))continue
    out[cursor++]=indices[j];out[cursor++]=indices[j+1];out[cursor++]=indices[j+2]
  }
  return out.subarray(0,cursor)
}

// The short daylight section between two structures still uses the same
// asphalt, especially important in snow where a bare strip looks like ice.
export function passConnector(tile,f){
  if(!f.pass||f.tags.tunnel||f.tags.bridge||length(f.p)>45)return false
  return [f.p[0],f.p.at(-1)].every(p=>tile.fs.some(s=>s.pass&&(s.tags.bridge||s.tags.tunnel)&&
    (dist2(s.p[0],p)<.0001||dist2(s.p.at(-1),p)<.0001)))
}

export function mountainLink(tile,f){
  sections(tile,gradedWay(f),6,e=>asphalt(tile,e,width(f.tags),+f.tags.lanes||2,false))
}

function asphalt(tile,e,w,lanes,bridge){
  const m=tile.base
  if(bridge)ribbon(m,e,w+.46,-.13,.85,0xb7af9c,T.precast)
  ribbon(m,e,w+.06,.018,bridge?.23:.16,0x656866,T.asphalt)
  for(const side of [-1,1]){
    ribbon(m,e,.14,.035,0,0xf2edd4,T.mark,side*(w*.5-.36))
    ribbon(m,e,.27,.19,.23,0xbab2a3,T.concrete,side*(w*.5-.095))
  }
  for(let l=1;l<lanes;l++){
    const offset=(l/lanes-.5)*w
    if(l*2===lanes){
      for(const side of [-1,1])ribbon(m,e,.105,.035,0,0xf5be60,T.mark,side*.106)
    }else if(Math.floor(e.start/6)%2===0)ribbon(m,e,.135,.035,0,0xf6edce,T.mark,offset)
  }
}

function viaduct(tile,f,e,w){
  const m=tile.base,level=(e.h+e.y)/2
  for(const side of [-1,1]){
    const offset=side*w/2,a=add(e.a,e.left,offset),b=add(e.b,e.right,offset)
    railing(tile,a,b,e.h+.12,e.y+.12,0x566267,false,1.1)
    ribbon(m,e,.16,.78,.26,0x9da8a8,T.metal,offset)
    ribbon(m,e,.52,-.89,.54,0x948c80,T.concrete,.65*offset)
    if(Math.floor(e.start/12)!==Math.floor((e.start+e.len)/12)){
      const q=add(e.p,e.v,offset-side*.09)
      m.box(q,level+.72,.18,.16,.055,side>0?0xf28b36:0xeeeecc,T.light,e.u)
    }
  }
  // Piers are stationed along the whole survey. Do not drop a support
  // onto an existing road underneath the deck.
  if(Math.floor((e.start+18)/36)===Math.floor((e.start+18+e.len)/36))return
  const foot=tile.h(e.p)-1.8,depth=level-foot
  if(depth<4||tile.paths.some(g=>g!==f&&g.id!==f.id&&g.kind==='line'&&
    g.p.some((p,i)=>i&&segDist2(e.p,g.p[i-1],p)<(width(g.tags)*.5+3)**2)))return
  const stone=0x9e9584
  m.box(e.p,level-2.52,2.55,1.47,w-.62,stone,T.concrete,e.u,true)
  for(const side of [-1,1]){
    const q=add(e.p,e.v,side*w*.192),r=clamp(.66+depth*.007,.77,1.7)
    m.pole(q,foot,depth-2.24,r,stone,T.precast,10,r*.78)
    tile.solid(q,q,foot,depth-2.24,null,r)
  }
}

function bore(tile,e,w){
  const m=tile.base,n=tile.near,r=w*.5
  // Inward-facing vault. Individual panels share their cross-sections
  // even where a curve, a change of slope and a tile edge coincide.
  const arc=[[-r,-.19],[-r,.82],[-r,1.01],[-r,3.58]]
  for(let j=1;j<=10;j++){
    const t=Math.PI*j/10
    arc.push([-r*Math.cos(t),3.58+2.68*Math.sin(t)])
  }
  arc.push([r,1.01],[r,.82],[r,-.19])
  const a=([x,y])=>at(add(e.a,e.left,x),e.h+y)
  const b=([x,y])=>at(add(e.b,e.right,x),e.y+y)
  for(let j=1;j<arc.length;j++){
    const p=arc[j-1],q=arc[j],stripe=j===2||j===arc.length-2
    const upper=j>3&&j<arc.length-3,base=j===1||j===arc.length-1
    const tone=stripe?0xf4ad40:upper?0x5d645f:base?0x435155:0xb0b4ac
    m.quad(a(p),b(p),b(q),a(q),tone,stripe?T.mark:upper?T.concrete:T.wallTile,e.len*.3,dist(p,q)*.3)
  }
  const level=(e.h+e.y)*.5
  for(const side of [-1,1]){
    const offset=side*r
    const a=add(e.a,e.left,offset),b=add(e.b,e.right,offset)
    tile.solid(a,b,Math.min(e.h,e.y)-.1,4.22+Math.abs(e.h-e.y),null,.1)
    const x=offset*.57
    n.beam(at(add(e.a,e.left,x),e.h+5.64),at(add(e.b,e.right,x),e.y+5.64),.075,0x263536,T.metal,5)
    const p=add(e.p,e.v,offset-side*.095)
    m.box(p,level+.69,.17,.11,.072,side>0?0xff9538:0xfceeb6,T.light,e.u)
  }
  if(Math.floor(e.start/11)!==Math.floor((e.start+e.len)/11)){
    tile.lights.push({p:e.p,y:level+4.86,kind:'strip',cold:true,floor:level-.7,
      bounds:[e.p[0]-9,e.p[1]-9,e.p[0]+9,e.p[1]+9]})
    for(const side of [-1,1]){
      const p=add(e.p,e.v,side*r*.57)
      m.box(p,level+5.48,2.08,.27,.42,0x343b3d,T.metal,e.u,true)
      m.box(p,level+5.383,1.92,.103,.29,0xffefcc,T.light,e.u,true)
    }
  }
}

function portal(tile,e,w,f,start){
  const m=tile.base,p=start?e.a:e.b,r=w/2
  const u=start?e.u:[-e.u[0],-e.u[1]],v=normal(u)
  const y=start?e.h:e.y,slope=(start?e.y-e.h:e.h-e.y)/e.len
  const len=portalLength,a=add(p,u,-len),h=y-len*slope,c=add(p,u,-len/2)
  const apron={p:c,a,b:p,left:v,right:v,h,y,u,v,start:-len,len,first:true,last:false}
  if(!tile.fs.some(g=>g.pass&&!g.tags.tunnel&&!g.tags.bridge&&
      (dist2(g.p[0],p)<.0001||dist2(g.p.at(-1),p)<.0001)&&passConnector(tile,g))){
    asphalt(tile,apron,w,+f.tags.lanes||2,false)
  }
  bore(tile,apron,w)
  const gray=0xaba698,dark=0x524e46
  for(const side of [-1,1]){
    const pos=add(p,v,side*(r+1.83))
    m.box(pos,y-2.1,len*2,9.8,3.66,gray,T.ashlar,u,true)
    m.box(add(a,v,side*(r+.39)),h-.15,.39,3.92,.84,0x747873,T.concrete,u)
    for(let i=0;i<4;i++){
      const z=side*(r+.38)
      m.box(add(add(a,u,-.208),v,z),h+.37+i*.65,.1,.33,.43,i%2?0x343533:0xffc24a,T.mark,u)
    }
    const from=add(a,v,side*(r+.41)),to=add(add(a,u,-5.7),v,side*(r+3.6))
    const axis=unit(sub(to,from))
    m.box(lerp(from,to,.5),h-1.8,dist(from,to),3.2,.65,gray,T.ashlar,axis)
    tile.solid(from,to,h-.7,2.18,null,.32)
  }
  m.box(p,y+6.49,len*2,1.16,w+7.37,gray,T.concrete,u,true)
  m.box(p,y+7.60,len*2+.42,.29,w+7.85,dark,T.precast,u,true)
  const lip=(i,extra=0)=>{
    const t=Math.PI*i/14
    return at(add(add(a,u,extra?-.24:-.015),v,-(r+extra)*Math.cos(t)),h+3.58+(2.68+extra)*Math.sin(t))
  }
  for(let i=0;i<14;i++){
    const s=lip(i),t=lip(i+1)
    const top=q=>[q[0],y+6.55,q[2]]
    m.quad(s,t,top(t),top(s),gray,T.ashlar,.45,1)
    m.quad(s,t,lip(i+1,.39),lip(i,.39),i%2?0xbdb5a4:0xcac3ae,T.concrete,.33,.33)
  }
  if(f.tags.ref){
    const face=add(a,u,-.205)
    m.box(face,y+6.71,3.12,.78,.24,dark,T.metal,v,true)
    tile.label(add(face,u,-.132),v,y+6.75,3,.68,f.tags.ref,0x17584e,1)
  }
}

export function mountainStructure(tile,f){
  const w=width(f.tags),bridge=!!f.tags.bridge
  sections(tile,gradedWay(f),6,e=>{
    asphalt(tile,e,w,+f.tags.lanes||2,bridge)
    if(bridge)viaduct(tile,f,e,w)
    else{
      bore(tile,e,w)
      if(e.first&&f.pass.entrance)portal(tile,e,w,f,true)
      if(e.last&&f.pass.exit)portal(tile,e,w,f,false)
    }
  })
}

// Match the existing weather shader's sixteen-edge limit. Follow the next
// few bends, retaining an open end at a portal so the rain is still visible
// over the approaches. The same point on top of the mountain has no roof.
export function tunnelRoof(g){
  const sector=g.space?.get?.(g.p)
  if(!sector?.pass||g.flight)return
  for(const s of sector.surfaces){
    if(!s.portal)continue
    const y=supportPoint(s,g.p)
    if(y===undefined||Math.abs(y-g.y)>2.6)continue
    const span=length(s.p)
    let offset=0,at=0,best=Infinity
    for(let i=1;i<s.p.length;i++){
      const a=s.p[i-1],b=s.p[i],q=nearest(g.p,a,b),d=dist2(q,g.p)
      if(d<best){best=d;at=offset+dist(a,q)}
      offset+=dist(a,b)
    }
    const left=[],right=[]
    const start=Math.max(at-33,s.portal.entrance?-portalLength:-33)
    const end=Math.min(at+33,span+(s.portal.exit?portalLength:33))
    for(let i=0;i<8;i++){
      const x=mix(start,end,i/7),k=clamp(x,0,span)
      const u=unit(sub(along(s.p,Math.min(k+.7,span)),along(s.p,Math.max(k-.7,0))))
      const q=add(along(s.p,k),u,x-k),v=normal(u)
      left.push(add(q,v,s.r+.4));right.push(add(q,v,-s.r-.4))
    }
    const p=left.concat(right.reverse())
    return {p,box:bounds(p),top:y+8,tunnel:true}
  }
}
