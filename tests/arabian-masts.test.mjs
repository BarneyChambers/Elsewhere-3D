import test from 'node:test'
import assert from 'node:assert/strict'
import {add,at,dot,normal,polygon,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {mastPins,mastPitch,wires} from '../src/street-cables.js'
import {arabianMast} from '../src/arabian-masts.js'

const p=[-11082258.7,4213678.36],v=[.6,-.8],along=normal(v),end=add(p,along,-mastPitch)
const y=133.714,grade=([x,z])=>y-.124*(x-p[0])+.167*(z-p[1])
function build(kind,gap=2,Type=Batch,district){
  const tags={building:'yes','building:levels':'4','elsewhere:district':'ar/'+kind+'/row'}
  const wall=rect(add(add(p,v,gap+3),along,-mastPitch/2),v,6,mastPitch+12)
  const tile={blocks:kind?[polygon('home',wall,tags)]:[],base:new Type(p),near:new Type(p),h:grade}
  const pins=mastPins(tile,p,v)
  arabianMast(tile,p,v,y,pins,district)
  return {tile,pins}
}

function geometry(batch){
  const {data,indices}=batch.bake(),points=[]
  assert(data.every(Number.isFinite)&&indices.every(i=>i<batch.n))
  for(let i=0;i<data.length;i+=STRIDE){
    const local=[data[i],data[i+2]]
    points.push({x:dot(local,v),z:dot(local,along),h:data[i+1]-y,skin:data[i+8]})
  }
  // Intersect a line along the road with the actual triangles. A wire
  // must enter and leave the porcelain. An open pier must admit daylight.
  function depths(x,h){
    const hits=[]
    for(let i=0;i<indices.length;i+=3){
      const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]]
      const cross=(x,h,t)=>x*(t.h-a.h)-h*(t.x-a.x)
      const d=cross(b.x-a.x,b.h-a.h,c)
      if(Math.abs(d)<1e-8)continue
      const s=cross(x-a.x,h-a.h,c)/d,t=-cross(x-a.x,h-a.h,b)/d
      if(s>=0&&t>=0&&s+t<=1)hits.push(a.z*(1-s-t)+b.z*s+c.z*t)
    }
    return hits
  }
  return {points,depths}
}

test('pierced concrete webs and forked heads stay planted on a slope inside the original walking radius',()=>{
  for(const kind of ['courts','souk','coastal','hillside','boulevard','villas','depot']){
    const {tile}=build(kind),layout=build(kind,2,BatchLayout).tile
    const {points,depths}=geometry(tile.base),foot=points.filter(t=>t.h<0)
    assert(foot.length>=4&&foot.every(t=>y+t.h<grade(add(add(p,v,t.x),along,t.z))))
    assert(points.every(t=>t.h>6.6||Math.hypot(t.x,t.z)<.135))
    assert(tile.base.n<=226&&tile.near.n<=80)
    for(const k of ['base','near']){
      assert.equal(tile[k].n,layout[k].n)
      assert.equal(tile[k].indices.length,layout[k].indices.length)
    }
    const pierced=['courts','souk','coastal','hillside'].includes(kind)
    assert.equal(depths(0,2.16).length===0,pierced)
    assert(depths(.069,2.16).length>=2)
    if(pierced)assert(depths(0,1.64+6.052/(kind==='hillside'?6:5)).length>=2)
    else assert.equal(depths(0,7.38).length,0)
  }
})

test('four conductors meet the insulators at the surveyed height through every crossarm cutback',()=>{
  for(const kind of ['courts','boulevard'])for(const gap of [1.2,.66882,.55,.39]){
    const {tile,pins}=build(kind,gap),{points,depths}=geometry(tile.base)
    for(const t of [...points,...geometry(tile.near).points]){
      assert(t.x<gap-.15&&Math.abs(t.x)<.825&&t.h<8.131)
      assert.notEqual(t.skin,T.light)
    }
    const spans=[],ends=mastPins(tile,end,v)
    wires({...tile,base:{beam:(a,b)=>spans.push([a,b])},owns:()=>true},p,v,end,pins)
    assert.equal(spans.length,32)
    for(const [i,x] of pins.entries()){
      const sides=depths(x,7.98)
      assert(Math.min(...sides)<-.021&&Math.max(...sides)>.021)
      assert.deepEqual(spans[8*i][0],at(add(p,v,x),y+7.98))
      assert.deepEqual(spans[8*i+7][1],at(add(end,v,ends[i]),grade(end)+7.98))
    }
  }
})

test('bare port, hill, courtyard and boulevard approaches borrow only their own mast',()=>{
  for(const [kind,flags] of [['coastal',{port:true}],['hillside',{mountain:true}],['courts',{}],['boulevard',{large:true}]]){
    const road=build(null,2,Batch,{lang:'ar',...flags}).tile,street=build(kind).tile
    assert.equal(road.district,undefined)
    for(const k of ['base','near'])assert.deepEqual(road[k].bake(),street[k].bake())
  }
})
