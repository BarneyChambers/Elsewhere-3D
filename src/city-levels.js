import {T,span} from './mesh.js'
import {add,at,basis,bounds,clamp,dist,hits,lerp,middle,mix,normal,rect,segments,sub,unit} from './geo.js'
import {walkSurface} from './levels.js'
import {upperDeck} from './road-profile.js'

const ink=0x253d4a,teal=0x147472,pearl=0xe5ecde,steel=0x799094,ochre=0xf7b432,plum=0x715280
const concrete=0xa6a9a0
const move=(u,k)=>[u[0]*k,u[1]*k]

function guideway(tile,f){
  const m=tile.base,n=tile.near,{heights}=f.structure
  let visible=false
  segments(f,tile.box,(a,b,u,v,s,e,len,i)=>{
    visible=true
    const p=add(a,u,s-.025),q=add(a,u,e+.025)
    const y=mix(heights[i-1],heights[i],s/len),z=mix(heights[i-1],heights[i],e/len)
    span(m,p,q,v,y+.98,z+.98,1.27,.98,teal)
    span(m,p,q,v,y+.02,z+.02,.53,.11,ink)
    for(const k of [-.635,.635]){
      span(m,add(p,v,k),add(q,v,k),v,y+.72,z+.72,.04,.12,ochre)
      span(n,add(p,v,k),add(q,v,k),v,y+.16,z+.16,.08,.09,pearl)
    }
    if(s===0&&i>1)m.box(a,y-.035,1.38,1.085,.34,ink,T.metal,v,true)
  })
  if(visible)tile.lines.push(f)
}

function upright(tile,f){
  const p=f.p[0]
  if(!tile.owns(p))return
  const {u,beam,kind}=f.transit,v=unit(sub(beam,p)),y=tile.h(p)
  const top=f.structure.start+(kind==='column'?1.51:-.48)
  const m=tile.base
  if(top-y<2)return
  m.box(p,y-.42,1.25,1.01,1.15,concrete,T.precast,u)
  m.box(p,y+.46,.85,top-y-.55,.8,concrete,T.concrete,u)
  m.box(p,y+.72,.88,.22,.84,ochre,T.metal,u)
  m.box(p,y+1.03,.88,.17,.84,ink,T.metal,u)
  const tip=add(beam,v,kind==='column'?.72:2.16)
  m.box(middle(p,tip),top-.51,dist(p,tip)+.7,.51,.88,kind==='column'?teal:concrete,T.metal,v,true)
  m.beam(at(p,top-2.35),at(add(p,v,2.95),top-.36),.29,steel,T.metal,6)
  tile.obstacle(p,u,1.21,1.15,y-.25,top-y+.25)
}

function upperRoad(tile,f){
  const m=tile.base,n=tile.near,{heights}=f.structure
  segments(f,tile.box,(a,b,u,v,s,e,len,i)=>{
    const p=add(a,u,s),q=add(a,u,e)
    const y=mix(heights[i-1],heights[i],s/len)+upperDeck.surface,z=mix(heights[i-1],heights[i],e/len)+upperDeck.surface
    span(m,p,q,v,y-upperDeck.drop,z-upperDeck.drop,upperDeck.width,upperDeck.depth,concrete,T.precast)
    span(m,p,q,v,y,z,3.9,.07,0x686c6d,T.asphalt)
    for(const side of [-1,1]){
      const x=k=>add(p,v,k*side),end=k=>add(q,v,k*side)
      span(m,x(1.59),end(1.59),v,y+.016,z+.016,.095,0,0xffdfa0,T.mark)
      span(m,x(1.89),end(1.89),v,y+.53,z+.53,.23,.6,0xb5b8b5,T.concrete)
      span(m,x(1.89),end(1.89),v,y+.92,z+.92,.14,.17,steel)
      tile.solid(x(1.89),end(1.89),Math.min(y,z)-.49,1.5+Math.abs(z-y),null,.13)
      const d0=f.transit.distances[i-1]
      for(let k=Math.ceil((d0+s)/3)*3-d0;k<e;k+=3){
        const r=add(add(a,u,k),v,1.89*side),h=mix(y,z,clamp((k-s)/(e-s)))
        n.box(r,h+.43,.11,.49,.11,steel,T.metal,u)
        n.box(r,h+.79,.15,.11,.17,ochre,T.signal,u)
      }
    }
  })
  for(const [k,p] of [f.p[0],f.p.at(-1)].entries()){
    if(!tile.owns(p))continue
    const u=k?move(f.transit.u,-1):f.transit.u,v=normal(u)
    const sign=add(add(p,v,1.81),u,3.6),y=tile.h(sign)
    tile.base.pole(sign,y,2.51,.07,steel,T.metal)
    tile.base.box(sign,y+1.8,1.21,.85,.11,k?0xaa382d:teal,T.metal,v)
    tile.label(add(sign,u,-.062),v,y+1.92,1.12,.64,k?'—':'U1  ↑',ink,-1)
    tile.lights.push({p:sign,y:y+2.62,kind:'lamp'})
  }
}

