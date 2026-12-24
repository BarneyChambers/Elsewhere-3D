import {add,at,clamp,dist,dot,intersection,lerp,middle,mix,normal,offset,roll,scale,segDist2,sub,unit} from './geo.js'
import {T,faceNormal} from './mesh.js'
import {vaultPoint} from './shire-bridge-profile.js'

// A skew arch runs with the current even when the lane crosses on a bias.
// x measures metres along the road chord, projected parallel to the water.
// Equal x on opposite masonry faces therefore describes a whole barrel.
const station=(span,p)=>dot(sub(p,span.p),span.across)
const sides=[-1,1]

// Two diagonal routes can have overlapping bounding boxes despite being
// on entirely separate decks. Reserve the actual cross-sections and the
// two projecting cutwaters before deciding that a junction needs an apron.
export function adjoiningSpans(a,b){
  const reach=(a.r+b.r+2.4)**2
  for(let i=1;i<a.p.length;i++)for(let j=1;j<b.p.length;j++){
    const x=a.p[i-1],y=a.p[i],p=b.p[j-1],q=b.p[j]
    if(intersection(x,y,p,q)||Math.min(segDist2(x,p,q),segDist2(y,p,q),
      segDist2(p,x,y),segDist2(q,x,y))<=reach)return true
  }
  return false
}

// The grade is linear between surveyed stations. A low point within one
// barrel must be at either clipped cheek or a station crossing the barrel.
// Include the latter even when a skew station has both ends outside.
function lowestDeck(edges,l,r){
  const [left,right]=edges
  let low=Math.min(section(left,l).h,section(left,r).h,section(right,l).h,section(right,r).h)
  for(let i=0;i<left.length;i++){
    const a=left[i],b=right[i]
    if(Math.max(a.x,b.x)>=l&&Math.min(a.x,b.x)<=r)low=Math.min(low,a.h)
  }
  return low
}

// Fit after the deck junctions have settled. A wet end or a shared apron
// needs the ordinary open supports. Never insert a pier across a tributary
// road, fold the stonework inside a tight bend, or pinch off the main stream.
export function fitVault(plan){
  const {surface,shire,seats,length}=plan
  const {structure:{path,heights},r,slab}=surface
  if(shire.confluence||surface.openEnds||plan.joins.length||seats.some(s=>s<.75)||length<8||length>65)return
  const a=path[0],b=path.at(-1),u=unit(sub(b,a)),v=normal(u)
  const cross=dot(shire.flow,v)
  if(dist(a,b)<length*.96||Math.abs(cross)<.52)return
  const across=add(u,v,-dot(shire.flow,u)/cross)
  const span={p:shire.p,across}
  const edges=[]
  let room=Infinity
  for(const sign of sides){
    const edge=offset(path,r*sign).map((p,i)=>({p,h:heights[i],x:station(span,p)}))
    for(let i=1;i<edge.length;i++){
      if(edge[i].x-edge[i-1].x<Math.max(.001,.46*dist(edge[i].p,edge[i-1].p)))return
    }
    room=Math.min(room,-edge[0].x,edge.at(-1).x)
    edges.push(edge)
  }

  // Leave at least a metre of abutment beyond the outer arch rings. A small
  // brook gets a single bore. Larger rivers have paired flood arches and an
  // uninterrupted, slightly wider opening on the channel centreline.
  const spanWidth=Math.min(2*(room-1.07),shire.width/Math.abs(cross)+6.7)
  if(spanWidth<Math.max(4.2,shire.width/Math.abs(cross)+.41))return
  const count=spanWidth<13.6?1:spanWidth<34?3:5
  const pier=clamp(.68+spanWidth*.023,.94,1.43)
  const ratio=count===1?1:1.24
  const opening=(spanWidth-pier*(count-1))/(count-1+ratio)
  // The dry approach can be well below the crown. Fit each arch to the
  // measured deck above it, allowing for the outer ring and raised key.
  // Keep all springers level and leave the middle channel open to swimmers.
  const bays=[]
  for(let i=0;i<count;i++){
    const number=i-(count-1)/2
    const half=opening*(number?1:ratio)/2
    const x=number?Math.sign(number)*(opening*(ratio-1)/2+Math.abs(number)*(opening+pier)):0
    const limit=lowestDeck(edges,x-half-.45,x+half+.45)-Math.max(.535,slab+.076)
    bays.push({x,half,number,limit})
  }
  const peak=bays[(count-1)/2].limit,lowest=Math.min(...bays.map(b=>b.limit))
  if(peak-shire.level<1.84||lowest-shire.level<1.21)return
  const rise=Math.min(opening*ratio*.404,peak-shire.level-.26)
  const spring=Math.min(peak-rise,lowest-.94)
  if(spring+rise-shire.level<1.84)return
  const arches=[]
  for(const {x,half,number,limit} of bays){
    const h=Math.min(limit-spring,rise*(1-.135*Math.abs(number)))
    const radius=(half*half+h*h)/(2*h)
    const angle=2*Math.atan2(h,half)
    // An odd number of wedges keeps a keystone on the crown.
    const stones=2*clamp(Math.round(half/.414),4,16)+1
    arches.push({x,half,radius,cy:spring+h-radius,angle,stones})
  }
  // Only the small section recipe goes over the worker boundary. The
  // mitred extrusions and bank planting stay in the regional mesh pass.
  surface.vault={...span,arches,spring}
  shire.edges=edges
  shire.downstream=cross<0?-1:1
}

