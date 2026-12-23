import {T} from './mesh.js'
import {add,area,at,centroid,clamp,contains,cross,dist,dot,hash,normal,scale,sub,unit} from './geo.js'
import {roofDetailCatalog as ids,roofDetails} from '../Elsewhere/src/roof-details.js'

// Textures share the existing sector atlas. The extra colour comes from the
// covering rather than the wall material or the neighbourhood's default roof.
const covers={
  thatch:[T.grass,0xb58a51],grass:[T.grass,0x738149],earth:[T.plaster,0xaa7653],
  wood:[T.boards,0x83644b],fabric:[T.cloth,0xd3c5a4]
}
export const aatRoofSkin=kind=>covers[kind]?.[0]
export const aatRoofColour=(kind,id)=>covers[kind]&&scale(covers[kind][1],.83+hash(id)%33/100)

// A sweep station gives depth and elevation as fractions of the *measured*
// wing. A third field assigns a material to the preceding strip. Duplicate
// depths describe vertical clerestories, never zero-width triangles.
function vault(depth,cover,pointed){
  const bays=cover==='earth'?Math.ceil(depth/3.3):1
  const steps=bays>3?6:10,stations=[[0,0]]
  for(let i=0;i<bays;i++)for(let j=1;j<=steps;j++){
    const a=Math.PI*j/steps,t=(1-Math.cos(a))/2
    const h=pointed?Math.sqrt(2*Math.min(t,1-t)):Math.sin(a)
    stations.push([(i+t)/bays,j===steps?0:h])
  }
  return stations
}
const sections={
  skillion:()=>[[0,0],[1,1]],
  saltbox:r=>[[0,.29+.13*r],[.32+.052*r,1],[1,0]],
  gambrel:r=>[[0,0],[.11+.054*r,.72],[.5,1],[.89-.054*r,.72],[1,0]],
  butterfly:r=>[[0,1],[.44+.12*r,.064],[1,.86+.14*r]],
  sawtooth:(r,d)=>{
    const n=clamp(Math.round(d/(4.2+1.7*r)),2,9),s=[[0,0]]
    for(let i=0;i<n;i++)s.push([(i+.81+.09*r)/n,1],[(i+1)/n,0,'glass'])
    return s
  },
  barrel:(r,d,k)=>vault(d,k,false),
  'pointed-barrel':(r,d,k)=>vault(d,k,true),
  monitor:r=>{
    const a=.31+.064*r
    return [[0,0],[a,.38],[a,.775,'glass'],[.5,1],[1-a,.775],[1-a,.38,'glass'],[1,0]]
  },
  curved:r=>[[0,0],[.14,.051],[.27,.18+.032*r],[.4,.519],[.5,1],
    [.6,.519],[.73,.18+.032*r],[.86,.051],[1,0]]
}

// Each ring gives a fraction of the original radius and height. The same
// operation works for an ellipse and a rectangular pavilion. In the latter
// case the ends retreat with the sides, leaving a ridge on an oblong lot.
const rings={
  cone:()=>[[1,0],[0,1]],
  dome:()=>[[1,0],[.966,.259],[.866,.5],[.707,.707],[.5,.866],[.259,.966],[0,1]],
  beehive:r=>[[1,0],[.966,.18],[.84+.044*r,.39],[.67,.594],[.449,.79],[.17,.956],[0,1]],
  tented:r=>[[1,0],[.24,.758+.04*r],[.22,.891,'timber'],[.24,.906],[0,1]],
  mansard:r=>[[1,0],[.79-.08*r,.856],[0,1]],
  bonnet:r=>[[1,0],[.62+.12*r,.132],[0,1]],
  ogee:r=>[[1,0],[.83,.076],[.71,.201],[.605,.512],[.46+.04*r,.75],[.274,.913],[0,1]],
  tiered:r=>[[1,0],[.77,.081],[.51,.367],[.51,.493,'timber'],[.727,.493,'soffit'],
    [.727,.529],[.51,.603+.027*r],[.326,.806],[0,1]]
}
const radial=new Set(['cone','dome','beehive','tented'])
export function aatRoofKind(shape){
  if(radial.has(shape))return 'radial'
  if(Object.hasOwn(rings,shape))return 'hip'
  if(Object.hasOwn(sections,shape))return 'sweep'
}

export function radialRoof(ps,center,colour,height){
  if(!contains(center,ps))return
  const u=unit(sub(ps[1],ps[0])),v=normal(u),sign=Math.sign(area(ps))
  let span=Infinity,depth=Infinity
  for(let i=0;i<ps.length;i++){
    const a=ps[i],b=ps[(i+1)%ps.length],c=ps[(i+2)%ps.length]
    if(sign*cross(sub(b,a),sub(c,b))<=0)return
    const d=sub(a,center)
    span=Math.min(span,dot(d,u))
    depth=Math.min(depth,dot(d,v))
  }
  span*=-2
  depth*=-2
  if(Math.min(span,depth)<1)return
  const rise=clamp(parseFloat(height)||Math.min(span,depth)*.48,.31,8.12)
  return {ps,u,span,depth,rise,colour}
}

