import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {MINUTES_PER_SECOND} from '../src/climate.js'
import {bearingRoom,drawWatch,watchTime,watchClearance} from '../src/watch-hud.js'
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

test('the city watch warns about night aggression without promising another population multiplier',()=>{
  const {g,paint,text}=screen()
  const street=g.space.get(g.p)
  street.census={town:16,language:'en'}
  street.streets={residents:211,lanes:[{a:[0,0],b:[0,30],width:6,way:'road'}]}
  const sunset=nightWatch(g).end
  paint(sunset-.1)
  paint(sunset)
  assert.match(text('Signal'),/hear farther/)
  const dawn=nightWatch(g).end
  paint(dawn-.1)
  paint(dawn)
  assert.match(text('Signal'),/remain crowded/)
})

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

test('bearing labels avoid readouts, the middle of the sight, and the minimap through HUD resizes',()=>{
  const {el}=screen()
  let resize,reads=0
  class Observer{
    constructor(fn){resize=fn}
    observe(){}
  }
  const node=box=>({getBoundingClientRect(){reads++;return box}})
  const notice={left:454,right:627,top:85,bottom:124,width:173,height:39}
  const map={left:527,right:613,top:248,bottom:334,width:86,height:86}
  let lower
  const hud={querySelectorAll:selector=>{
    if(selector.includes('#time'))return [node(notice)]
    lower=selector
    return [node(map)]
  }}
  const captions=node({width:0,height:0})
  el.ownerDocument={defaultView:{ResizeObserver:Observer},getElementById:id=>id==='soundCaptions'?captions:hud}
  el.getBoundingClientRect=()=>({width:0,height:0})
  const place=(x,y)=>bearingRoom(el,x,y,1,640,400,'49 m')
  assert.equal(place(.915,.16),undefined)
  assert(lower.includes('#wheelLoad')&&lower.includes('#minimap'))
  resize()
  for(let i=0;i<60;i++){
    const high=place(.915,.16),low=place(.915,.77)
    assert.equal(high.x,.915)
    assert(high.y*400>=notice.bottom+27)
    assert(low.y*400<map.top)
    assert(place(.5,.5).y*400<=186)
    assert(place(.98,.3).x<.95)
    assert.equal(place(.26,.49).y,.49)
  }
  assert.equal(reads,3)
  notice.bottom=219
  resize()
  assert.equal(place(.915,.16),null)
  notice.height=0
  resize()
  assert.equal(place(.915,.16).y,.16)
})

test('a pinned floor item clears its own action strip on the nearest available side without extra layout reads',()=>{
  const {el}=screen()
  let resize,reads=0
  class Observer{
    constructor(fn){resize=fn}
    observe(){}
  }
  const node=(id,r)=>({id,getBoundingClientRect(){reads++;return r}})
  const prompt={left:470,right:970,top:522,bottom:569,width:500,height:47}
  const bar={left:324,right:1116,top:807,bottom:878,width:792,height:71}
  const hud={querySelectorAll:s=>s.includes('#prompts')?[node('prompts',prompt),node('hotbar',bar)]:[]}
  const captions=node('captions',{width:0,height:0})
  el.ownerDocument={defaultView:{ResizeObserver:Observer},getElementById:id=>id==='soundCaptions'?captions:hud}
  el.getBoundingClientRect=()=>({width:0,height:0})
  const place=(x,y,selected=true)=>bearingRoom(el,x,y,1,1440,900,'1 m',selected)
  assert.equal(place(.51,.64),undefined)
  resize()
  for(let i=0;i<60;i++){
    assert.ok(place(.51,.64).y*900>=prompt.bottom+28)
    assert.ok(place(.51,.64,false).y*900<prompt.top)
    assert.equal(place(.59,.44).y,.44)
    assert.ok(place(.31,.64).y*900>=prompt.bottom+28)
    assert.equal(place(.28,.64).y,.64)
  }
  assert.equal(reads,3)
  bar.top=598
  resize()
  assert.ok(place(.51,.64).y*900<prompt.top)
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
