import {dist,heading,readableDistance,sub} from './geo.js'
import {phrase} from './message-format.js'

// Both the north-up field map and the rotating compass describe bearings
// in world coordinates.
const names=[
  ()=>phrase('map.north','north'),()=>phrase('map.northEast','north east'),
  ()=>phrase('map.east','east'),()=>phrase('map.southEast','south east'),
  ()=>phrase('map.south','south'),()=>phrase('map.southWest','south west'),
  ()=>phrase('map.west','west'),()=>phrase('map.northWest','north west')
]
const sector=angle=>Math.round(angle*4/Math.PI)&7
export const facingText=yaw=>phrase('map.facing','Facing {heading}',{heading:names[sector(yaw)]()})

// A traced walk pins the same stop explicitly. Any other pin or a turn
// keeps priority. Two landings can share an exact position on the map.
export const meetingPin=(g,goal)=>goal.kind==='reunion'&&!!goal.p&&Number.isFinite(goal.y)&&
  !g.directions&&(!g.marker||dist(g.marker,goal.p)<.01)
export const floorCue=(g,site)=>Math.abs(site.y-g.y)>1.26?
  (site.y>g.y?phrase('map.above','Above'):phrase('map.below','Below')):''

export function relativePlace(origin,p){
  const metres=dist(origin,p)
  return metres<.5?phrase('map.here','Here'):phrase('map.relative','{distance} {heading}',{
    distance:readableDistance(metres),heading:names[sector(heading(sub(p,origin)))]()})
}

// The canvas is discoverable when reading the HUD, never a live region.
// Distance can change along the same bearing without a single pixel of
// the ribbon changing. Compare the spoken values separately from paint.
export function describeCompass(canvas,previous,g,goal,destination,bearing){
  if(!canvas.setAttribute)return
  const face=sector(g.camYaw)
  const target=destination?sector(bearing):null
  const preview=g.directions?.next&&g.directions.preview&&Number.isFinite(g.directions.remaining)
  const metres=preview?Math.round(g.directions.remaining):destination?Math.round(dist(g.p,destination)):null
  const kind=preview?'preview':g.directions?.next?'route':meetingPin(g,goal)?'meeting':g.marker?'marker':
    goal.escapeLane?'opening':goal.p?'objective':''
  const level=kind==='meeting'&&floorCue(g,goal)
  const title=kind==='meeting'&&goal.title
  const radio=goal.dial&&goal.hint
  const cue=previous.cue
  if(cue&&cue.face===face&&cue.target===target&&cue.metres===metres&&cue.kind===kind&&cue.radio===radio&&
    cue.level===level&&cue.title===title)return
  const parts=[facingText(g.camYaw)]
  if(preview){
    // The fixed look-ahead point is a direction, never the next turn.
    parts.push(phrase('map.pathBearing','Route {heading} · {distance} remaining',{
      heading:names[target](),distance:readableDistance(metres)}))
  }else if(kind==='opening'){
    // The surveyed lane extends beyond the actual escape radius.
    parts.push('Opening · '+names[target]())
  }else if(kind==='meeting'){
    parts.push(title)
    if(level)parts.push(level)
    if(!level||metres>0)parts.push(relativePlace(g.p,destination))
  }else if(destination){
    const distance=relativePlace(g.p,destination)
    parts.push(kind==='route'?phrase('map.course','Route guide · {distance}',{distance}):
      kind==='marker'?phrase('map.pinBearing','Waypoint · {distance}',{distance}):
        phrase('map.goalBearing','Objective · {distance}',{distance}))
  }
  if(radio)parts.push(radio)
  const label=parts.join(' · ')
  if(cue?.label!==label)canvas.setAttribute('aria-label',label)
  previous.cue={face,target,metres,kind,radio,label,level,title}
}
