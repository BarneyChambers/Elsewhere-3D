import {SIZE,HALF,tile,tileKey,clamp,mix,prevailingWind} from './geo.js'
import {STRIDE} from './mesh.js'
import {terrainField} from './habitat.js'

// Round cycles instead of positions. The phase repeats exactly when
// the camera crosses either end of the 8192 m material reference frame.
export function sandWave(seed){
  const theta=prevailingWind(seed)
  return [Math.round(Math.cos(theta)*26146)/8192,Math.round(Math.sin(theta)*26146)/8192]
}

// Weather dyes the natural surface only. Tyre grip, fire, footsteps,
// collision and the map keep the original ground material and elevation.
// Sample aridity at shared sector centres just like ground-cover. This
// prevents red desert rock meeting grey alpine rock at a square seam.
const climates=new WeakMap()
function dry(world,x,z){
  let cache=climates.get(world)
  if(!cache)climates.set(world,cache=new Map())
  const key=tileKey(x/SIZE,z/SIZE)
  let value=cache.get(key)
  if(value!==undefined)return value
  const t=world.terrainAt(x,z)
  value=t.biome==='desert'||t.biome==='dunes'?1:
    clamp((.38-(t.moisture??1))/.19)*clamp(((t.temperature??0)-.3)/.31)
  if(cache.size>=1024)cache.delete(cache.keys().next().value)
  cache.set(key,value)
  return value
}

const pitch=16,steps=SIZE/pitch,n=steps+1
export function soilGrid(tile){
  const {seed,origin:[x,z],world}=tile
  const field=tile.habitat??=terrainField(seed,tile.origin)
  const heat=[]
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)heat.push(dry(world,x+i*SIZE,z+j*SIZE))
  const pixels=new Uint8Array(n*n*4),q={}
  for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i/steps+.5,v=j/steps+.5,a=Math.floor(u),b=Math.floor(v)
    const m=a+3*b
    const aridity=mix(mix(heat[m],heat[m+1],u-a),mix(heat[m+3],heat[m+4],u-a),v-b)
    field(x-HALF+i*pitch,z-HALF+j*pitch,q)
    pixels[k++]=Math.round(q.wash*255)
    pixels[k++]=Math.round((1+q.stone-q.dune)*127.5)
    pixels[k++]=Math.round(q.patch*255)
    pixels[k++]=Math.round(aridity*255)
  }
  return pixels
}

// Reuse the same field for the cached crown list and the chart. Atlas
// lookups stay in the worker. Moving 256 m replaces two columns of cells.
export function soilSurvey(land,origin){
  const key=tileKey(origin[0]/SIZE,origin[1]/SIZE)
  const cache=land.mantles??=new Map()
  let entry=cache.get(key)
  if(!entry){
    if(cache.size>=860)cache.delete(cache.keys().next().value)
    entry={seed:land.w.s,world:land.w,origin}
    entry.grid=soilGrid(entry)
    cache.set(key,entry)
  }
  return entry
}
export function soilChart(land,origin,span){
  const width=2*span/pitch+1,mask=new Uint8Array(width*width*4)
  const x0=origin[0]-span,z0=origin[1]-span
  for(let j=tile(z0);j<=tile(z0+2*span);j++)for(let i=tile(x0);i<=tile(x0+2*span);i++){
    const {grid}=soilSurvey(land,[i*SIZE,j*SIZE])
    // Only integer chart texels can own samples. An unsnapped centre
    // shifts the first texel inside each tile by the same fractional
    // distance. Interpolate using the shared final row and column.
    const left=(i*SIZE-HALF-x0)/pitch,top=(j*SIZE-HALF-z0)/pitch
    const x=Math.ceil(left),z=Math.ceil(top),u=x-left,v=z-top
    const l=Math.max(0,-x),r=Math.min(steps,width-x)
    for(let row=Math.max(0,-z);row<Math.min(steps,width-z);row++){
      const start=((z+row)*width+x+l)*4
      if(!u&&!v)mask.set(grid.subarray((row*n+l)*4,(row*n+r)*4),start)
      else for(let col=l;col<r;col++)sample(grid,4*(row*n+col),u,v,mask,start+4*(col-l))
    }
  }
  return mask
}

function sample(grid,off,u,v,out,base){
  for(let c=0;c<4;c++){
    const t=off+c,s=t+n*4
    out[base+c]=Math.round(mix(mix(grid[t],grid[t+4],u),mix(grid[s],grid[s+4],u),v))
  }
}

// The extra attribute follows cut-outs and river-bank splits, whose
// vertices aren't necessarily grid nodes. Never repack the water normals.
export function soilVertices(grid,data){
  const bytes=new Uint8Array(data.length/STRIDE*4)
  for(let i=0,k=0;i<data.length;i+=STRIDE){
    const x=clamp((data[i]+HALF)/pitch,0,steps),z=clamp((data[i+2]+HALF)/pitch,0,steps)
    const a=Math.min(steps-1,Math.floor(x)),b=Math.min(steps-1,Math.floor(z))
    sample(grid,4*(a+b*n),x-a,z-b,bytes,k)
    k+=4
  }
  return bytes
}
