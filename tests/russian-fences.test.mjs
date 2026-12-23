import test from 'node:test'
import assert from 'node:assert/strict'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {World} from '../Elsewhere/src/world.js'
import {geometry} from '../src/actors.js'
import {boundary} from '../src/boundaries.js'
import {restoreBreaks} from '../src/breakage.js'
import {Game} from '../src/game.js'
import {add,dist,heading,random,sub} from '../src/geo.js'
import {offeredChoice} from '../src/interaction-choice.js'
import {Batch,BatchLayout,faceNormal,STRIDE,T} from '../src/mesh.js'
import {architecture} from '../src/regions.js'
import {syncBreaks} from '../src/road-debris.js'
import {russianFence,russianSection} from '../src/russian-fences.js'
import {joinery} from '../src/russian-verges.js'
import {Land} from '../src/tiles.js'
import {withinReach} from '../src/vicinity.js'

const quarters=['ru/timber/cottage','ru/perimeter/mansion','ru/estate/row']
const heights={picket:.82,rail:.92,iron:1.34,stone:1.1,brick:.84,hedge:1.04}
function plot(quarter,kind,C=Batch){
  const t={seed:55,key:'0:0',base:new C(),near:new C(),blocks:[],solids:[],shadows:[],labels:[],stock:[],
    h:([x,z])=>x*.074-.046*z,owns:([x])=>x<9,
    label(...args){this.labels.push(args)},loot(...args){this.stock.push(args)},
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}}
  const f={id:'home/lot3',tags:{building:'house','addr:housenumber':'41','elsewhere:district':quarter}}
  const g={id:f.id,f,o:[0,-4],u:[1,0],out:[0,1],facing:[-1,0],clear:([x],r)=>Math.abs(x-6.99)>.35+r,r:random(69)}
  boundary(t,g,[0,0],[16.3,0],{kind,h:heights[kind],color:0x675343},true)
  return {...t,g,next:g.r()}
}

test('fence finishes retain the path gap, parcel rolls, shadows, letterboxes and original breakage materials',()=>{
  const profile=({span,...s})=>({...s,span:span?.slice(0,2)})
  for(const kind of Object.keys(heights)){
    const plain=plot(undefined,kind)
    for(const quarter of quarters){
      const t=plot(quarter,kind),layout=plot(quarter,kind,BatchLayout)
      assert.deepEqual(t.solids.map(profile),plain.solids.map(profile))
      assert.deepEqual(layout.solids,t.solids)
      assert.ok(t.solids.every(s=>s.a[0]>7.34+s.r||s.b[0]<6.64-s.r))
      for(const k of ['next','stock','shadows'])assert.deepEqual(t[k],plain[k])
      assert.deepEqual(t.g.post,[0,0])
      assert.equal(t.stock[0][0],'home/lot3/post')
      assert.equal(t.labels[0][5],'41')
      for(const k of ['base','near']){
        const {data,indices}=t[k].bake()
        assert.equal(layout[k].n,t[k].n)
        assert.equal(layout[k].indices.length,indices.length)
        assert.ok(data.every(Number.isFinite))
        assert.ok(indices.every(i=>i<t[k].n))
      }
    }
  }
})

