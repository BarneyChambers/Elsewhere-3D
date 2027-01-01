import {GRID,HALF,SIZE,add,basis,mix,noise,sub,surface,unit} from './geo.js'

// Pave the opening, a narrow kerb and the full landing in front of the
// tactile strip. The landing can reach a sector that has no terrain cut.
// Aerial vegetation uses the same survey without building the station.
export function stationAprons(tile){
  if(tile.stationAprons)return tile.stationAprons
  const aprons=tile.stationAprons=[]
  function reserve({p,u,w,d}){
    aprons.push({p:add(p,u,-.35),u,w:w+3.65,d:d+2.95})
  }
  if(tile.cutouts?.length)tile.cutouts.forEach(reserve)
  else if(tile.fs)for(const f of tile.fs){
    const s=f.underworld
    if(s?.kind!=='station'||!s.entry)continue
    const u=unit(sub(s.centre,s.entry))
    reserve({p:basis(s.entry,u)(4,1),u,w:8,d:4})
  }
  // The hardstanding is drawn by the platform owner. Paint its full
  // footprint in both adjoining sectors, including the tactile edge and
  // a 40 cm margin for roots just outside the concrete that sway over it.
  for(const f of tile.stations??tile.fs??[]){
    const stop=f.railStop
    if(f.tags?.railway==='platform'&&stop?.u&&stop.size>0)
      aprons.push({p:f.p[0],u:stop.u,w:stop.size+.8,d:3.9,rail:true})
  }
  return aprons
}

// The ground and stubble share 668 furrows per 1024 m. A whole number
// of rows keeps both aligned when the renderer wraps its world offset.
export const furrowFrequency=2*Math.PI*668/1024

// Material succession on unpaved ground. One byte covers the transitions
// from sand through dry earth to turf, leaf litter and marsh. Rock and ice
// have their own weights so a snowy hillside never grows a band of lawn.
const sand=0,soil=64,grass=128,leaves=192,marsh=255,rock=256,ice=257
const climate={desert:sand,dunes:sand,steppe:soil,savanna:soil,scrub:soil,tundra:soil,
  grass,forest:grass,upland:grass,rainforest:grass,taiga:leaves,wetland:marsh,alpine:rock,ice}
const use={residential:grass,meadow:grass,grass,forest:leaves,orchard:grass,recreation_ground:grass}
const natural={wood:leaves,scrub:soil,heath:grass,grassland:grass,beach:sand,sand,bare_rock:rock,scree:rock,glacier:ice,wetland:marsh}
const baseCover=b=>climate[b]??grass
export function softGround(t){
  if(t['elsewhere:site']||t.building||t.aeroway||t.amenity||t.highway||t['area:highway']||t.railway||t.water||t.natural==='water'||t.man_made)return
  if(t.leisure)return t.leisure==='park'||t.leisure==='nature_reserve'?grass:undefined
  return use[t.landuse]??natural[t.natural]
}

// Each sector samples the same nine world nodes as its neighbours. Only
// the overlapping four contribute to either side of a boundary.
const climates=new WeakMap()
function sample(tile,x,z){
  const w=tile.world
  if(!w)return baseCover(tile.env.biome)
  let cache=climates.get(w)
  if(!cache)climates.set(w,cache=new Map())
  const key=x+':'+z
  let value=cache.get(key)
  if(value===undefined){
    const t=x===tile.origin[0]&&z===tile.origin[1]?tile.env:w.terrainAt(x,z)
    value=baseCover(t.biome)
    if(cache.size>=820)cache.delete(cache.keys().next().value)
    cache.set(key,value)
  }
  return value
}

const step=8,margin=5,side=SIZE/step+2*margin+1,cells=side*side
export const coverSize=(GRID+1)**2
const growth=['sand','steppe','residential','wood','wetland']

// Scatter plants according to the same field as the ground. Take the
// choice from the lattice hash, never advancing a tree's random stream.
export function plantCover(tile){
  const c=tile.cover
  if(!c)return
  const stone=c.length>coverSize&&c.subarray(coverSize,2*coverSize)
  const snow=stone&&c.subarray(2*coverSize)
  const base=baseCover(tile.env.biome)
  return (p,h,kind,area)=>{
    const current=area?softGround(area.tags):base
    if(current===undefined)return kind
    if(stone){
      const t=(h&65535)*255/65536
      const white=surface(snow,tile.origin,p[0],p[1])
      if(t<white)return current===ice?kind:'glacier'
      if(t<white+surface(stone,tile.origin,p[0],p[1]))return current===rock?kind:'bare_rock'
    }
    const wet=surface(c,tile.origin,p[0],p[1])
    const rank=Math.floor((wet===255?4:wet/64)+(h>>>16)/65536)
    return current<rock&&rank===Math.round(current/64)?kind:growth[rank]
  }
}
const channel=(value,k)=>k===0?value>=rock?soil:value:value===rock+k-1?255:0
const ease=t=>t*t*(3-2*t)
const byX=(a,b)=>a-b