function frame(info,p){
  const q=basis(p,info.u)
  return (x,z)=>q(x,z*info.side)
}

function platform(tile,f){
  const a=f.transit,{platform:y,u,side,name}=a,p=f.p[0]
  if(!tile.owns(p))return
  const m=tile.base,n=tile.near,q=frame(a,p),v=normal(u)
  m.box(q(0,3.96),y-.48,30,.48,5.08,concrete,T.precast,u,true)
  m.flat(q(0,3.96),u,y+.012,30,5.08,0xd6d3bb,T.paving,15,2.54)
  m.flat(q(0,1.91),u,y+.02,29.98,.32,ochre,T.mark)
  m.box(q(0,3.92),y+3.36,30.7,.22,5.25,teal,T.metal,u,true)
  m.box(q(0,1.28),y+3.4,30.72,.087,.07,ochre,T.metal,u)
  for(const x of [-13.15,13.15]){
    const anchor=q(x,5.87),h=tile.h(anchor)
    m.box(anchor,h-.63,1.08,y-h+.41,1.03,concrete,T.precast,u)
    m.box(anchor,h-.06,1.53,.52,1.29,concrete,T.concrete,u)
    tile.obstacle(anchor,u,1.27,1.17,h-.21,y-h)
    m.box(q(x,3.88),y-.88,.58,.43,4.85,steel,T.metal,u,true)
    m.beam(at(q(x,5.86),y-2.33),at(q(x,2.57),y-.54),.22,steel,T.metal)
    m.box(q(x,5.96),y,.46,5.34,.42,ink,T.metal,u)
    m.box(q(x,2.64),y+4.86,.49,.52,7.08,ink,T.metal,v,true)
    m.box(q(x,2.64),y+5.1,.52,.11,7.1,ochre,T.metal,v)
  }
  for(const z of [1.48,6.36]){
    tile.solid(q(-14.94,z),q(14.94,z),y-.34,1.71)
    for(const h of [.24,1.1])m.box(q(0,z),y+h,29.98,.065,.052,ink,T.metal,u)
    for(let x=-14.9;x<15;x+=2.48)n.box(q(x,z),y,.065,1.13,.065,steel,T.metal,u)
  }
  for(const x of [-14.92,14.92]){
    tile.solid(q(x,1.45),q(x,6.43),y-.39,1.77)
    for(const h of [.54,1.1])m.box(q(x,3.94),y+h,.08,.067,5.03,ink,T.metal,u)
  }
  for(const x of [-10.7,-5,5,10.7]){
    m.box(q(x,6.04),y,.14,3.4,.14,ink,T.metal,u)
    n.box(q(x,5.73),y+.43,2.41,.12,.52,0xb48852,T.wood,u)
    n.box(q(x,5.94),y+.51,2.41,.36,.1,0xb48852,T.wood,u)
    m.box(q(x,3.7),y+3.28,2.5,.085,.12,pearl,T.light,u,true)
    tile.lights.push({p:q(x,3.7),y:y+3.12,kind:'strip'})
  }
  for(const x of [-7.5,7.5]){
    m.box(q(x,6.11),y+1.53,5.9,1.21,.23,teal,T.metal,u)
    m.box(q(x,6.11),y+1.47,5.9,.096,.24,ochre,T.metal,u)
    for(const facing of [-1,1]){
      tile.label(q(x,6.11+.124*facing),u,y+1.68,5.52,.9,'S1   '+name,ink,side*facing)
    }
  }
}