// Intersect a barrel station with either edge of the actual raised road.
function section(edge,x){
  for(let i=1;i<edge.length;i++){
    const b=edge[i]
    if(x>b.x&&i<edge.length-1)continue
    const a=edge[i-1],t=(x-a.x)/(b.x-a.x)
    return {x,p:lerp(a.p,b.p,t),h:mix(a.h,b.h,t)}
  }
}

const damp=0x605e48
// The courses on the spandrels stay horizontal from the water stain to
// the parapet. Split at each road station so the fillet touches the deck.
function masonry(m,edge,sign,l,r,y,z,finish){
  const {level,stone}=finish
  let a=section(edge,l),bottom=y
  const slice=b=>{
    const h=mix(y,z,(b.x-l)/(r-l))
    const face=faceNormal(at(a.p,bottom),at(b.p,h),at(b.p,b.h))
    const n=[sign*face[0],0,sign*face[2]]
    const point=(p,k,c)=>m.vertex(at(p.p,k),n,p.x,k-level,T.limestone,c)
    let i=m.n
    const row=(left,right,tone)=>{
      point(a,left,tone)
      point(b,right,tone)
      if(sign===1)m.indices.push(i,i+1,i+3,i,i+3,i+2)
      else m.indices.push(i,i+3,i+1,i,i+2,i+3)
      i+=2
    }
    point(a,bottom,bottom<=level+.4?damp:scale(stone,.81))
    point(b,h,h<=level+.4?damp:scale(stone,.81))
    if(bottom<level&&h<level){
      row(level+.093,level+.093,damp)
      row(level+.445,level+.445,scale(stone,.79))
    }
    row(a.h,b.h,stone)
    a=b;bottom=h
  }
  for(const p of edge)if(p.x>l+.0001&&p.x<r-.0001)slice(p)
  slice(section(edge,r))
}

// The structural ring projects from its darker bedding. Deep voussoirs
// follow the radius, with a separate dressed key and narrow mortar joints.
function archRing(tile,edge,sign,finish,arch){
  const {x,cy,radius,angle,stones}=arch
  const {stone,seed}=finish
  const m=tile.base,step=2*angle/stones
  const rim=j=>radius+.32+.032*roll(seed,j+Math.round(x*100)+sign*139)
  const radiusAt=(theta,r,lift)=>{
    const t=section(edge,x+Math.sin(theta)*r)
    return at(add(t.p,finish.outward,sign*lift),cy+Math.cos(theta)*r)
  }
  for(let i=0;i<stones;i++){
    const a=i*step-angle,b=a+step
    const key=i===(stones-1)/2
    const vein=roll(seed,i+Math.round(arch.x*100)+sign*57)
    const l=key?radius+.446:rim(i),r=key?radius+.446:rim(i+1)
    const projection=key?.117:.076
    const colour=scale(stone,key?1.187:.925+vein*.175)
    const left=radiusAt(a,radius,projection),right=radiusAt(b,radius,projection)
    const top=radiusAt(b,r,projection),back=radiusAt(a,l,projection)
    // Split off a narrow band of mortar on the same two chord edges.
    // Separate decals break up into black specks at oblique angles.
    if(i){
      const inset=(p,q)=>p.map((v,j)=>mix(v,q[j],.019/(radius*step)))
      const low=inset(left,right),high=inset(back,top)
      m.quad(left,low,high,back,scale(stone,.786),T.dressedStone)
      m.quad(low,right,top,high,colour,T.dressedStone)
    }else m.quad(left,right,top,back,colour,T.dressedStone)
    m.quad(left,radiusAt(a,radius,0),radiusAt(b,radius,0),right,scale(colour,.72),T.dressedStone)
    m.quad(back,top,radiusAt(b,r,-.016),radiusAt(a,l,-.016),scale(colour,.88),T.dressedStone)
    if(key||!i||i===stones-1)for(const phi of key?[a,b]:[i?b:a]){
      const outer=phi===a?l:r
      m.quad(radiusAt(phi,radius,0),radiusAt(phi,radius,projection),
        radiusAt(phi,outer,projection),radiusAt(phi,outer,0),scale(colour,.79),T.dressedStone)
    }
  }
}

