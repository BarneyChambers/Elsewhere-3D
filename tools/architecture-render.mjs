// Deterministic orthographic preview of the worker's interleaved triangles.
// Uses two depth passes (sun, eye) and no native image library or WebGL state.
import {STRIDE,T} from '../src/mesh.js'
import {shadeSample} from '../src/window-dressing.js'

function projection(batches,size,yaw,pitch){
  // Fix the camera basis to Float32 so last-bit differences between JS
  // trigonometric implementations cannot move a sample across a seam.
  const s=Math.fround(Math.sin(yaw)),c=Math.fround(Math.cos(yaw))
  const h=Math.fround(Math.sin(pitch)),w=Math.fround(Math.cos(pitch))
  const right=[c,0,s],down=[s*h,-w,-c*h],eye=[s*w,h,-c*w]
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,ground=Infinity
  const meshes=batches.map(({data,indices})=>{
    const points=new Float64Array(data.length/STRIDE*3)
    for(let i=0,j=0;i<data.length;i+=STRIDE,j+=3){
      const x=data[i],y=data[i+1],z=data[i+2]
      const u=x*c+z*s,v=x*down[0]-y*w+z*down[2]
      points[j]=u;points[j+1]=v;points[j+2]=x*eye[0]+y*h+z*eye[2]
      x0=Math.min(x0,u);x1=Math.max(x1,u)
      y0=Math.min(y0,v);y1=Math.max(y1,v)
      ground=Math.min(ground,y)
    }
    return {points,data,indices}
  })
  if(!Number.isFinite(x0+x1+y0+y1)||x1===x0||y1===y0)throw Error('Expected a finite building mesh')
  const scale=.84*size/Math.max(x1-x0,y1-y0)
  const dx=(size-1-(x0+x1)*scale)*.5,dy=(size-1-(y0+y1)*scale)*.5
  for(const {points:p} of meshes)for(let i=0;i<p.length;i+=3){
    p[i]=Math.fround(p[i]*scale+dx)
    p[i+1]=Math.fround(p[i+1]*scale+dy)
  }
  return {meshes,right,down,eye,dx,dy,scale,size,ground,depth:new Float64Array(size*size).fill(-Infinity)}
}

function raster(view,sun){
  const {meshes,size,depth,eye}=view
  const colour=new Int32Array(sun?size*size:0),light=new Float32Array(colour.length)
  for(const {points:p,data:d,indices} of meshes)for(let f=0;f<indices.length;f+=3){
    const a=3*indices[f],b=3*indices[f+1],c=3*indices[f+2]
    const x0=p[a],y0=p[a+1],z0=p[a+2]
    const l=Math.ceil(Math.min(x0,p[b],p[c])),r=Math.floor(Math.max(x0,p[b],p[c]))
    const t=Math.ceil(Math.min(y0,p[b+1],p[c+1])),end=Math.floor(Math.max(y0,p[b+1],p[c+1]))
    if(l>r||t>end)continue
    const x1=p[b]-x0,y1=p[b+1]-y0,z1=p[b+2]-z0
    const x2=p[c]-x0,y2=p[c+1]-y0,z2=p[c+2]-z0
    const det=x1*y2-x2*y1
    if(Math.abs(det)<1e-7)continue
    const ux=y2/det,uy=-x2/det,vx=-y1/det,vy=x1/det
    const i=indices[f]*STRIDE,j=indices[f+1]*STRIDE,k=indices[f+2]*STRIDE
    const tex=d[i+8],rgb=d[i+9]
    let diffuse=0
    if(sun){
      const nx=d[i+3],ny=d[i+4],nz=d[i+5]
      // The game renders both sides, including panels with reversed winding.
      const side=nx*eye[0]+ny*eye[1]+nz*eye[2]<0?-1:1
      diffuse=side*(nx*sun.eye[0]+ny*sun.eye[1]+nz*sun.eye[2])
    }
    for(let y=t;y<=end;y++)for(let x=l;x<=r;x++){
      const u=ux*(x-x0)+uy*(y-y0),v=vx*(x-x0)+vy*(y-y0)
      if(u< -1e-8||v< -1e-8||u+v>1.00000001)continue
      const z=z0+u*z1+v*z2,q=x+y*size
      if(z<=depth[q])continue
      const s=(1-u-v)*d[i+6]+u*d[j+6]+v*d[k+6]
      const h=(1-u-v)*d[i+7]+u*d[j+7]+v*d[k+7]
      if(tex===T.iron&&fract(s)>.21&&h>.11&&h<.87)continue
      if((tex===T.screen||tex===T.lace||tex===T.fret)&&
          Math.min(fract((s+h)*3),fract((s-h)*3))>.21)continue
      if(tex===T.ivy||tex===T.leaf){
        // Perforated strips taper away from the parapet in the preview.
        const row=Math.floor(h*31),lane=Math.floor(s*17)
        const thickness=tex===T.leaf?.47:.093+.39*h
        const bend=.071*Math.sin(11*h+lane)
        if(Math.abs(s-.5+bend)>thickness||fract(row*.141+lane*.379)>.79)continue
      }
      if(tex===T.grime&&fract(Math.floor(s*26)*.212+Math.floor(h*21)*.323)<.52)continue
      depth[q]=z
      if(!sun)continue
      colour[q]=surface(tex,rgb,s,h)
      light[q]=diffuse
    }
  }
  return {colour,light}
}

