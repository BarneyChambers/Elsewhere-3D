import earcut from 'earcut'
import {centerBox,hash,roofHeight,dist2,centroid,clamp,mix,scale} from './geo.js'

// The horizon uses a much coarser view of the same generator. Coordinates
// snap to the global height lattice. Moving to another sector preserves the
// samples both views have in common, including at negative coordinates.
const samples=[0]
for(const [step,end] of [[32,384],[64,1024],[128,2304],[256,5376]]){
  for(let x=samples.at(-1)+step;x<=end;x+=step)samples.push(x)
}
const axis=[...samples.slice(1).reverse().map(n=>-n),...samples]
const size=axis.length
const terrain={
  ocean:0x4a7480,water:0x53747b,lake:0x47777c,grass:0x7e8349,wood:0x46523c,
  taiga:0x364a3e,forest:0x4c5b3e,rainforest:0x3f5940,desert:0xb7a57b,dunes:0xcab487,
  tundra:0x8a785b,alpine:0x858581,upland:0x7d794e,steppe:0xb49861,
  savanna:0xa8955b,ice:0xedefed,glacier:0xdaddd8,scrub:0x878054
}
const facade={brick:0x8e6753,wood:0x837867,stone:0x958b79,plaster:0xb2ab96,concrete:0x97948b}
const palette=[0x8f7057,0xb0a28d,0x878675,0x7a7b6d,0x968f76]
const side=wall=>facade[wall.tags['building:material']]||palette[hash(wall.id)%palette.length]
export function panoramaOrigin(p){return p.map(v=>Math.round(v/256)*256)}
export function needsPanorama(origin,p){
  return !origin||Math.abs(origin[0]-p[0])>222||Math.abs(origin[1]-p[1])>222
}
function cell(v){
  let lo=0,hi=size-1
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(v<axis[mid])hi=mid
    else lo=mid
  }
  return [lo,clamp((v-axis[lo])/(axis[hi]-axis[lo]))]
}
export function panorama(land,origin){
  const pos=[],colour=[],indices=[]
  const [x0,z0]=origin,r=land.relief
  const cache=land.horizonSamples??=new Map()
  function vertex(x,y,z,c,kind){
    colour.push(c>>16,(c>>8)&255,c&255,kind)
    pos.push(x,y,z)
    return pos.length/3-1
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=x0+axis[i],z=z0+axis[j]
    const key=x+':'+z
    let sample=cache.get(key)
    if(!sample){
      const t=land.w.terrainAt(x,z)
      const h=r.sample(x,z,t)
      const c=t.ocean?terrain.ocean:terrain[t.biome]||terrain.grass
      sample={h,c,water:t.ocean||t.biome==='lake'}
      if(cache.size>=31000)cache.delete(cache.keys().next().value)
      cache.set(key,sample)
    }
    const a=vertex(axis[i],sample.h-.65,axis[j],sample.c,sample.water?1:0)
    if(i&&j)indices.push(a-size-1,a-1,a-size,a-1,a,a-size)
  }
  function elevation(p){
    const [i,a]=cell(p[0]-x0),[j,b]=cell(p[1]-z0)
    const k=(i+j*size)*3+1,u=k+3*size
    return mix(mix(pos[k],pos[k+3],a),mix(pos[u],pos[u+3],a),b)
  }
  let buildings=0
  for(const f of land.w.query(centerBox(origin,1190),14)){
    if(!f.tags.building||f.kind!=='area'||f.p.length<3)continue
    const p=centroid(f.p),d=dist2(p,origin)
    const height=roofHeight(f.tags)
    if(d>1180**2||d>746**2&&height<6.1)continue
    const base=elevation(p),h=base+height,c=side(f)
    const points=[],holes=[]
    const start=pos.length/3
    for(const ring of [f.p,...(f.holes||[])]){
      if(ring.length<3)continue
      if(points.length)holes.push(points.length/2)
      const first=pos.length/3
      for(let i=0;i<ring.length;i++){
        const x=ring[i][0]-x0,z=ring[i][1]-z0
        points.push(x,z)
        const k=vertex(x,h,z,c,2),next=i+1===ring.length?first:k+2
        vertex(x,base-4,z,scale(c,.53),2)
        indices.push(k,k+1,next,next,k+1,next+1)
      }
    }
    for(const i of earcut(points,holes))indices.push(start+2*i)
    buildings++
  }
  return {origin,position:Float32Array.from(pos),colour:Uint8Array.from(colour),
    indices:pos.length/3>65534?Uint32Array.from(indices):Uint16Array.from(indices),buildings}
}

