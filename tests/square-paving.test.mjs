import assert from 'node:assert/strict'
import test from 'node:test'
import {squarePaving} from '../src/ground.js'
import {add,basis,dir,dist} from '../src/geo.js'

// Track the actual canvas pose for an asymmetric square. A matching shop
// across the aisle would hide a half-turn in the placement of the pads.
function stamps(plan,origin){
  let x=0,z=0,angle=0
  const stack=[],pads=[],outline={}
  const point=(a,b)=>add(origin,[x+a*Math.cos(angle)-b*Math.sin(angle),z+a*Math.sin(angle)+b*Math.cos(angle)])
  const ctx={
    save(){stack.push([x,z,angle])},
    restore(){[x,z,angle]=stack.pop()},
    translate(a,b){x+=a*Math.cos(angle)-b*Math.sin(angle);z+=a*Math.sin(angle)+b*Math.cos(angle)},
    rotate(a){angle+=a},
    clip(path,rule){assert.equal(path,outline);assert.equal(rule,'evenodd')},
    beginPath(){},moveTo(){},lineTo(){},fill(){},
    fillRect(a,b,w,d){
      if([6.08,5.68,5.24,2.96].includes(w))pads.push({p:point(a+w/2,b+d/2),u:dir(angle)})
    },
    arc(a,b,r){if(r===3.15)pads.push({p:point(a,b),u:dir(angle)})}
  }
  squarePaving(ctx,plan,outline,origin)
  assert.deepEqual([x,z,angle,stack.length],[0,0,0,0])
  return pads
}

test('market paving lands under each fixture across a sector edge after the compass turns',()=>{
  const p=[-17146175.011,5665653.595],u=dir(.793),q=basis(p,u)
  const nodes=[{p,u,type:'clock'}]
  for(const [type,x,z,a] of [['cafe',-14.7,12,.71],['stall',9.5,14.2,.793],
    ['pergola',-24.1,-10,1.922],['garden',15.3,-21.6,-.3],['island',-.8,27.6,2.67]]){
    nodes.push({type,p:q(x,z),u:dir(a)})
  }
  for(const origin of [[-17146112,5665664],[-17146240,5665664]]){
    const pads=stamps({p,u,room:28.1,nodes,theme:2},origin)
    assert.equal(pads.length,nodes.length-1)
    for(const [i,pad] of pads.entries()){
      const node=nodes[i+1]
      assert.ok(dist(pad.p,node.p)<1e-6,node.type+' centre')
      assert.ok(dist(pad.u,node.u)<1e-8,node.type+' orientation')
    }
  }
})
