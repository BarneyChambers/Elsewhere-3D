import {parcelUV} from './parcel-print.js'
import {T} from './mesh.js'
import {add,at,basis,dist2,sub,unit,dot,lerp,dir,normal,random,hash,rect,pad,segments,width,segDist2,inShape,street,scale,TAU} from './geo.js'
import {isLooseRoad} from './road-profile.js'
import {roadEdge} from './road-edge.js'
import {roadDistrict,streetFixtures} from './street-fixtures.js'
import {touchesJunction} from './junctions.js'
import {poster} from './frontage.js'
import {walkConnection} from '../Elsewhere/src/topology.js'

// Keep a consistent selection while streaming either end of the same
// road. Within a group of four pitches every wreck is a different model.
export function wreckModel(road,pitch,seed){
  const base=hash(road+'/fleet',seed)
  return (base+pitch*((base&8)?1:3))&3
}

// Use the survey rather than the locally owned stair mesh. Neighbouring
// sectors and the parked-car lookup need the same 8 m by 4 m headhouse,
// offset one metre from the first lane, plus 2 m of clear approach.
export function metroAccess(tile,p,margin=0){
  if(!tile.stations?.length)return false
  for(const f of tile.stations){
    const s=f.underworld?.station
    if(!s||dist2(p,s.entry)>(9+2*margin)**2)continue
    const u=unit(sub(s.centre,s.entry)),offset=sub(p,s.entry)
    if(Math.abs(dot(offset,u)-3)<=5+margin&&Math.abs(dot(offset,normal(u))-1)<=2+margin)return true
  }
  return false
}

// The generated pavement is already on the ground mask. Model the narrow
// bevel at its inside edge, dropping it at accesses and junctions. Compute
// the clearance table once per sector, including cross-boundary features.
export function roadSpace(tile){
  if(tile.roadSpace)return tile.roadSpace
  const gaps=[],box=pad(tile.box,12)
  const routes=tile.paths?[...tile.paths,...tile.tracks]:
    tile.fs.filter(f=>f.kind==='line'&&(f.tags.highway||f.tags.railway==='rail'))
  for(const f of routes){
    if(f.tags.tunnel)continue
    const margin=width(f.tags)/2+(street(f.tags)?.366:.119)
    const walk=f.tags.footway==='sidewalk'||f.tags.highway==='cycleway'
    const doorstep=f.tags.highway==='footway'&&!f.tags.footway&&f.id.endsWith('/access')&&
      ['private','customers'].includes(f.tags.access)&&f.p.length===2
    const split=walk?f.id.lastIndexOf('/pavement'):-1
    const parent=split>0?f.id.slice(0,split):null
    // Atlas paving stops at the kerb. Reserve its routing link across
    // the parking lane too, so both ends of a parked car clear the walk.
    const route=walkConnection(f)
    segments(route,margin<=10?box:pad(tile.box,margin+2),(a,b,v,n,start,end,k,i)=>{
      const p=add(a,v,start),q=add(a,v,end)
      gaps.push({a:p,b:q,margin,id:f.id,k:i,parent,doorstep,axis:v,corner:f.rotary?.kind==='walk',lo:Math.min(p[0],q[0])-margin,hi:Math.max(p[0],q[0])+margin})
    })
  }
  // Leave one vehicle length beyond the crossing. Include rings in
  // the road halo, even when another sector owns the entire island.
  const mouths=[]
  for(const f of routes)if(f.circle)for(const a of f.circle.arms)
    mouths.push({a:a.join,b:add(a.origin,a.u,Math.max(a.crossing+6,a.entry+11)),w:a.w})
  const crossings=tile.fs.filter(f=>f.kind==='point'&&['crossing','traffic_signals','turning_circle'].includes(f.tags.highway))
  return tile.roadSpace=(p,margin=0,id,k=0,kerbAxis,lowered=false)=>{
    if(metroAccess(tile,p,margin))return false
    if(!kerbAxis&&margin>=1)for(const m of mouths)if(segDist2(p,m.a,m.b)<(m.w+margin)**2)return false
    // Atlas draws the sidewalk before the town limit cuts its road.
    // Only the parallel kerb shares that strip, never a parking bay.
    const source=kerbAxis&&id?.replace(/\/limit\/\d+$/,'')
    for(const x of gaps){
      if(p[0]+margin<x.lo||p[0]-margin>x.hi||id!==undefined&&id===x.id&&x.k===k)continue
      // The pavement belonging to this segment runs along its kerb.
      // A corner return, ramp or crossing still needs a dropped section.
      if(kerbAxis&&(x.parent===id||x.parent===source||x.corner)&&Math.abs(dot(kerbAxis,x.axis))>.995)continue
      // Short shop and garden paths on resurfaced local streets can
      // meet a flush stone. Driveways, corners and crossings stay open.
      if(lowered&&kerbAxis&&x.doorstep&&Math.abs(dot(kerbAxis,x.axis))<.18)continue
      // A height survey can split an otherwise straight kerb at a corner.
      if(kerbAxis&&x.id===id&&Math.abs(x.k-k)===1&&dot(kerbAxis,x.axis)>.999)continue
      if(segDist2(p,x.a,x.b)<(margin+x.margin)**2)return false
    }
    for(const f of crossings){
      const r=f.tags.highway==='turning_circle'?+f.tags.diameter*.5||7.5:3.21
      if(dist2(p,f.p[0])<(r+margin)**2)return false
    }
    // The kerb itself is trimmed at the tangent below. Everything else,
    // including a parked vehicle's end caps, must clear the whole apron.
    return !!kerbAxis||!touchesJunction(tile.junctions,p,margin)
  }
}
function available(tile,p,r){
  if(!roadSpace(tile)(p,r))return false
  if(tile.stations.some(t=>dist2(t.p[0],p)<(3.5+r)**2)||tile.lampPoints.some(t=>dist2(t.p[0],p)<(.44+r)**2))return false
  if(tile.scenery.some(t=>dist2(t.p,p)<(.745+r)**2))return false
  for(const f of tile.blocks)if(inShape(p,f))return false
  for(const t of tile.solids)if(segDist2(p,t.a,t.b)<(r+t.r)**2)return false
  return true
}

