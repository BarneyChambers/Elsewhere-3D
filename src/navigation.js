import {clamp,dist,dist2,nearest,sub,heading,turn,lerp,readableDistance,dot,unit} from './geo.js'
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
  // The outgoing centreline of a sharp turn can run through the current
  // lane. Hold the instruction through that overlap until the car is
  // travelling onto the new leg, or point back if it passes the junction.
  checkTurn(p,direction){
    const {i,previous}=this.approach
    const pts=this.path,at=this.at
    if(this.along<at[i]-.95||this.along>at[i]+28||this.lastDistance>28)return false
    const incoming=unit(sub(pts[i],pts[i-1])),outgoing=unit(sub(pts[i+1],pts[i]))
    const travel=direction||sub(p,previous)
    const joined=dot(travel,outgoing)>Math.max(0,dot(travel,incoming))
    if(this.along>at[i]&&joined&&this.lastDistance<6)return false
    const past=dot(sub(p,pts[i]),incoming)
    this.index=i
    this.lastDistance=dist(p,nearest(p,pts[i-1],pts[i]))
    // Keep the speed and street from the approach on both map and HUD.
    this.along=Math.max(at[i-1],at[i]+Math.min(-.001,past))
    this.missedTurn=past>6||this.lastDistance>10
    return true
  }
  guide(p,drive=false,direction){
    this.project(p)
    this.missedTurn=false
    const held=drive&&this.approach&&this.checkTurn(p,direction)
    const pts=this.path,at=this.at,n=pts.length
    const last=at[n-1]
    let pivot=this.index,arrow='↑',title='Continue'
    for(;pivot<n-1;pivot++){
      const a=heading(sub(pts[pivot],pts[pivot-1])),b=heading(sub(pts[pivot+1],pts[pivot]))
      const t=turn(a,b)
      if(Math.abs(t)>.56&&(at[pivot]>this.along+.95||held&&pivot===this.index)){
        arrow=t>0?'↱':'↰';title=t>0?'Right':'Left'
        break
      }
    }
    this.approach=drive&&pivot<n-1?{i:pivot,previous:p.slice()}:null
    if(pivot===n-1){title='Destination';arrow='◆'}
    let cursor=this.index
    const look=Math.min(at[pivot],this.along+(drive?37:15))
    while(cursor<n-1&&at[cursor]<look)cursor++
    const t=clamp((look-at[cursor-1])/Math.max(.01,at[cursor]-at[cursor-1]))
    let next=lerp(pts[cursor-1],pts[cursor],t)
    let metres=at[pivot]-this.along
    const rejoin=this.missedTurn||this.lastDistance>(drive?28:14)
    if(rejoin){
      next=nearest(p,pts[this.index-1],pts[this.index])
      title='Rejoin route';metres=this.lastDistance;arrow='↥'
    }
    const sign=drive&&!rejoin&&roadCue(this.roadbook,this.along,readableDistance)
    const text=[title,held&&!rejoin&&metres<1?'Now':readableDistance(metres),sign].filter(Boolean).join(' · ')
    return {next,arrow,title,metres,remaining:last-this.along,text,preview:!rejoin&&look<at[pivot]}
  }
}

