import {districtFor} from '../Elsewhere/src/districts.js'
import {add,at,dist,dot,hash,lerp,rect,scale,TAU} from './geo.js'
import {cityAt} from './regions.js'
import {timberPaint} from './russian-verges.js'
import {wicket,wicketPair} from './russian-wickets.js'
import {T} from './surfaces.js'

const cream=0xe7d7b4,slate=0x354544,bronze=0xb48849,sides=[-1,1]

// The same workshop that paints a wooden house trims its street fence.
// Do not roll the plot stream again or change its underlying breakage type.
export function russianFence(tile,g,front){
  const f=g.f
  if(!f?.tags?.['elsewhere:district']?.startsWith('ru/'))return
  const {district,form}=districtFor(f.tags)||{}
  const estate=district==='estate'||district==='timber'&&form==='walkup'
  const timber=district==='timber'&&!estate
  if(!timber&&!estate&&district!=='perimeter')return
  const key=cityAt(tile.world,f.id,g.o)?.key??tile.seed
  const block=hash(f.id.split('/lot')[0],key),seed=hash(f.id+'/facade',tile.seed)
  const paint=timber?timberPaint(block,seed):estate?[0x376e74,0x3b6948,0x3a5874,0x8b5140][block%4]:slate
  const cap=estate?0xd4d2bd:cream
  const wall=estate?0x989d98:timber?0x99563a:[0x99533c,0x7e4e3d,0x914837][block%3]
  const pair=timber&&front?wicketPair(g,block):undefined
  return {timber,estate,paint,cap,wall,front,pair,out:g.out,pattern:(seed>>>5)%3}
}

export function russianPier(tile,p,u,style,y,gate){
  const {kind,h,russian:{timber,estate,front,paint,cap,wall}}=style
  if(kind==='hedge'&&!gate)return
  const m=tile.base,n=tile.near,solid=kind==='stone'||kind==='brick'||kind==='iron'
  // A lane return can meet the front post exactly at a corner.
  // Sink the smaller return inside the painted front to avoid flicker.
  const w=solid?gate?.319:front?.262:.249:gate?.178:front?.119:.105
  const low=y-(tile.owns&&!tile.owns(p)?.91:.167)
  const top=y+h+(gate?.153:solid?front?.021:.009:front?.008:0)
  const body=solid?kind==='stone'&&!estate?0xb7a38a:wall:gate||front?paint:style.color
  const skin=solid?estate?T.precast:kind==='stone'?T.ashlar:T.brick:T.wood
  m.box(p,low,w,top-low,w,body,skin,u)
  if(!solid&&!front)return
  const level=top+(solid||gate?.041:0)
  if(solid||gate){
    const d=w+(gate?.058:.042)
    m.box(p,level-.065,d,.065,d,cap,solid?T.slab:T.wood,u)
  }
  if(!estate){
    const d=w+(solid||gate?.061:.014),corners=rect(p,u,d,d)
    const peak=at(p,level+(gate?.113:solid?.074:.053))
    for(let j=0;j<4;j++)m.tri(at(corners[j],level),at(corners[(j+1)%4],level),peak,timber?paint:slate,T.metal)
  }else if(gate||solid)m.box(p,level,w,.068,w,paint,T.enamel,u)
  if(!gate)return
  if(style.russian.pair)wicket(tile,p,u,style,y)
  n.box(p,top-.071,w+.021,.047,w+.021,estate?paint:timber?cap:bronze,T.metal,u)
  n.box(p,y-.136,w+.028,.313,w+.028,solid?0x746a58:scale(paint,.67),solid?T.dressedStone:T.wood,u)
}

