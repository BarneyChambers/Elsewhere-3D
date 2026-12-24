import {shireRoof,shireRoofColour,shireSkyline} from './shire-roofs.js'
import {worksPlan,worksHorizon} from './roof-works.js'
import {plantSkyline} from './works-roofs.js'
import {aatRoofKind,aatRoofColour,aatHorizon,radialRoof} from './aat-roofs.js'
import {add,sub,dot,unit,normal,centroid,dist,dist2,segDist2,middle,clamp,contains,hash,scale} from './geo.js'

// Use a single section for the walkable model and the atlas skyline.
// Some mapped rings include a node at the middle of a straight wall.
// Drop only redundant vertices, never a genuine corner or a courtyard.
export function straightWalls(ring){
  if(ring.length<5)return ring
  const n=ring.length
  const ps=ring.filter((p,i)=>segDist2(p,ring[(i+n-1)%n],ring[(i+1)%n])>.004**2)
  return ps.length>=3?ps:ring
}
export const religious=t=>['church','chapel','cathedral','temple','mosque','synagogue'].includes(t.building)
export const civic=t=>t.tourism==='museum'||t.building==='museum'||t.building==='theatre'||t.office==='government'||!!t.historic
const industrial=new Set(['barn','industrial','hangar','warehouse','shed'])
const tiles=[0xa95537,0xac6149,0x934634,0x914633,0x894d3d]
const metal=[0x535e5b,0x685247,0x414e55,0x665f54,0x425d5a,0x704638]
export function roofColour(f){
  const t=f.tags
  if(t['elsewhere:village']==='english')return shireRoofColour(f)
  const local=aatRoofColour(t['roof:material'],f.id)
  if(local!=null)return local
  if(t['roof:material']==='copper')return 0x51736b
  if(religious(t)&&!t['roof:material'])return 0x454b51
  const paint=t['roof:material']==='roof_tiles'?tiles:metal
  return paint[hash(f.id)%paint.length]
}
function extent(p,f){
  if(!contains(p,f.p))return 0
  let smallest=Infinity
  for(const ring of [f.p,...(f.holes||[])]){
    if(ring!==f.p&&contains(p,ring))return 0
    for(let i=0;i<ring.length;i++)smallest=Math.min(smallest,segDist2(p,ring[i],ring[(i+1)%ring.length]))
  }
  return Math.sqrt(smallest)
}
function feature(f,center,ps,axis,depth,span,rise){
  const t=f.tags
  if(religious(t)){
    const drum=t.building==='mosque'||t.building==='synagogue'
    const tiered=t.building==='temple'
    const r=Math.min(3.6,extent(center,f)*.62,depth*.193)
    if(r<.78)return
    let p=center
    if(ps.length===4&&!drum&&!tiered){
      const location=add(center,axis,(span*.5-r*1.30-.17)*(hash(f.id)%2?1:-1))
      if(extent(location,f)>r*1.08)p=location
    }
    const scale=clamp(r*.4,.58,1.32)
    const shoulder=rise+5.93*scale
    return {p,u:axis,r,type:drum?'dome':tiered?'tier':'spire',shoulder,
      apex:shoulder+(drum?r*1.26:tiered?3.7*scale:7.45*scale),scale,
      cross:['church','cathedral','chapel'].includes(t.building)&&(!t.religion||t.religion==='christian')}
  }
  if(!civic(t)||t.building==='ruins')return
  const r=Math.min(6.8,extent(center,f)*.78)
  if(r<1.52)return
  const shoulder=rise+Math.min(r*.81,4.65)
  return {p:center,u:axis,r,type:'dome',shoulder,apex:shoulder+r*1.128,scale:clamp(r/4,.67,1.4)}
}