// Fold a continuous steel ribbon along the downhill verge. Use the
// bisector at bends so adjoining sections share the same pair of ends.
export function guardRails(tile,f,u,v,q,s,e,len,k){
  const offset=width(f.tags)*.5+.7
  const count=Math.max(1,Math.ceil(len/3.3)),pitch=len/count
  const valid=roadSpace(tile),m=tile.base,n=tile.near
  function verge(j,side){
    const prev=f.p[k-2],next=f.p[k+1]
    const tangent=j===0&&prev?unit(sub(f.p[k-1],prev)):j===count&&next?unit(sub(next,f.p[k])):null
    if(!tangent)return q(j*pitch,side*offset)
    const other=normal(tangent)
    return add(q(j*pitch,0),add(other,v),side*offset/Math.max(.81,1+dot(other,v)))
  }
  for(let i=Math.max(0,Math.floor(s/pitch));i<count&&i*pitch<e;i++){
    const x=(i+.5)*pitch
    const h=tile.h(q(x,0))
    for(const side of [-1,1]){
      const mid=q(x,side*offset)
      if(!tile.owns(mid)||h-tile.h(q(x,side*(offset+6)))<.7||!valid(mid,.35,f.id,k))continue
      const a=verge(i,side),b=verge(i+1,side),y=tile.h(a),z=tile.h(b)
      if(Math.abs(y-z)>1.75||tile.blocks.some(f=>inShape(mid,f)))continue
      const post=lerp(a,b,.5),base=(y+z)*.5
      const c=hash(f.id+'/'+k+'/'+i,tile.seed)%19===1?0xa68567:0x9b9f93
      m.box(post,base-.24,.153,1.068,.169,0x68655d,T.metal,u)
      const strip=(d1,t1,d2,t2,color)=>m.quad(at(add(a,v,d1*side),y+t1),at(add(b,v,d1*side),z+t1),
        at(add(b,v,d2*side),z+t2),at(add(a,v,d2*side),y+t2),color,T.metal,pitch*.55,.19)
      strip(-.124,.48,-.17,.55,c);strip(-.17,.55,-.106,.64,0x585a55)
      strip(-.106,.64,-.17,.74,c);strip(-.17,.74,-.122,.81,0xc5bca2)
      const mark=add(post,v,-side*.187)
      n.box(mark,base+.611,.086,.095,.035,0x753b23,T.metal,u)
      n.box(add(mark,v,-side*.024),base+.623,.06,.067,.023,0xff9936,T.solid,u)
      tile.solid(a,b,Math.min(y,z)-.06,.88+Math.abs(y-z),null,.106)
      tile.solids.at(-1).fence=.82
    }
  }
}