function palings(m,n,q,h,len,f,face){
  const count=Math.max(4,Math.round(len/.176))
  const normal=[face[0],0,face[1]],ink=scale(f.paint,.84)
  for(let j=0;j<count;j++){
    const t=(j+.5)/count,crown=f.pattern===0?Math.abs(t*2-1):f.pattern===1?1-Math.abs(t*2-1):j%2
    const peak=h-.123*(1-crown),shoulder=peak-(f.timber?.086:.039)
    const d=.376/count,x=t-d,r=t+d,paint=j%4===1?ink:f.paint
    // Five shared vertices per board leave real daylight between the tips.
    const vertex=(t,h,s)=>m.vertex(q(t,.033,h),normal,s,h,T.woodwork,paint)
    const i=vertex(x,.068,0)
    vertex(r,.068,.18);vertex(r,shoulder,.18);vertex(x,shoulder,0);vertex(t,peak,.09)
    m.indices.push(i,i+1,i+2,i,i+2,i+3,i+3,i+2,i+4)
    if(f.timber){
      const accent=j%2?f.cap:scale(f.cap,.84)
      n.tri(q(x,.038,shoulder-.015),q(r,.038,shoulder-.015),q(t,.038,peak-.014),accent,T.wood)
    }
  }
}

// A bevelled surround on the older masonry walls leaves the ashlar visible.
function surround(n,q,len,low,high,width){
  const panel=(gap,w,lo,hi)=>{
    const s=gap/len
    return [q(s,w,lo),q(1-s,w,lo),q(1-s,w,hi),q(s,w,hi)]
  }
  const outer=panel(.186,width,low,high),inner=panel(.248,width+.011,low+.051,high-.051)
  for(let j=0;j<4;j++){
    const k=(j+1)%4
    n.quad(outer[j],outer[k],inner[k],inner[j],j===2?cream:0xc6b293,T.dressedStone)
  }
  const y=(low+high)*.5,r=.089/len
  n.quad(q(.5-r,width,y),q(.5,width,y+.089),q(.5+r,width,y),q(.5,width,y-.089),bronze,T.metal)
}

// Keep the moulds between the posts. The sloping joints share the gate's
// grade, so rings and stars meet both rails on a hillside as well.
function relief(n,q,low,high,width,f,iron,len){
  if(!iron&&!f.timber&&!f.estate)return surround(n,q,len,low,high,width)
  const left=.178/len,range=1-2*left
  const count=Math.max(1,Math.floor((len-.356)/(iron?.588:.572)))
  const y=(low+high)*.5,hh=(high-low)*.5
  for(let i=0;i<count;i++){
    const t=left+range*(i+.5)/count,b=Math.min(.381*range/count,hh*.923/len)
    if(f.estate&&!iron){
      const corners=[q(t-b,width,y),q(t,width,high),q(t+b,width,y),q(t,width,low)]
      const peak=q(t,width+.028,y)
      for(let j=0;j<4;j++)n.tri(corners[j],corners[(j+1)%4],peak,j===1?0xb5b4a0:0x9fa594,T.precast)
    }else if(iron&&!f.estate&&!f.timber){
      const p=(j,r)=>q(t+Math.cos(j*TAU/12)*b*r,width,y+Math.sin(j*TAU/12)*hh*r)
      for(let j=0;j<12;j++)n.quad(p(j,1),p(j+1,1),p(j+1,.85),p(j,.85),bronze,T.metal)
    }else if(iron&&f.timber){
      const p=(j,r)=>q(t+Math.cos(j*TAU/8)*b*r,width,y+Math.sin(j*TAU/8)*hh*r)
      for(let j=0;j<8;j+=2)n.quad(p(j-1,.31),p(j,1),p(j+1,.31),q(t,width,y),f.cap,T.enamel)
      n.quad(q(t-b*.24,width+.005,y),q(t,width+.005,y+hh*.24),
        q(t+b*.24,width+.005,y),q(t,width+.005,y-hh*.24),f.paint,T.enamel)
    }else{
      const h=iron?hh:Math.min(hh*.77,b*len*1.22)
      n.quad(q(t-b,width,y),q(t,width,y+h),q(t+b,width,y),q(t,width,y-h),iron?f.paint:f.cap,T.enamel)
      const tip=h*.62,k=b*.62
      n.quad(q(t-k,width+.004,y),q(t,width+.004,y+tip),q(t+k,width+.004,y),q(t,width+.004,y-tip),
        iron?f.cap:f.paint,T.enamel)
    }
  }
}