// Elsewhere's stone cottages, courts, rows and villas have right-angled
// wings. Split parallel to the frontage, along existing corners. Each
// section meets its neighbour at eaves height, leaving yards uncovered.
function wings(ps,t,shape,colour){
  if(ps.length<6||ps.length>12||ps.length%2)return
  const a=ps[0],u=unit(sub(ps[1],a)),v=normal(u)
  const points=ps.map(p=>{
    const d=sub(p,a)
    return [dot(d,u),dot(d,v)]
  })
  const ys=[],sides=[]
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i],[h,k]=points[(i+1)%points.length]
    if(Math.abs(x-h)<.002)sides.push([x,Math.min(y,k),Math.max(y,k)])
    else if(Math.abs(y-k)>.002)return
    if(!ys.some(z=>Math.abs(y-z)<.002))ys.push(y)
  }
  ys.sort((a,b)=>a-b)
  const sections=[],at=(x,y)=>add(add(a,u,x),v,y)
  if(ys.length>5)return
  for(let i=1;i<ys.length;i++){
    const l=ys[i-1],h=ys[i],j=(l+h)*.5
    const xs=sides.filter(s=>s[1]<j&&s[2]>j).map(s=>s[0]).sort((a,b)=>a-b)
    if(!xs.length||xs.length%2)return
    for(let k=0;k<xs.length;k+=2){
      const x=xs[k],z=xs[k+1]
      if(z-x<.23||h-l<.23)return
      sections.push([at(x,l),at(z,l),at(z,h),at(x,h)])
    }
  }
  if(!sections.length)return
  sections.sort((a,b)=>dist2(b[0],b[1])*dist2(b[0],b[3])-dist2(a[0],a[1])*dist2(a[0],a[3]))
  const parts=sections.map((ring,i)=>{
    const partShape=i&&shape==='pyramidal'?'hipped':shape
    return section(ring,partShape,colour,i?null:t['roof:height'],false)
  })
  return {...parts[0],parts}
}
function section(ps,shape,colour,height,church){
  const [a,b,c,d]=ps,u=unit(sub(b,a))
  const span=dist(a,b),depth=dist(a,d)
  const rise=height?clamp(parseFloat(height)||1,.31,8.12):
    clamp(Math.min(depth*(church?.39:.28),span*.74),Math.min(.98,.38*depth,.74*span),church?6.75:3.6)
  const pyramid=shape==='pyramidal'
  const inset=pyramid?span*.5:shape==='gabled'?0:Math.min(span*.29,depth*(shape==='hipped'?.45:.19))
  const left=pyramid?middle(a,c):add(middle(a,d),u,inset)
  const right=pyramid?left:add(middle(b,c),u,-inset)
  return {ps,u,depth,span,inset,rise,left,right,pyramid,colour}
}
const pitched=new Set(['gabled','half-hipped','hipped','pyramidal'])
export function roofPlan(f,center=centroid(f.p)){
  const t=f.tags,church=religious(t)
  let ps=straightWalls(f.p)
  const shape=t['roof:shape']||(church?(t.building==='mosque'?'flat':'gabled'):'flat')
  const colour=roofColour(f)
  let plan
  // Split-level dwellings already have two independently graded roofs in
  // hillside.js. The opera house has a drum in landmarkRoof.
  const shell=!f.split&&!f.wing&&t['building:split_level']!=='yes'&&t['theatre:genre']!=='opera'&&aatRoofKind(shape)
  const standard=pitched.has(shape)&&!industrial.has(t.building)
  if((shell||standard)&&!f.holes?.length){
    if(shell==='radial')plan=radialRoof(ps,center,colour,t['roof:height'])
    else if(ps.length===4&&contains(center,ps)){
      if(dist2(ps[0],ps[3])>dist2(ps[0],ps[1]))ps=[ps[1],ps[2],ps[3],ps[0]]
      if(dist2(ps[0],ps[1])>1&&dist2(ps[0],ps[3])>1)plan=section(ps,shape,colour,t['roof:height'],church)
    }else if(!church&&!civic(t))plan=wings(ps,t,shape,colour)
    if(plan&&shell)plan.shell={shape,cover:t['roof:material'],variation:hash(f.id+'/roof section')/4294967296}
  }
  plan??={ps,u:unit(sub(ps[1],ps[0])),span:dist(ps[0],ps[1]),depth:dist(ps[0],ps.at(-1)),rise:0,colour}
  plan.main=feature(f,center,ps,plan.u,plan.depth,plan.span,plan.rise)
  if(!plan.main&&!plan.rise&&!church&&!civic(t)&&shape==='flat'){
    plan.utility=worksPlan(f,center,plan.u,extent(center,f))
  }
  if(t['elsewhere:village']==='english')plan.shire=shireRoof(f,plan)
  return plan
}

