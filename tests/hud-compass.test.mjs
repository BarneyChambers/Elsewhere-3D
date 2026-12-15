import test from 'node:test'
import assert from 'node:assert/strict'
import {compass} from '../src/hud.js'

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
