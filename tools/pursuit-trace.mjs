// Development only. Take one reading after each simulation step. Never
// request a path here, which could evict a real clue or spend its budget.
import {dist,dist2} from '../src/geo.js'
import {heightOf} from '../src/injury.js'
import {sightSubject} from '../src/horde.js'
import {hearingEvidence} from '../src/infected-hearing.js'
import {contact} from '../src/infected-motion.js'
import {swipeRate,plantAt,recoverAt} from '../src/infected-commitment.js'

function clue(g,z,floor){
  if(z.hp<=0)return {kind:'dead'}
  if(!(z.force||z.alert>0||z.flight))return {kind:'idle'}
  if(z.search)return {kind:'search',p:z.search.slice(),y:z.memoryY??floor}
  if(z.memory)return {kind:z.decoy?'lure':z.see?'sight':sightSubject(g,z)||'memory',p:z.memory.slice(),y:z.memoryY??floor}
  if(z.rally)return {kind:'rally',p:z.rally.slice(),y:z.rallyY??floor}
  return {kind:'home',p:z.home.slice(),y:floor}
}

function street(h,z,target){
  const flow=h.flow,cell=flow.index(z.p)
  if(cell<0)return {kind:'outside',cost:null,blocked:[]}
  const blocked=[]
  const [x,y]=flow.position(cell)
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    const p=[x+i,y+j],k=flow.index(p)
    if(k>=0&&flow.wall[k])blocked.push(p)
  }
  const goal=target.p?flow.index(target.p):-1
  const field=goal<0?null:goal===flow.target?flow:flow.trails?.find(f=>f.target===goal)
  const cost=field?.cost[cell]
  const kind=!field?'untracked':flow.wall[cell]?'wall':cost===65535?'unreached':'street'
  return {kind,cost:kind==='street'?cost:null,blocked}
}

function station(g,z,target){
  const f=target.p&&g.horde.stationFields?.find(f=>f.version===g.navVersion&&
    Math.abs(f.queue[0].y-target.y)<1.3&&dist2(f.origin,target.p)<3.6**2)
  const blocked=[]
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    const p=[z.p[0]+i*.6,z.p[1]+j*.6]
    const floor=g.space.metro(p,z.floorY)
    if(!floor||Math.abs(floor.y-z.floorY)>.56||g.space.solid(p,floor.y,.313,1.6))blocked.push(p)
  }
  let cell=f&&f.find(Math.round((z.p[0]-f.origin[0])/.6),Math.round((z.p[1]-f.origin[1])/.6),z.floorY)
  if(!cell)return {kind:f?'unreached':'untracked',cost:null,blocked}
  let cost=0
  while(cell.next){cell=cell.next;cost++}
  return {kind:'station',cost,blocked}
}

// Keep the last samples in order. The movement timer uses net progress
// outside a small circle so a two-step oscillation is still visible even
// when the controller's shorter collision timer keeps resetting.
export class PursuitTrace{
  constructor(id,limit=1800){
    if(typeof id!=='string'||!id)throw Error('Select one infected ID')
    if(!Number.isInteger(limit)||limit<1||limit>18000)throw Error('Trace capacity must be 1 to 18000')
    this.id=id;this.limit=limit;this.rows=[];this.dropped=0
  }
  sample(g){
    const z=g.enemies.find(actor=>actor.id===this.id)
    const tick=g.horde.tick,at=g.time
    if(!this.source)this.source={seed:g.seed,nonce:g.nonce,mode:g.mode,id:this.id}
    if(this.source.seed!==g.seed||this.source.nonce!==g.nonce||this.source.mode!==g.mode)throw Error('Trace belongs to a different world')
    const row={tick,at,present:!!z}
    if(z){
      const p=z.p.slice(),y=z.floorY??g.space.height(p),target=clue(g,z,y)
      const path=z.metro?station(g,z,target):street(g.horde,z,target)
      const distance=target.p?Math.hypot(dist(p,target.p),target.y-y):null
      const moving=distance>1.6&&z.attack<=0&&z.stagger<=0&&!z.ragdoll&&!z.vault&&!z.ingress
      const mark=this.anchor
      if(!moving)this.anchor=null
      else if(!mark||at<mark.at||mark.nav!==g.navVersion||dist2(mark.p,p)>.35**2||Math.abs(mark.y-y)>.3||
          mark.target.kind!==target.kind||dist2(mark.target.p,target.p)>1)this.anchor={at,p,y,target,nav:g.navVersion}
      const stalled=this.anchor?at-this.anchor.at:0
      const heard=hearingEvidence(z)
      if(heard)row.heard=heard
      // No live seat, door or body references. A prospective glance is
      // distinct from a confirmed observation and from a sound bearing.
      if(z.focus)row.focus={p:z.focus.p.slice(),y:z.focus.y,amount:z.focus.amount,age:at-z.focus.at}
      if(z.notice)row.glance={bearing:z.notice.bearing,remaining:Math.max(0,z.notice.duration-z.notice.age)}
      if(z.observedAt!=null)row.seenAgo=at-z.observedAt
      if(z.paneSight!=null)row.paneAgo=at-z.paneSight
      if(z.runMetres)row.runMetres=z.runMetres
      if(z.strideClue)row.stride=z.strideClue.slice()
      if(z.peek)row.peek=z.peek.slice()
      if(z.doorClue)row.door=z.doorClue.p.slice()
      if(z.attack>0){
        const untilContact=(z.attack-(1-contact))/swipeRate
        const phase=z.attack>plantAt?'track':untilContact>0?'plant':z.attack>recoverAt?'rake':'recover'
        row.swing={phase,untilContact,number:z.wind,speed:z.swingSpeed||0}
      }
      Object.assign(row,{p,y,yaw:z.yaw,target,distance,visible:z.see,
        clear:g.space.cast(z.p,y+heightOf(z)+.1,g.p,g.y+(g.crouch?.84:1.16),.069,g.driving)>=.999,
        alert:z.alert,attack:z.attack,speed:z.speed,stuck:z.stuck,stalled,
        nav:g.navVersion,path,reachableStall:stalled>=1&&path.cost!=null})
    }else this.anchor=null
    if(this.rows.length<this.limit)this.rows.push(row)
    else this.rows[this.dropped++%this.limit]=row
    return row
  }
  report(){
    const head=this.dropped%this.limit
    return {...this.source,dropped:this.dropped,samples:this.rows.slice(head).concat(this.rows.slice(0,head))}
  }
}
