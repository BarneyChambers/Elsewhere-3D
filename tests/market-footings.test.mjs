import assert from 'node:assert/strict'
import test from 'node:test'
import {furnishCourts} from '../src/market.js'
import {basis,dir,dot,normal,rect} from '../src/geo.js'
import {BatchLayout,T} from '../src/mesh.js'

const id='p1/7/13/lot/use/square',u=dir(.827),v=normal(u),q=basis([0,0],u)
const nodes=[{type:'pergola',p:q(0,0),u,id:id+'/pergola/0'},{type:'cafe',p:q(8,0),u,id:id+'/cafe/1'}]

function supports(slope){
  // The centres remain level with each other. Both slopes fall away from
  // a post or a chair by more than the original below-ground allowance.
  function h(p){
    const x=dot(p,u)
    return 16+slope*(.12*(x-8*Math.round(x/8))-.118*dot(p,v))
  }
  const stones=[],legs=[],collision=[]
  class Recorder extends BatchLayout {
    box(p,y,w,height,d,c,t,axis){
      if(t===T.slab&&w===.34&&d===.34)stones.push({p,y,top:y+height,axis})
    }
    pole(p,y,height,r,c,t){
      if(t===T.metal&&r===.033)legs.push({p,y,top:y+height})
    }
  }
  const tile={seed:48,world:{s:48,terrainAt:()=>({biome:'grass',temperature:.45,moisture:.48}),languageAt:()=>({code:'ja'})},
    fs:[],courts:[{id,p:[0,0],theme:1,nodes}],base:new Recorder(),near:new Recorder(),owns:()=>true,
    h,fixtures:[],shadows:[],prop(){},loot(){},solid(...args){collision.push(args)},
    obstacle(...args){
      if(args[2]!==1.84)collision.push(args) // Bench seating follows its own ground height.
    }}
  furnishCourts(tile)
  return {h,stones,legs,collision,seats:tile.fixtures.filter(f=>f.id.includes('/chair/'))}
}

test('pergola plinths and café chair legs reach the low side without raising tops, seats or colliders',()=>{
  const flat=supports(0)
  for(const s of [-1,1]){
    const {h,stones,legs,collision,seats}=supports(s)
    assert.equal(stones.length,4)
    assert.ok(legs.length>=12)
    assert.ok(stones.some(o=>o.y<16-.21))
    assert.ok(legs.some(o=>o.y<16-.111))
    for(const [i,stone] of stones.entries()){
      for(const p of rect(stone.p,stone.axis,.34,.34))assert.ok(stone.y<h(p))
      assert.ok(Math.abs(stone.top-flat.stones[i].top)<1e-8)
    }
    for(const [i,leg] of legs.entries()){
      assert.ok(leg.y<h(leg.p))
      assert.ok(Math.abs(leg.top-flat.legs[i].top)<1e-8)
    }
    assert.deepEqual(collision,flat.collision)
    assert.deepEqual(seats,flat.seats)
  }
})
