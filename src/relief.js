import {islandSample,onIslandShelf} from '../Elsewhere/src/isles.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {undercroft} from './aat-foundations.js'
import {polderGround,lowlandFrame} from '../Elsewhere/src/lowlands.js'
import {hydroGround,damsIn} from '../Elsewhere/src/hydropower.js'
import {karstDetail,karstIn} from '../Elsewhere/src/karst.js'
import {formationSample} from '../Elsewhere/src/landforms.js'
import {utilitiesIn,utilityGrade} from '../Elsewhere/src/utilities.js'
import {ghostGround,ghostTownsIn} from '../Elsewhere/src/ghost.js'
import {sampleWaterscape,waterscapeAt} from '../Elsewhere/src/waterscapes.js'
import {canyonHeight,canyonIn,canyonSample} from '../Elsewhere/src/canyons.js'
import {add,sub,dot,normal,unit,lerp,clamp,mix,GRID,HALF,SIZE,centerBox,hits,contains,segDist2,pad} from './geo.js'
import {waterHeight,waterProfiles,localProfiles} from './basins.js'
import {airfields,fieldHeight} from './airfield-grade.js'
import {BuiltGround,gradeBlend as smooth,gradeStep as step,gradeEase as ease} from '../Elsewhere/src/grade.js'
import {cutRoadbeds} from './roadbed.js'
import {carveRiver,stageLake} from './riverbed.js'
import {bridgeApproaches} from './river-bridges.js'

const stride=SIZE/GRID
const neighbours=[[1,0],[0,1],[1,-1],[-1,0],[0,-1],[-1,1]]
// An uphill vertex can lift a triangle through the base of the sculpted
// walls. Clear its entire contact patch, including across sector edges.
function slotHeight(site,x,z,h){
  const s=canyonSample(site,x,z)
  if(!s)return h
  const d=Math.abs(s.lateral),sign=Math.sign(s.lateral)
  if(d>=s.wall)return canyonHeight(site,x,z,h)
  const floor=mix(h,s.level,s.weight)
  let gap=d-s.width/2
  if(gap<=.38)return floor
  for(const [a,b] of neighbours){
    const q=canyonSample(site,x+a*stride,z+b*stride)
    if(q)gap=Math.min(gap,q.lateral*sign-q.width/2)
  }
  const t=ease(Math.max((gap-.38)/3,1+(d-s.wall)/2))
  return mix(floor,canyonHeight(site,x,z,h),t)
}

// Use the same sections as the rock faces, so walking, camera collision
// and AI all encounter the sides of the slot. Both ends stay open.
export function slotBarrier(tile,site,rows){
  for(const side of [-1,1]){
    let prev
    for(const row of rows){
      const p=add(row.p,site.v,side*(row.width/2-.4))
      if(prev&&tile.owns(lerp(prev.p,p,.5))){
        const depth=side<0?row.left.depth:row.right.depth
        const height=depth*Math.min(row.weight,prev.row.weight)
        if(height>1.8){
          const floor=Math.min(row.base,prev.row.base)
          tile.solid(prev.p,p,floor-.3,height-.6,null,.08)
        }
      }
      prev={p,row}
    }
  }
}

// The atlas gives both sides of a sector boundary the same top tread.
// Match the pavement to the 10 × 4 m access kept clear by metroAccess,
// feather the outer eight metres and preserve fixed building foundations.
function gradeEntrance(s,x0,z0,heights,fixed){
  const u=unit(sub(s.centre,s.entry)),v=normal(u)
  const [x,z]=add(add(s.entry,u,3),v,1)
  const left=Math.max(0,Math.ceil((x-15-x0)/stride)),right=Math.min(GRID,Math.floor((x+15-x0)/stride))
  const top=Math.max(0,Math.ceil((z-15-z0)/stride)),bottom=Math.min(GRID,Math.floor((z+15-z0)/stride))
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const k=i+j*(GRID+1)
    if(fixed[k]===2)continue
    const offset=[x0+i*stride-x,z0+j*stride-z]
    const d=Math.hypot(Math.max(0,Math.abs(dot(offset,u))-5),Math.max(0,Math.abs(dot(offset,v))-2))
    if(d<9)heights[k]=mix(heights[k],s.ground,ease((9-d)/8))
  }
}

