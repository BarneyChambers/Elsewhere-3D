import {onPool} from './basins.js'
import {damsIn} from '../Elsewhere/src/hydropower.js'
import {lowlandFrame} from '../Elsewhere/src/lowlands.js'
import {gradeEase as ease} from '../Elsewhere/src/grade.js'
import {GRID,SIZE,TAU,clamp,hits,inside,mix,noise,pad,surface} from './geo.js'

const step=SIZE/GRID,bank=18
const regular=f=>f.kind==='line'&&f.widths&&!f.tags.tunnel&&!f.tags.covered&&!f.cataract&&!f.karst&&!f.delta&&!f.waterscape&&
  (f.id.startsWith('river/')||f.id.startsWith('brook/'))

function gradedDatum(relief,q){
  const h=relief.height(...q.p)
  return Math.max(0,clamp(q.elevation,h-3.36,h-Math.min(2.08,h*.72)))
}

// An inlet must lose height all the way into the pool. Fit the full
// upstream drop once, keeping its original relative grades. A short blend
// at the bank could raise the water in the direction of travel.
function inletGrade(relief,section){
  const level=section.receivingLake.elevation,head=section.points[0]
  const fall=head.elevation-level
  const factor=section.spill?1:fall>0?clamp((gradedDatum(relief,head)-level)/fall):0
  return q=>level+Math.max(0,q.elevation-level)*factor
}

// The atlas supplies original metre stations, both widths and the longitudinal
// water survey. A town grades streets on a much wider spline, sometimes tens
// of metres above or below the survey. Fit the finished stream to that grade
// at the same original stations. Never sample it relative to a sector origin.
export function riverSections(relief,fs,box){
  const rows=[]
  for(const f of fs){
    if(!regular(f))continue
    const max=Math.max(...f.widths)*.5+bank
    if(!hits(pad(box,max),f.box))continue
    let section,prev,inlet
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i],dx=b[0]-a[0],dz=b[1]-a[1]
      const r=Math.max(f.widths[i-1],f.widths[i])*.5+bank
      const bounds=[Math.min(a[0],b[0])-r,Math.min(a[1],b[1])-r,Math.max(a[0],b[0])+r,Math.max(a[1],b[1])+r]
      if(!hits(box,bounds)||!(dx||dz))continue
      section??=relief.w.riverProfile(f.id)
      if(!section||section.points.length!==f.p.length)break
      const point=k=>{
        const q=section.points[k]
        // Taper the incision towards a coast. Both sides of a confluence
        // share a datum even when a small stream flows into a wide reach.
        if(section.receivingLake)inlet??=inletGrade(relief,section)
        let datum=inlet?inlet(q):gradedDatum(relief,q)
        // Carry the measured level through the sill. Blend the normal
        // incision back in only once the channel has cleared the pool.
        if(section.spill&&!inlet){
          const m=q.metres-section.points[section.spill.index].metres
          datum=mix(q.elevation,datum,ease(clamp((m-180)/720)))
        }
        return {index:k,datum,width:q.width}
      }
      const left=prev?.index===i-1?prev:point(i-1),right=point(i)
      // The ordered atlas stations run downstream. Carry one byte of
      // bearing per wet vertex instead of uploading two float components.
      const bearing=Math.round(Math.atan2(dz,dx)*256/TAU)&255
      rows.push({id:f.id,bounds,x:a[0],z:a[1],dx,dz,u:dx/(dx*dx+dz*dz),v:dz/(dx*dx+dz*dz),left,right,bearing})
      prev=right
    }
  }
  rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:a.left.index-b.left.index)
  return rows
}

export function riverSample(rows,x,z){
  let gap=bank,row,t
  for(const s of rows){
    const b=s.bounds
    if(x<b[0]||z<b[1]||x>b[2]||z>b[3])continue
    const dx=x-s.x,dz=z-s.z,k=clamp(dx*s.u+dz*s.v)
    const distance=Math.sqrt((dx-s.dx*k)**2+(dz-s.dz*k)**2)-mix(s.left.width,s.right.width,k)*.5
    if(distance>=gap)continue
    gap=distance;row=s;t=k
  }
  if(row)return {gap,level:mix(row.left.datum,row.right.datum,t),width:mix(row.left.width,row.right.width,t),row}
}

