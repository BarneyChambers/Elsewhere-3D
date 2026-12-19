import {clamp,dist,heading,sub,turn} from './geo.js'

const title={warn:'Raiders · Back away',hostile:'Raiders · Take cover',safe:'Out of danger',
  clear:'Holdout cleared',chase:'Getaway · Horde approaching'}

export function raidBeacon(g){
  const n=g.raids?.notice
  if(!n||n.until<=g.time||g.photo||g.dead||g.flight||g.trainTrip)return null
  if(n.phase==='chase'&&g.traffic){
    for(const v of g.traffic.cars.values())if(v.getaway)return v.p
    // The player took the car, its driver died, or the pursuit left view.
    // Never point back to the lane where the car originally entered.
    return null
  }
  return n.p
}

function change(node,key,value){
  if(node[key]!==value)node[key]=value
}

// Only new dialogue goes to the live region. Bearing, countdown and
// distance can update independently without repeating the shout aloud.
export function drawRaidAlert(g,get){
  const el=get('raidAlert')
  if(!el)return
  const p=raidBeacon(g)
  change(el,'hidden',!p)
  if(!p)return
  const n=g.raids.notice
  change(el.dataset,'phase',n.phase)
  change(get('raidTitle'),'textContent',title[n.phase])
  change(get('raidText'),'textContent',n.text)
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
