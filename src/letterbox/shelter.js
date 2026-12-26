import {keyName} from '../control-labels.js'
import {add,dist2} from '../geo.js'
import {button,esc,identifier} from '../icons.js'
import {phrase} from '../message-format.js'
import {approach} from '../neighbourhood/streets.js'
import {project} from '../outlook/projection.js'
import {weatherGuide} from '../weather-guide.js'
import {elevation,relative} from './chart.js'
import {traceTrail} from './route.js'
import {outside} from './sites.js'

const enabled=g=>g.mode==='survival'&&outside(g)
const current=(g,cover)=>cover?.revision===(g.trailBoxes?.revision||0)&&dist2(g.p,cover.p)<2**2

// Use the indoor story's two-sided threshold test. A porch alone
// stops rain but doesn't promise a heated interior. Avoid stairs down
// to a platform, upper floors, boarded doors and gates into courtyards.
function interior(s,d){
  if(!d?.out||d.metro||d.level||d.locked)return
  const site=approach(s,d)
  if(!site)return
  const inside=add(d.p,d.out,-.87),room=s.room(inside,d.y)
  if(!room||room.level||s.water(inside,d.y))return
  return {site,name:room.name||d.name||phrase('box.room','Ground floor')}
}

export function seekCover(g){
  if(!enabled(g))return
  const s=g.space,doors=s.nearby(g.p,'doors',152)
  const result={p:g.p.slice(),revision:g.trailBoxes?.revision||0}
  doors.sort((a,b)=>dist2(a.p,g.p)-dist2(b.p,g.p)||String(a.id).localeCompare(String(b.id)))
  let attempts=0
  for(const door of doors.slice(0,56)){
    const next=interior(s,door)
    if(!next)continue
    const trace=traceTrail(g,next.site,155,980,true)
    if(trace)return {...result,...next,trace,door:door.id}
    if(++attempts>=5)break
  }
  return result
}

export function markCover(app,view){
  const g=app.game,c=view.cover
  if(!enabled(g)||!current(g,c)||!c.site)return false
  const d=g.space.nearby(c.site.p,'doors',1.4).find(d=>d.id===c.door)
  const next=interior(g.space,d)
  if(!next||!traceTrail(g,next.site,155,980,true))return false
  g.marker=next.site.p.slice()
  g.route=g.directions=null
  app.show('map')
  return true
}

function details(g,c){
  const door=c.site?`<div class="boxLead"><b>${identifier(c.name)}</b> · ${esc(relative(g.p,c.site.p))}
    ${elevation(c.trace)}
    <p>${esc(phrase('box.inside','Face the door and press {use}. Check for danger before entering.',{use:keyName('use')}))}</p>
    ${button('boxLead:cover',phrase('box.door','Map entrance'),'pin')}</div>`:
    '<p>'+esc(phrase('box.noDoor','No clear walk to an indoor entrance nearby. Check your camp supplies before continuing.'))+'</p>'
  const gear=g.bag.fire?esc(phrase('box.fire','You have a campfire. Place it on dry ground to warm up.')):
    g.bag.coat&&g.equip.body!=='coat'?esc(phrase('box.coat','Your pack holds an insulated coat. Put it on to keep warm.')):
      g.bag.brew?esc(phrase('box.brew','You have camp coffee for warmth and energy.')):
        g.bag.bedroll?esc(phrase('box.roll','You have a bedroll. Find warmth and check for danger before sleeping.')):''
  return `<div class="boxCover" tabindex="-1">${weatherGuide(g)}${door}${gear?'<p>'+gear+'</p>':''}
    ${button('group:Condition',phrase('box.conditionLink','Review Condition'),'journal')}</div>`
}

export function conditions(g,view){
  if(!enabled(g))return ''
  const forecast=project(g,90,'outside')
  if(!forecast)return ''
  const {rows,last,damage,failed}=forecast,v=last.values
  const line=failed?esc(phrase('box.exposure','Exposure or injuries could be fatal within 90 minutes. Check Condition before setting out.')):
    esc(phrase('box.condition','{temp}°C now · After 90 minutes outdoors here · Warmth {warmth}% · Energy {energy}% · Water {water}%',
      {temp:Math.round(rows[0].degrees),warmth:Math.round(v.warmth),energy:Math.round(v.energy),water:Math.round(v.water)}))
  const hint=damage||forecast.low<20?esc(phrase('box.risk','Find cover or a fire. Check Condition before a long walk.')):
    v.water<25?esc(phrase('box.water','Carry water before leaving this stop.')):
      v.energy<25?esc(phrase('box.rest','Walking restores energy. Camp coffee works faster.')):''
  const c=current(g,view.cover)&&view.cover
  const label=c?phrase('box.fold','Fold weather report'):phrase('box.cover','Check weather & shelter')
  return `<div class="boxWeather"><div class="boxForecast"><div><small>${line}</small>${!failed&&hint?'<b>'+hint+'</b>':''}</div>
    ${button('boxScout:cover',label,'rain')}</div>${c?details(g,c):''}</div>`
}