// Contact strip down the middle of the drawn cap. Join straight runs
// within 3 mm, keeping the lowered ends, bends and crossing gaps. These
// strips only support falling actors. They never enter the movement grid.
function kerbCap(tile,a,b,na,nb,y,h){
  const runs=tile.kerbRuns,k=runs.length-6
  const x=a[0]-tile.origin[0]+na[0]*.099,z=a[1]-tile.origin[1]+na[1]*.099
  const u=b[0]-tile.origin[0]+nb[0]*.099,v=b[1]-tile.origin[1]+nb[1]*.099
  if(k>=0&&(x-runs[k+3])**2+(z-runs[k+4])**2<.0004&&Math.abs(y-runs[k+5])<.005){
    const dx=u-runs[k],dz=v-runs[k+1],l=dx*dx+dz*dz
    const ax=x-runs[k],az=z-runs[k+1],t=(ax*dx+az*dz)/l
    if(t>0&&t<1&&(ax*dz-az*dx)**2<.000009*l&&Math.abs(runs[k+2]+t*(h-runs[k+2])-y)<.003){
      runs[k+3]=u;runs[k+4]=v;runs[k+5]=h
      return
    }
  }
  runs.push(x,z,y,u,v,h)
}

// Straight blocks and curved returns share their end heights. Adjacent arc
// sections share the normal at each vertex, keeping their top faces joined.
function kerbBlock(tile,a,b,na,nb,ha,hb,tint,caps,gradeA=a,gradeB=b,profile){
  const y=tile.h(gradeA),z=tile.h(gradeB),n=tile.near
  if(Math.abs(z-y)>.404)return
  if(tile.kerbRuns)kerbCap(tile,a,b,na,nb,y+ha,z+hb)
  const span=Math.sqrt(dist2(a,b))
  const left=(d,h)=>at(add(a,na,d),y+h),right=(d,h)=>at(add(b,nb,d),z+h)
  function strip(d,h,k,l,c,skin=T.slab){
    n.quad(left(d,h(ha)),right(d,h(hb)),right(k,l(hb)),left(k,l(ha)),c,skin,
      span*.48,Math.hypot(d-k,l(.106)-h(.106))*.51)
  }
  if(profile)profile(strip,tint)
  else{
    const bottom=()=>-.168,edge=t=>t*.72,level=t=>t
    const top=scale(0xbbad94,tint),lip=scale(0x867c72,tint)
    strip(-.055,bottom,-.055,edge,lip)
    strip(-.055,edge,-.016,level,top)
    strip(-.016,level,.214,level,top)
    strip(.214,level,.252,bottom,lip)
  }
  if(caps)for(const [pt,rise] of [[left,ha],[right,hb]])n.quad(pt(-.055,-.112),pt(.241,-.112),
    pt(.214,rise),pt(-.028,rise),0x57504b,T.concrete,.122,.063)
  return true
}

export function junctionKerbs(tile){
  if(!tile.junctions?.length)return
  for(const j of tile.junctions)for(const a of j.arms){
    if(a.sign&&tile.owns(a.sign)&&!metroAccess(tile,a.sign,.49)&&!touchesJunction(tile.junctions,a.sign,.45)&&
      !tile.solids.some(s=>segDist2(a.sign,s.a,s.b)<(s.r+.4)**2)&&!tile.blocks.some(f=>inShape(a.sign,f)))
      stopSign(tile,a.sign,a.u)
  }
  for(const junction of tile.junctions)for(const {p,walkA,walkB,centre,ramp,normals} of junction.corners){
    if(!walkA&&!walkB)continue
    const last=p.length-1
    const outward=i=>normals?.[i]||unit(sub(centre,p[i]))
    const rise=i=>{
      if(ramp){
        const d=Math.abs(dot(sub(p[i],ramp.p),ramp.u))
        return .012+.094*Math.max(0,Math.min(1,(d-.78)/.62))
      }
      if(walkA&&walkB)return .106
      const t=walkA?1-i/last:i/last
      return .012+.094*t*t*(3-2*t)
    }
    for(let i=1;i<=last;i++){
      const a=p[i-1],b=p[i]
      if(!tile.owns(lerp(a,b,.5)))continue
      kerbBlock(tile,a,b,outward(i-1),outward(i),rise(i-1),rise(i),.96,false)
    }
  }
}

// Each side of a skew junction meets its curve at a different station.
// Project just those two tangent points which lie on this kerb line.
function kerbCuts(tile,a,u){
  const cuts=[],v=normal(u)
  for(const junction of tile.junctions)for(const {p,walkA,walkB} of junction.corners){
    function cut(end,next){
      const d=sub(end,a)
      if(Math.abs(dot(d,v))>.04)return
      const dir=dot(unit(sub(next,end)),u)
      if(Math.abs(dir)>.94)cuts.push({x:dot(d,u),enter:dir>0})
    }
    if(walkA)cut(p[0],p[1])
    if(walkB)cut(p.at(-1),p.at(-2))
  }
  return cuts
}

