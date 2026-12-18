import {HALF,SIZE,water,width,segDist2,clamp,mix} from './geo.js'
import {riverDepth} from './riverbed.js'

// Seasonal slot washes mark the drainage route through an otherwise
// walkable canyon. Keep the route in the map but out of the wet mask.
export const dryWash=f=>f.canyon?.kind==='slot'&&f.tags.intermittent==='yes'
export const openChannel=f=>f.kind==='line'&&water(f.tags)&&!f.tags.tunnel&&!f.tags.covered&&!dryWash(f)

// A curtain widens before the lip and a horsetail widens below it.
// A wet bank on either adjoining reach counts, even if the centre of
// the narrower one is closer. Use the same rule for the navigation mask.
export function inBrook(f,p,i){
  const a=f.p[i-1],b=f.p[i],dx=b[0]-a[0],dz=b[1]-a[1]
  const x=p[0]-a[0],z=p[1]-a[1]
  const t=clamp((x*dx+z*dz)/(dx*dx+dz*dz||1))
  const radius=mix(f.widths[i-1],f.widths[i],t)/2
  return (x-dx*t)**2+(z-dz*t)**2<=radius*radius
}

// The metre grid uses the same centres as the horde flood. Build each tile
// once, on the generation worker. Skip dry sectors and leave bridge decks open.
export function shoreMask(d){
  const areas=[],channels=[],bridges=[]
  for(const f of d.features){
    // The atlas measures the pool as a circle. A point segment with
    // a round cap includes the narrow slivers outside its display ring.
    if(f.fall)channels.push({p:[f.fall.pool,f.fall.pool],r:f.fall.radius})
    if(f.kind==='area'&&water(f.tags))areas.push(f)
    if(f.kind!=='line')continue
    if(openChannel(f))channels.push(f)
    if((f.tags.highway||f.tags.aeroway||f.tags.man_made==='pier')&&(f.tags.bridge||f.tags.man_made==='pier'))bridges.push(f)
  }
  if(!areas.length&&!channels.length&&!d.riverDepth)return null
  const data=new Uint8Array(SIZE*SIZE)
  const x0=d.origin[0]-HALF,z0=d.origin[1]-HALF
  const spans=[]
  const cross=(ring,z)=>{
    let a=ring.at(-1)
    for(const b of ring){
      if((a[1]>z)!==(b[1]>z))spans.push(a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]))
      a=b
    }
  }
  const fill=(f,value)=>{
    for(let z=0;z<SIZE;z++){
      spans.length=0
      cross(f.p,z+z0)
      for(const ring of f.holes||[])cross(ring,z+z0)
      spans.sort((a,b)=>a-b)
      for(let i=1;i<spans.length;i+=2){
        const x=Math.max(0,Math.ceil(spans[i-1]-x0)),end=Math.min(SIZE,Math.ceil(spans[i]-x0))
        if(x<end)data.fill(value,x+z*SIZE,end+z*SIZE)
      }
    }
  }
  const draw=(f,value)=>{
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i]
      const radius=f.widths?Math.max(f.widths[i-1],f.widths[i])/2:f.r??width(f.tags)/2
      const left=Math.max(x0,Math.ceil(Math.min(a[0],b[0])-radius)),right=Math.min(x0+SIZE-1,Math.max(a[0],b[0])+radius)
      const top=Math.max(z0,Math.ceil(Math.min(a[1],b[1])-radius)),bottom=Math.min(z0+SIZE-1,Math.max(a[1],b[1])+radius)
      for(let z=top;z<=bottom;z++)for(let x=left;x<=right;x++){
        if(f.widths?inBrook(f,[x,z],i):segDist2([x,z],a,b)<radius*radius)data[x-x0+(z-z0)*SIZE]=value
      }
    }
  }
  for(const f of areas)fill(f,1)
  for(const f of channels)draw(f,1)
  if(d.riverDepth){
    const p=[x0,z0]
    for(let i=0;i<data.length;i++){
      p[0]=x0+i%SIZE;p[1]=z0+Math.floor(i/SIZE)
      const depth=riverDepth(d,p)
      if(depth!==0)data[i]=depth>0?1:0
    }
  }
  for(const f of bridges)draw(f,0)
  if(d.crossings)for(const deck of d.crossings)draw(deck,0)
  if(d.quays)for(const f of d.quays){
    if(f.r)draw(f,0)
    else fill(f,0)
  }
  return data
}

