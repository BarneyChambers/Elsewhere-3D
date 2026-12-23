import test from 'node:test'
import assert from 'node:assert/strict'
import {assertNearReplay} from './mesh-replay.mjs'
import {World} from '../Elsewhere/src/world.js'
import {basis,dir,dot,normal} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {LabelAtlas} from '../src/label-atlas.js'
import {municipalNotice,postNotice} from '../src/municipal-notices.js'
import {medinaDisplay} from '../src/medina.js'

const y=612.35,u=dir(.972),q=basis([0,0],u),v=normal(u)
const copy=['إخلاء','اتبع الإشارة','إذاعة الطوارئ','88.4 FM']
const make=Mesh=>({district:{lang:'ar'},base:new Mesh(),near:new Mesh(),lines:[],
  label(...args){this.lines.push(args)}})

test('door, shed and civic sheets share four Arabic radio cells and keep their headings clear',()=>{
  const cells=[],sheet=new LabelAtlas(cells)
  for(const hall of [undefined,{store:{}},{model:{mosque:true}}])for(const flip of [-1,1]){
    const a=make(Batch),b=make(BatchLayout)
    const draw=municipalNotice(a,undefined,hall)
    for(const tile of [a,b])draw(tile,q,u,flip,4,y)
    assert.deepEqual(a.lines,b.lines)
    assert.deepEqual(a.lines.map(l=>l[5]),copy)
    const {data}=a.base.bake()
    let paper=0,top=Infinity
    for(const [p,,h,w,height,text,c,s,style] of a.lines){
      assert.equal(s,flip)
      assert(h+height<top)
      assert.equal(style.rtl,text!=='88.4 FM')
      sheet.place(text,c,w/height,style)
      for(let i=0;i<data.length;i+=STRIDE){
        const d=dot([data[i],data[i+2]],v)
        assert(d<dot(p,v)+.001)
        if(hall?.store)assert(data[i+1]-y>.576&&data[i+1]-y<1.099)
        if(data[i+8]!==T.paper)continue
        assert(data[i+7]>.175&&data[i+7]<.65)
        assert(h+height<data[i+1]||h>data[i+1])
        paper++
      }
      if(hall&&!hall.store)assert(dot(p,v)>.29)
      top=h
    }
    assert.equal(paper,16)
    for(const key of ['base','near']){
      assert.equal(a[key].n,b[key].n)
      assert.equal(a[key].indices.length,b[key].indices.length)
    }
  }
  assert.equal(cells.length,4)
})

test('a narrow hospital pier admits a sheet between the frame and the adjacent glass',()=>{
  const tile=make(Batch)
  const holes=[{x:5,w:1.42,door:true},{x:2.22,w:2.28},{x:7.78,w:2.28}]
  postNotice(tile,municipalNotice(tile,'ar',{}),q,u,-1,y,5,1.42,{len:10,holes})
  const x=dot(tile.lines[0][0],u)
  assert(x>3.36+.434&&x<4.29-.471)
})

test('the mosque, workshops and rear apartments retain their physical doors and printed warnings',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.076}),land=new Land(world)
  for(const [i,j,id] of [
    [-938,-51857,'p0/-2/-124/b1btyadx~abaab/main'],
    [-86580,32921,'p1/-706/268/bamxv0q~abb/shed'],
    [-62980,206881,'p0/-151/496/bk4gkco~bbab/court/wing']
  ]){
    const data=land.generate(i,j,0,'explore')
    assert(data.doors.some(d=>d.id===id))
    for(const text of copy)assert.equal(data.labels.filter(l=>l.text===text).length,1)
    assert(!data.omittedDirections)
    assertNearReplay(land,i,j,data.near)
  }
})

// A factory wall may have no space at the doorway. The public notice
// then takes the broadest bay, which was also the default flowering vine.
function display(len,mid,dw,holes,variant){
  const posts=[],printed=[],panels=[]
  const facade={q,u,len,y,posts,open:true,front:true}
  const tile={near:{
    panel(p,axis,b,w,h,c,t){panels.push({x:dot(p,u),w,t})},
    box(p,b,w){panels.push({x:dot(p,u),w})}
  }}
  const before=structuredClone(holes)
  postNotice(tile,(...args)=>printed.push(args[4]),q,u,-1,y,mid,dw,{len,holes},posts)
  assert.equal(printed.length,1)
  const x=printed[0]
  assert.deepEqual(posts,[[x-.246,x+.246]])
  assert(medinaDisplay(tile,{seed:3,variant,city:{}},facade,holes))
  assert.deepEqual(holes,before)
  for(const panel of panels)assert(Math.abs(panel.x-x)>panel.w*.5+.246)
  return {x,panels}
}
test('a fitted notice leaves a second pier for either blossoms or a hanging carpet',()=>{
  for(const side of [-1,1])for(const variant of [0,2]){
    const holes=[{x:3.388+side*.236,w:1.13},{x:5,w:1.4,door:true},{x:6.612+side*.236,w:1.13}]
    const {x,panels}=display(10,5,1.4,holes,variant)
    assert.equal(Math.sign(x-5),-side)
    assert(panels.some(p=>p.t===(variant===2?T.rug:T.leaf)))
    assert(panels.every(p=>Math.sign(p.x-5)===side))
  }
})
test('a narrow pier keeps the actual notice and omits its overlapping vine',()=>{
  const {panels}=display(3.6,1.3,1.42,[{x:1.3,w:1.42,door:true}],0)
  assert.equal(panels.length,0)
})
