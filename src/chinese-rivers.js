import {add,area,at,dist,inside,inShape,lerp,normal,pad,segDist2,segments,sub,unit,width} from './geo.js'
import {T} from './mesh.js'

const rock=0x817d73,cap=0x9e988b

// Courses follow the deck grade at both ends. The rail sits on the
// same collision line as the highway railing it replaces.
export function stoneRail(tile,a,b,y,hy,bridge=false){
  const length=dist(a,b)
  if(length<.034)return
  const m=tile.base,n=tile.near,u=unit(sub(b,a)),v=normal(u)
  const point=(t,z,h)=>at(add(lerp(a,b,t),v,z),y+(hy-y)*t+h)
  const band=(bottom,top,depth,c)=>{
    const along=length/2.73,high=(top-bottom)/1.33
    for(const z of [-depth,depth]){
      m.quad(point(0,z,bottom),point(1,z,bottom),point(1,z,top),point(0,z,top),c,T.ashlar,along,high)
    }
    m.quad(point(0,-depth,top),point(1,-depth,top),point(1,depth,top),point(0,depth,top),cap,T.ashlar,along,depth)
  }
  band(bridge?.114:-.218,.61,.076,rock)
  band(.842,.973,.092,cap)
  if(length<.581)return
  const inset=.137/length
  for(const t of [inset,1-inset]){
    const p=lerp(a,b,t),base=y+(hy-y)*t
    m.box(p,base-.094,.233,1.131,.246,rock,T.ashlar,u)
    n.box(p,base+.986,.263,.104,.319,cap,T.ashlar,u)
  }
  if(bridge&&length>1.186){
    const step=.251/length
    for(const z of [-.08,.08]){
      n.quad(point(.5-step,z,.361),point(.5,z,.593),point(.5+step,z,.361),point(.5,z,.129),0x9e231d,T.metal)
      n.panel(add(lerp(a,b,.5),v,z*1.052),u,(y+hy)*.5+.318,.082,.084,0xe2b34a,T.brass)
    }
  }
}

// Let a second gallery face a river or harbour when the parcel backs
// onto one. Use the actual water polygon, even across a sector boundary.
export function facesWater(tile,w){
  if(!w.open||w.front||w.len<3.2)return false
  for(const f of tile.blocks){
    if(!f.tags.water&&f.tags.natural!=='water')continue
    for(const d of [4,8,12,16])if(inShape(w.q(w.len*.5,d),f))return true
  }
  return false
}

function planter(tile,p,u,v,side,y){
  const n=tile.near
  const q=(x,z)=>add(add(p,u,x),v,z*side)
  const box=q(0,-.155)
  n.box(box,y+.478,1.535,.218,.28,0x825748,T.clay,u)
  tile.obstacle(box,u,1.535,.28,y+.478,.218)
  for(const s of [-1,1]){
    const mid=s*.334
    n.panel(q(mid,-.306),u,y+.154,.817,.628,s===1?0x456024:0x69772f,T.ivy)
    n.quad(at(q(mid-.401,-.174),y+.592),at(q(mid+.401,-.174),y+.592),
      at(q(mid+.443,-.385),y+1.114),at(q(mid-.488,-.385),y+1.293),0x667b2d,T.leaf)
    n.panel(q(mid,-.335),u,y+.81,.402,.159,s===1?0xf09b75:0xa7295a,T.leaf)
  }
}

// A disc enclosing the entire railing (including its posts) must clear
// every street, bridge, footpath and rail line. Do not close off bank access.
function clear(tile,bank,roads,p,r){
  for(const {line,box,half} of roads){
    if(!inside(p,box))continue
    for(let i=1;i<line.length;i++)if(segDist2(p,line[i-1],line[i])<(half+r)**2)return false
  }
  for(const f of tile.blocks){
    if(f===bank)continue
    const b=f.box
    if(p[0]<b[0]-r||p[1]<b[1]-r||p[0]>b[2]+r||p[1]>b[3]+r)continue
    if(inShape(p,f))return false
    for(let i=0;i<f.p.length;i++)if(segDist2(p,f.p[i],f.p[(i+1)%f.p.length])<r*r)return false
  }
  return true
}

export function riverside(tile,f){
  // Use the mapped river polygon. Its two banks are sampled at matching
  // stations but the channel is not a constant distance from its centre.
  const bank=tile.ids.get(f.id+'/banks')
  if(!bank||bank.p.length!==f.p.length*2)return
  const paved=tile.fs.filter(v=>v.kind==='area'&&(v.tags.landuse==='retail'||v.tags.landuse==='commercial'||v.tags['area:highway']))
  if(!paved.length)return
  const roads=[]
  for(const path of [...tile.paths,...tile.tracks]){
    if(path.tags.tunnel)continue
    const half=width(path.tags)*.5
    roads.push({line:path.p,box:pad(path.box,half+3),half})
  }
  const side=area(bank.p)>0?-1:1
  segments(bank,pad(tile.box,4),(a,b,u,v,s,e,len,k)=>{
    if(k===f.p.length||len<1.6)return
    const count=Math.ceil(len/3.29),step=len/count
    const point=i=>add(add(a,v,side*.416),u,i*step)
    for(let i=Math.floor(s/step);i*step<e&&i<count;i++){
      if(i%9===8)continue
      const mid=point(i+.5)
      if(!tile.owns(mid)||!paved.some(lot=>inShape(mid,lot))||inShape(mid,bank))continue
      if(!clear(tile,bank,roads,mid,step*.5+.25))continue
      const l=point(i),r=point(i+1),y=tile.h(l),h=tile.h(r)
      if(Math.abs(y-h)>step*.196)continue
      stoneRail(tile,l,r,y,h)
      if(!tile.district.frozen&&(i+k)%4===1)planter(tile,mid,u,v,side,(y+h)*.5)
      tile.solid(l,r,Math.min(y,h),1.03+Math.abs(y-h),null,.113)
      tile.solids.at(-1).fence=1.03
    }
  })
}
