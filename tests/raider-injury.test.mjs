import test from 'node:test'
import assert from 'node:assert/strict'
import {add,facing,right,turn} from '../src/geo.js'
import {head,trunk,leftArm,rightArm,leftLeg,rightLeg,arms,legs} from '../src/injury.js'
import {raiderHeight,raiderChest,woundRaider,cuttingEdge} from '../src/raider-injury.js'
import {humansInView} from '../src/raider-hit.js'
import {handling} from '../src/fire-control.js'

function target(yaw=0){
  const a={p:[12949.9,-987643.1],yaw,y:1.84,hp:124,state:'guard',missing:0}
  const g={p:add(a.p,facing(yaw),4),raids:{actors:new Map([['guard',a]])}}
  return {g,a}
}

test('a resolved impulse has an absolute heading and strength independent of the surviving pose',()=>{
  const {g,a}=target(.72)
  for(const angle of [-2.95,-.7,0,1.5,2.7]){
    const from=add(a.p,facing(angle),-2)
    assert.equal(woundRaider(g,a,12,{from,part:'body',infected:true}),12)
    assert.equal(a.hitPart,trunk)
    assert(Math.abs(turn(angle,a.hitYaw))<1e-8)
    const light=a.hitForce
    assert.equal(woundRaider(g,a,40,{from,part:'head'}),40)
    assert.equal(a.hitPart,head)
    assert(a.hitForce>light&&light>0&&a.hitForce<=1)
    assert.equal(a.missing,0)
  }
  assert.equal(woundRaider(g,a,200,{from:a.p,vehicle:true}),200)
  assert(Number.isFinite(a.hitYaw)&&a.hitForce<=1)
  assert.equal(a.hitPart,trunk)
})

test('a distant or light weapon cannot inherit close-range damage or sever the same limb twice',()=>{
  const {g,a}=target()
  const hit=(weapon,distance)=>woundRaider(g,a,96,{part:leftArm,weapon,distance})
  for(const weapon of ['courier','burst','fw188','fw189','fw190',undefined]){
    assert(hit(weapon,1)>0)
    assert.equal(a.missing,0)
  }
  for(const weapon of ['falcon','grouse','warden']){
    const n=handling[weapon].injury
    assert(hit(weapon,n)>0)
    assert.equal(a.missing,0)
    assert(hit(weapon,n-.1)>0)
    assert.equal(a.missing,leftArm)
    assert.equal(hit(weapon,0),0)
    a.missing=0
  }
})

test('the blade follows the actual implement, including a sweeping machete and blunt tools',()=>{
  for(const id of ['sword','fw109','fw110','fw116','fw145'])assert(cuttingEdge(id),id)
  for(const id of ['fw101','fw122','fw125','fw133','fw136',undefined])assert(!cuttingEdge(id),id)
  const {g,a}=target()
  woundRaider(g,a,160,{part:rightLeg,weapon:'fw125',melee:true})
  assert.equal(a.missing,0)
  const n=woundRaider(g,a,74,{part:rightLeg,weapon:'sword',melee:true})
  assert(n>0&&n<74)
  assert.equal(a.missing,rightLeg)
})

test('a low or elevated blast strikes the near side and a disabled survivor stays targetable',()=>{
  const {g,a}=target(-.86)
  const from=side=>add(a.p,right(a.yaw),side)
  const blast=(side,h,damage)=>woundRaider(g,a,damage,{from:from(side),blast:true,blastY:a.y+h})
  assert.equal(blast(-1,.22,10),10)
  assert.equal(a.missing,0)
  assert.equal(blast(-1,.22,69),69)
  assert.equal(a.missing,leftLeg)
  assert.equal(blast(1,1.1,71),71)
  assert.equal(a.missing,leftLeg|rightArm)
  a.missing=legs
  assert(raiderHeight(a)<1&&raiderChest(a)<raiderHeight(a))
  assert(woundRaider(g,a,94,{part:leftArm,weapon:'warden'})<a.hp)
  assert(woundRaider(g,a,94,{part:rightArm,weapon:'warden'})>=a.hp)
  assert.equal(a.missing,arms|legs)
})

// Cast in local coordinates at a distant town. A facing reversal flips
// screen left and right, never the anatomical side or stored mask.
function ray(g,a,side,y,behind=false){
  const dir=facing(a.yaw),sign=behind?-1:1
  const p=add(add(a.p,right(a.yaw),side),dir,sign*4)
  const hits=[]
  humansInView(g,{p,y:a.y+y,axis:[-sign*dir[0],0,-sign*dir[1]]},8,8,hits)
  return hits[0]
}