const line=(a,b,t)=>add(a,sub(b,a),t)
const retreat=part=>Math.min(.92,part.depth/part.span)
const across=(a,b,k,n)=>a.map((x,i)=>x+(b[i]-x)*k/n)
function sweep(part,base,stations,face,trim,glass){
  const {ps,rise}=part
  const [a,b,c,d]=area(ps)<0?ps:[ps[1],ps[0],ps[3],ps[2]]
  let left=at(a,base),right=at(b,base),prior=0
  for(let j=0;j<stations.length;j++){
    const [z,h,skin]=stations[j]
    const l=at(line(a,d,z),base+rise*h),r=at(line(b,c,z),base+rise*h)
    const n=skin==='glass'?clamp(Math.round(part.span/1.69),2,12):0
    const pane=n&&glass?.(part,j,n,Math.hypot(r[0]-right[0],r[1]-right[1],r[2]-right[2]))
    if(pane){
      // Cut exactly on two neighbouring mullions. The glass keeps its
      // actual position and role in both the skyline and the roof survey.
      const k=pane.index,start=across(left,right,k,n),end=across(left,right,k+1,n)
      const head=across(l,r,k,n),tail=across(l,r,k+1,n)
      face(left,start,head,l,skin,j)
      face(start,end,tail,head,skin,j,pane.colour,left)
      face(end,right,r,tail,skin,j,undefined,left)
      if(trim){
        const bars=Math.ceil(part.span/n/1.41)
        for(let m=1;m<bars;m++)trim(across(start,end,m,bars),across(head,tail,m,bars),'mullion')
        if(Math.abs(r[1]-right[1])>1.67)trim(across(start,head,1,2),across(end,tail,1,2),'mullion')
      }
    }else if(j||h)face(left,right,r,l,j?skin:'wall',j)
    if(z>prior){
      // Close both gables independently. A station on the base line
      // contributes one triangle instead of a collapsed quadrilateral.
      const lf=at(line(a,d,z),base),rf=at(line(b,c,z),base)
      const l0=at(line(a,d,prior),base),r0=at(line(b,c,prior),base)
      if(left[1]===base){
        face(l0,l,lf,null,'wall')
        face(r0,rf,r,null,'wall')
      }else if(!h){
        face(l0,left,lf,null,'wall')
        face(r0,rf,right,null,'wall')
      }else{
        face(l0,left,l,lf,'wall')
        face(r0,rf,r,right,'wall')
      }
    }
    if(trim){
      if(h===1||skin==='glass'||stations[j+1]?.[2]==='glass'||stations.length<6)trim(l,r)
      for(let k=1;k<n;k++)trim(across(left,right,k,n),across(l,r,k,n),'mullion')
    }
    left=l;right=r;prior=z
  }
  if(left[1]>base)face(at(c,base),at(d,base),left,right,'wall')
}

function hipped(part,base,shape,stations,face,trim){
  const {ps,rise}=part
  const loop=area(ps)<0?ps:[...ps].reverse(),center=centroid(ps)
  const end=radial.has(shape)?1:retreat(part)
  const ridge=loop.map(p=>add(center,part.u,(1-end)*dot(sub(p,center),part.u)))
  let ring=loop.map(p=>at(p,base))
  for(let j=1;j<stations.length;j++){
    const [radius,height,skin]=stations[j]
    const next=loop.map((p,i)=>at(line(ridge[i],p,radius),base+rise*height))
    for(let i=0;i<ring.length;i++){
      const k=(i+1)%ring.length
      const apex=!radius&&(end===1||dist(ridge[k],ridge[i])<1e-4)
      face(ring[i],ring[k],next[k],apex?null:next[i],skin)
      if(trim){
        if(shape==='tented'&&j===1&&i%2===0)trim(ring[i],next[i],'rope')
        if((shape==='tented'&&j===1)||skin==='timber'||(j===1&&shape==='mansard'))trim(next[i],next[k])
        if(!radius&&!apex&&i<2)trim(next[i],next[k])
      }
    }
    ring=next
  }
}

