import {dist,turn} from '../geo.js'
import {keyName} from '../key-bindings.js'
import {phrase} from '../message-format.js'
import {bankPlan,bankPlans,bankRange,bankStroke,shoalPlan,swimmingFree,towardEntry} from './routes.js'
import {onFoot} from './footing.js'
import {planLadder} from './ladders.js'

// Local steering only. Like a held movement preference it belongs to one
// input frame. Pausing, losing focus or replacing the survivor discards it.
const guides=new WeakMap(),previews=new WeakMap(),entries=new WeakMap()
export const bankGuide=g=>guides.get(g)

// Keep one observed footstep for this swim only. A jump, drive, long
// interruption or discontinuous correction breaks the chain. Resuming a
// save already in water never invents a shore. No per-frame trail array.
function noteEntry(g){
  let last=entries.get(g)
  if(!onFoot(g)||g.air||g.room){
    if(last)entries.delete(g)
    return
  }
  if(!last){
    if(g.swimming)return
    entries.set(g,last={})
  }
  const gap=Math.hypot(last.x-g.p[0],last.z-g.p[1])
  if(!g.swimming||!(gap<.85&&g.time>=last.at&&g.time-last.at<.35))last.entry=null
  else if(!last.wet&&gap>1e-6){
    const p=[last.x,last.z],s=g.space
    if(s.get(p)&&!s.water(p,last.y)&&Math.abs(s.ground(g.p,g.y)-last.y)<.55)
      last.entry={p,y:last.y}
  }
  last.x=g.p[0];last.z=g.p[1];last.y=g.y;last.at=g.time;last.wet=g.swimming
}

const unavailable=()=>phrase('shore.unavailable','No clear bank found within {range} m. Check soundings in {key} Condition.',
  {range:bankRange,key:keyName('journal')})

function cancel(app){
  const guide=guides.get(app.game)
  if(!guide)return
  guides.delete(app.game)
  const i=app.input
  if(guide.input!==i)return
  // End a latched or touch stroke on arrival. A physically held direction
  // remains the player's own input throughout.
  if(i.effort?.on.delete('forward')||guide.pointer!=null)i.w=!app.settings.toggleForward&&app.keys.has('KeyW')
}

function face(app,route){
  const g=app.game,stroke=bankStroke(g,route)
  if(!stroke||!app.playing)return false
  g.camYaw+=turn(g.camYaw,stroke.yaw)
  guides.set(g,{route,input:app.input,yaw:g.camYaw,pitch:g.pitch,stroke,at:g.time,
    best:stroke.remaining,since:g.time})
  return true
}

