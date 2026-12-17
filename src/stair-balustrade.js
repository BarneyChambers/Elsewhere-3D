import {add,at,normal,scale,sub,unit,dist} from './geo.js'
import {span,T} from './mesh.js'
import {onStair} from './stair-frame.js'
import {wallSide} from './stair-timber.js'

// Square newels take the rake and the level rail into the same solid
// post. Give the hand a continuous stained hardwood surface.
export function timberPost(m,s,c,p,u,y,h=.985,drop=false){
  const {post:w,paint}=s.design.section,first=m.n
  const skin=paint?T.solid:T.banister,ink=c.joinery
  const block=(x,b,t,color=ink,material=skin)=>m.box(p,y+b,x,t,x,color,material,u,true)
  const turned=s.railing==='turned'&&!m.coarse
  if(turned){
    // A turned collar adds height to the square foot below the shaft.
    // End the two square sections at the shoulders of the turning.
    block(w,-.043,.234)
    const collar=m.n,n=m.lightDetail?6:10
    m.pole(p,y+.2,.025,w*.611,c.handle,T.banister,n,w*.462)
    m.pole(p,y+.224,.019,w*.466,c.oak,T.banister,n,w*.466,false)
    m.pole(p,y+.242,.031,w*.46,c.handle,T.banister,n,w*.542)
    m.stairMark?.(collar,'collar')
    block(w,.272,h-.231)
  }else block(w,-.043,h+.084)
  block(w+.029,h+.038,.028,c.handle,T.banister)
  if(m.coarse)return
  block(w+.021,.004,.186)
  block(w+.03,.184,.017)
  block(w+.012,turned?.272:.2,.019)
  block(w+.011,h-.112,.016)
  block(w+.02,h+.025,.014)
  block(w+.014,h+.066,.011,c.oak,T.banister)
  if(s.railing!=='turned'){
    m.stairMark?.(first,'newel',drop&&'landingNewel')
    return
  }
  block(w+.02,h-.079,.018,c.handle,T.banister)
  const top=y+h+.076,cap=m.n
  m.pole(p,top,.025,w*.405,c.handle,T.banister,8,w*.29,false)
  m.pole(p,top+.025,.044,w*.29,c.handle,T.banister,9,w*.59,false)
  m.pole(p,top+.069,.031,w*.59,c.oak,T.banister,9,w*.53,false)
  m.pole(p,top+.1,.038,w*.53,c.oak,T.banister,9,w*.126)
  m.stairMark?.(cap,'cap')
  m.stairMark?.(first,'newel',drop&&'landingNewel')
  if(drop){
    const pendant=m.n
    block(w+.014,-.212,.174)
    block(w+.024,-.224,.023,c.handle,T.banister)
    m.pole(p,y-.296,.072,.014,c.handle,T.banister,8,w*.61,true)
    m.stairMark?.(pendant,'drop')
  }
}
function spindle(m,s,c,p,u,y,h){
  const {spindle:w,paint}=s.design.section
  const skin=paint?T.solid:T.banister
  const block=(b,t)=>m.box(p,y+b,w,t,w,c.joinery,skin,u)
  if(m.lightDetail&&!m.coarse&&s.railing==='turned'&&h>.527){
    m.pole(p,y,h*.263,w*.5,c.joinery,skin,4,w*.696,false)
    m.pole(p,y+h*.263,h*.241,w*.696,c.joinery,skin,4,w*.328,false)
    m.pole(p,y+h*.504,h*.496,w*.328,c.joinery,skin,4,w*.498,false)
    return
  }
  if(m.coarse||s.railing!=='turned'||h<.527){
    block(0,h)
    return
  }
  block(0,.158)
  block(h-.148,.148)
  const a=y+.152,b=y+h-.147
  // Turn between the square shoulders. Keep the bulb fine enough for
  // daylight to pass between adjacent spindles.
  m.pole(p,a,.062,w*.69,c.joinery,skin,6,w*.41,false)
  m.pole(p,a+.062,.039,w*.48,c.joinery,skin,6,w*.79,false)
  m.pole(p,a+.101,.103,w*.79,c.joinery,skin,6,w*.332,false)
  m.pole(p,a+.204,b-a-.259,w*.332,c.joinery,skin,6,w*.404,false)
  m.pole(p,b-.055,.055,w*.404,c.joinery,skin,6,w*.64,false)
}