const storefronts=[0x20746f,0xa76442,0x395575,0x986741,0x81576b]
function concourse(tile,f){
  const t=f.transit,{concourse:y,u,half,side}=t,p=f.p[0]
  if(y==null||!tile.owns(p))return
  const m=tile.base,n=tile.near,q=frame(t,p),v=normal(u),end=half+2.1
  const slab=(x,z,width,depth)=>{
    m.box(q(x,z),y-.23,width,.23,depth,0xded6bf,T.terrazzo,u,true)
    m.box(q(x,z),y+3.64,width,.31,depth,0xc1bca8,T.ceiling,u,true)
  }
  slab(0,3.9,end*2,6.4)
  slab(0,-3.2,4.2,7.8)
  const wall=(a,b)=>{
    tile.solid(a,b,y-.2,4.08)
    m.box(middle(a,b),y-.06,dist(a,b)+.12,3.79,.16,0xe8dece,T.wallTile,unit(sub(b,a)),true)
    m.box(middle(a,b),y+.91,dist(a,b)+.14,.16,.22,plum,T.metal,unit(sub(b,a)))
  }
  wall(q(-end,7.1),q(end,7.1))
  for(const sign of [-1,1]){
    wall(q(sign*end,.7),q(sign*end,7.1))
    wall(q(sign*end,.7),q(sign*2.1,.7))
    wall(q(sign*2.1,.7),q(sign*2.1,-7.1))
  }
  wall(q(-2.1,-7.1),q(2.1,-7.1))
  m.flat(q(0,3.88),u,y+.013,half*2,.32,ochre,T.mark)
  m.flat(q(0,-.02),v,y+.018,7.72,.32,ochre,T.mark)
  const count=Math.floor((end-5)/6),bay=(end-4)/count
  for(const sign of [-1,1])for(let k=0;k<count;k++){
    const x=sign*(3.5+bay*(k+.5)),colour=storefronts[(k+(sign>0?2:0))%storefronts.length]
    m.box(q(x,1.01),y,bay-.16,3.55,.66,colour,T.enamel,u)
    m.box(q(x,1.38),y+.23,bay-.45,2.28,.11,0x334954,T.glass,u)
    // Stock and illuminated shelves sit behind the stall front. Leave
    // the central tactile path and the lift spurs unobstructed.
    for(const h of [.46,1.18]){
      n.box(q(x,1.57),y+h,bay-.75,.083,.35,0xb38859,T.wood,u)
      for(let j=0;j<9;j++){
        const at=x+(j-4)*(bay-.95)/9
        const tint=[0xedc785,0xb16645,0xb79c75,0x7b9684,0xc9a572][(j+k)%5]
        n.box(q(at,1.58),y+h+.052,.33,.14+.08*((k+j)%3),.21,tint,k%2?T.paper:T.wood,u)
      }
    }
    m.box(q(x,1.41),y+2.66,bay-.13,.62,.73,colour,T.metal,u,true)
    for(const d of [-1,0,1])n.box(q(x+d*bay*.243,1.48),y+.2,.091,2.43,.08,steel,T.metal,u)
    n.box(q(x,1.78),y+2.62,bay-.28,.045,.09,pearl,T.light,u,true)
    const shop=['Coffee','Books','Market','Bakery','Flowers'][(k+(sign>0?2:0))%5]
    tile.label(q(x,1.783),u,y+2.72,Math.min(3,bay-.65),.47,shop,colour,side,{ink:ochre,glow:true})
    tile.solid(q(x-bay*.5,1.71),q(x+bay*.5,1.71),y,3.18)
  }
  for(let x=-half;x<=half;x+=4){
    m.box(q(x,3.97),y+3.45,.27,.18,2.44,pearl,T.tube,u,true)
    m.box(q(x,6.73),y,.39,3.64,.48,pearl,T.precast,u)
    tile.lights.push({p:q(x,3.87),y:y+3.22,kind:'strip'})
  }
  for(const x of [-half*.48,half*.48]){
    m.box(q(x,4.04),y+2.61,.12,.75,3.85,plum,T.metal,u,true)
    tile.label(q(x+.067,4.04),v,y+2.68,3.65,.56,'←  B    S1    C  →',ink,-1,{ink:ochre,glow:true})
    tile.label(q(x-.067,4.04),v,y+2.68,3.65,.56,'←  C    S1    B  →',ink,1,{ink:ochre,glow:true})
  }
  m.box(q(0,-2),y+3.43,.24,.17,4,pearl,T.tube,u,true)
  tile.lights.push({p:q(0,-2),y:y+3.06,kind:'strip'})
}

