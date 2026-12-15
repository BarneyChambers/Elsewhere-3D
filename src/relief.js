import {clamp,mix,GRID,HALF,SIZE,centroid,dist,centerBox,contains,segDist2,pad} from './geo.js'
import {waterHeight,waterProfiles,localProfiles} from './basins.js'
import {findSites} from '../Elsewhere/src/network.js'
import {airfields,fieldHeight} from './airfield-grade.js'
import {cutRoadbeds} from './roadbed.js'

// Elsewhere samples local highland relief at scales down to eleven metres.
// Evaluate it on a global lattice, grade streets around actual settlements and
// level the pads of individual plots. All computations use world metres.
const step=16,field=512,region=4096
const stride=SIZE/GRID
const ease=x=>clamp(x)**2*(3-2*clamp(x))
function smooth(a,b,c,d,t){
  const s=1-t
  return (a*s*s*s+b*(4+t*t*(3*t-6))+c*(4+s*s*(3*s-6))+d*t*t*t)/6
}
function cached(map,key,limit,fn){
  if(map.has(key))return map.get(key)
  if(map.size>=limit)map.delete(map.keys().next().value)
  const r=fn()
  map.set(key,r)
  return r
}
function spline(fn,x,z,scale){
  const a=x/scale,b=z/scale,i=Math.floor(a),j=Math.floor(b),t=a-i
  const row=y=>smooth(fn(i-1,y),fn(i,y),fn(i+1,y),fn(i+2,y),t)
  return smooth(row(j-1),row(j),row(j+1),row(j+2),b-j)
}
export class Relief{
  constructor(w){
    this.w=w
    this.sites=new Map();this.broad=new Map();this.samples=new Map()
    this.coarse=(x,z)=>cached(this.broad,x+':'+z,768,()=>w.terrainAt(x*field,z*field).elevation)
    this.fine=(x,z)=>cached(this.samples,x+':'+z,16384,()=>this.sample(x*step,z*step))
  }
  towns(x,z){
    const i=Math.floor(x/region),j=Math.floor(z/region)
    return cached(this.sites,i+':'+j,12,()=>{
      const c=[(i+.5)*region,(j+.5)*region]
      const nearby=findSites(this.w,centerBox(c,8900))
      const cities=findSites(this.w,centerBox(c,43200),0)
      const places=nearby.filter(s=>s.t!==0).concat(cities)
      return places.filter(s=>dist(c,s.p)<s.extent+region*.71+1700)
        .map(s=>({p:s.p,h:this.w.terrainAt(...s.p).elevation,r:s.extent,
          mean:spline(this.coarse,...s.p,field),port:!!s.coast}))
    })
  }
  sample(x,z,t=this.w.terrainAt(x,z)){
    const h=t.elevation
    if(t.ocean||h<=0)return 0
    let weight=0,value=0
    for(const s of this.towns(x,z)){
      const d=Math.hypot(x-s.p[0],z-s.p[1])
      // The boundary is an extent, not the last flat street. Ease off
      // inside it. A hamlet should not flatten the next mountain road.
      // Keep the longer coastal ramp to meet low quays without a cliff.
      const apron=s.port?(s.r<600?720:1680):clamp(s.r*.41,165,1380)
      const k=ease((s.r+apron-d)/(apron+(s.port?0:s.r*.39)))
      if(!k)continue
      const local=spline(this.coarse,x,z,field)
      // Anchor a town at its actual altitude, retaining broad contours and
      // a little local relief. Avoid large gradients at the edge of a port.
      const slope=s.port?.07:.28
      const street=s.h+(local-s.mean)*slope+(h-s.h)*.038
      value+=Math.max(0,street)*k;weight+=k
    }
    if(!weight)return h
    const grade=mix(h,value/weight,Math.min(1,weight))
    return h<18?mix(h,grade,ease(h/18)):grade
  }
  height(x,z,plans,fields){
    const h=spline(this.fine,x,z,step)
    const base=plans?.length?waterHeight(plans,x,z,h):h
    return fields?.length?fieldHeight(fields,[x,z],base):base
  }
  floor(f,ids,plans,fields){
    const c=centroid(f.p),h=this.height(...c,plans,fields)
    const door=ids?.get(f.id+'/door')?.p[0]
    // Grade a street house from the front pavement. Opposite rows then
    // agree on the road height, even on steep hillsides. With a 48 m
    // query halo and 19 m maximum influence every owner sees this door.
    if(!door||Math.max(f.box[2]-f.box[0],f.box[3]-f.box[1])>28)return h
    const d=dist(c,door)
    if(d<.01)return h
    const target=this.height(door[0]+(door[0]-c[0])*3.25/d,door[1]+(door[1]-c[1])*3.25/d,plans,fields)
    return h+clamp((target-h)*.87,-.94,.94)
  }
  grid(p,fs=[],ids,plans=localProfiles(waterProfiles(this,fs),centerBox(p,HALF+48)),fields=airfields(fs)){
    const heights=new Float32Array((GRID+1)**2)
    const x0=p[0]-HALF,z0=p[1]-HALF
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
    const roadway=cutRoadbeds(this,p,heights,fs,plans)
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
      if(f.kind!=='area'||(!f.tags.building&&f.tags.amenity!=='fountain')||f.p.length<3)continue
      const [a,b,c,d]=pad(f.box,margin)
      if(c<x0||a>x0+SIZE||d<z0||b>z0+SIZE)continue
      const floor=this.floor(f,ids,plans,fields)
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
        if(distance<=influence){
          heights[key]=fixed[key]===2?Math.min(floor,heights[key]):floor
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
    return heights
  }
}