// A shallow pilaster bears the string course above each pier and flanks
// the outer springers. The back enters the masonry slightly. All exposed
// edges follow the skew of the arch, so none projects into its opening.
function buttress(tile,edge,sign,x,w,foot,finish){
  const m=tile.base,{stone,level,flow,downstream}=finish
  const point=(s,d)=>add(section(edge,s).p,flow,sign*downstream*d)
  const top=Math.min(section(edge,x-w-.05).h,section(edge,x+w+.05).h)-.074
  const low=foot??top-.637
  const sectionAt=(h,width,depth)=>[
    at(point(x-width,-.064),h),at(point(x-width,depth),h),
    at(point(x+width,depth),h),at(point(x+width,-.064),h)
  ]
  let previous=sectionAt(low,w,.174)
  const seat=previous
  function course(h,width,depth,colour,tex){
    const row=sectionAt(h,width,depth)
    for(let i=0;i<3;i++)m.quad(previous[i],previous[i+1],row[i+1],row[i],
      colour,tex,i===1?2*width:depth+.064,h-previous[i][1],null,x-w,previous[i][1]-level)
    previous=row
  }
  if(low<level)course(level+.14,w,.174,damp,T.limestone)
  course(top-.183,w,.174,scale(stone,1.032),T.limestone)
  course(top-.127,w+.023,.213,stone,T.dressedStone)
  course(top-.044,w+.023,.213,finish.cap,T.dressedStone)
  course(top,w,.152,stone,T.dressedStone)
  m.quad(...previous,stone,T.dressedStone)
  tile.solid(point(x-w,.123),point(x+w,.123),low,top-low,null,.103)
  return seat
}

// The pointed cutwater rises to a pair of pitched faces. Finish against
// the underside of the pilaster instead of laying a vertical triangle on
// the existing wall, where the two surfaces would compete for depth.
function cutwater(tile,edge,sign,l,r,foot,spring,finish){
  const a=section(edge,l+.105),b=section(edge,r-.105)
  const p=middle(a.p,b.p),depth=Math.min(1.16,(r-l)*.83)
  const tip=add(p,finish.flow,sign*finish.downstream*depth)
  const {stone,level}=finish,m=tile.base
  const [rearL,left,right,rearR]=buttress(tile,edge,sign,(l+r)/2,(r-l)*.25,null,finish)
  const head=Math.min(left[1]-.247,spring+.53),shoulder=head+.092
  const base=[a.p,tip,b.p]
  for(let k=1;k<3;k++){
    const x=base[k-1],y=base[k],len=dist(x,y)
    m.wall(x,y,foot,level+.18-foot,damp,T.limestone,len,level+.18-foot)
    m.wall(x,y,level+.18,head-level-.18,stone,T.limestone,len,head-level-.18)
    m.wall(x,y,head,.092,scale(stone,1.078),T.dressedStone)
  }
  const nose=at(tip,shoulder),heelL=at(a.p,shoulder),heelR=at(b.p,shoulder)
  const ridge=at(add(p,finish.flow,sign*finish.downstream*.232),left[1])
  m.quad(heelL,nose,ridge,left,scale(stone,.987),T.dressedStone)
  m.quad(nose,heelR,right,ridge,scale(stone,.935),T.dressedStone)
  m.tri(heelL,left,rearL,stone,T.dressedStone)
  m.tri(heelR,rearR,right,stone,T.dressedStone)
  m.tri(left,ridge,right,stone,T.dressedStone)
  for(const q of [a.p,b.p])tile.solid(q,tip,foot,shoulder-foot,null,.077)
}

