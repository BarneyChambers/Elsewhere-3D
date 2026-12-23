import {dir,gridHash,inShape,mix,normal,random,scale,segDist2,TAU,width} from './geo.js'
import {T} from './surfaces.js'
import {norm,plus} from './mesh.js'

const ginkgo=[0xe6be42,0xeec55b,0xdab337,0xc6bc39]
const camphor=[0x4d793e,0x517443,0x496d4d,0x647d3d]
const willow=[0x91a444,0x91a854,0x85994a,0x768e42]
const pine=[0x476540,0x476355,0x3c6046,0x486446]

function byWater(tile,p){
  const banks=tile.plantedBanks??=tile.fs.filter(f=>f.tags.waterway==='river'||f.tags.waterway==='canal'||
    f.tags.natural==='water'||f.tags.water==='pond')
  for(const f of banks){
    const reach=(f.kind==='line'?width(f.tags)*.5:0)+13
    for(let i=f.kind==='line'?1:0;i<f.p.length;i++)if(segDist2(p,f.p[i],f.p.at(i-1))<reach*reach)return true
  }
  return false
}

// The street and aerial passes receive different feature sets. Use only
// land use and the position of the actual trunk for the shared species.
export function plantedTree(tile,p,mode,streetBed=false){
  if(mode==='bare'||mode==='cypress'||mode==='palm'||mode==='date')return
  const yards=tile.plantedYards??=tile.fs.filter(f=>f.kind==='area'&&
    (f.tags.landuse==='residential'||f.tags.leisure==='park'||f.tags.leisure==='garden'))
  const plot=yards.find(f=>inShape(p,f))
  if(!plot&&!streetBed)return
  const seed=gridHash(tile.seed+3981,Math.round(p[0]*4),Math.round(p[1]*4))>>>0
  const row=gridHash(tile.seed+7591,Math.floor(p[0]/32),Math.floor(p[1]/32))>>>0
  const conifer=mode==='pine',bank=!conifer&&byWater(tile,p)
  const droop=bank?seed%4!==0:plot?.tags.leisure==='park'&&seed%9===0
  const gold=mode!=='umbrella'&&((row%4===0&&seed%3!==0)||seed%8===0)
  const palette=conifer?pine:droop?willow:gold?ginkgo:camphor
  const kind=conifer?'pine':droop?'willow':gold?'ginkgo':'camphor'
  return {seed,kind,colour:palette[(seed>>>9)%4],variant:conifer?2:0,
    white:streetBed||plot?.tags.landuse==='residential'||row%3!==1,streetBed}
}

// Follow the same tapered first length as the surveyed tree. The wash
// stops below the first fork and remains in the falling trunk's mesh range.
function limewash(tile,plan,mode,trunk,h,rad){
  const high=Math.min(1.23+(plan.seed>>>10)%4*.071,h*.295)
  const acacia=mode==='umbrella'
  const root=acacia?-.017:-.024,tip=acacia?.43:.34
  const a=trunk(root),b=trunk(tip)
  const t=y=>(y/h-root)/(tip-root)
  const at=y=>[mix(a[0],b[0],t(y)),mix(a[1],b[1],t(y)),mix(a[2],b[2],t(y))]
  const r=y=>rad*mix(acacia?1.43:1.32,acacia?.893:.8,t(y))
  tile.base.beam(at(.013),at(high),r(.013)+.008,0xd7d6c5,T.limewash,7,r(high)+.008)
  if(plan.seed%4===0)tile.near.beam(at(high),at(high+.055),r(high)+.009,0x97432d,T.metal,7,r(high+.055)+.009)
}

