import {nightWatch,watchSeconds,NIGHT_POPULATION} from './night-watch.js'
import {coveringLight,isLamp} from './camp-light.js'
import {keyName} from './control-labels.js'
import {pad2} from './geo.js'

// Clock readings are always authoritative. Only the brief reveal and the
// last cue played belong to this screen. A load, clock correction or long
// journey must never replay the intervening count.
const screens=new WeakMap()
export const watchTime=s=>pad2(Math.floor(s/60))+':'+pad2(s%60)

function observe(g,watch,seconds){
  let state=screens.get(g)
  if(!state){
    state={until:0}
    screens.set(g,state)
  }else{
    const continuous=g.clock>=state.clock&&g.clock-state.clock<3
    if(!continuous)state.until=0
    else if(state.night!==watch.night){
      state.until=g.time+4.6
      g.sound(watch.night?'nightfall':'daybreak')
    }else if(!watch.night&&seconds<state.seconds){
      if(seconds===60||seconds===10)g.sound('duskBell')
      if(seconds<=5)g.sound('duskTick')
    }
  }
  state.night=watch.night
  state.seconds=seconds
  state.clock=g.clock
  return g.time<state.until
}

function watchHint(g,night,urgent,lit){
  if(lit)return 'In the light · No new spawns'
  if(night||!urgent)return ''
  if(g.driving||g.passenger)return 'Find shelter'
  if(isLamp(g.placement?.type))return g.placement.type==='lantern'?'Place your lantern':'Place your light'
  if(g.room&&!g.bag.lantern)return 'Secure the doors and windows'
  return (g.room?'Secure the door':'Get indoors')+' · '+keyName('lantern')+' for light'
}

const change=(el,field,value)=>{if(el[field]!==value)el[field]=value}
// A caption can wrap and the compass shifts right at high HUD zoom.
// Reuse the visible rectangles between layout changes. Panning the
// camera must never trigger a synchronous measurement on each frame.
const layouts=new WeakMap()
function trackLayout(el){
  const doc=el.ownerDocument,Observer=doc?.defaultView?.ResizeObserver
  const layout={}
  layouts.set(el,layout)
  if(Observer){
    const captions=doc.getElementById('soundCaptions')
    const observer=new Observer(()=>{
      layout.watch=el.getBoundingClientRect()
      layout.captions=captions.getBoundingClientRect()
    })
    for(const node of [el,captions,el.parentElement,doc.getElementById('hud')])observer.observe(node)
  }
  return layout
}

export function watchClearance(el,x,scale,width,height){
  if(el.hidden||!height||!width)return 0
  const layout=layouts.get(el)||trackLayout(el)
  if(layout.watch?.height){
    const edge=44*scale,centre=x*width
    const bottom=r=>r.height&&centre>=r.left-edge&&centre<=r.right+edge?r.bottom:0
    const space=Math.max(bottom(layout.watch),bottom(layout.captions))
    return space?(space+27*scale)/height:0
  }
  // First paint, or a browser without ResizeObserver.
  const w=width/scale,h=height/scale
  if(Math.abs(x-.5)*w>Math.min(225,w*.19+40))return 0
  const extra=el.dataset.lit==='true'||el.dataset.sky==='dusk'||el.dataset.sky==='last'||el.dataset.reveal==='true'
  const line=h<=440?84:w<=490?187:67+Math.min(104,Math.max(68,w*.055))
  return Math.min(.36,.04+(line+(extra&&h>440?32:0))/h)
}

export function drawWatch(g,get,visible){
  const el=get('nightWatch')
  const watch=nightWatch(g)
  const active=watch&&!g.benchmark&&!g.trainTrip&&!g.dead&&!g.flight&&!g.photo&&!g.pilot&&!g.glasses
  change(el,'hidden',!active||!visible)
  if(!active){
    screens.delete(g)
    return
  }
  const {night,end,start}=watch,seconds=watchSeconds(g,watch)
  const reveal=observe(g,watch,seconds)
  if(!visible)return
  const urgent=!night&&seconds<=60,final=urgent&&seconds<=10
  const lit=!reveal&&!!coveringLight(g)
  const hint=reveal?(night?NIGHT_POPULATION+'× infected · Runners loose':'The streets are thinning'):
    watchHint(g,night,urgent,lit)
  const label=night?'Dawn in':'Nightfall in'
  const title=reveal?(night?'Nightfall':'Daybreak'):''
  change(el.dataset,'sky',night?'night':final?'last':urgent?'dusk':'day')
  change(el.dataset,'lit',String(lit))
  change(el.dataset,'reveal',String(reveal))
  change(get('watchSun').style,'transform','translateY('+(final?(10-seconds)*1.4:0)+'px)')
  change(get('watchLabel'),'textContent',label)
  change(get('watchTime'),'textContent',watchTime(seconds))
  change(get('watchTitle'),'textContent',title)
  change(get('watchHint'),'textContent',hint)
  // The final minute sweeps the entire ruler a second at a time.
  const remaining=urgent?seconds/60:(end-g.clock)/(end-start)
  change(get('watchHand').style,'transform','scaleX('+remaining.toFixed(3)+')')
  const warning=reveal?title+' · '+hint:final?'Nightfall imminent':urgent?'Less than a minute to nightfall':''
  change(get('watchSignal'),'textContent',warning)
}