// No repeat binding, motion latch, attack, interaction or queued leap
// can accidentally turn into a request to turn the camera on entering water.
export function sightBank(app){
  const g=app.game,i=app.input
  if(!app.playing||!swimmingFree(g)||g.vaultHint||i.jump||i.hit||i.tap||i.shove||i.primary||
    !g.space.water(g.p,g.y))return false
  const guide=guides.get(g)
  if(guide?.input===i&&!guide.arrived){
    cancel(app)
    return true
  }
  if(planLadder(g)){
    cancel(app)
    if(g.stamina<18){
      g.message(phrase('shore.tired','Catch your breath · Climbing takes 18 stamina.'),3)
      return true
    }
    return false
  }
  if(guide?.input===i){
    cancel(app)
    return true
  }
  if(i.effort?.on.has('forward')||['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].some(k=>app.keys.has(k)))return false
  if(!face(app,bankPlan(g)))g.message(unavailable(),4)
  return true
}

// A desk choice refers to a particular bank, never to the current index
// in a new search. The world can move under an open co-op journal.
export function bankChoices(g){
  const routes=bankPlans(g)
  if(!routes.length){
    const lead=shoalPlan(g)||towardEntry(g,entries.get(g)?.entry)
    if(lead)routes.push(lead)
  }
  const options=routes.map(route=>{
    const key='pick'+route.p.map(v=>Math.round(v*10)).join('_')
    return {key,route,stroke:bankStroke(g,route)}
  }).filter(q=>q.stroke)
  previews.set(g,options)
  return options
}

export function shoreCommand(app,key,panel){
  const g=app.game
  if(!g)return
  if(app.playing){
    if(key==='off')cancel(app)
    else if(key==='climb'&&swimmingFree(g)&&planLadder(g)&&!app.input.hit&&!app.input.tap&&
      !app.input.shove&&!app.input.primary&&!sightBank(app))app.input.jump=true
    else if(key==='open'&&g.swimming)app.show('journal',{group:'Condition'})
    else if(key==='face'&&guides.get(g)?.input!==app.input)sightBank(app)
    return
  }
  if(app.panelId!=='journal'||(app.group||'Condition')!=='Condition'||app.data?.shift)return
  const old=previews.get(g)?.find(q=>q.key===key)?.route
  if(!old)return
  const next=bankChoices(g).find(({route:r})=>!!old.shoal===!!r.shoal&&!!old.entry===!!r.entry&&old.ladder===r.ladder&&
    dist(old.p,r.p)<1.4&&Math.abs(turn(old.bearing,r.bearing))<.42)
  if(!next||dist(old.points[0],g.p)>1.4){
    app.data={...app.data,shoreChanged:true}
    panel(app)
    return
  }
  previews.delete(g)
  app.resume()
  if(app.game===g&&app.playing&&!face(app,next.route))g.message(unavailable(),4)
}

export function steerBank(app,dt){
  const g=app.game,i=app.input,guide=guides.get(g)
  noteEntry(g)
  if(!guide)return
  if(!app.playing||guide.input!==i||!swimmingFree(g)||i.jump||i.hit||
    i.a||i.d||i.s||Math.abs(g.camYaw-guide.yaw)>.00001||Math.abs(g.pitch-guide.pitch)>.00001){
    cancel(app)
    return
  }
  const touch=guide.pointer!=null
  // Stop the approach beside the ladder. Release a held forward key
  // to resume free swimming. The climb always takes its own action.
  if(guide.route.ladder&&dist(g.p,guide.route.p)<.38&&planLadder(g)){
    guide.arrived=true
    if(!touch&&!i.w||i.effort?.on.has('forward'))cancel(app)
    i.w=false
    return
  }
  if(guide.arrived){cancel(app);return}
  if(!i.w&&!touch){
    if(g.time-guide.at>10){cancel(app);return}
    if(g.time-(guide.checked??guide.at)>.2){
      const live=bankStroke(g,guide.route)
      if(!live){cancel(app);return}
      guide.stroke=live;guide.checked=g.time
    }
    guide.since=g.time
    return
  }
  const stroke=bankStroke(g,guide.route,true)
  if(!stroke||g.time-guide.since>1.6){
    const lead=guide.route.wetEnd&&dist(g.p,guide.route.p)<.65
    cancel(app)
    g.message(lead?phrase('shore.soundAgain','Still in water · Check again in {key} Condition.',{key:keyName('journal')}):
      phrase('shore.changed','Course changed · Stop and sight a bank again.'),3)
    return
  }
  if(stroke.remaining<guide.best-.14){
    guide.best=stroke.remaining
    guide.since=g.time
  }
  // Aim only while expressly stroking forward. Manual look, a sidestep
  // or an action releases guidance before the next network input sample.
  const change=turn(g.camYaw,stroke.yaw),limit=3*dt
  g.camYaw+=Math.max(-limit,Math.min(limit,change))
  guide.yaw=g.camYaw
  guide.at=g.time
  guide.stroke=stroke
  if(touch)i.w=true
}

// Capture on the persistent HUD. Prompt contents change as metres tick
// down, so capturing on the replaceable button would lose the release.
export function bindBankHold(app,host){
  let stroke=false
  host.addEventListener('pointerdown',event=>{
    if(event.isPrimary===false)return
    stroke=false
    if(!app.playing||event.button!==0||!event.target.closest?.('[data-bank-hold]'))return
    const guide=guides.get(app.game)
    if(!guide||guide.input!==app.input||guide.pointer!=null)return
    event.preventDefault()
    stroke=true
    host.setPointerCapture(event.pointerId)
    guide.pointer=event.pointerId
  })
  const release=event=>{
    const guide=guides.get(app.game)
    if(guide&&guide.pointer!=null&&guide.pointer===event.pointerId)guide.pointer=null
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(type,release)
  // Some touch browsers retarget the compatibility click after release
  // to whatever replaced the stroke button. A real second press has its
  // own pointerdown. Keyboard and accessibility clicks have detail zero.
  host.addEventListener('click',event=>{
    if(!stroke||!event.detail)return
    stroke=false
    event.preventDefault()
    event.stopPropagation()
  },true)
}
