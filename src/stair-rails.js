import {timberGuard,timberLevel,timberPost} from './stair-balustrade.js'
import {add,at,dist,normal,sub,unit} from './geo.js'
import {T,span} from './mesh.js'
import {fittingFrame} from './fitting-tools.js'

const grip=1.081
function newel(m,s,p,u,y,c){
  const {rail,frame}=s.design
  if(frame==='folded')return
  const up=y+grip,post=m.n
  const cane=rail==='cane',metal=rail==='metal'
  const w=metal?.047:rail==='parapet'?.132:.102
  const material=metal?T.metal:rail==='parapet'?T.limewash:T.wood
  if(cane)m.pole(p,y-.034,grip+.096,.063,c.post,T.wood,m.coarse?4:9)
  else m.box(p,y-.032,w,grip+(metal?.056:.09),w,c.post,material,u,true)
  m.stairMark?.(post,'newel')
  if(m.coarse)return
  if(metal){
    m.box(p,y-.003,.146,.037,.151,c.metal,T.metal,u,true)
    const v=normal(u),bolt=m.n
    // A through bolt enters the post just below the rail saddle.
    m.beam(at(add(p,v,-.052),up-.08),at(add(p,v,.052),up-.08),.02,c.edge,T.metal,6,.02,true)
    m.stairMark?.(bolt,'newelBolt')
    m.box(p,up-.036,.086,.051,.11,c.edge,T.metal,u,true)
  }else if(cane){
    for(const off of [-.101,-.057,.021])m.pole(p,up+off,.023,.071,c.dark,T.cloth,8)
  }else m.box(p,up+.027,w+.044,.041,w+.044,c.oak,T.wood,u,true)
}

// One newel at each exposed change of direction. Leave the arrival
// pair to the inclined rails where they already own a full-height post.
export function landingPost(m,s,p,y,c){
  if(c.timber)return timberPost(m,s,c,p,s.u,y)
  if(s.design.frame!=='folded')return newel(m,s,p,s.u,y,c)
  m.pole(p,y-.038,grip+.045,.023,c.metal,T.metal,8)
  m.pole(p,y,.057,.046,c.edge,T.metal,8,.031)
}

function spindle(m,s,c,p,u,y,h){
  if(h<.036)return
  const {rail}=s.design
  if(rail==='cane'){
    m.pole(p,y,h,.023,c.post,T.wood,6,.019,false)
    if(!m.coarse)for(const k of [.183,.778])m.pole(p,y+h*k,.033,.026,c.dark,T.cloth,6,.027,false)
  }else m.pole(p,y,h,.012,c.post,T.metal,m.coarse?4:6,.012,false)
}

function gripRail(m,s,c,p,q,v,y,h){
  const material=s.design.rail==='metal'?T.metal:T.wood
  const r=s.design.rail==='cane'?.035:.026
  m.beam(at(p,y),at(q,h),r,c.grip,material,m.coarse?5:9,r,true)
}

function guardPanel(m,p,q,v,y,h,c,glass){
  if(!glass){
    span(m,p,q,v,y-.038,h-.038,.126,grip-.032,c.post,T.limewash)
    span(m,p,q,v,y-.025,h-.025,.16,.068,c.oak,T.wood)
    return
  }
  const panes=m.panes||m
  panes.quad(at(p,y-.86),at(q,h-.86),at(q,h-.066),at(p,y-.066),0x96cad1,T.stairGlass,dist(p,q),.81)
  span(m,p,q,v,y-.851,h-.851,.035,.032,c.edge,T.metal)
}

// Point-fixed sheets stand just outside the ends of the boards. Each
// has exposed polished edges and two or more real through-fixings.
function glassFlight(m,f,g,c){
  const {run,rise,steps,half}=f
  const z=-half-.018,top=1.017,pitch=rise/run
  const a=run/steps,b=rise/steps
  const {pt,rod}=g
  const segments=m.coarse?1:Math.ceil(steps/4)
  const bottom=b*.5-.124
  for(let i=0;i<segments;i++){
    const x=Math.round(i*steps/segments)*a+.005
    const end=Math.round((i+1)*steps/segments)*a-.005
    const corner=(u,h)=>pt(u,z,h+u*pitch)
    const A=corner(x,bottom),B=corner(end,bottom),C=corner(end,top),D=corner(x,top)
    const panes=m.panes||m
    panes.quad(A,B,C,D,0x98c8cc,T.stairGlass,end-x,top-bottom)
    if(!m.coarse){
      m.beam(A,B,.007,0x579296,T.metal,5)
      m.beam(A,D,.006,0x77a4a4,T.metal,5)
      m.beam(B,C,.006,0x77a4a4,T.metal,5)
    }
  }
  rod(0,z,top,run,z,top+rise,.029,c.metal,T.metal,m.coarse?5:9,.029,true)
  if(!m.coarse)rod(.008,z,top+.014,run-.008,z,top+rise+.014,.021,c.oak,T.banister,8,.021,true)
}