// Both the map horizon and the streamed street use these exact faces.
// Wings with a high end wall meet a lower hipped roof rather than another
// coplanar gable. No geometry bridges a yard or erases its inside corners.
// Return a strip of continuous sheet metal wide enough for a ventilator.
// The flashings touch the actual piecewise profile, including short facets
// on an ogival vault. Never bridge a translucent roof light.
export function plantStrip(plan,width){
  const {shape,variation,cover}=plan.shell
  if(cover!=='metal'||plan.parts||!Object.hasOwn(sections,shape))return
  const stations=sections[shape](variation,plan.depth,cover)
  // Use the support radius from roofClear, with room for the seam.
  const margin=.38/plan.depth,half=.5*width/plan.depth
  let z=shape==='skillion'?.64:.5
  if(shape==='sawtooth'){
    const ramps=stations.filter(([x,h])=>h===1).map(([x])=>x-half-margin)
    z=ramps.reduce((p,q)=>Math.abs(p-.5)<Math.abs(q-.5)?p:q)
  }
  const left=z-half,right=z+half
  if(left<margin||right>1-margin)return
  let low=1,high=0
  for(let k=1;k<stations.length;k++){
    const [a,b]=stations[k-1],[x,y,tex]=stations[k]
    if(x<left-margin+.00001||a>right+margin-.00001)continue
    if(tex||x===a)return
    if(x<left||a>right)continue
    const height=s=>b+(y-b)*(s-a)/(x-a)
    const l=height(Math.max(left,a)),r=height(Math.min(right,x))
    low=Math.min(low,l,r)
    high=Math.max(high,l,r)
  }
  return {z,low:low*plan.rise,high:high*plan.rise}
}

// End trim and roof surfaces must follow the same measured stations,
// including the lower hip where a secondary wing meets the main roof.
export function aatProfile(plan,part){
  const {shape,cover,variation}=plan.shell
  const secondary=plan.parts&&part!==plan.parts[0]
  const form=secondary&&['skillion','saltbox','butterfly'].includes(shape)?'bonnet':shape
  const hip=Object.hasOwn(rings,form)
  const stations=hip?rings[form](variation):sections[form](variation,part.depth,cover)
  return {form,hip,stations,secondary}
}

function visit(plan,base,face,trim,finish){
  for(const part of plan.parts||[plan]){
    const {secondary,form,hip,stations}=aatProfile(plan,part)
    if(hip)hipped(part,base,form,stations,face,trim)
    else sweep(part,base,stations,face,trim,plan.finish?.glass)
    if(finish&&!secondary)finish(part,stations,hip)
  }
}