// In a closed basin the profile already contains the bed. A short dry
// band is needed so triangles crossing the bank can meet a level plane.
// Restrict that band to the surveyed interior. External slopes can lie
// below this level without being hydraulically connected to the lake.
export function stageLake(tile,heights,k,site,q){
  if(!q.water&&(q.weight<1||q.unit==='country-rock'||q.level<site.basin.level-1e-7))return
  const depth=tile.riverDepth??=new Float32Array(heights.length)
  const h=site.basin.level-heights[k]
  depth[k]=q.water?Math.max(.000001,h):Math.min(-.000001,h)
}

// A positive value is the water column at this vertex, a negative one
// is exposed bank above the same datum. Zero outside the affected strip
// leaves the older coastal, lake, canal and flood-stage surveys in control.
export function riverDepth(d,p){
  return d?.riverDepth?surface(d.riverDepth,d.origin,...p):0
}

// A bridge has two usable heights. The water reflects the soffit from
// its own plane even if the observer is on the dry road above it.
export function riverDatum(space,p){
  const d=space.get?.(p),depth=riverDepth(d,p)
  return depth?surface(d.heights,d.origin,...p)+depth:space.height(p)
}

export function carveRiver(tile,heights,fixed,roads){
  const {world,box,riverRows}=tile
  if(!riverRows.length)return
  const guard=pad(box,bank),frame=lowlandFrame(world)
  const protectedBoxes=[...damsIn(world,guard),...tile.canyons,...tile.waterscapes]
  if(frame&&hits(guard,frame.box))protectedBoxes.push(frame)
  const skip=protectedBoxes.map(f=>f.box)
  const pools=tile.profiles?.filter(p=>p.overflow)
  const depth=new Float32Array(heights.length),flow=new Uint8Array(heights.length)
  let changed=false,wet=false
  for(let j=0,k=0;j<=GRID;j++)for(let i=0;i<=GRID;i++,k++){
    const x=box[0]+i*step,z=box[1]+j*step
    const s=riverSample(riverRows,x,z)
    if(!s||pools?.length&&onPool(pools,x,z))continue
    if(skip.length&&skip.some(b=>inside([x,z],b)))continue
    const {level,width}=s
    // Once a reach joins the sea, its rounded end would otherwise raise
    // an artificial bank across the surveyed mouth and delta outlets.
    // The coastal grade already sets these vertices at the tidal datum.
    if(level===0&&heights[k]<=0)continue
    if(fixed[k]===2){
      // Maintain the building floor, but continue its signed bank height.
      // A zero here would pull the free surface up to the foundation.
      depth[k]=Math.min(-.0001,level-heights[k])
      flow[k]=s.row.bearing
      changed=true
      continue
    }
    // Low bars, cut banks and gravel aprons interrupt the straight line
    // between survey stations. Limit their reach to a fraction of the
    // local width, always below one grid step on either bank.
    const bar=noise(tile.seed+974,x*.057,z*.057)
    const rough=noise(tile.seed+832,x*.165,z*.165)
    const gap=s.gap+Math.min(1.42,width*.119)*(bar+.39*rough)
    const grade=3.46+.68*bar+.29*rough
    const h=heights[k]
    flow[k]=s.row.bearing
    if(gap<=0){
      // Match the tangent at the waterline. Deep reaches have a broad
      // gravel floor, while the entire section of a brook can be shallow.
      const d=clamp(width*.137,.39,6.7)
      const t=clamp(-gap/(d*grade))
      heights[k]=level-d*t*(1.5-.5*t*t)
      depth[k]=level-heights[k]
      if(depth[k]>0)wet=true
    }else{
      const rise=clamp(1.91+width*.018,1.91,3.2)+.39*bar+.24*rough
      const t=clamp(gap/(rise*grade))
      const edge=level+rise*t*(1.5-.5*t*t)
      // Preserve built roads, then dissolve the lip into existing fields.
      const keep=Math.max(ease((gap-3)/(bank-3)),(roads?.[k]||0)*ease(gap/2.9))
      heights[k]=mix(edge,h,keep)
      depth[k]=Math.min(-.0001,level-heights[k])
    }
    changed=true
  }
  if(changed)tile.riverDepth=depth
  if(wet)tile.riverFlow=flow
}
