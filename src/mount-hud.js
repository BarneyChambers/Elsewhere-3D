import {armedVehicle,mountProfile} from './mount-core.js'
import {clamp,turn} from './geo.js'
import {cap,keyName} from './control-labels.js'
import {esc} from './icons.js'
import {challengeProgress,pursuitNote} from './horde-series.js'

const pct=n=>Math.round(100*clamp(n))
const degrees=r=>Math.round(r*180/Math.PI)
const pad=n=>String(n).padStart(2,'0')
const line=(name,keys)=>'<div>'+name+' '+keys+'</div>'
const keyPair=(a,b)=>cap(a)+' '+cap(b)

export function mountInstruments(g,v){
  const spec=mountProfile(v),m=v.mount,s=g.gunner,air=!!g.pilot
  const heat=pct(m.heat),rack=pct(1-m.cooldown/spec.delay)
  const note=s.until>g.time?esc(s.notice):m.hot?'Cooling':m.ammo===0?'Belt empty':m.ordnance===0?'Rack empty':''
  const primary=air?'Rotary':'Cannon',heavy=air?'Rockets':'Grenades'
  const belt='<div class="belt'+(heat>=80||m.hot?' red':'')+'"><label>'+primary+'</label><strong>'+m.ammo+'</strong>'+
    '<i style="--level:'+heat+'%"></i></div>'
  const pods='<div class="rack"><label>'+heavy+'</label><strong>'+pad(m.ordnance)+'</strong>'+
    '<i style="--level:'+(m.ordnance?rack:0)+'%"></i></div>'
  const report=g.mode==='horde'?g.horde.count+' left':pad(m.kills)+' down'
  const task=air&&g.mode==='horde'&&[challengeProgress(g),pursuitNote(g)].filter(Boolean).join(' · ')
  const ammo='<section class="gunLoad">'+(note?'<div class="gunNotice">'+note+'</div>':'')+
    '<header><b>'+spec.name+' / '+(s.sight?'Optics':'Turret')+'</b><span>'+report+'</span></header>'+
    '<div class="magazines">'+belt+pods+'</div>'+
    (task?'<div class="gunChallenge">'+esc(task)+'</div>':'')+'</section>'
  const hints=line(s.sight?'Leave sight':'Gunner sight',cap('mountSight'))+
    line('Fire','<kbd>LMB</kbd> '+cap('mountFire'))+
    line(air?'Rocket':'Grenade','<kbd>'+(s.sight?'RMB':'MMB')+'</kbd> '+cap('mountHeavy'))+
    line(s.sight&&s.auto?'Next target':'Track infected',cap('mountLock'))+
    (s.sight?line('Zoom',cap('mountZoom')):'')+
    (!v.airborne&&Math.abs(v.v)<=.5?line('Rearm',cap('mountLoad')):'')+
    (air?line('Lift / descend',keyPair('climb','descend'))+line('Hover',cap('taxiReverse'))+
      (v.airborne?line(v.hover?'Cancel landing':'Land',cap('taxi')):line('Get out',cap('disembark'))):
      line('Drive / steer',keyPair('gas','reverse')+' '+keyPair('steerLeft','steerRight'))+
      line('Brake',cap('handbrake'))+line('Get out',cap('exit')))
  return {ammo,hints}
}

const frame='<svg viewBox="-65 -65 130 130" aria-hidden="true"><g fill="none" stroke="currentColor">'+
  '<path d="M-52 0h36m32 0h36M0 -35v20M0 15v19M-35 -4v8M35 -4v8M-25 -3v6M25 -3v6"/>'+
  '<path class="lock" d="M-24 -15v-7h8M16 -22h8v7M-24 15v7h8M16 22h8v-7"/>'+
  '<path class="strike" d="M-15 -15l7 7M15 -15l-7 7M-15 15l7 -7M15 15l-7 -7"/>'+
  '<path class="dropTicks" d="M-4 24h8M-3 31h6M-2 37h4"/>'+
  '<circle r="2" fill="currentColor"/></g></svg>'

function init(el){
  el.innerHTML='<div class="gunGlass"><i></i><i></i><i></i><i></i><div class="scale az"></div>'+
    '<div class="scale el"></div><b class="opticMode"></b></div><div class="gunPoint">'+frame+
    '<span class="gunRange"></span><b class="salvo"></b></div>'
  el.reticle=el.lastElementChild
  el.distance=el.reticle.querySelector('.gunRange')
  el.hit=el.reticle.lastElementChild
  el.mode=el.querySelector('.opticMode')
  el.az=el.querySelector('.az')
  el.el=el.querySelector('.el')
}
function label(node,text){
  if(node.last===text)return
  node.textContent=node.last=text
}

// Move the sight on every rendered frame, including when the text HUD is
// throttled. Chase and nose views show parallax at the actual impact point.
export function drawGunner(el,g,view){
  const v=armedVehicle(g),s=g.gunner
  if(!v?.mount||s?.id!==v.id||!s.point||g.photo||g.rearView){
    if(!el.hidden)el.hidden=true
    return
  }
  if(!el.reticle)init(el)
  if(el.hidden)el.hidden=false
  const m=v.mount,marker=el.reticle,aim=s.point
  const point=s.sight?null:view.project(aim.p,aim.y)
  el.classList.toggle('optic',s.sight)
  marker.hidden=!s.sight&&(!point||point.x<.01||point.x>.99||point.y<.02||point.y>.98)
  if(marker.hidden)return
  marker.style.left=(point?100*point.x:50)+'%'
  marker.style.top=(point?100*point.y:50)+'%'
  let hit
  const traces=g.mountTraces
  if(traces)for(let j=traces.length-1;j>=0;j--){
    const t=traces[j]
    if(g.time-t.time>.48)break
    if(t.vehicle===v.id&&t.hits){hit=t;break}
  }
  const lock=aim.surface==='actor'
  marker.classList.toggle('found',lock)
  marker.classList.toggle('hit',!!hit)
  marker.classList.toggle('kill',!!hit?.kills)
  label(el.hit,hit?.kills?'+'+hit.kills+' DOWN':'')
  label(el.distance,s.limit?'LIMIT':s.slewing?'TRAVERSE':aim.surface==='air'?'—':Math.round(aim.distance)+' M')
  if(s.sight){
    const yaw=degrees(turn(v.yaw,m.yaw)),pitch=degrees(-m.pitch)
    const status=s.auto?s.track?s.track.armoured?'ARMOURED':'TRACK':'SCANNING':'MANUAL'
    const close=s.auto&&!s.track&&s.crowded
    const move=g.pilot?'FLY BACK   /   '+keyName('brake'):'MOVE CLEAR   /   '+keyName('gas')+' '+keyName('reverse')
    label(el.mode,close?move:
      (s.zoom?'3×':'1.5×')+'   /   '+status)
    label(el.az,(yaw>0?'R ':yaw<0?'L ':'')+pad(Math.abs(yaw))+'°')
    label(el.el,(pitch>0?'+':'')+pitch+'°')
  }
}