export function guardFlight(m,s,f,y,c,last){
  if(c.timber)return timberGuard(m,s,f,y,c,last)
  const {run,rise,steps,half,outer}=f,d=s.design
  const g=fittingFrame(m,f,y+f.base),{q,rod,box}=g,base=y+f.base
  const folded=d.frame==='folded',metal=d.rail==='metal'
  const fine=!m.coarse&&!m.lightDetail
  for(const sign of [-1,1]){
    const outside=outer===sign,wall=outside&&d.side==='lined'
    const shared=!outside&&(s.kind==='dogleg'||s.kind==='fork')
    const z=sign*(half-(wall?.12:shared||s.kind==='elbow'&&!outside?0:.044))
    const gate=shared&&f.base>0
    if(folded&&!wall){
      glassFlight(m,f,g,c)
      continue
    }
    const start=q(0,z),end=q(run,z)
    const rail=m.n
    gripRail(m,s,c,start,end,f.v,base+grip,base+rise+grip)
    m.stairMark?.(rail,'handrail')
    if(wall){
      const clips=m.n
      if(!m.coarse)for(const t of [.057,.5,.943]){
        const x=t*run,h=t*rise+grip
        rod(x,sign*half,h-.116,x,z,h-.116,.018,c.edge,T.metal,6)
        rod(x,z,h-.116,x,z,h-.032,.016,c.edge,T.metal,6)
        rod(x,sign*(half-.046),h-.116,x,sign*(half-.064),h-.116,.048,c.metal,T.metal,8,.048,true)
      }
      m.stairMark?.(clips,'bracket')
      continue
    }
    // The meeting newel is shared at the inside corner and the next
    // storey owns any post continuing above a full flight.
    const corner=s.kind==='elbow'&&!outside
    if(!gate&&!(corner&&f.base))newel(m,s,start,f.u,base,c)
    const continuing=!last&&f.base&&shared
    if(!continuing){
      const joint=m.n
      newel(m,s,end,f.u,base+rise,c)
      m.stairMark?.(joint,'landingNewel')
    }
    if(d.rail==='parapet'){
      guardPanel(m,start,end,f.v,base+grip,base+rise+grip,c,false)
      continue
    }
    if(d.side==='screen'&&outside){
      guardPanel(m,start,end,f.v,base+grip,base+rise+grip,c,true)
    }
    const glazed=metal&&outside&&d.side==='screen'
    const n=Math.max(2,m.coarse?Math.ceil(steps/3):glazed?Math.ceil(run/.877):c.steel?Math.ceil(run/.768):Math.ceil(run/.122))
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,x=run*t,top=rise*t+grip
      const seat=(Math.floor(steps*t)+1)*rise/steps
      const bottom=gate?Math.max(seat,grip-rise*t):seat
      const post=m.n
      spindle(m,s,c,q(x,z),f.u,base+bottom,top-bottom)
      m.stairMark?.(post,'baluster')
      if(metal&&fine&&top-bottom>.15&&(glazed||c.steel||i%5===0)){
        box(x,z,bottom,.075,.032,.073,c.metal,T.metal)
        const bolt=m.n
        rod(x,z-.032,top-.04,x,z+.032,top-.04,.012,c.edge,T.metal,6,.012,true)
        m.stairMark?.(bolt,'railBolt')
      }
    }
    if(c.steel&&!m.coarse){
      for(const k of [.291,.528,.736]){
        const x=gate?run*(grip-k)/(2*rise):0
        rod(x,z,k+x*rise/run,run,z,rise+k,.01,c.edge,T.metal,4)
      }
    }else if(!m.coarse&&!glazed){
      const x=gate?run*.156/(2*rise):0
      rod(x,z,grip-.156+x*rise/run,run,z,rise+grip-.156,.017,c.post,metal?T.metal:T.wood,5)
    }
  }
}

// Level guards follow the perimeter of a landing or the cut in the final
// slab. Neither the player nor their companions can walk into an open drop.
export function guardLevel(m,s,a,b,y,c,posts=true){
  if(c.timber)return timberLevel(m,s,a,b,y,c,posts)
  const w=dist(a,b)
  if(w<.028)return
  const u=unit(sub(b,a)),v=normal(u),h=y+grip
  gripRail(m,s,c,a,b,v,h,h)
  if(posts){
    newel(m,s,a,u,y,c)
    newel(m,s,b,u,y,c)
  }
  if(s.design.frame==='folded'){
    const n=m.coarse?1:Math.ceil(w/1.028),panes=m.panes||m
    for(let j=0;j<n;j++){
      const p=add(a,u,w*j/n+.004),q=add(a,u,w*(j+1)/n-.004)
      panes.quad(at(p,y+.03),at(q,y+.03),at(q,h),at(p,h),0x91c0c4,T.stairGlass,w/n,grip)
      if(!m.coarse)m.pole(q,y+.052,grip-.06,.006,0x5d8885,T.metal,5)
    }
    span(m,a,b,v,y+.083,y+.083,.082,.102,c.metal,T.metal)
    return
  }
  const pane=s.design.side==='screen'
  if(pane||s.railing==='parapet'){
    guardPanel(m,a,b,v,h,h,c,pane)
    if(!pane)return
  }
  // Keep short rail ends tied into the corner newels. On a longer
  // landing divide the work between foot plates anchored into the slab.
  const metal=s.design.rail==='metal'
  const bays=metal?Math.ceil(w/1.386):1
  const gap=w/bays
  for(let i=1;i<bays;i++)newel(m,s,add(a,u,i*gap),u,y,c)
  if(metal&&w>.124){
    const p=add(a,u,w/2)
    m.box(p,y+.001,w-.097,.027,.095,c.metal,T.metal,u,true)
  }
  const n=Math.max(1,Math.ceil(gap/(m.coarse||pane?.614:.116)))
  for(let i=0;i<bays*n;i++)spindle(m,s,c,add(a,u,(i+.5)*gap/n),u,y,grip)
  if(!m.coarse)span(m,a,b,v,y+.103,y+.103,.044,.031,c.post,c.cane?T.wood:T.metal)
}
