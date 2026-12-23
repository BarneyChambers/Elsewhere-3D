import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,dir,dist,dot,normal,polygon,rect,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {geometry} from '../src/actors.js'
import {bendLamps,restoreLamp} from '../src/lamp-impact.js'
import {bench,lamp} from '../src/streets.js'
import {streetFixtures} from '../src/street-fixtures.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const districts=['lilong','quay','arcade','gardens','finance','workUnits','mill']
const p=[0,0],a=.521,u=dir(a),v=normal(u)
function street(kind,Type=Batch){
  const tags={building:'yes','elsewhere:district':'zh/'+kind+'/row'}
  return {
    origin:p,key:'0:0',seed:8301,district:{lang:'zh',chinese:'lane'},
    blocks:[polygon('home',rect([0,10],[1,0],16,8),tags)],
    base:new Type(),near:new Type(),h:()=>0,lights:[],solids:[],fixtures:[],shadows:[],props:[],bounds:[],
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})},
    prop(...args){this.props.push(args)},obstacle(...args){this.bounds.push(args)}
  }
}

test('district lamps share a surveyed light source while the working signals retain their own head',()=>{
  const shapes=new Set()
  for(const kind of districts){
    const t=street(kind),layout=street(kind,BatchLayout)
    for(const d of [t,layout]){
      lamp(d,p,u,'lamp0')
      lamp(d,[9,11],u,'signal',{timing:5})
    }
    assert.deepEqual(t.solids,layout.solids)
    const [s,signal]=t.solids
    assert.equal(signal.lamp.signal,'signal')
    assert.deepEqual(s.lamp.source,{p:add(p,u,1.21),y:s.h+.07,kind:'lamp'})
    assert.equal(t.lights[0],s.lamp.source)
    let head=0,lens=0
    for(const [name,start,count] of [['base',s.lamp.base,s.lamp.n],['near',s.lamp.near,s.lamp.m]]){
      const {data,indices}=t[name].bake()
      assert.equal(data.length,layout[name].n*STRIDE)
      assert.equal(indices.length,layout[name].indices.length)
      assert.ok(data.every(Number.isFinite))
      for(let i=start;i<start+count;i++){
        const k=i*STRIDE,offset=[data[k],data[k+2]],h=data[k+1]-s.h
        const along=dot(offset,u)
        assert.ok(along<1.72&&Math.abs(dot(offset,v))<.188)
        if(along>.22)assert.ok(h>-.75)
        if(data[k+8]===T.light){
          assert.ok(Math.abs(along-1.21)<.409&&Math.abs(h-.07)<.337)
          lens++
        }
        head=Math.max(head,h)
      }
    }
    assert.ok(lens>0)
    shapes.add(Math.round(head*100))
    const unlit=street(kind)
    const tip=streetFixtures(unlit).lamp(unlit,p,u,5.7,0x333433,false)
    assert.ok(dist(tip,add(p,u,1.21))<.00001)
    for(const m of [unlit.base,unlit.near])
      assert.ok(!m.bake().data.some((n,i)=>i%STRIDE===8&&n===T.light))
  }
  assert.equal(shapes.size,6)
})

test('both kerb landings fit the lamp socket, extinguish all lit panes and spare the next post',()=>{
  for(const kind of districts)for(const sign of [-1,1]){
    const t=street(kind)
    lamp(t,p,u,'lamp0')
    lamp(t,[7,0],u,'other')
    const post=t.solids[0],l=post.lamp,twist=-.327
    const d={...t,base:t.base.bake(),near:t.near.bake()}
    const meshes={d,base:{geometry:geometry(d.base)},near:{geometry:geometry(d.near)}}
    const original={base:d.base.data.slice(),near:d.near.data.slice()}
    const pose=[a+sign*Math.PI/2+twist,Math.PI/2,twist,.697]
    restoreLamp({breaks:new Map([['0:0/lamp/0,0',pose]])},d,post)
    bendLamps(meshes,3)
    assert.ok(post.snapped&&!d.lights.includes(l.source))
    for(const [name,start,count] of [['base',l.base,l.n],['near',l.near,l.m]]){
      const buf=d[name].data,end=(start+count)*STRIDE
      assert.deepEqual(buf.slice(0,start*STRIDE),original[name].slice(0,start*STRIDE))
      assert.deepEqual(buf.slice(end),original[name].slice(end))
      for(let i=start*STRIDE;i<end;i+=STRIDE){
        assert.ok(buf[i+1]>=0&&buf[i+1]<.381)
        assert.notEqual(buf[i+8],T.light)
      }
    }
  }
})

test('sloping bench ends stay on the iron shoes and leave the seated player and approach clear',()=>{
  for(const kind of districts){
    const t=street(kind),plain=street(kind)
    plain.district.lang='en'
    for(const d of [t,plain]){
      d.h=x=>dot(x,u)*.182
      bench(d,p,u,'walk/bench')
    }
    for(const k of ['fixtures','bounds','shadows'])assert.deepEqual(t[k],plain[k])
    const {data}=t.near.bake()
    let bottom=0
    for(let i=0;i<data.length;i+=STRIDE){
      const at=[data[i],data[i+2]],x=Math.abs(dot(at,u))
      assert.ok(x>.842&&x<.921&&Math.abs(dot(at,v))<.327)
      assert.ok(data[i+1]<.842)
      bottom=Math.min(bottom,data[i+1])
    }
    assert.ok(bottom<-.185)
  }
})

test('the Qingling park bench keeps its original walk-in and sector detail replay',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.07}))
  const d=land.generate(83787,-18268,0,'explore'),space=new Space()
  space.add(d)
  const seat=d.fixtures.find(f=>f.id==='p1/683/-149/bl72wkl~bbbabb/bench')
  assert.equal(seat.type,'seat')
  const start=add(seat.p,seat.front,1.83),end=add(seat.p,seat.front,.885)
  assert.ok(dist(space.move(start,sub(end,start),seat.floor,.34),end)<.001)
  assert.deepEqual(land.generate(83787,-18268,0,'explore','near'),d.near)
})
