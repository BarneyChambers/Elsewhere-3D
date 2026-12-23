import {isDeepStrictEqual} from 'node:util'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {basis,dir,dot,normal} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {LabelAtlas} from '../src/label-atlas.js'
import {municipalNotice,postNotice} from '../src/municipal-notices.js'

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
    assert(isDeepStrictEqual(land.generate(i,j,0,'explore','near'),data.near),id)
  }
})