function handrail(m,p,q,v,y,h,c,wall=false){
  // A grip with a narrow underside fillet and a rounded crown.
  if(!wall)span(m,p,q,v,y-.011,h-.011,.057,.03,c.handle,T.banister)
  m.beam(at(p,y),at(q,h),.029,c.handle,T.banister,m.coarse?5:10,.029,true)
  if(!m.coarse&&!wall)span(m,p,q,v,y-.037,h-.037,.049,.009,scale(c.handle,.79),T.banister)
}
export function timberGuard(m,s,f,y,c,last){
  const {run,rise,steps,half,outer}=f,{section:k}=s.design
  const a=run/steps,b=rise/steps,base=y+f.base
  const top=x=>Math.min(rise,b+(x+k.trim)*b/a)+k.cap-.031
  const h=run-a-k.trim
  const sideWall=wallSide(s,f)
  for(const sign of [-1,1]){
    const outside=outer===sign,wall=outside&&sideWall
    const shared=!outside&&(s.kind==='dogleg'||s.kind==='fork')
    const gate=shared&&f.base>0,corner=s.kind==='elbow'&&!outside
    const z=sign*(half-(wall?.139:shared||corner?0:.046))
    const q=x=>onStair(f,x,z)
    const start=s.roundStart&&!f.base&&outside
    const begin=wall?.104:start?a*.423:.032,end=run-(wall?.102:.032)
    const rail=m.n
    handrail(m,q(begin),q(h),f.v,base+top(begin),base+top(h),c,wall)
    handrail(m,q(h),q(end),f.v,base+top(h),base+top(end),c,wall)
    m.stairMark?.(rail,'handrail')
    if(wall){
      // Return an exposed end into its wall. At the final storey join
      // the level rail instead, through the post on the slab corner.
      const arrival=last&&f.base+f.rise===s.rise
      const endPost=onStair(f,run,sign*half)
      if(arrival)handrail(m,q(end),endPost,f.v,base+top(end),base+rise+.985,c,true)
      else if(!s.winders||f.base)handrail(m,q(end),onStair(f,end,sign*half),f.u,base+top(end),base+top(end),c,true)
      if(!s.winders||!f.base)handrail(m,q(begin),onStair(f,begin,sign*half),f.u,base+top(begin),base+top(begin),c,true)
      const clips=m.n
      if(!m.coarse)for(const t of [.085,.509,.918]){
        const x=t*run,r=top(x)-.071
        const a=at(onStair(f,x,sign*(half-.049)),base+r),b=at(q(x),base+r)
        m.beam(a,b,.011,c.metal,T.metal,6)
        m.beam(b,at(q(x),base+top(x)-.019),.01,c.metal,T.metal,6)
        m.beam(a,at(onStair(f,x,sign*(half-.068)),base+r),.031,c.edge,T.brass,8,.031,true)
      }
      m.stairMark?.(clips,'bracket')
      continue
    }
    if(!gate&&!(corner&&f.base)){
      const lift=start?b:0
      timberPost(m,s,c,q(begin),f.u,base+lift,top(begin)-lift)
    }
    const continuing=!last&&f.base&&shared
    if(!continuing&&!(s.winders&&corner)){
      const extra=!f.base&&(shared||corner)?b+.052:0
      const joint=m.n
      timberPost(m,s,c,q(end),f.u,base+rise,top(end)-rise+extra,!f.base&&s.kind!=='straight')
      m.stairMark?.(joint,'landingNewel')
    }
    const bars=m.n
    const count=m.coarse?Math.ceil(steps*.73):Math.ceil(run/(k.spindle+.099))
    for(let i=0;i<count;i++){
      const x=run*(i+.5)/count
      if(x<begin+k.post*.52||x>end-k.post*.52)continue
      const seat=k.cut?(Math.floor(x/a)+1)*b-.006:b+(x+k.trim)*b/a+.047
      const t=top(x)-.039
      if(t-seat>.043)spindle(m,s,c,q(x),f.u,base+seat,t-seat)
    }
    m.stairMark?.(bars,'baluster')
  }
}

export function timberLevel(m,s,a,b,y,c,posts){
  const l=dist(a,b)
  if(l<.031)return
  const u=unit(sub(b,a)),v=normal(u),top=y+.985
  handrail(m,a,b,v,top,top,c)
  span(m,a,b,v,y+.071,y+.071,.076,.071,c.joinery,c.paint?T.solid:T.banister)
  const n=Math.ceil(l/(m.coarse?.388:.124))
  const div=Math.max(1,Math.round(l/1.578))
  for(let i=0;i<=div;i++){
    if(!posts&&(i===0||i===div))continue
    timberPost(m,s,c,add(a,u,l*i/div),u,y,top-y)
  }
  for(let i=0;i<n;i++){
    const x=l*(i+.5)/n
    if(Math.abs(x-Math.round(x/l*div)*l/div)<s.design.section.post*.57)continue
    spindle(m,s,c,add(a,u,x),u,y+.067,top-y-.106)
  }
}
