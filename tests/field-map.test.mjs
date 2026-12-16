import test from 'node:test'
import assert from 'node:assert/strict'
import {Atlas,FieldMap} from '../src/map.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'

test('the embedded atlas requires a matching generator before enabling travel or sharing progress',t=>{
  const nodes={where3d:{},atlasActions:{}},sent=[]
  let receive
  for(const [key,value] of Object.entries({
    document:{getElementById:id=>nodes[id]},
    addEventListener:(name,call)=>{if(name==='message')receive=call}
  })){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=value
  }
  const atlas=new Atlas({game:{seed:'Field',snapshot:()=>({seed:'Field'})}})
  const source={postMessage:q=>sent.push(q)}
  atlas.frame={contentWindow:source}
  const view=generator=>receive({source,data:{source:'elsewhere-atlas',seed:'Field',x:1,y:2,generator}})
  for(const id of [undefined,'mismatch']){
    view(id)
    assert.equal(atlas.view,null)
    assert.equal(nodes.atlasActions.innerHTML,'')
    assert.match(nodes.where3d.innerHTML,/generator/)
    assert.equal(sent.length,0)
  }
  view(GENERATOR_ID)
  assert.equal(atlas.view.seed,'Field')
  assert.match(nodes.atlasActions.innerHTML,/Travel here/)
  assert.equal(sent.length,1)
  assert.equal(sent[0].generator,GENERATOR_ID)
  view('different')
  assert.equal(atlas.view,null)
  assert.equal(nodes.atlasActions.innerHTML,'')
})

function field(t){
  const frames=new Map(),labels=[],strokes=[],changes=[]
  let id=0,draws=0
  const ctx=new Proxy({
    measureText(s){labels.push(s);return {width:45}},
    stroke(){strokes.push(this.strokeStyle)}
  },{get:(o,key)=>o[key]??(()=>{})})
  const canvas=new Proxy({
    clientWidth:958,clientHeight:580,
    getContext(){draws++;return ctx},
    setPointerCapture(){}
  },{set(o,key,v){
    if(key==='width'||key==='height')changes.push([key,v])
    o[key]=v;return true
  }})
  const nodes={fieldmap:canvas,mapNote:{},routestatus:{}}
  const globals={
    document:{getElementById:id=>nodes[id]},
    Path2D:class{moveTo(){}lineTo(){}closePath(){}addPath(){}},
    requestAnimationFrame:fn=>{frames.set(++id,fn);return id},
    cancelAnimationFrame:id=>frames.delete(id)
  }
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=value
  }
  const game={p:[0,0],camYaw:0,town:'Mill',space:{sectors:new Map()},horde:{reports:()=>[]},
    planes:new Map(),vehicles:{},structures:[],caravans:{},objective:()=>({})}
  const app={game,panelId:'map'}
  const map=app.map=new FieldMap(app)
  map.rect=[-5000,-5000,5000,5000];map.extent=[]
  const step=()=>{const fns=[...frames.values()];frames.clear();for(const fn of fns)fn()}
  map.bind()
  return {app,map,game,canvas,frames,step,draws:()=>draws,changes,strokes,labels}
}

test('local map pans and zooms once per frame and pins the latest view before repaint',t=>{
  const {app,map,game,canvas,frames,step,draws,changes}=field(t)
  const at=(x,y)=>({offsetX:x,offsetY:y,pointerId:1})
  const wheel=()=>canvas.onwheel({deltaY:-64,preventDefault(){}})
  const k=map.k
  canvas.onpointerdown(at(120,80))
  for(let i=1;i<=8;i++)canvas.onpointermove(at(120+i*3,80+i))
  canvas.onpointerup(at(144,88))
  assert.deepEqual(map.center,[-24/k,-8/k])
  assert.equal(frames.size,1);assert.equal(draws(),1)
  step();assert.equal(draws(),2)
  wheel();wheel()
  assert.equal(frames.size,1)
  const scale=580/294*(1.28*Math.exp(.0832)*Math.exp(.0832))
  canvas.onpointerdown(at(490,300));canvas.onpointerup(at(490,300))
  assert.deepEqual(game.marker,[-24/k+11/scale,-8/k+10/scale])
  step();assert.equal(draws(),3)
  assert.deepEqual(changes,[['width',1916],['height',1160]])
  canvas.clientHeight=500;map.draw()
  assert.deepEqual(changes.slice(2),[['height',1000]])
  wheel();app.panelId='journal';step()
  assert.equal(draws(),4)
})

test('map keeps strokes crossing the viewport and refreshes labels with each extent',t=>{
  const {map,strokes,labels}=field(t)
  map.zoom=1.45
  const stop=(name,x)=>({kind:'point',tags:{shop:'books',name},p:[[x,0]]})
  map.extent=[
    {kind:'line',tags:{highway:'primary'},p:[[-1000,0],[1000,0]]},
    {kind:'line',tags:{highway:'secondary',width:20},p:[[-80,105],[80,105]]},
    stop('Mill',5),stop('Outside',1000)
  ]
  map.draw()
  assert.equal(strokes.filter(s=>s==='#787764').length,2)
  assert.deepEqual(labels,['Mill'])
  map.extent=[stop('Station',0)];map.draw()
  assert.deepEqual(labels,['Mill','Station'])
})

test('pending local data follows the latest pan and cannot overwrite a replaced map',async t=>{
  const {app,map,draws}=field(t),requests=[]
  app.world={ask:(op,{box})=>new Promise(resolve=>requests.push({op,box,resolve}))}
  map.rect=null;map.draw()
  map.center=[1200,1900];map.draw()
  assert.equal(requests.length,1)
  requests[0].resolve([]);await Promise.resolve()
  assert.equal(requests.length,2)
  const next=requests[1],b=next.box
  assert.equal(next.op,'field')
  assert.deepEqual([(b[0]+b[2])/2,(b[1]+b[3])/2],map.center)
  const previous=draws()
  app.map={};next.resolve([]);await Promise.resolve()
  assert.equal(draws(),previous)
})

test('leaving a world drops its field map even with a pan and a worker reply in flight',async t=>{
  const {app,map,game,frames,canvas,draws}=field(t)
  let reply
  app.world={ask:()=>new Promise(resolve=>{reply=resolve})}
  map.rect=null;map.draw()
  canvas.onwheel({deltaY:-32,preventDefault(){}})
  assert.equal(frames.size,1)
  assert.equal(map.g,game)
  map.dispose()
  assert.equal(app.map,null)
  assert.equal(map.g,null)
  assert.equal(frames.size,0)
  for(const name of ['onpointerdown','onpointermove','onpointerup','onpointercancel','onwheel'])assert.equal(canvas[name],null)
  const next=app.map=new FieldMap(app)
  next.rect=[-5000,-5000,5000,5000];next.extent=[]
  next.bind()
  const drawCount=draws()
  map.dispose()
  reply([])
  await Promise.resolve()
  assert.equal(draws(),drawCount)
  assert.equal(map.extent,null)
  assert.equal(app.map,next)
  assert.equal(typeof canvas.onwheel,'function')
})
