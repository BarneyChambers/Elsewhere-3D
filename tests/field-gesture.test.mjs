import test from 'node:test'
import assert from 'node:assert/strict'
import {bindFieldGesture,fieldPoint} from '../src/field-gesture.js'
import {fieldLayout,fieldTabs} from '../src/field-layout.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' differs from '+b)
const same=(a,b)=>a.forEach((v,i)=>close(v,b[i]))

function scene(text=1.5,floor=false){
  let reads=0,updates=0,previews=0
  const w=185,h=155,pins=[],rooms=[]
  const rect={left:21.09375,top:109.765625,width:w*text+.31640625,height:h*text+.21875}
  const canvas={getBoundingClientRect(){reads++;return rect},setPointerCapture(){}}
  const map={
    w,h,zoom:.7965,k:.4199234693877551,center:[-21735,-11520],onFloor:floor,
    controls:{cancelPreview(){previews++},announce(){},position(){return ''},zoom(n){
      const z=Math.max(.46,Math.min(4,n));map.k*=z/map.zoom;map.zoom=z
    }},
    floorView:{tap:p=>rooms.push(p)},
    pin:p=>pins.push(p)
  }
  const stop=bindFieldGesture(map,canvas,()=>updates++)
  const event=(type,x,y,pointerId=1,button=0)=>{
    const dx=x*rect.width/w,dy=y*rect.height/h
    canvas['onpointer'+type]({clientX:rect.left+dx,clientY:rect.top+dy,offsetX:dx,offsetY:dy,pointerId,button})
  }
  return {map,canvas,pins,rooms,event,stop,w,h,counts:()=>[reads,updates,previews]}
}

test('scaled maps pin in chart units at the centre, edges and fractional positions on both levels',()=>{
  for(const scale of [1,1.25,1.5,2])for(const floor of [false,true]){
    const {map,event,w,h,rooms,pins}=scene(scale,floor)
    for(const [x,y] of [[w/2,h/2],[1,1],[w-2,h-2],[w/3,h/4],[75,101.6]]){
      event('down',x,y);event('up',x,y)
      if(floor){same(rooms.at(-1),[x,y]);assert.equal(pins.length,0)}
      else{
        same(pins.at(-1),[map.center[0]+(x-w/2)/map.k,map.center[1]+(y-h/2)/map.k])
        assert.equal(rooms.length,0)
      }
    }
  }
  assert.deepEqual(fieldPoint({offsetX:4,offsetY:5},null,10,10),[4,5])
})

test('a scaled drag reads layout once, leaves a preview on movement and never becomes a pin on returning to the start',()=>{
  const {map,event,counts,pins}=scene()
  const origin=map.center.slice()
  event('down',80,44)
  event('move',81,44)
  assert.deepEqual(counts(),[1,0,0])
  for(let i=1;i<=19;i++)event('move',80+i,44+i*2)
  same(map.center,[origin[0]-19/map.k,origin[1]-38/map.k])
  event('move',80,44)
  event('up',80,44)
  same(map.center,origin)
  assert.equal(counts()[0],1)
  assert.equal(pins.length,0)
})

test('pinching holds a world point between the fingers, then releases to a one-finger pan without a tap',()=>{
  const {map,event,w,h,canvas,pins,counts}=scene()
  const at=(x,y)=>[map.center[0]+(x-w/2)/map.k,map.center[1]+(y-h/2)/map.k]
  const p=at(64,40),z=map.zoom
  event('down',44,40);event('down',84,40,2)
  event('move',44,50);event('move',124,50,2)
  same(at(84,50),p)
  close(map.zoom,z*2)
  event('up',44,50);canvas.onlostpointercapture({pointerId:1})
  event('move',104,60,2);event('up',104,60,2)
  same(at(64,60),p)
  assert.equal(counts()[0],1)
  assert.equal(pins.length,0)
})

test('a lost contact, changed floor, turned display, cancelled preview or secondary button never drops a waypoint',()=>{
  const {map,event,canvas,pins,rooms,stop}=scene()
  event('down',15,15);canvas.onlostpointercapture({pointerId:1});event('up',15,15)
  event('down',15,15);event('cancel',15,15);event('up',15,15)
  event('down',15,15);map.w+=3;event('up',15,15)
  event('down',15,15);stop();event('up',15,15)
  event('down',15,15,1,2);event('up',15,15)
  event('down',15,15);map.onFloor=true;event('up',15,15)
  event('down',3,5);event('up',-1,5)
  assert.equal(rooms.length+pins.length,0)
  const wheel={ctrlKey:true,deltaY:90,preventDefault(){assert.fail('browser zoom blocked')}}
  canvas.onwheel(wheel)
})

test('compact field sheets use the space left by the text size, with each section tied to the real control group',()=>{
  assert.equal(fieldLayout(1440,850),'')
  assert.equal(fieldLayout(320/1.5,656/1.5),'stack')
  assert.equal(fieldLayout(659/1.5,340/1.5),'across')
  assert.equal(fieldLayout(1024/1.5,740/1.5),'across')
  const tabs=fieldTabs()
  assert.match(tabs,/role="group"/)
  for(const name of ['map','find','route','more'])assert.ok(tabs.includes('data-field-page="'+name+'"'))
  assert.match(tabs,/aria-controls="surfaceRoute"/)
  assert.match(tabs,/aria-controls="fieldTools"/)
})
