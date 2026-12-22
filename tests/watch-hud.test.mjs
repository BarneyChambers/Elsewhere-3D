import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {MINUTES_PER_SECOND} from '../src/climate.js'
import {drawWatch,watchTime,watchClearance} from '../src/watch-hud.js'
import {nightWatch} from '../src/night-watch.js'
import {cues,channelOf} from '../src/audio-cues.js'
import {captionRule} from '../src/captions.js'
import {bindings} from '../src/key-bindings.js'

function screen(g=world()){
  const events=[],elements={}
  const get=id=>elements[id]??={style:{},dataset:{}}
  const paint=(clock,visible=true)=>{
    g.clock=clock
    drawWatch(g,get,visible)
  }
  g.sound=name=>events.push(name)
  return {g,get,paint,events,el:get('nightWatch'),text:id=>get('watch'+id).textContent}
}

test('the countdown uses playable seconds, holds on pause, tolls at each warning and becomes a dawn clock',()=>{
  const {g,events,el,get,text,paint}=screen()
  const sunset=nightWatch(g).end
  const at=s=>paint(sunset-MINUTES_PER_SECOND*s)
  at(65)
  assert(!el.hidden)
  assert.equal(text('Time'),'01:05')
  assert.equal(text('Label'),'Nightfall in')
  assert.equal(text('Signal'),'')
  for(let n=64;n>0;n--){
    g.time++
    at(n)
    assert.equal(text('Time'),watchTime(n))
    for(let i=0;i<7;i++)at(n)
    if(n===60){
      assert.equal(el.dataset.sky,'dusk')
      assert.match(text('Hint'),/indoors/)
      assert.equal(get('watchHand').style.transform,'scaleX(1.000)')
    }
    if(n===10)assert.equal(el.dataset.sky,'last')
  }
  assert.deepEqual(events,['duskBell','duskBell',...Array(5).fill('duskTick')])
  at(0);at(0)
  assert.equal(events.at(-1),'nightfall')
  assert.equal(text('Title'),'Nightfall')
  assert.match(text('Signal'),/10× infected/)
  assert.equal(text('Label'),'Dawn in')
  assert.match(text('Time'),/^\d\d:\d\d$/)
  g.time+=5
  at(-5)
  assert.equal(text('Signal'),'')
  assert.equal(text('Title'),'')
  assert.equal(el.dataset.sky,'night')
  const sunrise=nightWatch(g).end
  paint(1439.9);paint(1440.1)
  assert.equal(events.length,8)
  paint(sunrise-.1)
  assert.equal(text('Time'),'00:01')
  paint(sunrise)
  assert.equal(text('Title'),'Daybreak')
  assert.equal(text('Label'),'Nightfall in')
  assert.equal(events.at(-1),'daybreak')
  assert.equal(events.length,9)
  for(const event of events){
    assert(cues[event]&&captionRule(event))
    assert.equal(channelOf(event),'interface')
  }
})

test('loading at night, travel, rewinding and latitude changes cannot replay missed cues',()=>{
  const {g,el,paint,events,text}=screen()
  paint(1300)
  assert.equal(el.dataset.sky,'night')
  assert.equal(text('Title'),'')
  paint(2100)
  assert.equal(el.dataset.sky,'day')
  paint(1083)
  paint(960)
  for(let i=0;i<80;i++){
    g.p[1]+=2
    paint(960+i*.025)
  }
  assert.deepEqual(events,[])
  for(const name of ['glasses','flight','pilot','trainTrip','photo','dead','benchmark']){
    g[name]=true
    paint(960)
    assert(el.hidden,name)
    g[name]=null
  }
  paint(980,false)
  assert(el.hidden)
  paint(980)
  assert(!el.hidden)
  for(const mode of ['explore','horde']){
    g.mode=mode
    paint(1023)
    assert(el.hidden)
  }
  g.mode='survival'
  g.rules.population=0
  paint(1025)
  assert(el.hidden)
})

test('the clock only moves waypoints that would cross the central skyline',()=>{
  const {el,paint}=screen()
  paint(1060)
  for(const zoom of [1,1.25,1.5]){
    const below=watchClearance(el,.5,zoom,1440,900)
    assert(below*900>155*zoom&&below<.36)
    assert.equal(watchClearance(el,.25,zoom,1440,900),0)
  }
  paint(1060,false)
  assert.equal(watchClearance(el,.5,1,1440,900),0)
})

test('the last minute honours control remapping and checks real, same-floor coverage',t=>{
  const {g,el,paint,text}=screen()
  const original=bindings.map.get('lantern')
  t.after(()=>bindings.map.set('lantern',original))
  bindings.map.set('lantern',['KeyP'])
  paint(1060)
  assert.match(text('Hint'),/P/)
  assert.doesNotMatch(text('Hint'),/Shift/)
  g.placement={type:'lantern'}
  paint(1061)
  assert.equal(el.dataset.lit,'false')
  assert.match(text('Hint'),/Place/)
  g.placement=null
  g.structures.push({type:'lantern',p:[3,0],y:0})
  paint(1062)
  assert.equal(el.dataset.lit,'true')
  assert.match(text('Hint'),/No new spawns/)
  g.y=4
  paint(1063)
  assert.equal(el.dataset.lit,'false')
})

test('layout changes reserve the measured timer and captions without measuring every camera turn',()=>{
  const {el,paint}=screen()
  let resize,reads=0
  let caption={left:337,right:568,bottom:233,height:26}
  const observed=[]
  class Observer{
    constructor(fn){resize=fn}
    observe(target){observed.push(target)}
  }
  const captions={getBoundingClientRect(){reads++;return caption}},hud={}
  el.parentElement={}
  el.ownerDocument={defaultView:{ResizeObserver:Observer},getElementById:id=>id==='soundCaptions'?captions:hud}
  el.getBoundingClientRect=()=>{reads++;return {left:334,right:530,bottom:186,height:84}}
  paint(1060)
  const clear=x=>watchClearance(el,x,1.5,760,540)
  clear(.5)
  assert.deepEqual(observed,[el,captions,el.parentElement,hud])
  resize()
  for(let i=0;i<60;i++){
    assert.equal(clear(.5),(233+27*1.5)/540)
    assert.equal(clear(.82),(233+27*1.5)/540)
    assert.equal(clear(.2),0)
  }
  assert.equal(reads,2)
  caption={height:0}
  resize()
  assert.equal(clear(.5),(186+27*1.5)/540)
  assert.equal(clear(.82),0)
  paint(1061,false)
  assert.equal(clear(.5),0)
})
