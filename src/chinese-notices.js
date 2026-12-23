import {at,clamp} from './geo.js'
import {T} from './surfaces.js'

const ink=0x453a2c,red=0x912c20,cream=0xeee0bc,jade=0x1e594d,blue=0x17476a
const titles=['居民须知','疏散通知','应急广播','安全提示']

// Only the weathered middle of the paper texture has no lettering. Its
// red rule and faded lines stay between the local title and radio footer.
export function printedSheet(tile,{q,u,flip},x,z,y,w,h,index=1){
  const m=tile.base,n=tile.near,evac=index===1
  const stock=index===3?0xefc0ac:index===2?0xe0e6df:cream,band=index===0?jade:index===2?blue:red
  const line=(offset,height,text,c,pigment)=>{
    tile.label?.(q(x,z+.007),u,y+h*offset,w*.921,h*height,text,c,flip,{ink:pigment})
  }
  m.panel(q(x,z),u,y+h*.07,w,h*.93,stock,T.limewash)
  const low=evac||index===2?.242:.153,top=evac?.619:.73
  m.panel(q(x,z+.004),u,y+h*low,w*.918,h*(top-low),stock,T.paper,1,evac?.463:.401,0,index===2?.242:.18)
  line(.769,.189,titles[index],band,0xffebc7)
  if(evac)line(.637,.114,'按信号撤离',stock,ink)
  if(evac||index===2)line(.102,.115,'应急广播 88.4 FM',stock,ink)
  // The lower edge has curled away from the wall. Keep it out of the
  // printed region so the far face of the sheet needs no duplicate ink.
  const pt=(a,b,d=0)=>at(q(x+flip*w*a,z+d),y+b*h)
  n.quad(pt(-.5,.07),pt(.368,.07),pt(.312,.016,.021),pt(-.5,.005,.009),stock,T.limewash)
  n.tri(pt(.368,.07),pt(.5,.07),pt(.452,.027,.017),stock,T.limewash)
  if(index===0||index===3)n.panel(q(x+.361*flip*w,z+.009),u,y+h*.078,w*.112,w*.112,red,T.screen)
}

// Find clear stretches of masonry on this side of the leaf. Narrow a
// board to a short pier before moving it beyond a pilaster. Prefer a
// complete board if the difference amounts to only a few centimetres.
function fit(cuts,l,r,target,width){
  let start=l,best
  for(const [lo,hi] of cuts){
    const end=Math.min(lo,r),w=Math.min(end-start,width)
    if(w>.265){
      const x=clamp(target,start+w*.5,end-w*.5)
      const score=Math.abs(target-x)+(width-w)*2.7
      if(!best||best.score>score)best={x,w,score}
    }
    start=Math.max(start,hi)
    if(start>=r)break
  }
  return best
}

export function chineseHouseSigns(tile,frame,wall,posts,mid,badge,notice){
  const {q,u,flip,y}=frame,m=tile.base,n=tile.near
  const cuts=wall.holes.map(h=>{
    const half=h.w*.5+(h.door?.269:.153)
    return [h.x-half,h.x+half]
  })
  for(const [l,r] of posts)cuts.push([l-.033,r+.033])
  cuts.push([wall.len-.118,wall.len])
  cuts.sort((a,b)=>a[0]-b[0])
  if(notice){
    const site=fit(cuts,Math.max(.118,mid-2.489),mid-.993,mid-1.339,.438)
    if(site){
      // A service meter sometimes occupies the same pier. Its top is
      // at 1.064 m. Keep the frame and the loose edge above it.
      const {x,w}=site,h=w*1.366,bottom=y+1.159
      m.box(q(x,.061),bottom,w,h,.116,0x544437,T.woodwork,u,true)
      printedSheet(tile,frame,x,.124,bottom+.014,w-.028,h-.028)
      for(const s of [-1,1])n.panel(q(x+s*(w*.5-.03),.136),u,bottom+h-.035,.012,.012,0xc29762,T.brass)
    }
  }
  if(!badge)return
  const site=fit(cuts,mid+.99,mid+1.692,mid+1.185,.512)
  const {x,w}=site??{x:mid,w:.415}
  const z=site?.124:.283,h=site?.313:.161,b=y+(site?1.548:2.38)
  n.box(q(x,z-.066),b,w,h,.116,blue,T.enamel,u,true)
  m.panel(q(x,z-.004),u,b+.013,w-.026,h-.026,cream,T.enamel)
  tile.label(q(x,z),u,b+.021,w-.043,h-.042,badge,blue,flip,{ink:0xfff5d7})
  for(const s of [-1,1])n.panel(q(x+s*(w*.5-.029),z+.005),u,b+h*.5-.006,.012,.012,0xa9b8b6,T.metal)
}
