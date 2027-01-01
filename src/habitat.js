import {weathering} from '../Elsewhere/src/weathering.js'
import {HALF,SIZE,add,at,dir,noise,roll,scale,mix,TAU,clamp} from './geo.js'
import {T} from './mesh.js'

// Sample the atlas's erosion field once per 16 m node. The overlap at
// sector edges is intentional. The same four weights guide colour, plants
// and rock, including on the larger cells of the distant terrain.
export function terrainField(seed,origin){
  const pitch=16,n=SIZE/pitch+1,values=new Uint8Array(n*n*4)
  const x0=origin[0]-HALF,z0=origin[1]-HALF,q={}
  for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++){
    const x=x0+i*pitch,z=z0+j*pitch
    weathering(seed,x,z,q)
    values[k++]=Math.round(255*q.wash)
    values[k++]=Math.round(255*q.stone)
    values[k++]=Math.round(255*q.dune)
    values[k++]=Math.round(255*clamp(.5+.57*noise(seed+15131,x/34,z/42)+.24*noise(seed+15132,x/19,z/16)))
  }
  function sample(a,b,u,v){
    return mix(mix(values[a],values[a+4],u),mix(values[b],values[b+4],u),v)/255
  }
  return (x,z,out={})=>{
    const u=clamp((x-x0)/pitch,0,n-1),v=clamp((z-z0)/pitch,0,n-1)
    const i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v))
    const a=(i+j*n)*4,b=a+n*4
    out.wash=sample(a,b,u-i,v-j)
    out.stone=sample(a+1,b+1,u-i,v-j)
    out.dune=sample(a+2,b+2,u-i,v-j)
    out.patch=sample(a+3,b+3,u-i,v-j)
    return out
  }
}

// A large root, a thorn thicket, a tussock and the open space between
// them compete for the same site. Draw three is also the horizon's cheap
// rejection test. Even the lushest channel has < 7.7% tall silhouettes.
const scrub=[0x676a40,0x697049,0x7a753a,0x636545,0x8c7841]
const straw=[0xb29863,0x958358,0xb1a36a,0x8e774d]
const sage=[0x738365,0x566d54,0x768570,0x8c8964]
const cactus=[0x536f40,0x799052,0x647d54,0x577149]
const stone=[0x928574,0x926d50,0xa1805e,0x80766b]
export function wildCover(env,kind,q,h){
  const desert=env.biome==='desert'||env.biome==='dunes'
  const rock=kind==='bare_rock'||kind==='scree'||kind==='alpine'
  if(!(kind==='sand'||kind==='desert'||kind==='dunes'||rock))return
  const frozen=env.biome==='ice'||env.biome==='alpine'||env.biome==='tundra'
  const hot=desert&&env.temperature>.53
  const wind=1-.92*q.dune
  const shelter=clamp(Math.max(0,q.patch-.18)*1.05+q.wash*.75)
  const refuge=shelter*shelter*wind*(1-.68*q.stone)
  const growth=refuge*(rock?.55:1)*(frozen?.39:1)
  const choice=roll(h,3),age=roll(h,4),tint=roll(h,6)
  const make=(type,height,palette)=>({type,height,colour:scale(palette[h%palette.length],.84+.31*tint)})
  const tree=desert?growth*(.004+.017*q.wash):0
  if(choice<tree)return {type:'tree',height:3.3+age*4.4,style:roll(h,7)<.29?'snag':'thorn'}
  const spines=hot&&q.wash<.72?(.001+.017*growth)*wind:0
  if(choice<tree+spines)return make('cactus',.46+3.86*age**1.34,cactus)
  const thicket=tree+spines+growth*.045
  if(choice<thicket)return make('shrub',.93+.89*age,frozen?sage:scrub)
  const chip=thicket+(rock?.013:.002)+(.039+.072*q.stone)*q.stone
  if(choice<chip)return make('chip',.07+.48*age**2,stone)
  const fringe=chip+.082*growth
  if(choice<fringe)return make('shrub',.25+.61*age,frozen?sage:scrub)
  const grass=fringe+(.011+.51*growth)*wind
  if(choice<grass)return make('grass',.14+age*(.23+.24*growth),frozen?sage:straw)
  // Gravel at the foot of a dune traps seed. Exposed crests and the
  // beds of flood channels are swept clear of this short pioneer cover.
  if(desert){
    const contact=wind*clamp(q.stone*3.25)*clamp(.23+q.dune*4.4)*(1-.65*q.wash)
    if(choice<grass+.42*contact){
      const succulent=hot&&roll(h,24)<.156
      return {...make('tuft',.16+age*(succulent?.51:.33),succulent?sage:straw),succulent}
    }
  }
}

// Young columnar cacti grow a single stem. Older specimens sprout
// asymmetrical elbows and flower tips. Share the normal sector batches.
export function columnar(tile,p,plan,r){
  const {height:h,colour:c}=plan,y=tile.h(p),b=tile.base,n=tile.near
  const w=.049+h*.038
  b.pole(p,y-.12,h,w,c,T.solid,7,w*.92)
  b.pole(p,y+h-.12,.12,w*.92,scale(c,1.09),T.solid,7,w*.39)
  const start=r(0,TAU),arms=h<1.45?0:h<2.42?1:r()<.72?2:3
  for(let i=0;i<arms;i++){
    const u=dir(start+2.74*i+r(-.35,.35))
    const root=y+h*r(.29,.60),end=root+r(.14,.29)*h
    const a=add(p,u,w*1.94),q=add(p,u,w*r(2.32,3.61))
    b.beam(at(p,root),at(a,root+w*.31),w*.64,c,T.solid,5,w*.71)
    b.beam(at(a,root+w*.31),at(q,root+1.29*w),w*.71,c,T.solid,5,w*.65)
    b.pole(q,root+1.17*w,end-root-1.17*w,w*.65,c,T.solid,6,w*.54)
    b.pole(q,end,w*.58,w*.54,scale(c,1.12),T.solid,6,w*.23)
    if(r()<.36)n.pole(q,end+.035,w*.81,.044,0xb55438,T.solid,5,.025)
  }
  tile.shadows.push([p,w*2.9,w*2.2,start])
  if(h>1.38)tile.solid(p,p,y,h,null,w)
}