// Rasterise soft parcels (including holes) on an 8 m lattice. The margin
// contains both the 24 m filter and the maximum boundary displacement.
function parcel(ar,f,value,x0,z0){
  const edges=[],rings=[f.p,...(f.holes||[])]
  const top=Math.max(0,Math.ceil((f.box[1]-z0)/step))
  const end=Math.min(side,Math.ceil((f.box[3]-z0)/step))
  for(let j=top;j<end;j++){
    const z=z0+j*step
    edges.length=0
    for(const ring of rings){
      let a=ring.at(-1)
      for(const b of ring){
        if((a[1]>z)!==(b[1]>z))edges.push(a[0]+(z-a[1])*(b[0]-a[0])/(b[1]-a[1]))
        a=b
      }
    }
    edges.sort(byX)
    for(let i=1;i<edges.length;i+=2){
      const a=Math.max(0,Math.ceil((edges[i-1]-x0)/step))
      const b=Math.min(side,Math.ceil((edges[i]-x0)/step))
      if(a>=b)continue
      for(let k=0;k<ar.length/cells;k++){
        const first=cells*k+side*j
        ar.fill(channel(value,k),first+a,first+b)
      }
    }
  }
}

// Three taps per axis. Transpose while writing, then repeat on the
// other axis. Integer sums keep independently generated edges
// identical even for negative coordinates and different loading orders.
function blur(src,dst){
  for(let base=0;base<src.length;base+=cells)for(let y=0;y<side;y++){
    const offset=base+y*side
    for(let i=1;i<side-1;i++){
      const q=offset+i
      dst[base+i*side+y]=Math.round((src[q-1]+src[q]+src[q+1])/3)
    }
  }
}

// A wide, well-used approach has worn turf beside the paving. Use the
// surveyed customer path, never the positions of vehicles or occupants.
// Only the soft cover field changes. Paving, roads and water still win.
function footfall(out,tile,{p:[a,b]}){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
  if(len<7||len>32)return out
  const ux=dx/len,uz=dz/len,span=Math.min(10,len*.58),pitch=SIZE/GRID
  const x0=tile.origin[0]-HALF-a[0],z0=tile.origin[1]-HALF-a[1]
  const left=Math.max(0,Math.ceil((Math.min(0,dx)-span-x0)/pitch))
  const top=Math.max(0,Math.ceil((Math.min(0,dz)-span-z0)/pitch))
  const right=Math.min(GRID,(Math.max(0,dx)+span-x0)/pitch)
  const end=Math.min(GRID,(Math.max(0,dz)+span-z0)/pitch)
  for(let j=top;j<=end;j++)for(let i=left;i<=right;i++){
    const k=j*(GRID+1)+i
    // Leave sand, existing earth, woods and wetlands alone.
    if(out&&(out[k]<=soil||out[k]>160))continue
    const x=x0+i*pitch,z=z0+j*pitch
    const along=x*ux+z*uz,across=Math.abs(z*ux-x*uz)
    const edge=Math.min(along-2,len-along,span-across)
    if(edge<=0)continue
    out??=new Uint8Array(coverSize).fill(grass)
    const worn=soil+Math.round(5+5*noise(tile.seed+412,x*.37,z*.37))
    out[k]=Math.min(out[k],Math.round(mix(160,worn,ease(Math.min(1,edge/3.35)))))
  }
  return out
}

