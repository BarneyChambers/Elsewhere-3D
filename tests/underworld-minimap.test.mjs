import test from 'node:test'
import assert from 'node:assert/strict'
import {bounds,rect} from '../src/geo.js'
import {metroLocation,minimap} from '../src/minimap.js'
import {flat,world} from './fixture.mjs'

function canvas(){
  const events={labels:[],sheets:[],strokes:[],fills:[],resets:0},listeners={}
  let points=[]
  const c={
    setTransform(){},save(){},restore(){},closePath(){},setLineDash(){},translate(){},rotate(){},arc(){},
    beginPath(){points=[]},moveTo(...p){points.push(p)},lineTo(...p){points.push(p)},
    fillRect(){events.resets++},
    fill(rule){events.fills.push({colour:this.fillStyle,rule,points})},
    stroke(){events.strokes.push({colour:this.strokeStyle,points})},
    fillText(t){events.labels.push(t)},
    drawImage(sheet,...box){events.sheets.push({sheet,box})}
  }
  return {events,listeners,getContext:()=>c,addEventListener(k,fn){listeners[k]=fn},
    ownerDocument:{createElement:canvas,fonts:{status:'loaded'}}}
}
function surface(id,p,start,extra={}){
  return {id,p,box:bounds(p),structure:{start,...extra}}
}

const westLine={ref:'R7',colour:'#e16577'},eastLine={ref:'B3',colour:'#826ada'}
function interchange(){
  // The player's feet are in the east tile. The station and its walls
  // belong to the west tile and will not necessarily arrive first.
  const west=flat(),east=flat(1,0)
  const centre=[62,0],u=[1,0],v=[0,1]
  const platforms=[{line:westLine,u,y:-20.3,open:[false,true]},
    {line:eastLine,u:v,y:-32.3,open:[true,true]}]
  const id='station'
  west.metroStops=[{id,name:'Stone Arch',centre,y:-20.3,platforms}]
  west.underground=east.underground=[
    surface(id+'/floor0',rect(centre,u,30,15),-14),
    surface(id+'/floor1',rect(centre,u,64,16),-20),
    surface(id+'/floor2',rect(centre,v,64,16),-32),
    surface(id+'/floor3',rect([60,4],u,6,2),-20,{end:-17,a:[57,4],b:[63,4]})
  ]
  west.solids=[{a:[53,7],b:[75,7],y:-20,h:3,r:.1,metro:true},
    {a:[55,-13],b:[55,20],y:-32,h:3,r:.1,metro:true}]
  const g=world({},east)
  g.p=[66,0];g.y=-20
  return {g,west}
}

test('the station plan follows the supported deck, open ends and transfer stairs across a seam',()=>{
  const {g,west}=interchange(),el=canvas()
  minimap(g,el)
  assert.equal(metroLocation(g).title,'Underground')
  g.integrate(west)
  minimap(g,el)
  assert.equal(el.events.sheets.length,2,'refresh on late owner packet')
  const plan=el.events.sheets.at(-1).sheet.events
  assert.deepEqual(metroLocation(g),{y:-20,title:'Stone Arch',depth:20,label:'R7 · Platform 1 · ↑ Exit ↓ B3'})
  assert.ok(el.events.labels.includes('10 m'))
  assert.equal(plan.strokes.filter(s=>s.colour===westLine.colour).length,1,'one open end')
  assert.ok(!plan.strokes.some(s=>s.colour===eastLine.colour))
  assert.deepEqual(plan.strokes.findLast(s=>s.colour==='#e4eddc').points,[[-13,7],[9,7]])
  assert.ok(plan.fills.some(s=>s.colour==='#ffc35a'&&s.rule==='evenodd'))
  plan.strokes.length=0;plan.fills.length=0
  g.y=-32;minimap(g,el)
  assert.equal(el.events.sheets.length,3,'same plan position and heading, deeper deck')
  assert.equal(metroLocation(g).label,'B3 · Platform 2 · ↑ R7')
  assert.equal(plan.strokes.filter(s=>s.colour===eastLine.colour).length,2)
  assert.ok(!plan.strokes.some(s=>s.colour===westLine.colour))
  assert.deepEqual(plan.strokes.find(s=>s.colour==='#e4eddc').points,[[-11,-13],[-11,20]])
  assert.ok(!plan.fills.some(s=>s.colour==='#ffc35a'))
  g.y=-14
  assert.equal(metroLocation(g).label,'Ticket hall · ↓ R7')
  g.space.remove(west.key)
  minimap(g,el)
  assert.equal(metroLocation(g).title,'Underground')
})