export function kerbs(tile,f,u,q,s,e,len,k){
  const t=f.tags,w=width(t),n=tile.near
  if(!roadEdge(f).walk||w<5||['motorway','trunk'].includes(t.highway)||isLooseRoad(t,f.roadSurface))return
  const valid=roadSpace(tile)
  const maxSpan=1.74,count=Math.max(1,Math.ceil(len/maxSpan)),pitch=len/count
  const city=roadDistrict(tile,f.id,q(len*.5,0))
  const profile=streetFixtures(tile,city)?.kerbs?.(f,k,city,maxSpan)
  const start=Math.max(0,Math.floor(s/pitch)-1)
  for(const side of [-1,1]){
    const v=w*.5*side,out=normal([u[0]*side,u[1]*side])
    const cuts=tile.junctions?.length&&kerbCuts(tile,q(0,v),u)
    function clear(j){
      if(j<0||j>=count)return
      let lo=j*pitch,hi=(j+1)*pitch,joinA=false,joinB=false
      if(cuts){
        for(const {x,enter} of cuts){
          if(x<lo||x>hi)continue
          if(enter){hi=x;joinB=true}
          else{lo=x;joinA=true}
        }
        // Test just outside the kerb. A straight edge between unequal
        // tangent depths follows the apron boundary and remains visible.
        if(hi-lo<.03||touchesJunction(tile.junctions,q((lo+hi)*.5,v+.01*side)))return
      }
      const x=(lo+hi)*.5
      const mid=q(x,v),span=(hi-lo)*.46
      const lowered=!valid(mid,span,f.id,k,u)
      if(lowered&&(!f.pavedVerge||!valid(mid,span,f.id,k,u,true)))return
      const id=f.id+'/kerb/'+k+'/'+j+'/'+side
      const r=random(hash(id,tile.seed))
      return {lo,hi,x,joinA,joinB,id,lowered,low:r()<.047,tint:r(.869,1.043)}
    }
    // Heights outside our grid use the ungraded bank. When the two
    // centres straddle a sector edge, sample both ends at the shared
    // grid line, with the same station before the 12 mm joint is cut.
    function grade(p,station,other){
      if(!other)return p
      const [l,t,r,b]=tile.box
      if(p[0]>l+1&&p[0]<r-1&&p[1]>t+1&&p[1]<b-1)return p
      const [x,y]=q(other.x,v)
      if(x>=l&&x<r&&y>=t&&y<b)return p
      const joint=q(station,v)
      return [x<l?l:x>=r?r:joint[0],y<t?t:y>=b?b:joint[1]]
    }
    let previous=clear(start-1),current=clear(start)
    for(let j=start;j<count&&j*pitch<e+maxSpan;j++){
      const left=previous,draw=current
      previous=current
      current=clear(j+1)
      if(!draw||!tile.owns(q(draw.x,v)))continue
      const {lo,hi,x,joinA,joinB,id,low,tint}=draw
      const a=q(lo,v),b=q(hi-(joinB?0:.012),v)
      // Both ends of a joint must agree, including when the next
      // stone is owned by a different sector. Ease down on each side
      // of a settled stone instead of leaving its neighbour suspended.
      const rise=(join,other)=>{
        if(join)return .106
        if(!other||draw.lowered||other.lowered)return .016
        return low||other.low?.045:.106
      }
      if(!kerbBlock(tile,a,b,out,out,rise(joinA,left),rise(joinB,current),tint,true,
        grade(a,lo,joinA?null:left),grade(b,hi,joinB?null:current),profile?.(j)))continue
      if(j%13===5&&!low&&!draw.lowered&&hi-lo>.8){
        const c=q(x,v-.28*side),drain=0x504841
        n.drape(tile,c,u,.019,.758,.372,drain,T.drain)
        tile.debris?.drain(id,c,u,side)
      }
    }
  }
}

