import {clamp,dist,dist2,nearest,sub,heading,turn,lerp,readableDistance,dot,unit} from './geo.js'
import {roadCue} from '../Elsewhere/src/roadbook.js'

// Follow the actual polyline returned by the Elsewhere router. Project onto
// a short moving window, with a full search only on joining or losing a route.
export class Navigation{
  constructor(path,roadbook,upperRoads){
    this.path=path
    this.roadbook=roadbook
    this.at=new Float64Array(path.length)
    for(let i=1;i<path.length;i++)this.at[i]=this.at[i-1]+dist(path[i],path[i-1])
    // Signed steps and this polyline use the same horizontal distances.
    // Label once so overlapping sections cannot steal a projection from
    // the lane actually supporting the car after a reload or a turn.
    if(upperRoads&&roadbook?.steps?.length){
      const steps=roadbook.steps
      this.lanes=[]
      let j=0
      for(let i=1;i<path.length;i++){
        const mid=(this.at[i-1]+this.at[i])/2
        while(j+1<steps.length&&mid>=steps[j].to)j++
        const way=steps[j].way
        if(way===upperRoads.from||way===upperRoads.to)this.lanes[i]=way
      }
    }
    this.index=-1
  }
  project(p,all=false,offLevel=false){
    let best=Infinity,index=1,along=0
    const path=this.path
    all=all||this.index<1
    const left=all?1:Math.max(1,this.index-7),end=all?path.length:Math.min(path.length,this.index+15)
    for(let i=left;i<end;i++){
      if(this.lanes&&!offLevel&&this.lanes[i]!==this.road)continue
      const q=nearest(p,path[i-1],path[i]),d=dist2(q,p)
      if(d>=best)continue
      best=d;index=i;along=this.at[i-1]+dist(path[i-1],q)
    }
    if(this.lanes&&best===Infinity){
      if(!all)return this.project(p,true)
      if(!offLevel)return this.project(p,true,true)
    }
    this.offLevel=offLevel
    if(best>58**2&&!all&&this.lastDistance<58)return this.project(p,true)
    this.lastDistance=Math.sqrt(best);this.index=index;this.along=along
  }
  rampTurn(i){
    const p=this.path
    if(!this.lanes||i<1||i+1>=p.length||this.lanes[i]===this.lanes[i+1])return false
    return dot(unit(sub(p[i],p[i-1])),unit(sub(p[i+1],p[i])))<-.94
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
    this.missedTurn=this.rampTurn(i)?this.lastDistance>14:past>6||this.lastDistance>10
    return true
  }
  guide(p,drive=false,direction,road){
    if(this.lanes&&this.road!==road){
      this.road=road
      this.index=-1
      this.approach=null
    }
    this.project(p)
    this.missedTurn=this.offLevel
    // At the foot of U1 the lower centreline doubles back under the
    // ramp. Reacquire the turn even on a cold start just past the joint.
    const i=this.index-1
    if(drive&&direction&&!this.offLevel&&!this.approach&&this.rampTurn(i)&&
      dot(direction,sub(this.path[i+1],this.path[i]))<0)this.approach={i,previous:p.slice()}
    const held=drive&&!this.offLevel&&this.approach&&this.checkTurn(p,direction)
    const pts=this.path,at=this.at,n=pts.length
    const last=at[n-1]
    let pivot=this.index,arrow='↑',title='Continue'
    for(;pivot<n-1;pivot++){
      const a=heading(sub(pts[pivot],pts[pivot-1])),b=heading(sub(pts[pivot+1],pts[pivot]))
      const t=turn(a,b)
      if(Math.abs(t)>.56&&(at[pivot]>this.along+.95||held&&pivot===this.index)){
        if(drive&&this.rampTurn(pivot)){arrow='↶';title='U-turn'}
        else{arrow=t>0?'↱':'↰';title=t>0?'Right':'Left'}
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
    const text=this.offLevel?'Rejoin U1 at the ramp':
      [title,held&&!rejoin&&metres<1?'Now':readableDistance(metres),sign].filter(Boolean).join(' · ')
    return {next,arrow,title,metres,remaining:last-this.along,text,preview:!rejoin&&look<at[pivot]}
  }
}

