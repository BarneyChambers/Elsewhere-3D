import {add,dist,dist2,dot,heading,lerp,sub} from '../geo.js'
import {depthAt} from '../swim.js'

// A quay section owns both the visible rescue ladder and this exact rung
// plane. A fixture may reach across a tile edge. Never infer one from a wall.
const radius=.33,handHeight=1.78
export const holdPoint=ladder=>add(ladder.p,ladder.u,-.4)
// Step far enough to leave both heels clear of the raised capstone.
const landing=ladder=>add(ladder.p,ladder.u,1.02)

export function nearbyLadders(space,p,limit){
  const near=[]
  for(const sector of space.sectors.values()){
    if(!sector.quayLadders)continue
    for(const ladder of sector.quayLadders)if(dist2(p,ladder.p)<=limit**2)near.push(ladder)
  }
  return near.sort((a,b)=>dist2(a.p,p)-dist2(b.p,p))
}

function clear(space,p,y,head){
  const base=Math.max(y,y<0?space.bedHeight(p)??y:y)
  return space.get(p)&&!space.room(p,y)&&!space.solid(p,base,radius,head-base)&&
    space.ceiling(p,y,radius)>=head
}

// Check the whole pull and step across. A vehicle, low bridge or unloaded
// pavement behind the top rail must all prevent a climb. The wall stops
// below the lip. Nothing is ignored when checking the landing.
export function ladderLanding(s,fixture,ref){
  const {p,top}=fixture
  if(!s.sectors.get(fixture.sector)?.quayLadders?.includes(fixture))return
  const here=holdPoint(fixture),land=landing(fixture)
  if(!s.get(p)||!s.get(here)||!s.get(land)||!s.water(here,ref)||s.water(land,top)||
     Math.abs(s.ground(land,top)-top)>.08)return
  const y=s.ground(here,ref)-depthAt(s,here,ref)*.89,head=top+handHeight+.09
  if(top-y<.1||top-y>3.46||!clear(s,here,y,head))return
  for(let i=0;i<=11;i++)if(!clear(s,lerp(here,land,i/11),top,head))return
  return {here,land,y}
}

function approach(g,fixture){
  const {p,u,top}=fixture,offset=sub(p,g.p),ahead=dot(offset,u)
  if(ahead<.14||ahead>.92||Math.abs(offset[0]*u[1]-offset[1]*u[0])>.54)return
  const s=g.space,high=top-g.y
  if(high<.08||high>3.5||!s.water(g.p,g.y))return
  const end=ladderLanding(s,fixture,g.y)
  if(!end)return
  const {here,land}=end
  if(dist2(s.move(g.p,sub(here,g.p),g.y,radius,handHeight),here)>1e-6)return
  for(let i=1;i<=5;i++){
    const q=lerp(g.p,here,i/5)
    if(!s.water(q,g.y)||!clear(s,q,g.y,g.y+handHeight))return
  }
  return {kind:'ladder',fixture,start:g.p.slice(),y:g.y,land,ledge:p,top,floor:top,high,
    u,heading:heading(u),step:dist(g.p,here),front:ahead,length:dist(g.p,land),
    duration:1.14+.62*high,progress:0}
}

export function planLadder(g){
  if(!g.swimming||g.vault||g.air||g.room||g.driving||g.seat||g.support||g.helm||g.dead||
     g.evading||g.interaction||g.board||g.descent||g.flight||g.glasses||g.stagger>.18||
     g.passenger||g.trainTrip||g.focus||g.placement||g.attack||g.reload||g.pilot)return
  for(const sector of g.space.sectors.values()){
    if(!sector.quayLadders)continue
    for(const fixture of sector.quayLadders){
      if(dist2(g.p,fixture.p)>1.15**2)continue
      const plan=approach(g,fixture)
      if(plan)return plan
    }
  }
}