function stationLift(tile,f){
  const s=f.p[0]
  const {levels,u,code,side,z,name}=f.transit,v=normal(u),sign=side*z
  // The centre of the shaft can be in the next sector. Only the sector
  // under the front step knows the finished pavement after road cuts.
  const apron=levels.find(l=>l.level===0).p
  if(!tile.owns(apron))return
  const y=tile.h(apron),upper=levels.find(l=>l.level===1),lower=levels.find(l=>l.level===-1)
  const base=lower?.y??y-.31,top=(upper?.y??y)+3.08
  const m=tile.base
  m.box(s,base,2.02,top-base,1.43,teal,T.metal,u,true)
  m.box(s,top-.24,2.13,.22,1.55,ochre,T.metal,u)
  tile.obstacle(s,u,2.02,1.43,base-.1,top-base+.1)
  const landings=levels.map(l=>l.level===0?{...l,y}:l)
  for(const l of landings){
    const inward=l.level?move(v,-sign):u,along=l.level?u:v
    const q=add(s,inward,l.level?.724:1.019),h=l.y
    m.box(q,h+.03,1.21,2.13,.073,0x9ba9a8,T.metal,along)
    m.box(add(q,inward,.04),h+.03,.044,2.13,.065,ink,T.metal,along)
    m.box(q,h+2.24,1.31,.55,.13,plum,T.metal,along)
    tile.label(add(q,inward,.072),along,h+2.3,1.21,.41,'Lift '+code,ink,l.level?-sign:-1,{ink:ochre,glow:true})
    m.box(add(q,along,.72),h+1.05,.143,.27,.12,ochre,T.signal,along)
    tile.lights.push({p:l.p,y:h+2.6,kind:'strip'})
    tile.fixtures.push({id:f.id,type:'transit',service:'Monorail',ref:'S1',level:l.level,levels:landings,
      code,axis:u,side,p:l.p,y:h+1.29,u:along,name:'Lift '+code+'  ·  '+name})
  }
  for(const face of [-1,1]){
    m.box(add(s,v,.727*face),y+.19,1.82,2.36,.05,ink,T.enamel,u)
    tile.label(add(s,v,.758*face),u,y+1.34,1.68,.65,(upper?'S1  ':'↓  ')+code,ink,face,{ink:ochre,glow:true})
  }
}

export function buildCityLevels(tile){
  tile.lines=[]
  for(const f of tile.vertical){
    const k=f.transit.kind
    if(k==='guideway')guideway(tile,f)
    else if(k==='column'||k==='pier')upright(tile,f)
    else if(k==='station'){platform(tile,f);concourse(tile,f)}
    else if(k==='lift')stationLift(tile,f)
    else if(k==='viaduct')upperRoad(tile,f)
  }
}

// Every sector touching an accessible floor gets the complete walkable
// footprint, including the lobby beyond the centreline's last vertex.
export function publicFloors(tile){
  const floors=[]
  function push(f,kind){
    const s=walkSurface(f,true)
    // Only the stacked city through lane uses a level-one drive snap.
    // Polder crossings and mountain viaducts keep their existing graph.
    if(f.transit?.kind==='viaduct'&&f.stratum?.level===1)s.upperRoad=true
    if(hits(tile.box,s.box))floors.push({...s,kind})
  }
  for(const f of tile.fs){
    if(f.polder?.kind==='bridge')push(f,f.tags.highway==='footway'?'footbridge':'viaduct')
    if(f.lift&&f.tags.man_made==='observation_deck')push(f,'observation')
  }
  for(const f of tile.vertical){
    const {kind,u,half}=f.transit
    if(kind==='platform'||kind==='viaduct')push(f,kind)
    if(kind==='arcade'||kind==='cross'){
      const p=kind==='arcade'?rect(f.p[1],u,2*half+4.2,6.4):rect(middle(f.p[0],f.p[1]),u,4.2,14.2)
      push({...f,kind:'area',p,box:bounds(p)},'arcade')
    }
  }
  return floors
}