test('front and back views distinguish both pairs of limbs, leaving actual air after each loss',()=>{
  for(const yaw of [0,Math.PI/2,-1.17,Math.PI])for(const behind of [false,true]){
    const {g,a}=target(yaw)
    assert.equal(ray(g,a,0,1.55,behind).part,head)
    assert.equal(ray(g,a,0,1.2,behind).part,trunk)
    assert(!ray(g,a,0,.27,behind))
    for(const [part,x,y] of [[leftArm,-.265,1.14],[rightArm,.265,1.14],[leftLeg,-.14,.39],[rightLeg,.14,.39]]){
      a.missing=0
      assert.equal(ray(g,a,x,y,behind)?.part,part)
      a.missing=part
      assert(!ray(g,a,x,y,behind))
    }
  }
})

test('single-leg and seated profiles lose height without presenting an invisible standing target',()=>{
  const {g,a}=target(1.3)
  a.missing=leftLeg
  assert.equal(ray(g,a,0,raiderHeight(a)).part,head)
  assert.equal(ray(g,a,.11,.38).part,rightLeg)
  assert(!ray(g,a,0,1.69))
  a.missing=legs
  assert(!ray(g,a,0,1.22))
  assert.equal(ray(g,a,0,raiderHeight(a)).part,head)
  assert.equal(ray(g,a,0,raiderChest(a)).part,trunk)
  assert.equal(ray(g,a,-.29,.21).part,leftArm)
  a.missing|=leftArm
  assert(!ray(g,a,-.29,.21))
  assert.equal(ray(g,a,.29,.21).part,rightArm)
})

test('crossfire displaces the head in world space and leaves no standing ghost',()=>{
  for(const yaw of [0,Math.PI/2,-1.17,Math.PI])for(const side of [-1,1]){
    const {g,a}=target(yaw)
    g.time=8
    const from=add(a.p,right(yaw),-4*side)
    woundRaider(g,a,77,{from,part:trunk})
    a.hitAt=g.time
    const edge=side*.19+.029
    assert.equal(ray(g,a,edge,1.5),undefined)
    g.time+=.085
    assert.equal(ray(g,a,edge,1.5)?.part,head)
    assert.equal(ray(g,a,edge,1.5,true)?.part,head)
    assert.equal(ray(g,a,.029,1.55),undefined)
    g.time+=.5
    assert.equal(ray(g,a,edge,1.5),undefined)
    assert.equal(ray(g,a,.029,1.55)?.part,head)
  }
})

test('a crouched guard can fire from low cover and a lost leg overrides the duck',()=>{
  const {g,a}=target(Math.PI/2)
  a.crouched=true;a.state='aim'
  assert.equal(raiderHeight(a),1.14)
  assert.equal(raiderChest(a),.83)
  assert(!ray(g,a,0,1.47))
  assert.equal(ray(g,a,0,1.14).part,head)
  assert.equal(ray(g,a,-.145,.32).part,leftLeg)
  a.missing=leftLeg
  assert.equal(raiderHeight(a),1.38)
  assert.equal(ray(g,a,0,1.38).part,head)
  assert(!ray(g,a,-.145,.32))
})

test('sight-line height follows the fitted rig, including the shorter crew member and recovering drivers',()=>{
  const {g,a}=target(.91)
  a.seed=5
  assert(Math.abs(raiderHeight(a)-1.40)<.001)
  assert.equal(ray(g,a,0,1.4).part,head)
  assert(!ray(g,a,0,1.62))
  a.crouched=true
  assert.equal(ray(g,a,0,1.06).part,head)
  a.missing=leftLeg
  assert.equal(ray(g,a,0,1.22).part,head)
  a.missing=legs
  assert.equal(ray(g,a,0,.7).part,head)
  Object.assign(a,{role:'driver',pitch:.65,crouched:false,missing:0})
  assert.equal(ray(g,a,0,raiderHeight(a)).part,head)
  assert(!ray(g,a,0,1.6))
  a.pitch=0
  assert.equal(ray(g,a,0,1.56).part,head)
})

test('the support hand projects farther than the trigger and switches grip when its partner is lost',()=>{
  const {g,a}=target(Math.PI)
  a.state='aim'
  function side(forward,y){
    const dir=right(a.yaw),hits=[]
    const p=add(add(a.p,facing(a.yaw),forward),dir,-4)
    humansInView(g,{p,y:a.y+y,axis:[dir[0],0,dir[1]]},8,8,hits)
    return hits[0]?.part
  }
  assert.equal(side(.46,1.35),leftArm)
  a.missing=leftArm
  assert.equal(side(.46,1.35),undefined)
  assert.equal(side(.25,1.35),rightArm)
  a.missing=rightArm
  assert.equal(side(.46,1.35),undefined)
  assert.equal(side(.25,1.35),leftArm)
  a.crouched=true
  assert.equal(side(.33,1),leftArm)
})