test('sawn boards, trusses and pierced grilles stay inside their sloping spans on either street face',()=>{
  const len=2.31,rise=.358
  for(const [kind,h] of Object.entries(heights)){
    if(kind==='hedge')continue
    const masonry=['iron','stone','brick'].includes(kind),patterns=new Set()
    for(const quarter of quarters)for(const side of [1,-1]){
      const {g,seed}=plot(quarter,kind),t={seed,base:new Batch(),near:new Batch(),owns:([x])=>x<2}
      g.out=[0,side]
      const russian=russianFence(t,g,true)
      russianSection(t,[0,0],[len,0],0,rise,{kind,h,color:0x675343,russian},[0,1],1,false)
      let low=0,high=0
      for(const batch of [t.base,t.near]){
        const {data,indices}=batch.bake()
        if(side===1&&batch===(kind==='picket'?t.base:t.near))patterns.add(Array.from(data).join(','))
        for(let i=0;i<data.length;i+=STRIDE){
          const x=data[i],z=data[i+2],height=data[i+1]-x*rise/len
          assert.ok(x>=0&&x<len+.001)
          assert.ok(Math.abs(z)<(masonry?.14:.066))
          if(kind==='picket'&&data[i+8]===T.woodwork)assert.ok(z*side>0)
          low=Math.min(low,height)
          high=Math.max(high,height)
        }
        for(let i=0;i<indices.length;i+=3){
          const [a,b,c]=Array.from(indices.subarray(i,i+3),j=>j*STRIDE)
          const normal=faceNormal(...[a,b,c].map(j=>data.subarray(j,j+3)))
          assert.ok(normal.reduce((sum,x,n)=>sum+x*data[a+3+n],0)>.9,'normal follows triangle winding')
        }
      }
      assert.ok(high<=h+.001&&high>h-.145)
      if(masonry)assert.ok(low<-.815,'the return still meets the lower neighbouring sector')
    }
    assert.equal(patterns.size,3)
  }
})

test('a saved broken garden panel removes just its own triangles when the near mesh arrives later',()=>{
  for(const kind of ['rail','picket','hedge']){
    const before=plot(undefined,kind),{a,b}=before.solids[0]
    const id=before.key+'/'+[a,b].map(p=>p.map(x=>Math.round(x*32).toString(36)).join(',')).join('/')
    for(const quarter of quarters){
      const d=plot(quarter,kind)
      restoreBreaks({breaks:new Map([[id,281]])},d)
      assert.deepEqual(d.solids.filter(s=>s.snapped),[d.solids[0]])
      const render={d},span=d.solids[0].span
      for(const [name,j] of [['base',2],['near',4]]){
        const data=d[name].bake(),expected=data.indices.slice()
        render[name]={geometry:geometry(data)}
        render.missing=0
        syncBreaks(render)
        const first=span[j],end=first+span[j+1]
        assert.ok(first>0&&end<expected.length)
        // A plain picket is completely drawn at distance. Its empty near
        // run must leave the gate and the letterbox hardware untouched.
        if(name==='near'&&kind==='picket'&&quarter!==quarters[0]){
          assert.equal(end,first)
          assert.equal(render.near.geometry.index.updateRanges.length,0)
        }else assert.ok(end>first)
        expected.fill(0,first,end)
        assert.deepEqual(render[name].geometry.index.array,expected)
      }
    }
  }
})

test('a mapped cottage and its fence share a workshop colour and its numbered letterbox still opens from the street',()=>{
  const seed='Salt-1XQQGTC',world=new World(seed),land=new Land(world)
  const d=land.generate(-89846,116823,0,'explore'),id='p2/-2751/3577/blfj3bm~bba/lot3-0'
  const room=d.rooms.find(r=>r.id===id),door=d.doors.find(r=>r.id===id)
  const f={id,p:room.p,tags:door.tags}
  const fence=russianFence({world,seed:world.s},{f,o:room.center,out:door.out},true)
  assert.ok(fence.timber)
  assert.equal(fence.paint,joinery(architecture(world,f),fabricFor(f.tags)).paint)
  assert.deepEqual(land.generate(-89846,116823,0,'explore','near'),d.near)
  assert.ok(d.labels.some(l=>l.text==='25'&&l.style?.ink===0xe7ebe5))
  const box=d.containers.find(item=>item.id===id+'/post'),p=add(box.p,door.out,1.07)
  const g=new Game({seed,p,centre:p,town:'Степанино',yaw:0},{mode:'explore'})
  g.integrate(d)
  g.p=p
  g.y=g.space.height(p)
  assert.ok(!g.space.solid(p,g.y,.32,1.84))
  g.camYaw=heading(sub(box.p,p))
  g.pitch=Math.atan2(g.y+1.23-box.y,dist(p,box.p))
  g.updateContext()
  assert.ok(withinReach(g,box))
  assert.equal(offeredChoice(g)?.item,box)
})
