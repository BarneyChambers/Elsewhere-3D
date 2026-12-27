import assert from 'node:assert/strict'
import {assertNearReplay} from './mesh-replay.mjs'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,dot,dist,normal,sub} from '../src/geo.js'
import {threshold} from '../src/house-trim.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Space,stepUnder} from '../src/space.js'
import {Land} from '../src/tiles.js'

function entry(district,form,flip,edge,medina,Mesh=Batch){
  const u=[.8,.6],out=normal(u).map(v=>v*flip),y=517.438,mid=4.3
  const q=(x,z)=>add(add([0,0],u,x-mid),out,z)
  const f={id:'home',tags:{'addr:housenumber':'301','building:material':district==='courts'?'adobe':'stone'}}
  const door={p:[0,0],u,out,y,w:1.42},room={tier:1,district:{region:'ar',district,form}}
  const wall={len:8.6,holes:[{x:mid,w:door.w,door:true},{x:mid+edge+.52,w:1.04},{x:mid-3.05,w:1.33}]}
  const tile={seed:39,base:new Mesh(),near:new Mesh(),labels:[],label(...args){this.labels.push(args)},
    h:p=>y-.131-dot(p,u)*.121-dot(p,out)*.038}
  threshold(tile,f,door,room,wall,q,u,flip,y,mid,true,{trim:0xe7d1ba,medina})
  return {tile,door,q,wall}
}

test('fitted sills, bells and house numbers clear moving leaves and neighbouring glazing in either winding',()=>{
  const colours=new Set()
  for(const [district,form] of [['courts','row'],['coastal','merchant'],['hillside','terrace'],['villas','villa'],['villas','walkup']]){
    for(const flip of [-1,1])for(const edge of [1.18,1.503,2.83])for(const medina of [true,false]){
      const {tile,door,q,wall}=entry(district,form,flip,edge,medina)
      const layout=entry(district,form,flip,edge,medina,BatchLayout)
      const {data,indices}=tile.near.bake()
      assert.equal(tile.base.n,layout.tile.base.n)
      assert.equal(layout.tile.near.n,tile.near.n)
      assert.equal(layout.tile.near.indices.length,indices.length)
      assert.deepEqual(layout.tile.labels,tile.labels)
      assert(data.every(Number.isFinite)&&indices.every(i=>i<tile.near.n))
      const {u,out,y}=door,good=edge>1.49
      assert.equal(tile.labels.length,5)
      const [pos,,bottom,w,h,text,ink,side]=tile.labels[0]
      assert.equal(text,'301')
      assert.equal(side,flip)
      assert(good?dot(pos,u)-w/2>.898&&dot(pos,u)+w/2<edge:bottom-y>2.37&&bottom+h<y+2.55)
      colours.add(ink)
      assert.deepEqual(door.porch,good&&!medina?{p:q(4.3+1.185,.585),y:y+2.052,kind:'porch'}:undefined)
      let lamp=0,paper=0,feet=0,inlay=0
      for(const {data} of [tile.near.bake(),tile.base.bake()])for(let i=0;i<data.length;i+=STRIDE){
        const p=[data[i],data[i+2]],height=data[i+1]-y,t=data[i+8],x=dot(p,u)
        if(height<.04){
          assert(stepUnder(door,...p))
          if(height<-.161){
            assert(data[i+1]<tile.h(p))
            feet++
          }
          if(t===T.rug||t===T.louver)inlay++
        }else if(height<2.37){
          assert(Math.abs(x)>.89)
          for(const cut of wall.holes)assert(Math.abs(4.3+x-cut.x)>cut.w*.5+.024)
        }
        if(t===T.tube)lamp++
        if(t===T.paper)paper++
      }
      assert.equal(lamp>0,!!door.porch)
      assert(feet>=8&&inlay>0&&paper>0)
    }
  }
  assert(colours.size>=3)
})

test('only the paper body remains on Arabic notices with separate radio and headline cells',()=>{
  for(const flip of [-1,1]){
    const {tile,door}=entry('hillside','terrace',flip,2.19,false)
    const lines=tile.labels.slice(1)
    assert.deepEqual(lines.map(l=>l[5]),['إخلاء','اتبع الإشارة','إذاعة الطوارئ','88.4 FM'])
    assert.deepEqual(lines.map(l=>l[8].rtl),[true,true,true,false])
    const {data}=tile.base.bake()
    const sheet=[]
    for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.paper){
      assert(data[i+7]>.175&&data[i+7]<.65)
      sheet.push(data[i+1])
    }
    assert.equal(sheet.length,4)
    let bottom=Infinity
    for(const [p,,y,,h,,,side] of lines){
      assert.equal(side,flip)
      assert(y+h<bottom)
      assert(y+h<Math.min(...sheet)||y>Math.max(...sheet))
      assert(Math.abs(dot(p,door.u)+1.339)<.001)
      bottom=y
    }
  }
})

// Space.add indexes rooms and solids in place. Keep each door trial independent.
let winterStreet
function winterBlock(){
  if(!winterStreet){
    const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.08}))
    const tile=land.generate(188550,122371,0,'explore')
    assertNearReplay(land,188550,122371,tile.near)
    winterStreet=tile
  }
  return structuredClone(winterStreet)
}

test('a low winter eave shelters the same porch supports and traversable door',()=>{
  const block=winterBlock(),space=new Space()
  const id='p0/452/293/b1r547hw~bababbab/lot4-2'
  const {p,u,out,y}=block.doors.find(d=>d.id===id)
  const q=(x,z)=>add(add(p,u,x),out,z)
  space.add(block)
  for(const s of [-1,1]){
    const post=q(s*1.291,1.417782835-.174)
    assert(block.solids.some(v=>v.garden&&v.r===.135&&dist(v.a,post)<.001))
    assert(space.solid(post,y,.17))
  }
  assert(space.solid(p,y,.27))
  let seams=0
  const {data}=block.base
  for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.seam){
    const delta=sub(add(block.origin,[data[i],data[i+2]]),p)
    if(Math.abs(dot(delta,u))<1.516&&dot(delta,out)>.54&&dot(delta,out)<1.419&&data[i+1]-y<3){
      assert(data[i+1]-y<2.76)
      seams++
    }
  }
  assert(seams>=4)
  space.open.add(id)
  const start=q(0,1.67),end=q(0,-.87)
  assert.equal(space.room(space.move(start,sub(end,start),y,.27),y)?.id,id)
})

test('the sloping corner of number eleven reaches grade without moving its recorded step',()=>{
  const tile=winterBlock(),space=new Space()
  space.add(tile)
  const id='p0/452/293/b1r547hw~bababbbb/lot5-3'
  const door=tile.doors.find(d=>d.id===id)
  assert.equal(door.tags['addr:housenumber'],'11')
  const {p,u,out,y}=door,q=(x,z)=>add(add(p,u,x),out,z)
  const tip=q(.8675,.5075),floor=space.height(tip)
  assert(y-floor>.19)
  assert.equal(space.stepAt(tip),door)
  assert.equal(space.ground(tip,y),y+.01)
  assert(!space.stepAt(q(.877,.515)))
  const {data}=tile.near
  let fitted=0
  for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.ashlar&&data[i+1]<floor){
    const [x,z]=sub(add(tile.origin,[data[i],data[i+2]]),tip)
    if(Math.hypot(x,z)<.002)fitted++
  }
  assert(fitted>=2)
  assert(space.solid(p,y,.27))
  space.open.add(id)
  const start=q(0,.81),end=q(0,-.81)
  assert.equal(space.room(space.move(start,sub(end,start),y,.27),y)?.id,id)
})
