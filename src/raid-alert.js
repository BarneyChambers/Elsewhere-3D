import {clamp,dist,heading,sub,turn} from './geo.js'

const title={warn:'Raiders · Back away',hostile:'Raiders · Take cover',safe:'Raiders · Standing down',
  clear:'Holdout cleared',chase:'Getaway · Horde approaching'}

const away=g=>g.photo||g.dead||g.flight||g.trainTrip

function signal(g){
  const n=g.raids?.notice
  if(!n||n.until<=g.time||away(g))return null
  if(n.phase==='chase'&&g.traffic){
    for(const v of g.traffic.cars.values())if(v.getaway)return v
    // The player took the car, its driver died, or the pursuit left view.
    // Never point back to the lane where the car originally entered.
    return null
  }
  return n
}

export function raidBeacon(g){return signal(g)?.p??null}

function change(node,key,value){
  if(node[key]!==value)node[key]=value
}

// Perception is private to the local player. It never supplies a bearing
// or beacon. Quantise the arc and its accessible value together, without
// writing every frame or interrupting the spoken warning.
function glimpse(g,node,notice){
  if(!node)return
  const trace=g.raids?.glance
  const visible=!notice&&trace&&Number.isFinite(trace.until)&&trace.until>g.time&&
    Number.isFinite(trace.amount)&&trace.amount>0&&trace.amount<1&&g.crouch&&!g.torch&&
    !away(g)&&!g.glasses&&!g.board&&!g.driving&&!g.passenger&&!g.helm&&!g.pilot&&!g.seat&&
    !g.firstVisit&&!g.paused&&g.raidActive!==false&&g.raids.enabled!==false
  if(visible){
    const value=String(Math.ceil(trace.amount*6))
    if(node.getAttribute('aria-valuenow')!==value)node.setAttribute('aria-valuenow',value)
  }
  change(node,'hidden',!visible)
}

// Only new dialogue goes to the live region. Bearing, countdown and
// distance can update independently without repeating the shout aloud.
export function drawRaidAlert(g,get){
  const el=get('raidAlert')
  if(!el)return
  const source=signal(g),p=source?.p
  glimpse(g,get('raidGlance'),p)
  change(el,'hidden',!p)
  if(!p)return
  const n=g.raids.notice
  change(el.dataset,'phase',n.phase)
  change(get('raidTitle'),'textContent',title[n.phase])
  const steal=source.getaway&&source.signal===2&&Math.abs(source.v)<=4&&
    !g.driving&&!g.pilot&&!g.helm&&!g.room&&!g.passenger
  change(get('raidText'),'textContent',steal?'Get to the driver’s door to steal the car.':n.text)
  const angle=Math.round(180/Math.PI*turn(g.camYaw,heading(sub(p,g.p))))
  change(get('raidBearing').style,'transform','rotate('+angle+'deg)')
  change(get('raidDistance'),'textContent',Math.round(dist(p,g.p))+' m')
  if(n.phase==='warn'){
    const left=Math.max(0,n.end-g.time)
    const fraction=clamp(left/Math.max(.01,n.end-n.since))
    change(get('raidMeter').style,'transform','scaleX('+Math.round(fraction*100)/100+')')
    change(get('raidClock'),'textContent',Math.ceil(left)+'s')
  }
}
