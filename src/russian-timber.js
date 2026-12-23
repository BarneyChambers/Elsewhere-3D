import {at,roll,scale} from './geo.js'
import {T} from './surfaces.js'
import {joinery,timberVerge,verges} from './russian-verges.js'
import {sweptCottage,sweptEnds} from './russian-eaves.js'
import {timberOpening} from './russian-casings.js'
import {streetSigns} from './regional-signs.js'
import {tradeBlade} from './russian-signs.js'

// Cut the logs where the glass and its reveal begin. The same cut list
// also contains the rolled door of a workshop at one end of the house.
export function solidRuns(w,windows){
  const holes=windows?w.windows.filter(o=>!o.level):[]
  if(w.front){
    holes.push({x:w.mid,w:w.dw})
    if(w.bay)holes.push({x:w.mid+w.bay.offset,w:w.bay.w+.179})
  }
  const ranges=[]
  let left=0
  for(const h of holes.sort((a,b)=>a.x-b.x)){
    const right=h.x-h.w*.5-.092
    if(right-left>.039)ranges.push([left,right])
    left=Math.max(left,h.x+h.w*.5+.092)
  }
  if(w.len-left>.039)ranges.push([left,w.len])
  return ranges
}

// The long outer faces form a continuous strip. Only the courses beside
// the entrance need individual ends and round sections at arm's length.
function logs(tile,w,t,a,gable){
  const {q,u,dy,y,len}=w,n=tile.near
  const base=y+.544,step=(dy-.825)/11
  const runs=solidRuns(w,true)
  const shades=[scale(t.stock,.722),t.stock,scale(t.stock,1.075)]
  const foot=solidRuns(w,false),head=[[0,len]]
  const profile=[[0,.029,-.84],[.5,.076,0],[1,.029,.84]].map(([off,d,pitch])=>{
    const k=1/Math.hypot(1,pitch)
    return {off,d,normal:[-u[1]*k,pitch*w.flip*k,u[0]*k]}
  })
  for(let j=0;j<11;j++){
    const h=base+step*j,colour=shades[roll(a.seed,37+j)<.36?2:1]
    const intervals=h>y+2.521?head:h+step<y+.806?foot:runs
    for(const [l,r] of intervals)for(const {d,off,normal} of profile){
      const b=h+step*off,tone=off===0?shades[0]:colour
      const i=n.vertex(at(q(l,d),b),normal,l*.478,(j+off)*.277,T.wood,tone)
      n.vertex(at(q(r,d),b),normal,r*.478,(j+off)*.277,T.wood,tone)
      if(off)n.indices.push(i-2,i-1,i+1,i-2,i+1,i)
    }
  }
  for(const x of [.131,len-.131]){
    if(!gable&&x<len*.5)continue
    if(!runs.some(([l,r])=>x>l+.113&&x<r-.113))continue
    for(let j=0;j<10;j++){
      const h=base+(j+1)*step
      const end=.229+.052*roll(a.seed,j)
      n.beam(at(q(x,.036),h),at(q(x,end),h),step*.506,t.stock,T.wood,6,step*.456,true)
    }
  }
}