function barrel(tile,span,finish,arch,bottom){
  const {x,half,stones}=arch
  const [left,right]=finish.edges
  const m=tile.base
  const points=(s,y)=>[left,right].map(edge=>at(section(edge,s).p,y))
  for(const side of sides){
    const atX=x+side*half
    const [a,b]=points(atX,bottom),[c,d]=points(atX,span.spring)
    const h=span.spring-bottom
    m.quad(a,b,d,c,scale(finish.stone,.59),T.limestone,dist([a[0],a[2]],[b[0],b[2]]),h)
    const p=section(left,atX).p,q=section(right,atX).p
    tile.solid(p,q,bottom,h,null,.062)
    archRing(tile,side===1?right:left,side,finish,arch)
  }
  let s=x-half,y=span.spring
  for(let j=1;j<=stones;j++){
    const [t,k]=vaultPoint(arch,j)
    const [a,b]=points(s,y),[c,d]=points(t,k)
    // Darken the middle of the barrel, leaving reflected skylight on
    // each mouth. Reuse these chord planes for swimming clearance.
    const inset=(p,q)=>[mix(p[0],q[0],.29),p[1],mix(p[2],q[2],.29)]
    const e=inset(a,b),f=inset(b,a),g=inset(c,d),h=inset(d,c)
    const colour=scale(finish.stone,.59+.077*roll(finish.seed,j))
    m.quad(a,c,g,e,colour,T.dressedStone)
    m.quad(e,g,h,f,scale(colour,.705),T.limestone,t-s,dist([e[0],e[2]],[f[0],f[2]]),null,s)
    m.quad(f,h,d,b,colour,T.dressedStone)
    for(const side of sides)masonry(m,side===1?right:left,side,s,t,y,k,finish)
    s=t;y=k
  }
}

export function buildVault(tile,plan){
  const {shire,surface:{vault,structure:{path}}}=plan
  // The longest allowed half-span fits within the same 35 m halo as the
  // clipped road. Ownership by midpoint keeps both mouths together.
  if(!tile.owns(middle(path[0],path.at(-1))))return
  const {edges,level}=shire,{spring,arches}=vault
  const bottom=level-clamp(1+shire.width*.157,1.5,8)
  // The dry ends can meet a sloping verge lower than the raised shoulder.
  // Close off the fill below, without a step across the wearing surface.
  for(const i of [0,-1]){
    const a=edges[0].at(i),b=edges[1].at(i)
    tile.base.wall(a.p,b.p,bottom,a.h-bottom,shire.stone,T.limestone)
    tile.solid(a.p,b.p,bottom,a.h-bottom-.397,null,.073)
    if(plan.surface.road)tile.solids.at(-1).underBridge=plan.surface.id
  }
  for(let i=0;i<=arches.length;i++){
    const before=arches[i-1],after=arches[i]
    for(const sign of sides){
      const edge=edges[sign===1?1:0]
      const l=before?before.x+before.half:edge[0].x
      const r=after?after.x-after.half:edge.at(-1).x
      masonry(tile.base,edge,sign,l,r,bottom,bottom,shire)
      const a=section(edge,l),b=section(edge,r)
      tile.solid(a.p,b.p,bottom,Math.min(a.h,b.h)-bottom-.127,null,.099)
      if(before&&after)cutwater(tile,edge,sign,l,r,bottom,spring,shire)
      else if(r-l>1.012)buttress(tile,edge,sign,before?l+.619:r-.619,.287,bottom,shire)
    }
    if(before&&after){
      const centre=(before.x+before.half+after.x-after.half)*.5
      const radius=(after.x-after.half-centre)/Math.hypot(...vault.across)
      const clear=lowestDeck(edges,before.x+before.half,after.x-after.half)-.127
      tile.solid(section(edges[0],centre).p,section(edges[1],centre).p,bottom,clear-bottom,null,radius)
      if(plan.surface.road)tile.solids.at(-1).underBridge=plan.surface.id
    }
    if(after)barrel(tile,vault,shire,after,bottom)
  }
}