export function groundCover(tile){
  const [x,z]=tile.origin,nodes=[],areas=[]
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)nodes.push(sample(tile,x+i*SIZE,z+j*SIZE))
  let varies=nodes.some(v=>v!==nodes[4]),extra=nodes.some(v=>v>=rock)
  let paths
  for(const f of tile.fs){
    if(f.kind!=='area'){
      const t=f.tags
      if(t.access==='customers'&&t.highway==='footway'&&!t.bridge&&!t.tunnel&&
         f.kind==='line'&&f.p.length===2&&f.id.endsWith('/access'))(paths??=[]).push(f)
      continue
    }
    const value=softGround(f.tags)
    if(value===undefined)continue
    const coast=f.delta?.kind
    const layer=coast?(coast==='dune'||coast==='levee'?7:6):f.karst?5:f.tags.leisure?4:f.tags.landuse?2:1
    areas.push({f,value,layer})
    if(value!==nodes[4])varies=true
    if(value>=rock)extra=true
  }
  if(!varies){
    if(!paths||nodes[4]!==grass)return null
    let out=null
    for(const path of paths)out=footfall(out,tile,path)
    return out
  }
  const channels=extra?3:1,a=new Uint8Array(cells*channels),b=new Uint8Array(a.length)
  const x0=x-HALF-margin*step,z0=z-HALF-margin*step
  for(let k=0;k<channels;k++){
    const v=nodes.map(n=>channel(n,k))
    if(v.every(t=>t===v[4]))a.fill(v[4],k*cells,(k+1)*cells)
    else for(let j=0;j<side;j++)for(let i=0;i<side;i++){
      const u=.5+(i-margin)*step/SIZE,w=.5+(j-margin)*step/SIZE
      const h=ease(u%1),l=Math.floor(u)+Math.floor(w)*3
      a[k*cells+j*side+i]=Math.round(mix(mix(v[l],v[l+1],h),mix(v[l+3],v[l+4],h),ease(w%1)))
    }
  }
  areas.sort((a,b)=>a.layer-b.layer||(a.f.id<b.f.id?-1:a.f.id>b.f.id?1:0))
  for(const {f,value} of areas)parcel(a,f,value,x0,z0)
  for(let i=0;i<3;i++){blur(a,b);blur(b,a)}
  const out=new Uint8Array(coverSize*channels),seed=tile.seed
  // Distort on the original lattice, then interpolate half-steps so both
  // terrain and vegetation can use the same grid as the height field.
  const interval=step*GRID/SIZE
  for(let j=0;j<=GRID;j+=interval)for(let i=0;i<=GRID;i+=interval){
    const xw=x-HALF+i*SIZE/GRID,zw=z-HALF+j*SIZE/GRID
    const sx=margin+i/interval+1.22*noise(seed+5521,xw/31,zw/27)+.31*noise(seed+5522,xw/8,zw/9)
    const sz=margin+j/interval+1.22*noise(seed+5523,xw/27,zw/31)+.31*noise(seed+5524,xw/9,zw/8)
    const q=Math.floor(sx)+side*Math.floor(sz),u=sx%1,v=sz%1
    for(let k=0;k<channels;k++){
      const h=q+k*cells
      out[k*coverSize+j*(GRID+1)+i]=Math.round(mix(mix(a[h],a[h+1],u),mix(a[h+side],a[h+side+1],u),v))
    }
  }
  const stride=GRID+1
  for(let d=interval/2;d>=1;d/=2)for(let k=0;k<out.length;k+=coverSize){
    const half=d*stride
    for(let j=k;j<k+coverSize;j+=2*half){
      for(let i=j+d;i<j+GRID;i+=2*d)out[i]=(out[i-d]+out[i+d]+1)>>1
    }
    for(let j=k+half;j<k+coverSize;j+=2*half){
      for(let i=j;i<=j+GRID;i+=d)out[i]=(out[i-half]+out[i+half]+1)>>1
    }
  }
  if(paths)for(const path of paths)footfall(out,tile,path)
  // Independent rounding must never add more than 100% rock and snow.
  if(extra)for(let i=0;i<coverSize;i++){
    out[i+coverSize*2]=Math.min(255-out[i+coverSize],out[i+coverSize*2])
  }
  return out
}

// Irregular patches of regrowth break up the fresh rock. Use the same
// world coordinates for the cover lattice and the small verge clumps.
export function bankRegrowth(seed,x,z){
  const broad=noise(seed+8632,x/17,z/16),patch=noise(seed+8633,x/5.1,z/4.6)
  return ease(Math.min(1,Math.max(0,.401+.94*broad+.58*patch)))
}

// Merge graded verges into the established cover channels before planting.
// Neither the transient cut depth nor another texture goes over the wire.
export function earthworkCover(tile,cover){
  const slope=tile.earthwork
  if(!slope)return cover
  const climate=baseCover(tile.env.biome)
  if(!cover&&climate>=rock)return cover
  const cut=slope.some(x=>x>0)
  if(!cover||cut&&cover.length===coverSize){
    const field=new Uint8Array((cut?3:1)*coverSize)
    if(cover)field.set(cover)
    else field.fill(climate,0,coverSize)
    cover=field
  }
  for(let k=0;k<coverSize;k++){
    const change=slope[k]
    if(!change)continue
    const fraction=Math.abs(change)/127
    const x=tile.origin[0]-HALF+(k%(GRID+1))*SIZE/GRID
    const z=tile.origin[1]-HALF+Math.floor(k/(GRID+1))*SIZE/GRID
    const recovery=bankRegrowth(tile.seed,x,z)
    const exposure=ease(fraction)*(1-(change<0?.74:.67)*recovery)
    cover[k]=Math.round(mix(cover[k],soil,exposure*(change<0?.74:.9)))
    if(change>0){
      const room=255-cover[2*coverSize+k]
      const strip=Math.round(room*.92*exposure*exposure)
      cover[coverSize+k]=Math.max(cover[coverSize+k],strip)
    }
  }
  return cover
}