function wall(tile,a,w,t,ends){
  const {q,u,y,len,dy,levels,top,front,store}=w
  const m=tile.base,n=tile.near
  const log=t.log&&w.gap>.73&&!(w.store&&front)&&(front||ends.length)
  const plinth=t.log?0x66574b:0x6b6760
  if(!(front&&store)&&!w.dock&&w.fabric?.foundation!=='posts'&&w.fabric?.foundation!=='piers'){
    for(const [l,r] of solidRuns(w,false)){
      const x=(l+r)*.5
      m.wall(q(l,.122),q(r,.122),y-.164,.648,plinth,T.ashlar,(r-l)*.39,.391)
      m.panel(q(x,.151),u,y+.443,r-l,.104,t.dark,T.woodwork)
      m.flat(q(x,.077),u,y+.548,r-l,.151,t.paint,T.woodwork)
      for(const x of [l,r])m.wall(q(x,.017),q(x,.122),y-.164,.646,plinth,T.slab)
      if(r-l>4.617)n.panel(q(l+.801,.134),u,y+.113,.613,.249,0x383939,T.louver)
    }
  }
  if(log)logs(tile,w,t,a,ends.length>0)
  for(let j=1;j<levels;j++){
    if(j===1&&front&&store)continue
    m.panel(q(len*.5,.111),u,y+j*dy-.102,len,.173,t.paint,T.woodwork)
    n.panel(q(len*.5,.116),u,y+j*dy+.044,len,.046,t.pale,T.woodwork)
  }
  for(const s of [-1,1]){
    const x=s<0?.131:len-.131
    const bottom=y+(log||front&&(store||w.bay)?dy:.545)
    if(top-bottom<.1)continue
    m.panel(q(x,.125),u,bottom,.237,top-bottom,t.paint,T.woodwork)
    n.panel(q(x+s*.071,.131),u,bottom,.049,top-bottom,t.pale,T.woodwork)
    n.wall(q(x-s*.114,.121),q(x-s*.114,.012),bottom,top-bottom,t.dark,T.woodwork)
  }
  if(front&&store&&levels===1)return
  // Leave the last course open for the actual gutter and downspout.
  const d=Math.min(.349,w.gap*.417)
  m.panel(q(len*.5,d),u,top-.231,len,.146,t.paint,T.woodwork)
  m.flat(q(len*.5,d*.5),u,top-.229,len,d,t.dark,T.woodwork)
  m.flat(q(len*.5,d*.5),u,top-.086,len,d,t.paint,T.woodwork)
  if(w.gap>.731){
    m.panel(q(len*.5,d+.008),u,top-.369,len,.177,t.pale,T.lace,Math.ceil(len/.279),1)
    n.panel(q(len*.5,d+.018),u,top-.161,len,.046,t.pale,T.woodwork)
  }
}

function hood(tile,{q,u,mid,y,width,depth,paint,stain,dark}){
  const m=tile.base,n=tile.near
  const point=(x,z,h)=>at(q(mid+x,z),y+h)
  const half=width*.5,d=depth,peak=3.095
  m.flat(q(mid,d*.5),u,y+2.551,width,d,dark,T.wood)
  for(const s of [-1,1]){
    const x=half*s
    m.quad(point(x,0,2.653),point(x,d,2.653),point(0,d,peak),point(0,0,peak),stain,T.seam,d*.53,half)
    m.quad(point(x,d,2.548),point(0,d,2.548),point(0,d,peak),point(x,d,2.653),stain,T.siding)
    m.beam(point(x,d,2.638),point(0,d,peak),.069,paint,T.woodwork,4)
    m.wall(q(mid+x,0),q(mid+x,d),y+2.546,.117,stain,T.woodwork)
    n.beam(point(.82*s,.202,2.075),point(.82*s,Math.min(d-.068,.818),2.56),.061,stain,T.wood,5)
  }
  m.panel(q(mid,d+.012),u,y+2.526,width,.128,paint,T.lace,Math.ceil(width/.223),1)
  n.panel(q(mid,d+.028),u,y+2.631,.438,.256,paint,T.fret,3,1)
}

function doorway(tile,w,t){
  const {q,u,y,mid,dw,len,dy,gap,bay}=w
  const free=bay?Math.abs(bay.offset)-bay.w*.5:len
  const width=Math.min(2.836,2*Math.min(mid,len-mid,free)-.103)
  const depth=Math.min(.443*gap,.944)
  if(width<dw+.457||depth<.448||dy<3.107)return
  for(const side of [-1,1]){
    const x=mid+side*(dw*.5+.105)
    tile.base.box(q(x,.158),y+.028,.186,2.536,.266,t.paint,T.woodwork,u,true)
    tile.near.panel(q(x,.297),u,y+.246,.063,2.028,t.pale,T.woodwork)
  }
  const cover={q,u,mid,y,width,depth,paint:t.pale,stain:t.paint,dark:t.dark,timber:true,draw:hood}
  if(w.door&&!w.door.fittedPortal)(tile.porchCovers??=new Map()).set(w.door,cover)
  else hood(tile,cover)
}

export function timberWall(tile,f,a,w){
  if(w.gap<.39)return
  const t=joinery(a,w.fabric)
  const ends=verges(w,w.roof,a)
  wall(tile,a,w,t,ends)
  for(const end of ends)timberVerge(tile,w,end,t)
  if(sweptCottage(a,w.roof))sweptEnds(w,w.roof,a,t,w.top,p=>p,(...args)=>tile.base.quad(...args),tile)
  if(w.open&&!w.dock){
    for(const o of w.windows)timberOpening(tile,w,t,o,a.seed)
    if(w.front&&!w.store)doorway(tile,w,t)
    if(w.store&&w.front)tradeBlade(tile,a,w)
    if(w.store&&w.plaza)streetSigns(tile,a,w)
  }
}
