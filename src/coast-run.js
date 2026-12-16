import {structureAt} from '../Elsewhere/src/grade.js'
import {clamp,mix,lerp} from './geo.js'

// Projection onto the signed distances carried by the atlas survey.
// A tunnel crossing shares a map pixel with the road on its roof.
// A legal sample must be both inside the lane and on the same level.
export function coastPosition(g,v){
  const tile=g.space?.get(v.p)
  if(!tile?.isles||!Number.isFinite(v.y))return
  const [x,z]=v.p
  let best=Infinity,point
  for(const f of tile.roads){
    const loop=f.isle?.loop
    if(!loop)continue
    for(let i=1;i<f.p.length;i++){
      const [a,b]=f.p[i-1],dx=f.p[i][0]-a,dz=f.p[i][1]-b
      const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1))
      const d=(x-a-t*dx)**2+(z-b-t*dz)**2
      if(d>=best||d>(f.isle.width*.5)**2||Math.abs(structureAt(f.structure,v.p)-v.y)>.95)continue
      best=d
      // Some streets are surveyed in the opposite direction to the lap.
      const head=v.u&&(v.u[0]*dx+v.u[1]*dz)*(loop.marks[i]-loop.marks[i-1])
      point={at:mix(loop.marks[i-1],loop.marks[i],t),total:loop.metres,forward:head>=0}
    }
  }
  return point
}

export function lapTime(seconds){
  const ticks=Math.round(seconds*100)
  return Math.floor(ticks/6000)+':'+String(Math.floor(ticks/100)%60).padStart(2,'0')+'.'+String(ticks%100).padStart(2,'0')
}

// Wrap at the west portal. Accumulate signed progress so that backing up
// and recrossing the timing stripe cannot produce a short lap. Interpolate
// each sector boundary within the tick, including the rolling start.
export function coastStep(g,v,t,from,dt,d){
  const prior=t.coast,next=t.coast=coastPosition(g,v)
  if(!next||!prior||prior.total!==next.total){t.lap=null;return}
  const {total}=next,delta=next.at-prior.at
  const wrap=Math.abs(delta)>total*.5
  const step=wrap?delta-Math.sign(delta)*total:delta
  if(Math.abs(step)>d*1.12+.24){t.lap=null;return}
  if(!wrap){
    const r=t.lap
    if(!r)return
    const before=r.metres
    r.metres+=r.direction*step
    if(r.metres< -1||r.elapsed>1200){t.lap=null;return}
    const quarter=(r.splits.length+1)*total*.25
    if(r.splits.length<3&&before<quarter&&r.metres>=quarter){
      r.splits.push(r.elapsed+dt*(quarter-before)/(r.metres-before))
    }
    return
  }
  const direction=delta<0?1:-1
  const k=clamp((direction>0?total-prior.at:prior.at)/Math.abs(step))
  const r=t.lap
  const complete=r&&r.direction===direction&&r.splits.length===3&&Math.abs(total-r.metres-k*Math.abs(step))<.3
  return {p:lerp(from,v.p,k),fraction:k,direction,extra:(1-k)*Math.abs(step),complete}
}

// In the driving HUD keep the route status separate from brake and grip
// warnings. A saved split is comparable only in the same direction.
export function coastDisplay(t){
  if(!t?.coast)return ''
  const r=t.lap,last=t.last
  if(last?.key==='coast')return '<div class="lapTime"><em>S1</em>'+(last.best?'Personal best':'Lap')+' '+lapTime(last.value)+'</div>'
  if(!r){
    const gap=Math.max(0,Math.round(t.coast.forward?t.coast.total-t.coast.at:t.coast.at))
    return '<div class="lapTime"><em>S1</em>West portal <span>'+gap+' m</span></div>'
  }
  const i=r.splits.length,prior=t.v.runs?.coast
  const comparison=prior?.direction===r.direction&&prior.splits?.[i-1]
  const diff=r.splits[i-1]-comparison
  const gap=comparison&&r.elapsed-r.splits[i-1]<4?
    '<span class="'+(diff<=0?'ahead':'behind')+'">'+(diff<=0?'−':'+')+Math.abs(diff).toFixed(2)+' s</span>':''
  return '<div class="lapTime"><em>S1</em>'+lapTime(r.elapsed)+
    (gap||'<span>Sector '+(i+1)+'/4</span>')+'<i style="width:'+clamp(r.metres/t.coast.total)*100+'%"></i></div>'
}