// Only the main wing receives finished trim. Use the same stations as the
// roof mesh, including the raised eave on an asymmetric saltbox.
function roofFinish(m,part,y,stations,hip,details,paint){
  if(!details.length)return
  const has=id=>details.includes(String(id))
  const {span:w,depth:d,rise:h,ps,u,colour}=part,v=unit(sub(ps[3],ps[0]))
  const p=(x,[z,r],lift=0)=>at(add(add(ps[0],u,x),v,d*z),y+h*r+lift)
  const along=(a,b,length)=>{
    const distance=Math.hypot(d*(b[0]-a[0]),h*(b[1]-a[1]))
    return line(a,b,Math.min(.73,length/distance))
  }
  const tin=0x797975
  if(has(ids.ridgeTile)||has(ids.cresting)){
    const [t]=hip?[.5]:stations.find(s=>s[1]===1)
    const left=hip?w*retreat(part)*.5:0,width=w-2*left
    const point=(x,z,r)=>p(left+x,[t+z/d,1],r)
    if(has(ids.ridgeTile)){
      // Half-round clay caps taper under the next tile. Four facets are
      // sufficient for the 260 mm diameter at street level.
      const n=clamp(Math.round(width/.403),1,36)
      const arc=[[1,0],[.707,.707],[0,1],[-.707,.707],[-1,0]]
      for(let i=0;i<n;i++){
        const segment=(side,[s,t])=>{
          const r=side?.129:.14
          return point((i+side)*width/n,s*r,t*r-.027)
        }
        const c=scale(colour,1.04+.09*(i%2))
        for(let j=1;j<arc.length;j++){
          const a=arc[j-1],b=arc[j]
          m.quad(segment(0,a),segment(1,a),segment(1,b),segment(0,b),c,T.clay,.42,.17)
        }
      }
    }
    if(has(ids.cresting)){
      const n=clamp(Math.round(width/.41),1,22)
      const ink=0x383c3b,z=has(ids.ridgeTile)?.102:.016
      m.beam(point(0,0,z+.043),point(width,0,z+.043),.05,ink,T.metal,4)
      for(let i=0;i<n;i++){
        const q=(a,r)=>point((i+a)*width/n,0,z+r)
        m.quad(q(.5,.032),q(.86,.168),q(.5,.409),q(.14,.168),ink,T.metal)
      }
      if(has(ids.finial))for(const x of [0,width]){
        m.beam(point(x,0,z),point(x,0,z+.355),.068,ink,T.metal,5,.047)
        m.beam(point(x,0,z+.314),point(x,0,z+.619),.117,0xb5894b,T.brass,6,.009)
      }
    }
  }
  if(has(ids.bargeboard))for(let j=1;j<stations.length;j++){
    const a=stations[j-1],b=stations[j]
    for(const x of [-.027,w+.027]){
      m.quad(p(x,a,.024),p(x,b,.024),p(x,b,-.144),p(x,a,-.144),paint,T.wood,1,.12)
    }
  }
  if(has(ids.eavesBoard)||has(ids.snowGuard)){
    for(const [a,b] of [[stations[0],stations[1]],[stations.at(-1),stations.at(-2)]]){
      if(has(ids.eavesBoard)){
        // A tapering board tilts the short under-course up at the tail.
        const inner=along(a,b,.198),outer=along(a,b,-.063)
        m.quad(p(0,outer,-.042),p(w,outer,-.042),p(w,outer,.015),p(0,outer,.015),paint,T.wood,w/2,.06)
        m.quad(p(0,outer,.015),p(w,outer,.015),p(w,inner,.001),p(0,inner,.001),paint,T.wood,w/2,.14)
        const clay=has(ids.eavesTile),n=clamp(Math.round(w/(clay?.29:.39)),1,44)
        for(let j=0;j<n;j++){
          const l=w*j/n,r=w*(j+.995)/n,lift=.039+.009*(j%2)
          m.quad(p(l,outer,lift),p(r,outer,lift),p(r,inner,.008),p(l,inner,.008),
            scale(colour,j%2?.96:1.064),clay?T.clay:T.roof,.21,.15)
        }
      }
      if(has(ids.snowGuard)){
        const base=along(a,b,.596),n=clamp(Math.round(w/1.08),2,15)
        const guard=(i,z)=>p((.062+.876*i/n)*w,base,z)
        for(let i=0;i<=n;i++)m.beam(guard(i,0),guard(i,.183),.027,tin,T.metal,4)
        for(const z of [.084,.168])m.beam(guard(0,z),guard(n,z),.023,tin,T.metal,4)
      }
    }
  }
  if(has(ids.flashing))for(let i=1;i<stations.length-1;i++){
    const a=stations[i],l=stations[i-1],r=stations[i+1]
    const valley=has(ids.valleyGutter)
    if(valley?a[1]>=l[1]||a[1]>=r[1]:a[1]>.5||l[0]!==a[0]&&r[0]!==a[0])continue
    for(const side of [l,r]){
      const edge=along(a,side,valley?.26:.156)
      // Turn the metal up the glazing at a monitor, or fold it along
      // both returns of a valley with the centre left open for water.
      if(edge[0]===a[0])edge[0]+=(side===l?1:-1)*.023/d
      m.quad(p(0,a,.019),p(w,a,.019),p(w,edge,.017),p(0,edge,.017),tin,T.metal,w/2,.16)
      if(valley)m.beam(p(0,edge,.043),p(w,edge,.043),.034,0x555956,T.metal,4)
    }
  }
}

const accents={
  glass:[T.curtain,0x53747c],timber:[T.louver,0x624438],soffit:[T.wood,0x563c2d]
}
export function drawAatRoof(tile,plan,y,style){
  const {cover}=plan.shell
  const paint=plan.finish?.colour??plan.colour
  const skin=plan.finish?.skin??aatRoofSkin(cover)??plan.skin??(cover==='metal'||cover==='copper'?T.seam:cover==='roof_tiles'?T.clay:T.roof)
  const m=tile.base
  const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])/2.77
  const face=(a,b,c,d,finish,station,light,start)=>{
    const t=light!=null?T.tube:accents[finish]?.[0]??(finish==='wall'?style.tex:skin)
    const col=light??accents[finish]?.[1]??(finish==='wall'?style.c:plan.finish?.coats?.[station]??paint)
    if(d)m.quad(a,b,c,d,col,t,length(a,b),length(b,c),null,start?length(start,a):0)
    else m.tri(a,b,c,col,t,length(a,b),length(b,c))
  }
  const trim=(a,b,detail)=>{
    const metal=detail==='mullion'||skin===T.seam
    tile.near.beam(a,b,detail?.027:.066,detail?0x483e33:scale(paint,1.17),metal?T.metal:T.wood,4)
  }
  const details=roofDetails(plan.shell.shape,cover)
  visit(plan,y,face,trim,(part,stations,hip)=>roofFinish(tile.near,part,y,stations,hip,details,style.trim??0xb9aa91))
}

export function aatHorizon(plan,point,indices){
  visit(plan,0,(a,b,c,d,skin,station,light)=>{
    const colour=light??accents[skin]?.[1]??plan.finish?.coats?.[station]??plan.finish?.colour??plan.colour
    const vertex=p=>point([p[0],p[2]],p[1],colour,skin,light!=null)
    const i=vertex(a),j=vertex(b),k=vertex(c)
    indices.push(i,j,k)
    if(d)indices.push(i,k,vertex(d))
  })
}
