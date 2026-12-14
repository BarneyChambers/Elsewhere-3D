import {clamp,mix,GRID,HALF,SIZE,centroid,dist,centerBox,contains,segDist2,pad} from './geo.js'
import {findSites} from '../Elsewhere/src/network.js'

// Elsewhere samples local highland relief at scales down to eleven metres.
// Evaluate it on a global lattice, grade streets around actual settlements and
// level the pads of individual plots. All computations use world metres.
const step=32,field=512,region=4096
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
    this.fine=(x,z)=>cached(this.samples,x+':'+z,8192,()=>this.sample(x*step,z*step))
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
  sample(x,z){
    const t=this.w.terrainAt(x,z),h=t.elevation
    if(t.ocean||h<=0)return 0
    let weight=0,value=0
    for(const s of this.towns(x,z)){
      const d=Math.hypot(x-s.p[0],z-s.p[1])
      const k=ease(1-(d-s.r)/(s.r<600?720:1680))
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
  height(x,z){return spline(this.fine,x,z,step)}
  floor(f){return this.height(...centroid(f.p))}
  grid(p,fs=[]){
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
      heights[x+z*r]=smooth(rows[i],rows[i+r],rows[i+2*r],rows[i+3*r],s-k)
    }
    // Every vertex of a triangle touching a building must be below its
    // finished floor. Adjacent buildings can share a grid point. The lower
    // foundation wins regardless of source order or which sector owns it.
    const influence=stride*Math.SQRT2,margin=influence+3.4
    const raw=heights.slice()
    const fixed=new Uint8Array(raw.length)
    for(const f of fs){
      if(f.kind!=='area'||!f.tags.building||f.p.length<3)continue
      const [a,b,c,d]=pad(f.box,margin)
      if(c<x0||a>x0+SIZE||d<z0||b>z0+SIZE)continue
      const floor=this.floor(f)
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
          const blend=mix(raw[key],floor,ease((margin-distance)/(margin-influence)))
          heights[key]=fixed[key]?Math.min(heights[key],blend):blend
          fixed[key]=1
        }
      }
    }
    return heights
  }
}