// Six points suffice for either a gable or a hip. Keep the expensive
// stone trim, hands and louvers in the local tile only.
export function skyline(plan,base,origin,vertex,indices){
  if(plan.shire)return shireSkyline(plan,base,origin,vertex,indices)
  const point=(p,y,c,skin,lit)=>skin==='wall'&&plan.finish?.gable!=null?
    vertex(p[0]-origin[0],base+y,p[1]-origin[1],plan.finish.gable,78):
    vertex(p[0]-origin[0],base+y,p[1]-origin[1],c,lit?79:4)
  if(plan.shell)aatHorizon(plan,point,indices)
  else if(plan.rise)for(const s of plan.parts||[plan]){
    const colour=plan.finish?.colour??s.colour
    const [a,b,c,d]=s.ps.map(p=>point(p,0,colour))
    const l=point(s.left,s.rise,colour)
    if(s.pyramid)indices.push(a,b,l,b,c,l,c,d,l,d,a,l)
    else{
      const r=point(s.right,s.rise,colour)
      indices.push(a,b,r,a,r,l,c,d,l,c,l,r)
      const wall=plan.finish?.gable
      if(s.inset||wall==null)indices.push(d,a,l,b,c,r)
      else{
        // Upright gable ends carry the wall paint and shed snow.
        const end=(p,h=0)=>vertex(p[0]-origin[0],base+h,p[1]-origin[1],wall,78)
        indices.push(end(s.ps[3]),end(s.ps[0]),end(s.left,s.rise),
          end(s.ps[1]),end(s.ps[2]),end(s.right,s.rise))
      }
    }
  }
  if(plan.utility)worksHorizon(plan.utility,point,indices)
  if(plan.extraction)plantSkyline(plan.extraction,base,origin,vertex,indices)
  const crown=plan.main
  if(!crown)return
  const {p,u,r,type,shoulder,apex}=crown,v=normal(u)
  const count=type==='dome'?10:4
  let previous
  const ring=(height,width,col)=>{
    const next=[]
    for(let i=0;i<count;i++){
      const a=2*Math.PI*(i+.5)/count
      const w=(count===4?Math.SQRT2:1)*width
      next.push(point(add(add(p,u,w*Math.cos(a)),v,w*Math.sin(a)),height,col))
    }
    if(previous)for(let i=0;i<count;i++){
      const j=(i+1)%count
      indices.push(previous[i],previous[j],next[j],previous[i],next[j],next[i])
    }
    previous=next
  }
  ring(-.04,r,0x7d7161)
  ring(shoulder-.21,r,0xc8b698)
  ring(shoulder,r*1.14,0x45494b)
  if(type==='dome'){
    ring(shoulder+(apex-shoulder)*.58,r*.84,0x43655e)
    ring(shoulder+(apex-shoulder)*.91,r*.41,0x59756e)
  }else if(type==='tier'){
    ring(shoulder+(apex-shoulder)*.46,r*.5,0x855236)
    ring(shoulder+(apex-shoulder)*.47,r*.97,0x3a342e)
  }else ring(shoulder+(apex-shoulder)*.2,r*.74,0x383e40)
  const tip=point(p,apex,scale(0x536158,1.04))
  for(let i=0;i<count;i++)indices.push(previous[i],previous[(i+1)%count],tip)
}
