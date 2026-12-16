import test from 'node:test'
import assert from 'node:assert/strict'
import {surveyUtilities} from '../Elsewhere/src/utilities.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {buildYard,yardSkyline} from '../src/power-yard.js'
import {dir,normal,rect,segDist2} from '../src/geo.js'

const u=dir(-.48),c=[19581429,-10887654]
const site=surveyUtilities({id:'power',c,u,v:normal(u),h:219,seed:550,lane:216,junction:[c[0]-459,c[1]]})
const plots=site.plots.slice(0,4),parts=plots.flatMap(plot=>plot.parts)
function bake(f){
  const p=f.yard.centre
  const tile={
    base:new Batch(p),near:new Batch(p),shadows:[],solids:[],label(){},
    solid(a,b,y,h,door,r){this.solids.push({a,b,r})},
    obstacle(p,u,w,d){
      const ring=rect(p,u,w,d)
      for(let i=0;i<4;i++)this.solid(ring[i],ring[(i+1)%4],0,1,null,.055)
    }
  }
  buildYard(tile,f)
  return {base:tile.base.bake(),near:tile.near.bake(),solids:tile.solids}
}

test('the survey drives every pad, span and underground connection without obstructing any arrival',()=>{
  for(const plot of plots)for(const f of plot.parts){
    const {base,near,solids}=bake(f),t=f.yard.type
    for(const {data,indices} of [base,near]){
      assert.ok(data.every(Number.isFinite),f.id)
      assert.ok(indices.every(i=>i<data.length/STRIDE))
    }
    if(['lot','road','cable'].includes(t))assert.equal(base.indices.length,0)
    else assert.ok(base.indices.length>0,f.id)
    if(['line','busbar','drop','distribution'].includes(t)){
      assert.equal(solids.length,0)
      for(let j=1;j<base.data.length;j+=STRIDE)assert.ok(base.data[j]>site.h+5.5)
    }else if(f.kind!=='line'&&t!=='lot')assert.ok(solids.length,f.id)
    for(const {a,b,r} of solids)assert.ok(segDist2(plot.start,a,b)>(r+.6)**2)
  }
})

test('rotor offsets preserve the same horizontal shaft and hub for the colour and shadow passes',()=>{
  const turbines=parts.filter(f=>f.yard.type==='turbine')
  assert.equal(turbines.length,4)
  for(const f of turbines){
    const a=f.yard,{data}=bake(f).base
    let count=0
    for(let j=0;j<data.length;j+=STRIDE)if(data[j+8]===T.rotor){
      const [x,y,z,nx,,nz,dx,dy]=data.subarray(j,j+8)
      assert.ok(Math.abs(x*nz-z*nx-dx)<.0001)
      assert.ok(Math.abs(y-dy-a.h-a.hub)<.0001)
      assert.ok(Math.hypot(dx,dy)<a.blade+.02)
      count++
    }
    assert.equal(count,3*5*4)
    const vertices=[],indices=[]
    yardSkyline(f,c,(x,y,z,rgb,kind)=>vertices.push({x,y,z,rgb,kind})-1,indices)
    assert.ok(indices.every(i=>i>=0&&i<vertices.length))
    const blades=vertices.filter(v=>v.kind===252||v.kind===253)
    assert.equal(blades.length,count)
    for(const v of blades)assert.ok(Math.abs(v.y-(((v.rgb>>8)&255)/8-16)-a.h-a.hub)<.064)
  }
})

test('each solar module has a separate tilted face and UV frame',()=>{
  let modules=0
  for(const f of parts.filter(f=>f.yard.type==='panels')){
    const {data}=bake(f).base
    let count=0
    for(let j=0;j<data.length;j+=STRIDE)if(data[j+8]===T.photovoltaic){
      assert.ok(Math.abs(data[j+4]-Math.cos(f.yard.tilt*Math.PI/180))<.0001)
      assert.ok(data[j+1]>site.h+1)
      assert.ok([0,1].includes(data[j+6])&&[0,1].includes(data[j+7]))
      count++
    }
    assert.equal(count,f.yard.columns*f.yard.rows*4)
    modules+=count/4
  }
  assert.equal(modules,1280)
})
