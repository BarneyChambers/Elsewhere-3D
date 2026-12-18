import {basis,dist2,dot,normal,sub} from './geo.js'
import {unitAt} from './room-power.js'
import {utilityCutoff} from './household.js'

export const showerReach=1.89,sprayDuration=4.8
// Local dimensions are shared by the handle, the spray and the batched
// metalwork. The raised tray needs an extra 108 mm under the mixer.
export const cubicle={x:.056,wall:-.522,z:-.397,mixer:1.108,arm:-.072,head:2.17,drain:.108}
export const flush={x:0,wall:-.053,z:.052,mixer:1.015,arm:.383,head:2.17,drain:.026}
export const bathtub={...cubicle,x:0,arm:-.083,drain:.117}
export const showerDimensions=f=>f.levelEntry?flush:f.fit?.kind==='bath'?bathtub:cubicle

// Each jet starts at one of these drilled holes. Share the pattern across
// every instance and the dynamic spray, in metres from the centre.
export const nozzles=[8,14,20,26].flatMap(n=>Array.from({length:n},(_,i)=>{
  const angle=i*2*Math.PI/n
  return [Math.cos(angle)*n*.00385,Math.sin(angle)*n*.00385]
}))

export function showerFixture(f,floor,room,id){
  const q=basis(f.p,f.u),{x,z,mixer,arm,head,drain}=showerDimensions(f)
  return {type:'shower',room,id,floor,u:f.u,name:'Run shower',wing:f.wing,
    p:q(x,z),y:floor+mixer,head:q(x,arm),height:head,drain,bath:f.fit?.kind==='bath',levelEntry:!!f.levelEntry}
}

// The solid includes the tray so the walker cannot stand in the screen.
// Test its open front explicitly before ignoring that single obstacle.
// A sensor behind the tiles or on the far side of the glass never counts.
export function reachesShower(g,f){
  if(g.room?.id!==f.room||g.driving||g.air||g.swimming||g.flight||g.seat||g.vault||
    Math.abs(g.y-f.floor)>.29||dist2(g.p,f.p)>showerReach**2)return false
  const d=sub(g.p,f.p),front=dot(d,normal(f.u))
  if(f.wing&&g.room.units&&unitAt(g.room,g.p)?.unit!==f.wing)return false
  if(f.levelEntry){
    if(front<.215||Math.abs(dot(d,f.u))>.751)return false
  }else{
    if(front<.89)return false
    const frame=f.bath?bathtub:cubicle
    const x=frame.x+dot(d,f.u)*(.46-frame.z)/front
    if(x<-.172||x>(f.bath?.326:.398))return false
  }
  return g.space.cast(g.p,g.y+1.2,f.p,f.y,.023,f.id)>.991
}

export const supplied=g=>g.clock<utilityCutoff(g,'water')
export const showerRunning=g=>g.shower&&g.shower.until>g.time&&g.shower.room===g.room?.id&&supplied(g)

export function washSource(g,item){
  if(!g.room||!supplied(g)||g.support||g.descent||g.pilot||g.helm||g.trainTrip)return
  return g.space.nearby(g.p,'fixtures',showerReach,g.room).find(f=>
    f.type==='shower'&&(!item||item===f)&&reachesShower(g,f))
}

export function runShower(g,f){
  g.shower={id:f.id,room:f.room,until:g.time+sprayDuration}
  g.gesture={name:'Interact',length:.73}
  g.sound('pour')
}