test('cached plan pans, survives context loss and leaves surface pins and routes alone',()=>{
  const {g,west}=interchange(),el=canvas()
  g.integrate(west)
  g.marker=[83,5];g.route=[g.p,g.marker]
  minimap(g,el)
  const plan=el.events.sheets[0].sheet
  assert.deepEqual(el.events.sheets[0].box,[-80,-80,480,480])
  assert.ok(!el.events.strokes.some(s=>s.colour==='#a0f6ed'))
  for(let i=0;i<100;i++)minimap(g,el)
  assert.equal(el.events.sheets.length,1)
  g.camYaw=1;minimap(g,el)
  g.p=[70,0];minimap(g,el)
  assert.deepEqual(el.events.sheets.at(-1).box,[-100,-80,480,480])
  assert.equal(plan.events.resets,1)
  plan.listeners.contextrestored();minimap(g,el)
  assert.equal(plan.events.resets,2)
  g.p=[88,0];minimap(g,el)
  assert.equal(plan.events.resets,3)
  g.y=0;minimap(g,el)
  assert.equal(metroLocation(g),null)
  assert.ok(el.events.labels.includes('25 m'))
  assert.ok(el.events.strokes.some(s=>s.colour==='#a0f6ed'))
  g.y=-20;minimap(g,el)
  assert.equal(el.events.sheets.at(-1).sheet,plan)
})

test('a graded tunnel retains each segment of the line and excludes a crossing above',()=>{
  const d=flat(),el=canvas(),u=[1,0],v=[0,1]
  d.features=[{id:'a',tags:{},underworld:westLine},{id:'b',tags:{},underworld:eastLine}]
  d.underground=[
    surface('a',rect([-11,0],u,24,10),-22,{a:[-23,0],b:[1,0],end:-21.5}),
    surface('a',rect([13,0],u,24,10),-21.5,{a:[1,0],b:[25,0],end:-21}),
    surface('b',rect([0,0],v,50,10),-10,{a:[0,-25],b:[0,25],end:-10})]
  const g=world({},d)
  g.y=-21.5;minimap(g,el)
  const plan=el.events.sheets[0].sheet.events
  assert.equal(metroLocation(g).label,'R7')
  assert.equal(metroLocation(g).depth,22)
  assert.equal(plan.strokes.filter(s=>s.colour===westLine.colour).length,2)
  assert.ok(!plan.strokes.some(s=>s.colour===eastLine.colour))
})

test('shelter walls and floors only appear through an open door or from inside, even across a seam',()=>{
  const {g,west}=interchange(),el=canvas()
  const refuge='station/refuge'
  west.underground.push({...surface('station/floor4',rect([82,0],[1,0],10,4),-14),refuge})
  west.solids.push({a:[77,-2],b:[87,-2],y:-14,h:3,r:.1,metro:true,refuge})
  west.doors.push({id:refuge,p:[78,0],out:[-1,0]})
  g.integrate(west)
  g.y=-14;g.p=[77.5,0]
  assert.equal(metroLocation(g).refuge,undefined,'the doorstep is still outside')
  minimap(g,el)
  const plan=el.events.sheets[0].sheet.events
  const count=plan.fills.length
  const walls=()=>plan.strokes.findLast(s=>s.colour==='#e4eddc').points
  assert.deepEqual(walls(),[])
  function repaint(shown){
    plan.fills.length=0
    minimap(g,el)
    assert.ok(shown?plan.fills.length>count:plan.fills.length===count)
    assert.equal(walls().length,shown?2:0)
  }
  g.space.open.add(refuge);repaint(true)
  g.space.blocked.add(refuge);repaint(false)
  g.space.open.delete(refuge);g.space.blocked.delete(refuge)
  g.p=[80,0]
  assert.equal(metroLocation(g).refuge,refuge)
  repaint(true)
  const n=plan.resets
  g.p=[81,0];minimap(g,el)
  assert.equal(plan.resets,n,'walking within a shelter reuses the same raster')
  g.p=[75,0];repaint(false)
})

test('trackside plans stay hidden on the public line and follow the player down the service stair',()=>{
  const d=flat(),el=canvas(),branch='rail/branch'
  d.underground=[surface('rail',rect([0,0],[1,0],45,10),-20),
    {...surface(branch+'/0',rect([0,9],[1,0],3,8),-20),branch,site:'SHELTER',code:'B-07',datum:-20},
    {...surface(branch+'/1',rect([0,9],[1,0],12,12),-60),branch,site:'SHELTER',code:'B-07',datum:-20}]
  const g=world({},d)
  g.y=-20
  minimap(g,el)
  const plan=el.events.sheets[0].sheet.events,count=plan.fills.length
  g.p=[0,7]
  plan.fills.length=0
  minimap(g,el)
  assert.equal(plan.fills.length,count+1)
  assert.equal(metroLocation(g).label,'B-07 · Rail access')
  g.y=-60
  assert.equal(metroLocation(g).label,'B-07 · 40 m below rail')
})