// Place clusters at the side of the wreck that faces the safer pavement.
// The opening down the middle and the original driveways remain clear.
export function travellers(tile,f,q,x,side,u,ref){
  const r=random(hash(ref+'/travel',tile.seed))
  if(r()>.448)return
  const p=q(x,side*(width(f.tags)/2+1.169))
  if(!tile.owns(p)||!available(tile,p,.694)||!rect(p,u,1.444,1.133).every(q=>available(tile,q,.17)))return
  const ax=side>0?u:[-u[0],-u[1]],phi=Math.atan2(ax[1],ax[0]),y=tile.h(p)
  const kind=r.int(0,4)
  if(kind===0){
    tile.prop('cart',p,dir(phi+1.269),y,0xdbc4b4)
    tile.obstacle(p,ax,1.147,.684,y,1)
    tile.prop('case',p,ax,y+.536,0x9c493a)
    tile.loot(ref+'/cart',p,y+.825,'food','Shopping trolley')
  }else if(kind===1){
    tile.prop('trunk',p,dir(phi+.13),y,0xbba892)
    tile.obstacle(p,ax,1.288,.716,y,.637)
    tile.loot(ref+'/chest',p,y+.574,'clothes','Travelling trunk')
  }else{
    const q=basis(p,ax)
    const a=q(-.315,.077),b=q(.383,-.102)
    tile.prop('case',a,dir(phi+r(-.63,.54)),tile.h(a),r.pick([0xba7953,0x81322b,0x65827b,0xa67943]))
    tile.prop('rucksack',b,dir(phi+r(-1.43,.93)),tile.h(b),0xc5a175)
    tile.loot(ref+'/bag',p,y+.487,'bag','Abandoned luggage')
    for(let j=0;j<4;j++){
      const page=q(r(-.77,.79),r(-.91,-.37))
      tile.near.drape(tile,page,dir(r()*TAU),.021,.207,.307,0xe8d2ac,T.paper,...parcelUV(tile))
    }
  }
  tile.shadows.push([p,1.151,.744,phi])
}

function stopSign(tile,p,u){
  const m=tile.base,y=tile.h(p),v=normal(u),z=y+2.18,red=0xb52e23
  m.pole(p,y-.18,2.54,.045,0x848783,T.metal,8)
  const vertex=(i,r,d)=>{
    const a=(i+.5)*Math.PI/4
    return at(add(add(p,u,d),v,r*Math.cos(a)),z+r*Math.sin(a))
  }
  for(let i=0;i<8;i++){
    const j=i+1
    m.tri(at(add(p,u,.05),z),vertex(i,.49,.05),vertex(j,.49,.05),0x898b83,T.metal)
    m.quad(vertex(i,.49,.05),vertex(i,.49,.079),vertex(j,.49,.079),vertex(j,.49,.05),0x878780,T.metal)
    m.quad(vertex(i,.49,.079),vertex(i,.45,.079),vertex(j,.45,.079),vertex(j,.49,.079),0xfff6de)
    m.tri(at(add(p,u,.079),z),vertex(j,.45,.079),vertex(i,.45,.079),red)
  }
  tile.label(add(p,u,.084),v,z-.173,.74,.346,'STOP',red,-1)
  tile.solid(p,p,y,2.6,null,.06)
}

export function roadSign(tile,f,q,x,u,ref,r){
  if(!tile.blocks.length||['motorway','trunk'].includes(f.tags.highway)||r()>.694)return
  const side=r()<.5?1:-1,p=q(x,side*(width(f.tags)*.5+1.748))
  if(!tile.owns(p)||!available(tile,p,.963))return
  const w=r(1.31,1.86),h=w*1.5,axis=dir(Math.atan2(u[1],u[0])+.327*side)
  if(!rect(p,axis,w+.156,.364).every(q=>available(tile,q,.188)))return
  const m=tile.base,n=tile.near,y=tile.h(p),iron=0x24363c,v=normal(axis),back=0x323b3e
  const paint=r.pick([0x97412a,0x954928,0x3d655e,0x30414f])
  const ink=hash(ref,tile.seed)%4,height=h+.8
  for(const s of [-1,1]){
    const c=add(p,axis,s*(w*.5-.162)),ground=tile.h(c)
    m.pole(c,ground-.14,y-ground+height+.257,.061,iron,T.metal,6)
    tile.solid(c,c,ground,height,null,.069)
  }
  // Both faces clear the 61 mm support posts, including their top caps.
  m.box(p,y+.743,w+.142,h+.117,.132,back,T.wood,axis,true)
  for(const z of [.71,height+.024])m.box(p,y+z,w+.225,.079,.214,paint,T.metal,axis,true)
  for(const s of [-1,1]){
    poster(m,add(p,v,.071*s),axis,y+.8,w,(ink+(s===1?1:0))%4,s)
    n.box(add(p,v,.16*s),y+height+.034,w*.65,.035,.137,0xcdaa6f,T.metal,axis,true)
    n.box(add(p,v,.191*s),y+height+.013,w*.57,.022,.09,0xffd67c,T.light,axis,true)
  }
  tile.solid(add(p,axis,-w*.5),add(p,axis,w*.5),y+.705,h+.147,null,.072)
  tile.shadows.push([p,w*.81,.52,Math.atan2(axis[1],axis[0])])
}
