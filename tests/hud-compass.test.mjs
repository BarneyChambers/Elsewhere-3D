import test from 'node:test'
import assert from 'node:assert/strict'
import {compass,drawHud} from '../src/hud.js'
import {world} from './fixture.mjs'

function ribbon(){
  const draws=[],listeners={}
  const ctx={
    clearRect(){draws.push({ticks:0})},
    fillRect(){draws.at(-1).ticks++},
    translate(dx){draws.at(-1).mark=[dx,this.fillStyle]},
    fillText(){},beginPath(){},lineTo(){},moveTo(){},fill(){},save(){},restore(){},rotate(){}
  }
  const canvas={ownerDocument:{fonts:{status:'loaded'}},getContext:()=>ctx,
    addEventListener(key,f){listeners[key]=f}}
  const g={p:[0,0],camYaw:0,objective:()=>({})}
  return {g,draws,canvas,listeners,paint:()=>compass(g,canvas)}
}

test('a steady compass skips the entire paint until its heading, pin, colour or route changes',()=>{
  const {g,draws,paint}=ribbon()
  for(let i=0;i<200;i++)paint()
  assert.equal(draws.length,1)
  assert.ok(draws[0].ticks>20)
  g.marker=[0,-30];paint()
  assert.deepEqual(draws[1].mark,[480,'#b3eeee'])
  g.p=[0,-10];paint()
  assert.equal(draws.length,2)
  g.marker=null;g.objective=()=>({p:[0,-30]});paint()
  assert.deepEqual(draws[2].mark,[480,'#ffb575'])
  g.directions={next:[10,-10]};paint()
  assert.equal(draws[3].mark[0],942)
  g.directions.next=[10,-8];paint()
  assert.equal(draws.length,4)
  g.camYaw+=.0001;paint()
  assert.equal(draws.length,5)
  g.directions=null;g.objective=()=>({});paint()
  assert.equal(draws.length,6)
  assert.equal(draws[5].mark,undefined)
})

test('each canvas repaints after context restoration and after fonts settle',()=>{
  const {canvas,draws,paint,listeners}=ribbon()
  canvas.ownerDocument.fonts.status='loading'
  paint();paint()
  canvas.ownerDocument.fonts.status='loaded'
  paint();paint()
  assert.equal(draws.length,3)
  listeners.contextrestored()
  paint();paint()
  assert.equal(draws.length,4)
  const other=ribbon()
  other.paint()
  assert.equal(other.draws.length,1)
})

test('markers cast only on screen, keep their nodes during motion and restore after scoping',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document})
  const node=()=>({classList:{toggle(){}},style:{setProperty(){}},setAttribute(){},lastElementChild:{}})
  const meter={...node(),firstElementChild:node()}
  const health={...node(),children:[null,node(),meter],lastElementChild:meter}
  const layers={compass:ribbon().canvas,needs:{...node(),firstElementChild:health,children:[health,node(),node(),node(),node()]}}
  const directions=[]
  layers.directions={set innerHTML(html){directions.push(html)}}
  layers.markers={set innerHTML(html){
    this.children=Array.from(html.matchAll(/class="(?:target |spark)/g),node)
  }}
  const g=world({mode:'explore',testKit:false}),calls=[]
  globalThis.document={getElementById:id=>layers[id]??=node()}
  const car={id:'sedan',p:[0,-6],y:0},bag={id:'bag',p:[1,0],y:0}
  g.vehicles={sedan:car}
  g.space.cast=(p,y,q)=>{calls.push(q);return 1}
  g.space.nearby=()=>[bag]
  const point={x:.04,y:.77,d:6}
  let projected=0
  const view={eyeView:{},project(p,y){
    projected++
    if(p===car.p)assert.equal(y,2.17)
    return p===bag.p?{x:.5,y:.5,d:1}:point
  }}
  const paint=()=>drawHud(g,view,{minimap:false,hints:false},{})
  paint()
  assert.deepEqual(calls,[car.p,bag.p])
  const [badge,spark]=layers.markers.children
  assert.equal(badge.style.left,'4%')
  assert.equal(badge.style.top,'77%')
  point.x=.96;point.y=.16
  paint()
  assert.equal(layers.markers.children[0],badge)
  assert.equal(layers.markers.children[1],spark)
  assert.equal(badge.style.left,'96%')
  assert.equal(badge.style.top,'16%')
  for(const [x,y] of [[.039,.5],[.961,.5],[.5,.159],[.5,.771]]){
    point.x=x;point.y=y;calls.length=0;paint()
    assert.deepEqual(calls,[bag.p])
    assert.equal(layers.markers.children[0].style.left,'50%')
  }
  point.x=point.y=.5
  projected=calls.length=0
  view.eyeView.scoped=true
  paint()
  assert.equal(projected,0)
  assert.equal(calls.length,0)
  assert.equal(layers.markers.children.length,0)
  view.eyeView.scoped=false
  paint()
  assert.equal(projected,2)
  assert.equal(layers.markers.children.length,2)
  g.glasses=2;g.directions={next:[0,-8],text:'Ahead',arrow:'↑',remaining:8}
  paint();paint()
  assert.deepEqual(directions,[''])
})
