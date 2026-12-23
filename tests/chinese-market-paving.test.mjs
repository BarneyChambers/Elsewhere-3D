import assert from 'node:assert/strict'
import test from 'node:test'
import {basis,dir,dist} from '../src/geo.js'
import {groundInk,mats,squarePaving} from '../src/ground.js'

const p=[-13512108.98,-8874326.306],u=dir(.423),q=basis(p,u)
const nodes=[{type:'clock',p,u},{type:'pergola',p:q(-11.32,4.9),u:dir(1.92)},
  {type:'stall',p:q(12.73,-8),u:dir(.241)},{type:'cafe',p:q(17,7),u:dir(-.971)}]
const plan={p,u,room:27.89,theme:1,nodes}

function trace(tradition,o){
  let x=o[0],z=o[1],angle=0,clipped=false
  const outline={},stack=[],marks=[]
  const record=(a,b,width,depth)=>{
    assert.ok(clipped)
    assert.ok(ctx.fillStyle.startsWith('rgb('+groundInk(mats.paving)+','))
    const point=basis([x,z],dir(angle))(a,b)
    marks.push({point,width,depth,angle,ink:ctx.fillStyle})
  }
  const ctx={
    save(){stack.push([x,z,angle,clipped])},
    restore(){[x,z,angle,clipped]=stack.pop()},
    translate(a,b){[x,z]=basis([x,z],dir(angle))(a,b)},
    rotate(a){angle+=a},
    clip(path,rule){assert.equal(path,outline);assert.equal(rule,'evenodd');clipped=true},
    beginPath(){},fill(){},
    fillRect(a,b,w,d){record(a+w/2,b+d/2,w,d)},
    arc(a,b,r){record(a,b,r,0)}
  }
  squarePaving(ctx,plan,outline,o,tradition)
  assert.deepEqual([x,z,angle,clipped,stack.length],[...o,0,false,0])
  return marks
}

test('Chinese market medallions and pads follow surveyed axes in both sectors and only tint paving',()=>{
  const motifs=new Set()
  for(const tradition of ['avenue','lane','wharf']){
    const marks=trace(tradition,[-13512064,-8874368])
    assert.deepEqual(marks,trace(tradition,[-13512192,-8874368]))
    const hub=marks.find(m=>!m.depth)
    assert.ok(dist(hub.point,p)<1e-6)
    assert.ok(hub.width>6.1)
    for(const [i,width] of [5.68,6.08,3.15].entries()){
      const node=nodes[i+1],pad=marks.find(m=>m.width===width)
      assert.ok(dist(pad.point,node.p)<1e-6)
      assert.ok(dist(dir(pad.angle),node.u)<1e-6)
      const radius=pad.depth?Math.hypot(pad.width,pad.depth)/2:pad.width
      assert.ok(dist(hub.point,pad.point)-radius>hub.width)
    }
    motifs.add(marks.filter(m=>!m.depth).length)
  }
  assert.equal(motifs.size,3)
})
