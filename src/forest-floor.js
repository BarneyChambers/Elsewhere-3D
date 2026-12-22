import {T,norm} from './mesh.js'
import {SIZE,add,at,dir,dist2,normal,random,roll,scale,segDist2,TAU,width,water,inShape} from './geo.js'
import {roadSpace} from './roadside.js'
import {slab} from './talus.js'

// Every candidate came through the vegetation survey. Also check the
// footprint of the whole group, which can project well beyond a tuft.
const radius=1.86
function clear(tile,p,blocked){
  const [x,z]=p,[west,north,east,south]=tile.box
  if(x-west<radius||east-x<radius||z-north<radius||south-z<radius)return false
  if(!roadSpace(tile)(p,radius))return false
  for(const f of blocked){
    const gap=radius+(f.kind==='line'?width(f.tags)*.5:0)
    const b=f.box
    if(x<b[0]-gap||x>b[2]+gap||z<b[1]-gap||z>b[3]+gap)continue
    if(f.kind==='point')return false
    const area=f.kind==='area'
    if(area&&inShape(p,f))return false
    for(let i=area?0:1;i<f.p.length;i++)if(segDist2(p,f.p.at(i-1),f.p[i])<gap*gap)return false
    if(f.holes)for(const ring of f.holes){
      for(let i=0;i<ring.length;i++)if(segDist2(p,ring.at(i-1),ring[i])<gap*gap)return false
    }
  }
  for(const s of tile.solids){
    const gap=radius+(s.r||0)
    if((s.a===s.b?dist2(p,s.a):segDist2(p,s.a,s.b))<gap*gap)return false
  }
  for(const c of tile.containers)if(dist2(p,c.p)<9)return false
  for(const d of tile.doors)if(dist2(p,d.p)<16)return false
  return true
}

function protectedSite(f){
  const t=f.tags
  if(f.kind==='line')return t.waterway||t.railway||t.aeroway||t.barrier
  if(f.kind==='point')return t.entrance||t.railway||t.amenity||f.underworld
  return t.building||t.highway||t['area:highway']||t.aeroway||water(t)||t.amenity||
    t.landuse&&t.landuse!=='forest'||t.leisure||f.yard||f.abbey||f.ghost||f.hydro||f.polder
}

// Use the existing cutout and wind weights. Each fern opens from one
// anchored rosette with darker outer fronds and upright new growth.
function fern(tile,p,r,size){
  const y=tile.h(p),ink=r.pick([0x7c8c44,0x798341,0x667940,0x829052])
  const start=r(0,TAU)
  for(let k=0;k<7;k++){
    const u=dir(start+k*2.4),v=normal(u),extent=size*r(.63,.9)*(1-.049*k)
    const tip=add(p,u,extent),w=size*r(.086,.163)
    const top=y+size*(.19+.081*k+r(-.08,.08)),lift=top+size*(.21-.034*k)
    const joint=add(p,u,extent*.48)
    const l=at(add(joint,v,-w),lift-.012),b=at(add(joint,v,w),lift+.012)
    const m=tile.near
    const tint=scale(ink,.69+.065*k)
    m.quad(at(add(p,v,-.036),y-.05),at(add(p,v,.036),y-.05),b,l,
      tint,T.leaf,1,.53,norm([u[0],.45,u[1]]),-2)
    m.quad(l,b,at(add(tip,v,w*.55),top+.018),at(add(tip,v,-w*.55),top-.018),
      tint,T.leaf,1,.47,[0,1,0],-2,.53)
  }
}

function bolete(tile,p,r){
  const y=tile.h(p),h=r(.06,.15),cap=r.pick([0xb96a32,0xd99b52,0x914427])
  tile.near.pole(p,y-.035,h+.035,h*.19,0xd4c8a5,T.wood,4,h*.12,false)
  tile.near.pole(p,y+h*.86,h*.31,h*.52,cap,T.solid,6,h*.29,true)
}

