import {add,at,lerp,mix,normal} from './geo.js'
import {T} from './mesh.js'
import {crossing,middleY,reserve,ribbon,sections,signboard,upright} from './isle-craft.js'
import {lineLivery} from './isle-carriages.js'

const iron=0x3b4a51,zinc=0x97a5a1,cream=0xf0efe3
function station(tile,f){
  const p=f.p[0],k=f.isle,y=f.structure.start
  if(!tile.owns(p))return
  const {u,service}=k,v=normal(u),c=lineLivery[service],m=tile.base,n=tile.near
  const q=(x,z)=>add(add(p,u,x),v,z)
  const name=f.tags.name,ref=f.tags.ref
  tile.fixtures.push({id:f.id,type:'transit',service,ref,p,u,side:1,y:y+1.29,name:ref+' · '+name})
  for(const side of [-1,1]){
    upright(tile,q(side*7.8,2.09),y,y+3.6,.126,iron,T.metal)
    n.beam(at(q(side*7.8,2.09),y+2.5),at(q(side*7.8,-.41),y+3.62),.092,zinc,T.metal)
    const a=q(side*5.81,1.98)
    m.box(a,y+.37,3.33,.21,.74,c,T.enamel,u,true)
    m.box(q(side*5.81,2.33),y+.54,3.33,.68,.16,c,T.metal,u,true)
    tile.obstacle(a,u,3.33,.81,y,1.17)
    for(const d of [-1,1])n.box(add(a,u,d*1.31),y,.18,.46,.65,iron,T.metal,u)
    n.box(q(side*5.8,-.5),y+3.46,4,.14,.31,cream,T.light,u,true)
  }
  m.box(p,y+3.61,19.04,.26,5.43,c,T.seam,u,true)
  m.box(p,y+3.88,19.6,.14,5.6,cream,T.metal,u,true)
  signboard(tile,q(0,-1.26),u,y+2.68,ref+'   '+name,c,6.37)
  n.flat(q(0,-2.43),u,y+.104,27,.38,0xf4c64e,T.mark)
  for(let i=-13;i<=13;i++)n.flat(q(i,-2.8),u,y+.11,.68,.15,cream,T.mark)
  tile.lights.push({p,y:y+3.48,kind:'strip'})
}
function cableWay(tile,f){
  const m=tile.base
  sections(tile,f,12,e=>{
    for(const [dy,r] of [[4.74,.072],[5.22,.037]])m.beam(at(e.a,e.h+dy),at(e.b,e.y+dy),r,iron,T.metal,6)
  })
  const routes=reserve(tile,f)
  for(const i of [0,...f.isle.towers,f.p.length-1]){
    const p=f.p[i],h=f.structure.heights[i]+5.49,u=[1,0]
    if(!tile.owns(p))continue
    m.box(p,h,9.35,.76,.89,0xad4e30,T.metal,u,true)
    for(const sign of [-1,1]){
      let q=add(p,u,4.23*sign)
      const y=tile.h(q)
      if(crossing(routes,q,y-1,h,.74)){
        const other=add(p,u,8.44*sign)
        if(crossing(routes,other,y-1,h,.72))continue
        m.beam(at(q,h+.29),at(other,h+.29),.35,iron,T.metal)
        q=other
      }
      upright(tile,q,tile.h(q)-1,h+.4,.43,zinc,T.metal)
      m.beam(at(q,h-3.23),at(add(p,u,1.97*sign),h+.17),.159,iron,T.metal)
    }
    m.box(p,h-.72,.78,.78,2.67,iron,T.metal,u,true)
  }
}
function guideway(tile,f,mono){
  const routes=reserve(tile,f),m=tile.base
  sections(tile,f,24,e=>{
    const {p,u,h,v}=e,y=middleY(e),base=tile.h(p)
    if(mono){
      ribbon(m,e,.91,-.43,1.21,0xbdb7a4,T.precast)
      for(const side of [-1,1])ribbon(tile.near,e,.08,-.85,.24,0xe5a939,T.metal,side*.465)
    }else{
      ribbon(m,e,3.61,-.77,.88,0xb1b2aa,T.precast)
      for(const side of [-1,1]){
        ribbon(m,e,.18,-.5,.27,iron,T.metal,side*.83)
        ribbon(m,e,.19,-.38,.39,zinc,T.metal,side*1.76)
      }
    }
    if(!crossing(routes,p,base-1,y-2.2,.99)&&h>base+1.1){
      upright(tile,p,base-.61,y-1.49,.79,0xb9b6aa,T.concrete)
      m.box(p,y-2.08,2.7,.47,mono?1.83:3.69,0xd3cbbd,T.concrete,u,true)
      for(const sign of [-1,1])m.beam(at(p,y-3.96),at(add(p,v,sign*(mono?.81:1.52)),y-1.97),.29,zinc,T.concrete)
    }
  })
}
function tracks(tile,f){
  const m=tile.base,n=tile.near,tram=f.isle.service==='Tram',incline=f.isle.service==='Funicular'
  const lift=tram?-.13:incline?-.68:.12
  const routes=tram?reserve(tile,f).filter(g=>g.tags.name!=='Meridian Boulevard'):[]
  sections(tile,f,16,e=>{
    if(!tram)ribbon(m,e,3.26,lift-.1,.31,0x876f58,T.gravel)
    for(const sign of [-1,1])ribbon(m,e,.123,lift,.137,iron,T.metal,sign*.76)
    const {p,a,b,u,v,h,y}=e
    if(tram){
      m.beam(at(a,h+4.45),at(b,y+4.45),.039,iron,T.metal)
      if(e.j%2===0){
        const q=add(p,v,-3.5)
        if(crossing(routes,q,h-1,h+5,.5))return
        upright(tile,q,tile.h(q)-.1,h+5.1,.103,iron,T.metal)
        m.beam(at(q,h+4.95),at(p,h+4.54),.059,zinc,T.metal)
      }
    }else{
      for(let j=.51;j<e.len;j+=1.02)
        n.box(lerp(a,b,j/e.len),mix(h,y,j/e.len)+lift-.146,.26,.11,2.63,0x5d4838,T.wood,u)
      if(incline){
        m.beam(at(a,h-.58),at(b,y-.58),.069,iron,T.metal)
        n.box(p,middleY(e)-.76,.66,.19,.33,zinc,T.metal,u)
      }
    }
  })
}
// Whole line schedules are deduplicated by route ID in the renderer. Only
// the static track and platform geometry is subdivided at sector boundaries.
export function islandRail(tile,f){
  if(f.isle.role==='station')return station(tile,f)
  if(f.isle.role==='siding')return tracks(tile,f)
  const k=f.isle
  tile.lines.push({...f,transit:k})
  if(k.service==='Cable car')return cableWay(tile,f)
  if(k.service==='Monorail'||k.service==='People mover')return guideway(tile,f,k.service==='Monorail')
  tracks(tile,f)
}
