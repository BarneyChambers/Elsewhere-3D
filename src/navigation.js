import {clamp,dist,dist2,nearest,sub,heading,turn,lerp,readableDistance} from './geo.js'
import {roadCue} from '../Elsewhere/src/roadbook.js'

// Follow the actual polyline returned by the Elsewhere router. Project onto
// a short moving window, with a full search only on joining or losing a route.
export class Navigation{
  constructor(path,roadbook){
    this.path=path
    this.roadbook=roadbook
    this.at=new Float64Array(path.length)
    for(let i=1;i<path.length;i++)this.at[i]=this.at[i-1]+dist(path[i],path[i-1])
    this.index=-1
  }
  project(p,all=false){
    let best=Infinity,index=1,along=0
    const path=this.path
    all=all||this.index<1
    const left=all?1:Math.max(1,this.index-7),end=all?path.length:Math.min(path.length,this.index+15)
    for(let i=left;i<end;i++){
      const q=nearest(p,path[i-1],path[i]),d=dist2(q,p)
      if(d>=best)continue
      best=d;index=i;along=this.at[i-1]+dist(path[i-1],q)
    }
    if(best>58**2&&!all&&this.lastDistance<58)return this.project(p,true)
    this.lastDistance=Math.sqrt(best);this.index=index;this.along=along
  }
  guide(p,drive=false){
    this.project(p)
    const pts=this.path,at=this.at,n=pts.length
    const last=at[n-1]
    let pivot=this.index,arrow='↑',title='Continue'
    for(;pivot<n-1;pivot++){
      const a=heading(sub(pts[pivot],pts[pivot-1])),b=heading(sub(pts[pivot+1],pts[pivot]))
      const t=turn(a,b)
      if(Math.abs(t)>.56&&at[pivot]>this.along+.95){
        arrow=t>0?'↱':'↰';title=t>0?'Right':'Left'
        break
      }
    }
    if(pivot===n-1){title='Destination';arrow='◆'}
    let cursor=this.index
    const look=Math.min(at[pivot],this.along+(drive?37:15))
    while(cursor<n-1&&at[cursor]<look)cursor++
    const t=clamp((look-at[cursor-1])/Math.max(.01,at[cursor]-at[cursor-1]))
    let next=lerp(pts[cursor-1],pts[cursor],t)
    let metres=at[pivot]-this.along
    if(this.lastDistance>(drive?28:14)){
      next=nearest(p,pts[this.index-1],pts[this.index])
      title='Rejoin route';metres=this.lastDistance;arrow='↥'
    }
    const sign=drive&&this.lastDistance<=28&&roadCue(this.roadbook,this.along,readableDistance)
    const text=[title,readableDistance(metres),sign].filter(Boolean).join(' · ')
    return {next,arrow,title,metres,remaining:last-this.along,text}
  }
}

