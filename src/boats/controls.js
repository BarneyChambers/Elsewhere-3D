import {esc} from '../icons.js'
import {keyName} from '../control-labels.js'
import {helmToggles} from '../effort.js'
import {phrase} from '../message-format.js'
import {powerBar} from '../motor-dash.js'
import {currentAt} from '../water-current.js'
import {exitBoat,recoveryTip} from './gameplay.js'

const electric=b=>b.plan.drive==='electric'
const units=b=>electric(b)?' kWh':' L'
const level=b=>b.fuel.toFixed(b.fuel<10?1:0)+units(b)

function service(g,b,repair){
  if(Math.hypot(b.v,b.drift)>.35){
    g.message('Stop before servicing the boat')
    return
  }
  const cell=electric(b)
  const item=repair?'service':cell?'cell':'fuel'
  if(repair?b.hp>=100:b.fuel>=b.plan.fuel){
    g.message(repair?'Hull and engine in good condition':cell?'Battery full':'Fuel tank full')
    return
  }
  if(g.mode!=='explore'){
    if(!g.bag[item]){
      g.message(repair?'Requires a vehicle repair kit':cell?'Requires a battery':'Requires a fuel can')
      return
    }
    g.give(item,-1)
    g.train('drive',repair?3:1)
  }
  if(repair)b.hp=Math.min(100,b.hp+45)
  else b.fuel=Math.min(b.plan.fuel,b.fuel+(cell?6:20))
  b.modified=true
  g.sound(repair?'craft':cell?'light':'pour')
  g.message(repair?'Boat repaired  ·  '+Math.round(b.hp)+'%':(cell?'Battery  ·  ':'Fuel  ·  ')+level(b))
  g.onSave()
}

// DriverInput reports button edges, including when a device reconnects.
// Give leaving priority so a second command cannot reach a player ashore.
export function padHelm(g,pad,emit){
  if(!g.helm||g.dead)return
  if(pad.auto){emit('KeyE');return}
  if(pad.view)emit('KeyV')
  if(g.helmSeat>0)return
  if(pad.horn)emit('KeyQ')
  if(pad.lights)emit('KeyF')
  if(pad.shift)emit('KeyR',pad.shift>0)
}

export function helmKey(g,key,shift=false){
  const b=g.helm
  if(!b||g.dead)return
  if(key==='KeyE'){exitBoat(g);return}
  if(key==='KeyV'){
    if(g.helmView!=null||g.helmSeat>0)g.helmView=!(g.helmView??b.first)
    else b.first=!b.first
    g.camYaw=b.yaw;g.pitch=(g.helmView??b.first)?.032:.196
    return
  }
  if(g.helmSeat>0)return
  if(key==='KeyF'){
    b.lights=!b.lights
    g.sound('light')
    g.message('Navigation lights '+(b.lights?'on':'off'))
  }
  if(key==='KeyQ'&&!(g.nextBoatHorn>g.time)){
    g.nextBoatHorn=g.time+1.24
    const big=b.plan.length>9
    g.horde.report(b.p,big?202:132,4,{vehicle:b.id,y:b.waterY})
    g.sound(big?'airhorn':'horn')
  }
  if(key==='KeyR')service(g,b,shift)
}

const directions=['E','SE','S','SW','W','NW','N','NE']
function waterLabel(g,b){
  const flow=currentAt(g.space,b.p)
  if(flow){
    const knots=Math.hypot(...flow)*3600/1852
    if(knots>=.05){
      const index=Math.round(Math.atan2(flow[1],flow[0])*4/Math.PI)&7
      return 'Current '+directions[index]+' '+knots.toFixed(1)+' kn'
    }
  }
  return b.kind==='sea'?'Open water':b.kind==='river'?'River':'Lake'
}

export function helmHud(g,settings={}){
  const b=g.helm,p=b.plan,crew=g.helmSeat>0,first=g.helmView??b.first
  const speed=Math.hypot(b.v,b.drift)*3600/1852
  const margin=b.depth-p.draft
  const alert=b.grounded||margin<.44||b.hp<31||b.fuel<p.fuel*.1
  const warning=b.waiting?'Charting water ahead':b.grounded?'Blocked · '+recoveryTip(b):
    crew?'Passenger  ·  Leave at a stop':!b.hp?keyName('marineRepair')+' to repair the engine':
    !b.fuel?keyName('marineFuel')+(electric(b)?' to fit a battery':' to add fuel'):
    margin<.44?'Shallows · Slow ahead':null
  const hint=warning||waterLabel(g,b)+
    '  ·  '+(margin>=100?'100+':Math.max(0,margin).toFixed(1))+' m under keel'+(b.lights?'  ·  Lights on':'')
  const state=b.waiting?'Waiting':b.v<-.19?'Astern':b.v>.19?'Ahead':'Stopped'
  const gauge='<div class="dash aircraftDash"><strong>'+speed.toFixed(speed<10?1:0)+'</strong><small>kn'+(!crew&&b.harbour?'<br>Harbour':'')+'</small>'+
    '<section><label class="'+(alert?'alert':'')+'">'+state+'</label>'+
    powerBar(Math.abs(b.throttle))+'</section>'+
    '<div class="dashHealth"><span class="gauge">'+level(b)+'</span>'+
    '<span class="gauge">Hull '+Math.ceil(b.hp)+'%</span></div></div>'
  const mode=helmToggles(settings)
  const keys=g.padHints?[...(crew?[]:[['Throttle','RT / LT'],['Steer','LS'],['Brake','A'],['Hold','B',' for harbour speed'],
    ['Lights','D-pad ↑'],['Horn','LS press'],[electric(b)?'Battery':'Fuel','LB'],['Repair','RB']]),
    ['Look','RS'],['View','Y'],['Leave','X']]:
    [...(crew?[]:[[mode.toggleForward?phrase('helm.toggleAhead','Toggle ahead / hold astern'):'Ahead / astern',keyName('ahead')+' / '+keyName('astern')],
      ['Port / starboard',keyName('port')+' / '+keyName('starboard')],
      [mode.toggleBrake?phrase('helm.toggleBrake','Toggle brake'):'Brake',keyName('boatBrake')],
      mode.toggleWalk?[phrase('helm.toggleHarbour','Toggle harbour speed'),keyName('harbour')]:['Hold',keyName('harbour'),' for harbour speed'],
      ...(mode.toggleRear?[[phrase('helm.toggleRear','Toggle rear view'),keyName('boatRear')]]:[]),
      ['Navigation lights',keyName('navLights')],['Horn',keyName('boatHorn')],
      [electric(b)?'Battery':'Fuel',keyName('marineFuel')],['Repair',keyName('marineRepair')]]),
    [first?'Chase view':'Helm view',keyName('helmView')],['Boat Yard',keyName('motors')],['Leave',keyName('leaveHelm')]]
  const leave=speed<.8&&!warning?'  ·  '+(g.padHints?'X':keyName('leaveHelm'))+' Leave boat':''
  const hints=keys.map(([name,key,suffix=''])=>'<div>'+esc(name)+' <kbd>'+esc(key)+'</kbd>'+suffix+'</div>').join('')
  return {title:p.name+'  ·  '+p.tier,hint:hint+leave,gauge,hints,guide:''}
}
