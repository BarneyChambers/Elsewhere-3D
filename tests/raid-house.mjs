import {bounds} from '../src/geo.js'
import {flat} from './fixture.mjs'

// A house with a proper swing door, return walls and a corner window.
// The survivor starts two pavements away, facing the door.
export function house(id='willow/5'){
  const d=flat(),p=[0,-16],u=[1,0],out=[0,1],a=[-.78,-16],b=[.78,-16]
  const ring=[[-6,-16],[-6,-26],[6,-26],[6,-16]],name='12 Willow Court'
  const room={id,p:ring,door:p,u,box:bounds(ring),y:0,top:3,tier:1,name,business:'house',type:'home'}
  d.rooms.push(room)
  d.doors.push({id,p,u,out,y:0,name,kind:'home',tier:1,w:1.56,a,b,tags:{building:'house'}})
  const wall=(a,b,extra)=>d.solids.push({a,b,r:.085,h:2.94,y:0,...extra})
  for(let i=1;i<ring.length;i++)wall(ring[i-1],ring[i])
  wall(ring[0],a)
  wall(b,ring[3],{glazing:{room:id,wall:3,rise:3,y:0,a:b,u,out,levels:[[{x:3,b:.8,w:1.5,h:1.3}]]}})
  wall(a,b,{door:id})
  return d
}
