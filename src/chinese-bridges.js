import {districtFor} from '../Elsewhere/src/districts.js'
import {add,at,clamp,dist,dot,hash,hits,lerp,middle,mix,nearest,normal,pad,segDist2,sub,unit} from './geo.js'
import {T} from './surfaces.js'

const streets=new Set(['living_street','residential','service','footway','cycleway','pedestrian'])
const ink=0x475450,bronze=0x80592d,cap=0xd3cbba,granite=0x83857d

// The full survey owns the finish. A road split across two sectors sees
// the same houses and stream, even if its midpoint is in a different town.
export function quayBridge(f,fs,channel,length,r,heights){
  if(!fs||!f.tags.bridge||f.tags.railway||!channel||channel.gap>0)return
  if(!streets.has(f.tags.highway)||+f.tags.maxspeed>40||r>5.7||length<6.5||length>57)return
  const a=f.p[0],b=f.p.at(-1),area=pad(f.box,24)
  if(dist(a,b)<length*.95)return
  let count=0
  for(const g of fs){
    if(g.kind!=='area'||!g.tags.building||!hits(g.box,area))continue
    const district=districtFor(g.tags)
    if(district?.region!=='zh'||district.district!=='quay')continue
    if(g.p.some(p=>segDist2(p,a,b)<24**2)&&++count>=2)break
  }
  if(count<2)return
  const {row,width,level}=channel,axis=unit(sub(b,a))
  const u=unit([row.dx,row.dz]),v=normal(u),cross=dot(axis,v)
  if(Math.abs(cross)<.44)return
  const p=nearest(middle(a,b),[row.x,row.z],[row.x+row.dx,row.z+row.dz])
  const seed=hash(f.id+'/parapet'),slope=dot(axis,u)/cross
  const stone=[0xa8a698,0x969990,0xaaa79d,0xaaa391][seed%4]
  const timber=['service','footway','cycleway'].includes(f.tags.highway)
  const height=clamp(Math.min(heights[0],heights.at(-1))-level-.98,0,2.05)
  return {p,u,v,seed,stone,timber,height,slope,half:width*.5,span:6.9+r/Math.abs(cross)}
}

// Keep the road's two mitered rail lines and the existing collision
// envelope. The coping, sill and pierced panels share the actual grade.
export function carvedRail(tile,a,b,y,z,style,index,last){
  const {seed,stone,timber}=style,m=tile.base,n=tile.near
  const u=unit(sub(b,a)),v=normal(u),length=dist(a,b)
  if(length<.02)return
  const q=(t,d=0)=>add(lerp(a,b,t),v,d)
  const point=(t,d,h)=>at(q(t,d),mix(y,z,t)+h)
  const rail=timber?0x593428:stone
  const ribbon=(h,k,w,c,mat)=>{
    const left=point(0,-w,k),right=point(1,-w,k),far=point(1,w,k),near=point(0,w,k)
    m.quad(left,right,far,near,c,mat,length/2.44,w)
    for(const side of [-w,w]){
      m.quad(point(0,side,h),point(1,side,h),point(1,side,k),point(0,side,k),c,mat,length/2.44,k-h)
    }
  }
  ribbon(.095,.274,.091,granite,T.ashlar)
  ribbon(.811,.951,.087,rail,timber?T.wood:T.slab)
  const bays=Math.ceil(length/2.74),width=length/bays
  const motif=timber||seed%2?T.screen:T.fret
  for(let i=0;i<bays;i++){
    const t=i/bays,end=(i+1)/bays,mid=(i+.5)/bays
    m.quad(point(t,0,.264),point(end,0,.264),point(end,0,.813),point(t,0,.813),
      timber?0x774938:ink,motif,Math.max(1,Math.round(width/.541)),1)
    if(width<1.27)continue
    // An octagonal stone boss carries a recessed bronze square.
    const h=mix(y,z,mid)+.536
    n.beam(at(q(mid,-.057),h),at(q(mid,.057),h),.222,stone,T.slab,8,.222,true)
    n.box(q(mid),h-.106,.211,.212,.138,bronze,T.metal,u)
    n.box(q(mid),h-.053,.102,.104,.143,ink,T.slab,u)
  }
  for(let i=0;i<bays+(last?1:0);i++){
    const t=i/bays,h=mix(y,z,t),p=q(t)
    const end=!i&&index===1||i===bays
    const w=end?.244:.192
    m.box(p,h+.077,w,.911,w,stone,T.ashlar,u)
    m.box(p,h+.963,w+.053,.093,w+.053,cap,T.slab,u)
    n.box(p,h+.214,w+.047,.094,w+.047,cap,T.slab,u)
    n.box(p,h+.873,w+.024,.043,w+.024,granite,T.slab,u)
    if(end){
      m.pole(p,h+1.047,.073,.155,granite,T.ashlar,8,.086)
      n.pole(p,h+1.114,.07,.082,stone,T.slab,8,.033)
      n.box(p,h+.414,.117,.273,w+.011,0x813c27,T.enamel,u)
    }
  }
}

// The original structural cap stays at its exact soffit. A cutwater's
// eight faces stay within the same 60 cm navigation cylinder as the pier.
export function cutwater(tile,p,h,stone){
  const m=tile.base,n=tile.near
  m.pole(p,h-12,11.61,.596,stone,T.ashlar,8,.538,false)
  m.pole(p,h-1.111,.41,.548,granite,T.ashlar,8,.596,false)
  m.pole(p,h-.706,.364,.595,cap,T.slab,8,.596,false)
  for(const y of [-1.19,-.813])n.pole(p,h+y,.096,.597,ink,T.slab,8,.597)
}