const fract=x=>x-Math.floor(x)
const mul=(c,k)=>(Math.min(255,(c>>16)*k)<<16)|(Math.min(255,((c>>8)&255)*k)<<8)|Math.min(255,(c&255)*k)
// Home glass carries its treatment in whole UV offsets. Read it before
// sampling reflection noise, keeping other material coordinates intact.
function surface(tex,c,u,v){
  switch(tex){
    case T.pane:case T.store:case T.glass:case T.homeGlass:case T.marketGlass:case T.curtain:{
      const s=fract(u),h=fract(v)
      if(s<.041||s>.959||h<.04||h>.96||Math.abs(s-.5)<.018||Math.abs(h-.68)<.022)return 0x443f39
      if((tex===T.pane||tex===T.homeGlass)&&u<-.5&&v<-.5){
        const cloth=shadeSample(u,v)
        if(cloth!=null)return cloth
        u=s
        v=h
      }
      return mul(0x466271,.73+h*.51+(fract(u+v*.51)<.39?.16:0))
    }
    case T.brick:case T.ashlar:case T.clay:case T.roof:{
      const freq=tex===T.brick?8:5
      const y=v*freq*1.75,x=u*freq+.5*(Math.floor(y)%2)
      return mul(c,fract(y)<.1||fract(x)<.045?(tex===T.brick?1.21:.71):.94+.13*fract(Math.floor(x)*.73+Math.floor(y)*.47))
    }
    case T.siding:case T.boards:case T.louver:return mul(c,fract(v*9)<.127?.69:1)
    case T.seam:case T.fret:return mul(c,fract(u*6)<.101?.74:1)
    case T.grass:return mul(c,.92+.16*fract(Math.floor(u*36)*.63+Math.floor(v*13)*.41))
    default:return c
  }
}

// Transform a visible point back into the light map. Four depth comparisons
// with bilinear weights soften the edges of the shadow under the eaves.
function shade(sun,x,y,z,bias){
  const {right,down,eye,depth,dx,dy,scale,size}=sun
  const s=(x*right[0]+z*right[2])*scale+dx,h=(x*down[0]+y*down[1]+z*down[2])*scale+dy
  if(s<0||h<0||s>=size-1||h>=size-1)return 0
  const i=Math.floor(s)+size*Math.floor(h),a=fract(s),b=fract(h)
  const d=x*eye[0]+y*eye[1]+z*eye[2]+bias
  return ((depth[i]>d)*(1-a)+(depth[i+1]>d)*a)*(1-b)+
    ((depth[i+size]>d)*(1-a)+(depth[i+size+1]>d)*a)*b
}

export function renderBuilding(batches,size=96,azimuth=.63,pitch=.487){
  if(!Number.isInteger(size)||size<1||size>2048)throw RangeError('Invalid render size')
  const n=size*2,sun=projection(batches,n,-.51,.91)
  raster(sun)
  const view=projection(batches,n,azimuth,pitch)
  const {right,down,eye,dx,dy,depth,scale,ground}=view
  const {colour,light}=raster(view,sun)
  const rgba=new Uint8ClampedArray(size*size*4)
  const reach=Math.max(1,Math.floor(n*.011)),rise=reach*1.9/scale
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    let r=0,g=0,b=0
    for(let v=j*2;v<j*2+2;v++)for(let u=i*2;u<i*2+2;u++){
      const q=u+n*v,s=(u-dx)/scale,h=(v-dy)/scale
      const floor=depth[q]===-Infinity
      const d=floor?(ground-h*down[1])/eye[1]:depth[q]
      const x=s*right[0]+h*down[0]+d*eye[0],y=h*down[1]+d*eye[1],z=s*right[2]+h*down[2]+d*eye[2]
      const diffuse=light[q]
      const shadow=floor||diffuse>0?shade(sun,x,y,z,(floor?.29:1/Math.max(.18,diffuse))/sun.scale):0
      // Small contact shadows at footings and under projecting trim. The
      // frame margin ensures a sample outside the image never sees a wall.
      const limit=d+rise
      const margin=Math.min(u,v,n-u-1,n-v-1)
      const contact=margin<reach?0:(depth[q+reach]>limit)+(depth[q-reach]>limit)+
        (depth[q+reach*n]>limit)+(depth[q-reach*n]>limit)
      if(floor){
        const edge=Math.min(1,margin/(n*.079))
        const k=shadow*edge+contact*.19
        r+=245-48*k;g+=243-45*k;b+=237-39*k
      }else{
        const c=colour[q],key=Math.max(0,diffuse)*(1-shadow)
        const ambient=.67+.09*diffuse-contact*.055-.14*Math.max(0,1-(y-ground)/.56)
        r+=(c>>16)*(ambient+key*.51)+5
        g+=((c>>8)&255)*(ambient+key*.44)+7
        b+=(c&255)*(ambient+key*.35)+13
      }
    }
    const pixel=4*(i+size*j)
    rgba[pixel]=r*.25;rgba[pixel+1]=g*.25;rgba[pixel+2]=b*.25;rgba[pixel+3]=255
  }
  return new Uint8Array(rgba.buffer)
}