// Layer short, angled sprays around a rising branch. Use the cut-out
// needle texture on pines, and a broader folded leaf on camphors.
function cloud(m,tip,u,w,h,colour,needle){
  const v=normal(u)
  for(let i=-1;i<=1;i++){
    const p=(x,z,y)=>plus(tip,[w*(x*u[0]+z*v[0]),h*y,w*(x*u[1]+z*v[1])])
    const d=i*.54
    m.quad(p(-.9,d-.54,-.14),p(-.9,d+.54,.08),p(.78,d+.39,.53),p(.89,d-.52,.45),
      scale(colour,1.04+i*.095),T.leaf,1,1,norm([u[0]+v[0]*i,.87,u[1]+v[1]*i]),needle?-2:0)
  }
  m.quad(plus(tip,[-v[0]*w,-h*.39,-v[1]*w]),plus(tip,[v[0]*w,-h*.42,v[1]*w]),
    plus(tip,[v[0]*w*.71,h*.592,v[1]*w*.71]),plus(tip,[-v[0]*w*.87,h*.706,-v[1]*w*.87]),
    colour,T.leaf,1,1,norm([u[0],.65,u[1]]),needle?-2:0)
}

function trailingSprays(tile,tip,u,w,drop,r,c){
  const v=normal(u)
  for(let i=-2;i<=2;i++){
    const z=i*.284*w,d=drop*r(.65,1),bend=w*r(.19,.43)
    const p=(t,s)=>plus(tip,[u[0]*bend*t+v[0]*(z+s*w),-d*t,u[1]*bend*t+v[1]*(z+s*w)])
    const normalOut=norm([u[0]+v[0]*i*.33,.35,u[1]+v[1]*i*.33])
    const ink=scale(c,r(.842,1.098))
    const m=i%2?tile.near:tile.base
    m.quad(p(0,-.289),p(0,.305),p(.948,.184),p(1,-.158),ink,T.leaf,1,1,normalOut)
    if(i)tile.near.quad(p(.11,-.072),p(.14,.13),p(1,-.033),p(.983,-.089),
      scale(ink,1.14),T.leaf,1,1,normalOut)
  }
}

export function trainedBoughs(tile,plan,mode,trunk,h,rad,gap){
  if(plan.white)limewash(tile,plan,mode,trunk,h,rad)
  const {kind,colour,seed,streetBed}=plan
  const needle=kind==='pine',trail=kind==='willow',gold=kind==='ginkgo'
  const spread=Math.min(h*(trail?.492:needle?.425:.443),gap*.764)
  if(spread<1.063)return
  const r=random(seed),angle=r(0,TAU),count=trail?6:needle?3:4
  const start=trunk(0)[1]
  const floor=start+Math.min(streetBed?4.44:2.47,h*(streetBed?.75:.48))
  for(let i=0;i<count;i++){
    const phase=i/count,u=dir(angle+i*2.4+r(-.25,.25))
    const level=(streetBed?.534:needle?.286:.408)+phase*(streetBed?.216:.318)
    // Umbrella trees end at the first fork. Anchor every new branch
    // there, even the upright ones reaching through the upper canopy.
    const from=trunk(mode==='umbrella'?.43:level)
    const span=spread*(gold?.397+.22*phase:trail?.589:needle?.604-.159*phase:.46)
    const rise=start+h*(level+(needle?.093:trail?.212:.146))-from[1]
    const ray=[span*u[0],rise,span*u[1]]
    const tip=plus(from,ray)
    const bark=needle?0x594a3a:0x62513d
    const width=spread*(trail?.286:needle?.278:.321)
    tile.base.beam(from,tip,rad*.473,bark,T.bark,4,.027)
    const twig=plus(tip,[-u[1]*width*.52,width*.147,u[0]*width*.52])
    tile.near.beam(plus(from,ray,.637),twig,rad*.204,bark,T.bark,3,.013)
    const tall=Math.min(needle?width*.549:width*1.279,start+h*1.06-tip[1])
    const c=scale(colour,r(.872,1.122))
    cloud(tile.base,tip,u,width,tall,c,needle)
    if(trail&&tip[1]>floor+.81)trailingSprays(tile,tip,u,width,Math.min(h*.424,tip[1]-floor),r,c)
  }
}
