import {add,at,clamp,dir,normal,roll,scale,TAU} from './geo.js'
import {T} from './mesh.js'

// The canopy uses the same profiles from either side of the streaming
// boundary. Use local shelter to graduate stands into clearings. Species
// already fixed by gardens, orchards and public planting stay untouched.
const unmanaged=new Set(['wood','forest','grassland','heath','meadow','scrub','wetland','grass',
  'savanna','steppe','rainforest','upland','tundra','taiga'])
// Mature leaf, dry tips, young leaves and the open/sheltered sward heights.
const communities={
  tundra:[0x687253,0xb5a175,0x879259,.17,.41],
  taiga:[0x4c613b,0x998754,0x7b8a48,.26,.54],
  upland:[0x655d40,0xb59a68,0x86904a,.26,.73],
  forest:[0x536532,0x99743e,0x6d8c36,.23,.56],
  grass:[0x758139,0xc19454,0x82903f,.32,.77],
  steppe:[0x83753f,0xc6a362,0xa29753,.24,.72],
  savanna:[0x817b36,0xc79548,0x94a144,.47,1.17],
  scrub:[0x6e6435,0xaea16a,0x878e58,.17,.63],
  wetland:[0x526339,0xaf8347,0x829941,.45,1.28],
  rainforest:[0x315733,0x58642d,0x609841,.26,.91]
}
export function standProfile(env,kind,q,id,out={}){
  const {biome,moisture,temperature}=env,palette=communities[biome]
  // A parcel-only survey carries species but no local climate. Preserve
  // its authored planting. Otherwise hot, dry air limits the wet fringe.
  if(!palette||!unmanaged.has(kind)||!Number.isFinite(moisture+temperature))return null
  const water=clamp(moisture+.28*(.5-temperature))
  const shelter=clamp(q.patch*1.22+.81*q.wash-.35*q.stone-.19+.23*water)
  const stand=shelter*shelter*(3-2*shelter)
  const wood=kind==='wood'||kind==='forest'||kind==='rainforest'||kind==='taiga'
  const cold=biome==='tundra'&&!wood
  const young=roll(id,516)<.18
  out.density=wood?.67+.33*stand:cold?.08+.52*stand:.19+.81*stand
  out.height=cold?.46+.32*stand:(young?.61:.86)+.14*stand
  out.ground=palette[3]+(palette[4]-palette[3])*(.29+.71*shelter)
  out.tuft=scale(palette[roll(id,519)<shelter*.83?2:1],.79+.34*roll(id,518))
  out.leaf=scale(palette[young?2:0],.85+.26*roll(id,517))
  out.under=stand
  return out
}

// Alternate the low, broad outer fans with upright young leaves. Each
// blade folds about a centre rib, so it catches light from both sides.
function rosette(m,p,y,r,h,tint,count,spread){
  const start=r(0,TAU)
  for(let i=0;i<count;i++){
    const u=dir(start+2.39996*i),v=normal(u),age=i/count
    const w=h*r(.10,.17),lift=h*r(.86,1.17)*(.98-.64*age)
    const reach=h*spread*(.24+.63*age),mid=add(p,u,reach*.53)
    const root=at(p,y-.052),tip=at(add(p,u,reach),y+lift)
    const a=at(add(mid,v,w),y+lift*.55),b=at(add(mid,v,-w),y+lift*.55)
    const tintA=scale(tint,r(.89,1.21)*(1-.36*age)),tintB=scale(tintA,.67)
    m.tri(root,tip,a,tintA,T.solid)
    m.tri(root,b,tip,tintB,T.solid)
  }
}

export function windTuft(tile,p,site,r){
  const {height:h,colour:c}=site
  const y=tile.h(p),n=tile.near
  if(site.succulent){
    rosette(n,p,y,r,h,c,11,1.27)
    tile.shadows.push([p,h*.89,h*.71,0])
    return
  }
  const angle=r(0,TAU)
  for(let i=0;i<4;i++){
    const u=dir(angle+2.4*i),q=add(p,u,i?r(.13,.51):0)
    n.panel(q,u,tile.h(q)-.058,r(.57,1.18),h*r(.71,1.37),scale(c,r(.77,1.13)),T.weeds)
  }
  // Seed spikes remain visible from above the cutout grass.
  if(h>.27){
    const u=dir(angle),v=normal(u)
    for(let i=-1;i<=1;i++){
      const tip=add(p,v,i*.16),head=add(tip,u,.06)
      const height=y+h*r(.66,1.32)
      n.tri(at(add(p,u,-.02),y-.04),at(tip,height),at(add(p,u,.02),y-.04),0x786344,T.solid)
      n.tri(at(add(tip,u,-.026),height),at(add(tip,u,.027),height),at(head,height+.13),0xc8af74,T.solid)
    }
  }
}

export function herbPatch(tile,p,biome,r,profile){
  const n=tile.near,y=tile.h(p),h=profile.ground
  if(biome==='rainforest'){
    rosette(n,p,y,r,h*1.47,profile.tuft,8,1.06)
    return
  }
  const reeds=biome==='wetland',cotton=biome==='tundra'
  const count=reeds?6:3,d=r(0,TAU)
  for(let i=0;i<count;i++){
    const u=dir(d+2.39*i),v=normal(u),tip=add(p,u,r(.07,.47))
    const height=y+h*r(1.01,1.59),w=reeds?.019:.013
    n.quad(at(add(p,v,-w),y-.06),at(add(p,v,w),y-.06),at(add(tip,v,w*.57),height),
      at(add(tip,v,-w*.57),height),profile.leaf,T.solid)
    if(reeds)n.pole(tip,height-.026,.19,.028,0x614128,T.bark,4,.022)
    else{
      const c=cotton?0xe5dfce:biome==='scrub'||biome==='upland'?0xa06586:0xcca44f
      n.tri(at(add(tip,u,-.042),height+.041),at(tip,height-.06),at(add(tip,u,.053),height+.057),c,T.solid)
    }
  }
}

// A tight root and a flared crown. Tilt the outer fans away from one
// another so the whole tuft keeps a silhouette from road and aerial views.
// Existing cutouts supply the fine blades, wind, snow and depth shadows.
const gold=[0xddba82,0xbf9561,0xdab881,0xb89665]
const saltbush=[0x899476,0x747c59,0x899071,0xa2976e]
export function bunchGrass(tile,p,h,r,dry=true){
  const colour=r.pick(dry?r()<.56?gold:saltbush:communities[tile.env.biome].slice(0,3))
  const y=tile.h(p),phase=r(0,TAU),spread=r(.77,1.33)
  const n=tile.near
  for(let j=0;j<6;j++){
    const u=dir(phase+2.4*j),v=normal(u)
    const root=add(p,u,h*(j?.16:0)),low=Math.min(y,tile.h(root))-.052
    const crown=add(p,u,h*spread*(j?r(.4,.84):.07))
    const top=y+h*(j?r(.69,1.19):1.32),w=h*r(.47,.81)
    n.quad(at(add(root,v,-w*.4),low),at(add(root,v,w*.4),low),
      at(add(crown,v,w),top),at(add(crown,v,-w),top),scale(colour,r(.82,1.29)),T.weeds)
  }
  tile.shadows.push([p,h*.85,h*.67,phase])
}