// Roads and shops can be lower than a surveyed roof. The sector contains
// both surfaces, with the lower one baked into the triangulated ground.
function islandBase(w,x,z){
  const t=islandSample(w,x,z)
  return t?.excavation??t?.h??0
}
export class Relief extends BuiltGround{
  height(x,z,plans,fields){
    if(onIslandShelf(this.w,[x,z,x,z]))return islandBase(this.w,x,z)
    const h=super.height(x,z)
    const base=plans?.length?waterHeight(plans,x,z,h,undefined,true):h
    const sample=this.w.waterscapesIn&&sampleWaterscape(waterscapeAt(this.w,x,z),x,z,base)
    const surface=sample?.height??base
    return fields?.length?fieldHeight(fields,[x,z],surface):surface
  }
  grid(p,fs=[],ids,plans=localProfiles(waterProfiles(this,fs),centerBox(p,HALF+48)),fields=airfields(fs),tile){
    const heights=new Float32Array((GRID+1)**2)
    const x0=p[0]-HALF,z0=p[1]-HALF
    if(onIslandShelf(this.w,centerBox(p,HALF))){
      for(let j=0;j<=GRID;j++)for(let i=0;i<=GRID;i++)
        heights[i+j*(GRID+1)]=islandBase(this.w,x0+i*stride,z0+j*stride)
      return heights
    }
    const knots=SIZE/step+4,rows=new Float64Array((GRID+1)*knots)
    // The cubic field is separable. Reuse the horizontal pass for every
    // scanline of the same tile, including a complete halo on each side.
    for(let j=-1;j<knots-1;j++){
      const values=Array.from({length:knots},(_,i)=>this.fine(x0/step+i-1,z0/step+j))
      for(let x=0;x<=GRID;x++){
        const s=x*stride/step,k=Math.floor(s)
        rows[(j+1)*(GRID+1)+x]=smooth(values[k],values[k+1],values[k+2],values[k+3],s-k)
      }
    }
    for(let z=0;z<=GRID;z++)for(let x=0;x<=GRID;x++){
      const s=z*stride/step,k=Math.floor(s),i=k*(GRID+1)+x,r=GRID+1
      const h=smooth(rows[i],rows[i+r],rows[i+2*r],rows[i+3*r],s-k)
      heights[x+z*r]=plans.length?waterHeight(plans,x0+x*stride,z0+z*stride,h):h
    }
    if(karstIn(this.w,centerBox(p,HALF)).length){
      for(let z=0,k=0;z<=GRID;z++)for(let x=0;x<=GRID;x++,k++)
        heights[k]=karstDetail(this.w,x0+x*stride,z0+z*stride,heights[k])
    }
    // The spline samples the inherited bed. Resolve each canonical
    // section only once, at the actual shared mesh vertices.
    for(const s of tile?.formations??this.w.formationsIn?.(centerBox(p,HALF))??[]){
      for(let z=0,k=0;z<=GRID;z++)for(let x=0;x<=GRID;x++,k++){
        const q=formationSample(s,x0+x*stride,z0+z*stride,heights[k])
        if(q){
          heights[k]=q.floor
          if(tile&&s.basin?.shore)stageLake(tile,heights,k,s,q)
        }
      }
    }
    const {roadway,pavement}=cutRoadbeds(this,p,heights,fs,plans,tile)
    // The valley survey already includes the reservoir, the stilling
    // basin and the switchback. Apply it after ordinary road grading.
    if(damsIn(this.w,centerBox(p,HALF)).length){
      for(let z=0,k=0;z<=GRID;z++)for(let x=0;x<=GRID;x++,k++)
        heights[k]=hydroGround(this.w,x0+x*stride,z0+z*stride,heights[k])
    }
    const reclaimed=lowlandFrame(this.w)
    if(reclaimed&&hits(reclaimed.box,centerBox(p,HALF))){
      for(let z=0,k=0;z<=GRID;z++)for(let x=0;x<=GRID;x++,k++)
        heights[k]=polderGround(this.w,x0+x*stride,z0+z*stride,heights[k])
    }
    for(const site of utilitiesIn(this.w,centerBox(p,HALF))){
      for(let z=0,k=0;z<=GRID;z++)for(let x=0;x<=GRID;x++,k++)
        heights[k]=utilityGrade(site,x0+x*stride,z0+z*stride,heights[k])
    }
    if(ghostTownsIn(this.w,centerBox(p,HALF)).length){
      for(let z=0,k=0;z<=GRID;z++)for(let x=0;x<=GRID;x++,k++)
        heights[k]=ghostGround(this.w,x0+x*stride,z0+z*stride,heights[k])
    }
    // The 16 m spline can bridge the whole slot. Reapply the surveyed
    // cross sections to the 2 m vertices, including every sector edge.
    for(const site of canyonIn(this.w,centerBox(p,HALF))){
      const height=site.kind==='slot'?slotHeight:canyonHeight
      for(let z=0,k=0;z<=GRID;z++)for(let x=0;x<=GRID;x++,k++)
        heights[k]=height(site,x0+x*stride,z0+z*stride,heights[k])
    }
    for(const site of this.w.waterscapesIn?.(centerBox(p,HALF))||[]){
      for(let z=0,k=0;z<=GRID;z++)for(let x=0;x<=GRID;x++,k++)
        heights[k]=sampleWaterscape(site,x0+x*stride,z0+z*stride,heights[k])?.height??heights[k]
    }
    if(fields.length){
      const q=[0,0]
      for(let z=0,k=0;z<=GRID;z++){
        q[1]=z0+z*stride
        for(let x=0;x<=GRID;x++,k++){
          q[0]=x0+x*stride
          heights[k]=fieldHeight(fields,q,heights[k])
        }
      }
    }
    // Every vertex touching a building or a raised fountain must sit below its
    // finished floor. Adjacent buildings can share a grid point. The lower
    // foundation wins regardless of source order or which sector owns it.
    const influence=stride*Math.SQRT2,margin=influence+16
    const fixed=new Uint8Array(heights.length)
    const low=new Float32Array(heights.length).fill(-Infinity)
    const high=new Float32Array(heights.length).fill(Infinity)
    for(const f of fs){
      // The abbey foundations are already cut into the rock. A second
      // skirt of fill here would close the gap under the bridge.
      if(f.port||f.abbey||f.ghost||f.kind!=='area'||(!f.tags.building&&f.tags.amenity!=='fountain')||f.p.length<3)continue
      const [a,b,c,d]=pad(f.box,margin)
      if(c<x0||a>x0+SIZE||d<z0||b>z0+SIZE)continue
      const floor=this.floor(f,ids,plans,fields)
      const foundation=fabricFor(f.tags)?.foundation
      const left=Math.max(0,Math.ceil((a-x0)/stride)),right=Math.min(GRID,Math.floor((c-x0)/stride))
      const top=Math.max(0,Math.ceil((b-z0)/stride)),bottom=Math.min(GRID,Math.floor((d-z0)/stride))
      const ps=f.p
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
        const q=[x0+i*stride,z0+j*stride],key=i+(GRID+1)*j
        let distance=0
        if(!contains(q,ps)){
          let ds=Infinity
          for(let k=0;k<ps.length;k++)ds=Math.min(ds,segDist2(q,ps[k],ps[(k+1)%ps.length]))
          if(ds>margin**2)continue
          distance=Math.sqrt(ds)
        }
        // A 2 m triangle can reach a public pavement from the skirt of
        // this foundation. Keep the floor and its entrance sill fixed
        // while letting the pavement retain its own continuous grade.
        if(distance<=influence&&(distance<=.62||!(pavement?.[key]>.86))){
          const padHeight=floor-(distance===0?undercroft(f,q,foundation):0)
          heights[key]=fixed[key]===2?Math.min(padHeight,heights[key]):padHeight
          fixed[key]=2
        }else if(fixed[key]!==2){
          // A short falloff makes a flat foundation bulge into an angled
          // road. Bound the rate of change from each foundation, then fade
          // that bound into the unmodified relief beyond the street.
          const t=distance-influence
          const allowance=t*(.037+.0035*t)
          // Protect the driving surface from the sloping skirt of a
          // neighbouring foundation. The pad under a house still wins.
          const k=ease((margin-distance)/6)*(1-(roadway?.[key]||0))
          const lower=mix(heights[key],floor-allowance,k)
          const upper=mix(heights[key],floor+allowance,k)
          if(lower>heights[key])low[key]=Math.max(low[key],lower)
          if(upper<heights[key])high[key]=Math.min(high[key],upper)
          fixed[key]=1
        }
      }
    }
    for(let i=0;i<heights.length;i++)if(fixed[i]===1){
      if(low[i]<=high[i])heights[i]=clamp(heights[i],low[i],high[i])
      else heights[i]=(low[i]+high[i])*.5
    }
    for(const f of fs)if(f.underworld?.station)gradeEntrance(f.underworld.station,x0,z0,heights,fixed)
    if(tile?.riverRows.length)carveRiver(tile,heights,fixed,roadway)
    if(tile?.crossings)bridgeApproaches(tile,heights,fixed)
    return heights
  }
}