// Low, split and partly buried. The log follows the terrain between
// both ends. Only step-over debris belongs here, never a new wall.
function deadwood(tile,p,u,r,stump){
  const m=tile.base,n=tile.near,v=normal(u),y=tile.h(p)
  const bark=r.pick([0x534130,0x6f5740,0x614c3f,0x6f6150])
  const heart=r.pick([0xb28a60,0x9b7752,0xc69d65])
  if(stump){
    const rad=r(.19,.32),h=r(.23,.39)
    m.pole(p,y-.16,h+.16,rad*1.26,bark,T.bark,8,rad,false)
    m.pole(p,y+h-.026,.031,rad,heart,T.wood,8,rad*.86,true)
    for(let i=0;i<5;i++){
      const d=dir(i*TAU/5+r(-.38,.38)),q=add(p,d,rad*r(1.8,2.67))
      n.beam(at(add(p,d,rad*.65),y+h*.57),at(q,tile.h(q)-.04),rad*.48,bark,T.bark,4,.025)
    }
    const side=add(p,v,rad*.72)
    n.beam(at(side,y+h-.055),at(add(side,v,.046),y+h+r(.035,.12)),rad*.23,bark,T.bark,4,.016)
  }else{
    const span=r(.99,1.54),rad=r(.14,.212)
    const kink=r(-.14,.14),steps=8
    // Taper the stem around a crooked spine, with an irregular fracture
    // at each end. Tint only exposed facets where moss has taken hold.
    const spine=t=>add(add(p,u,span*(2*t-1)),v,4*kink*t*(1-t))
    const centre=t=>{
      const q=spine(t)
      return at(q,tile.h(q)+rad*(.62-.24*t))
    }
    const ring=[],moss=r.pick([0x69653c,0x656038,0x60643e])
    const phase=r(-.23,.23),size=Array.from({length:steps},()=>r(.86,1.14))
    // End grain owns separate vertices between the first two rings.
    let previous
    for(let j=0;j<=4;j++){
      const t=j/4,base=m.n,c=centre(t)
      const row=[]
      for(let i=0;i<=steps;i++){
        if(i===steps)row.push(row[0])
        else{
          const theta=phase+TAU*i/steps
          const up=Math.cos(theta),side=Math.sin(theta)
          const normal=[v[0]*side,up,v[1]*side]
          const thickness=rad*size[i]*r(.92,1.11)*(1.09-.37*t)
          const axial=j===0||j===4?r(-.127,.127):r(-.085,.085)
          const corner=[c[0]+thickness*normal[0]+u[0]*axial,c[1]+thickness*up,c[2]+thickness*normal[2]+u[1]*axial]
          const tint=up>.45&&r()<.48?moss:scale(bark,r(.69,1.1))
          row.push({corner,normal,tint})
        }
        const {corner,normal,tint}=row[i]
        m.vertex(corner,normal,i/steps,t*1.34,T.bark,tint)
        if(j&&i){
          const a=base+i,b=previous+i
          m.indices.push(a-1,b-1,a,a,b-1,b)
        }
      }
      if(!j||j===4){
        // Recessed end grain and a jagged edge of split bark.
        const inside=add(spine(t),u,j===0?.074:-.059)
        const mid=at(inside,c[1]-.013)
        for(let i=0;i<steps;i++){
          const a=row[i].corner,b=row[i+1].corner
          if(!j)m.tri(b,a,mid,scale(heart,r(.53,.88)),T.wood)
          else m.tri(a,b,mid,scale(heart,r(.56,.98)),T.wood)
        }
      }
      previous=base
      ring.push(row)
    }
    for(let i=0;i<3;i++){
      const t=r(.14,.82),base=centre(t)
      const q=add(add(spine(t),v,r(.21,.54)*(i%2?1:-1)),u,r(.12,.41))
      n.beam(base,at(q,tile.h(q)+r(.14,.38)),rad*.36,bark,T.bark,5,.016,true)
    }
    // Shelf fungi attach to one flank. Kept close to the wood so the
    // lower edge always intersects the bark.
    const side=r()<.5?1:7,j=r.int(1,3),count=r.int(0,3)
    for(let i=0;i<count;i++){
      const root=ring[j][i===1?side===1?2:6:side].corner
      const q=add([root[0],root[2]],u,(i-1)*.051)
      n.pole(q,root[1]-.022,.037,r(.066,.103),0xb29a64,T.wood,6,.05,true)
    }
  }
}

// Prioritise the larger gaps, breaking ties by world identity. A minimum
// distance and a cap bound the cost of even the most open 128 m sector.
export function forestFloor(tile,gaps){
  if(!gaps?.length)return
  const blocked=tile.fs.filter(protectedSite)
  // Only shadows within six metres can affect the score. Index their
  // centres by row so dense woods do not rescan every trunk per gap.
  const north=tile.box[1],rows=Array.from({length:SIZE/8},()=>[])
  for(const [q] of tile.shadows){
    const z=q[1]-north
    const lo=Math.max(0,Math.floor((z-6)/8)),hi=Math.min(rows.length-1,Math.floor((z+6)/8))
    for(let i=lo;i<=hi;i++)rows[i].push(q)
  }
  for(const g of gaps){
    let space=36
    for(const q of rows[Math.floor((g.p[1]-north)/8)])space=Math.min(space,dist2(g.p,q))
    g.score=space+roll(g.h,133)*11
  }
  gaps.sort((a,b)=>b.score-a.score)
  const placed=[]
  let forage=0
  for(const {p,h,x,z} of gaps){
    if(placed.length===32)break
    if(placed.some(q=>dist2(q,p)<10**2)||!clear(tile,p,blocked))continue
    const y=tile.h(p)
    if([[1,0],[-1,0],[0,1],[0,-1]].some(v=>Math.abs(tile.h(add(p,v,1.6))-y)>.35))continue
    const r=random(h^216431),angle=r(0,TAU),u=dir(angle),v=normal(u)
    const type=r(),stump=type<.17,log=!stump&&type<.45
    if(log||stump){
      deadwood(tile,p,u,r,stump)
      if(log&&forage<2&&roll(h,287)<.22){
        tile.loot('windfall/'+x+'/'+z,p,y+.23,'woodland','Forage fallen wood',null,{gathering:'windfall'})
        forage++
      }
    }else if(type<.72){
      const stone=r.pick([0x6e715e,0x80755f,0x857e6a,0x757264])
      slab(tile.base,p,y,r,u,r(.42,.68),r(.18,.34),stone,true,q=>tile.h(q))
      const q=add(p,u,-.64)
      slab(tile.near,q,tile.h(q),r,v,.31,.14,scale(stone,.78),true,b=>tile.h(b))
    }else fern(tile,p,r,.86)
    const side=r()<.5?-1:1,patch=add(p,v,side*r(.48,.78))
    fern(tile,patch,r,r(.46,.87))
    if(type>=.72||r()<.43)fern(tile,add(patch,u,r(-.74,.74)),r,r(.27,.54))
    const mushrooms=type<.45?r.int(0,4):0
    for(let i=0;i<mushrooms;i++){
      const q=add(add(p,v,-side*r(.39,.71)),u,r(-.49,.49))
      bolete(tile,q,r)
    }
    tile.shadows.push([p,log?1.71:1.06,.79,angle])
    placed.push(p)
  }
}