export function russianSection(tile,a,b,y,z,style,v,shade,brace){
  const {kind,h,russian:f}=style,m=tile.base,n=tile.near,len=dist(a,b)
  const side=f.front&&f.out&&dot(f.out,v)<0?-1:1,out=side===1?v:[-v[0],-v[1]]
  const q=(t,w,lift)=>at(add(lerp(a,b,t),out,w),y+(z-y)*t+lift)
  const line=(batch,w,lo,hi,c,skin,repeat=len*.47,height=hi-lo)=>
    batch.quad(q(0,w,lo),q(1,w,lo),q(1,w,hi),q(0,w,hi),c,skin,repeat,height)
  const lid=(w,top,c,skin)=>{
    const s=side*w
    m.quad(q(0,-s,top),q(0,s,top),q(1,s,top),q(1,-s,top),c,skin,w*2,len*.5,[0,1,0])
  }
  const raw=scale(style.color,shade),paint=scale(f.paint,shade)
  if(kind==='rail'||kind==='picket'){
    const picket=kind==='picket',c=f.front?paint:raw
    for(const lo of [.157,h-(picket?.266:.118)]){
      if(picket)line(m,.028,lo,lo+.079,raw,T.wood)
      else{
        for(const s of sides)line(m,s*.031,lo,lo+.104,c,T.wood)
        lid(.031,lo+.104,scale(c,1.173),T.wood)
      }
    }
    if(picket){
      if(f.front)palings(m,n,q,h,len,f,v)
      else line(m,-.019,.065,h,raw,T.fence,Math.round(len/.176),1)
    }else if(f.front||brace){
      const lo=.192,hi=h-.081
      const diagonal=(x,t,a,b,w,c)=>m.quad(q(x,w,a-.038),q(t,w,b-.038),q(t,w,b+.038),q(x,w,a+.038),c,T.wood)
      if(f.estate&&f.front){
        for(let j=0;j<4;j++)diagonal(j*.25,(j+1)*.25,j%2?lo:hi,j%2?hi:lo,.036,f.cap)
        for(const x of [.25,.75]){
          const d=.056/len
          n.quad(q(x-d,.042,lo-.062),q(x+d,.042,lo-.062),q(x+d,.042,lo+.109),q(x-d,.042,lo+.109),paint,T.enamel)
        }
      }else{
        const ink=f.front?f.timber?f.cap:raw:scale(raw,.831)
        diagonal(0,1,lo,hi,.036,ink)
        if(f.front){
          diagonal(0,1,hi,lo,-.036,ink)
          const mid=(lo+hi)*.5,d=f.timber?.116:.063,k=d/len
          n.quad(q(.5-k,.041,mid),q(.5,.041,mid+d),q(.5+k,.041,mid),q(.5,.041,mid-d),f.timber?paint:bronze,T.woodwork)
        }
      }
    }
    return
  }
  const iron=kind==='iron',stone=kind==='stone',width=f.estate?.103:stone?.122:.106
  const top=iron?h*.401:h,skin=f.estate?T.precast:stone?T.ashlar:T.brick
  const wall=scale(stone&&!f.estate?0xaa9680:f.wall,shade)
  const bottom=tile.owns&&(!tile.owns(a)||!tile.owns(b))?-.91:-.183
  for(const s of sides){
    line(m,s*width,bottom,top-.059,wall,skin,len*.48,top*.49)
    line(m,s*(width+.016),top-.069,top,f.cap,T.slab)
    if(f.front)line(n,s*(width+.004),.047,.137,paint,T.metal)
  }
  lid(width+.016,top,f.cap,T.slab)
  if(iron){
    line(m,0,top-.012,h,paint,T.iron,Math.round(len/.153),1)
    if(f.front)relief(n,q,top+(h-top)*.111,top+(h-top)*.791,.009,f,true,len)
  }else if(f.front)relief(n,q,.159,top-.101,width+.006,f,false,len)
}
