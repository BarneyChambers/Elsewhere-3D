import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,dist,dot,lerp,line,normal,point,polygon,rect,sub,tile,unit} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {streetFixtures} from '../src/street-fixtures.js'
import {stop} from '../src/streets.js'

const pad=[25092636.794,-13947246.914],u=[.8,.6],v=normal(u),q=basis(pad,u)
const bus=point('stop/1',pad,{highway:'bus_stop',name:'新城大街'})
const kinds=['lilong','quay','arcade','finance','gardens','workUnits','mill']
function site(kind,B=Batch){
  const wall=polygon('home',rect(add(pad,[-21,17]),[1,0],14,8),
    {building:'yes','elsewhere:district':'zh/'+kind+'/block'})
  return {seed:8321,district:{lang:'zh'},blocks:[wall],base:new B(pad),near:new B(pad),
    paths:[line('road',[add(pad,[10,-72]),add(pad,[10,72])],{highway:'tertiary'})],
    solids:[],shadows:[],fixtures:[],labels:[],obstacles:[],bags:[],props:[],
    h:p=>168.438+dot(sub(p,pad),u)*.069,
    solid(...a){this.solids.push(a)},obstacle(...a){this.obstacles.push(a)},
    prop(...a){this.props.push(a)},loot(...a){this.bags.push(a)},
    label(...a){this.labels.push(a);this.base.panel(...a.slice(0,5),0xffffff,T.sign)}}
}

function vertices(m,origin=pad){
  const {data,indices}=m.bake(),result=[]
  assert(data.every(Number.isFinite)&&indices.every(i=>i*STRIDE<data.length))
  for(let i=0;i<data.length;i+=STRIDE){
    const delta=sub([data[i],data[i+2]],sub(origin,pad))
    result.push({x:dot(delta,u),z:dot(delta,v),h:data[i+1],c:data[i+9],t:data[i+8]})
  }
  return result
}

test('north-up reader maps keep the surveyed road, building and platform on both faces',()=>{
  const t=site('gardens'),p=q(-1.17,0),y=t.h(p)
  const f=point('stop/1',pad,{...bus.tags,local_ref:'B'})
  streetFixtures(t).plate(t,p,u,y,f.tags.name,f)
  assert.deepEqual(t.solids,[[p,p,y,3.08,null,.05]])
  const pts=vertices(t.near,p)
  for(const s of [-1,1]){
    const labels=t.labels.filter(a=>a[7]===s)
    assert.deepEqual(labels.map(a=>a[5]),['公交','新城大街','站台 B','本站','北'])
    assert(labels.slice(0,2).every(a=>a[9]))
    const face=pts.filter(a=>a.z*s>.058)
    const roof=face.filter(a=>a.c===0x6a8177)
    assert.equal(roof.length,4)
    assert(roof.every(a=>a.x*s<-.062&&a.h-y<1.45))
    const road=face.filter(a=>a.c===0xfffcf3&&a.h-y>1.3)
    assert.equal(road.length,4)
    assert(road.every(a=>a.x*s>.024&&a.x*s<.074&&Math.abs(a.h-y-1.503)<.19))
  }
  const all=[...vertices(t.base,p),...pts]
  assert(all.every(a=>Math.abs(a.x)<.63&&Math.abs(a.z)<.075&&a.h-y<=3.08))
  assert(all.filter(a=>a.h-y<2.09).every(a=>Math.abs(a.x)<.24))
  assert(!all.some(a=>a.t===T.paper))
})

test('the same sloping shelter reserves the same bench, bag and passages on either verge',()=>{
  for(const kind of kinds)for(const side of [-1,1]){
    const actual=site(kind),layout=site(kind,BatchLayout),control=site(kind)
    delete control.district
    for(const t of [actual,layout,control]){
      if(side<0)t.blocks.push(polygon('pillar',rect(q(-1.17,0),u,.32,.35),{building:'yes'}))
      stop(t,pad,u,bus)
    }
    for(const key of ['solids','obstacles','bags','fixtures','shadows'])assert.deepEqual(actual[key],control[key])
    assert.deepEqual(actual.busPads,layout.busPads)
    assert.deepEqual(actual.fixtures[0].p,q(2.6*side,0))
    assert.equal(actual.bags[0][0],bus.id+'/lost')
    for(const band of ['base','near']){
      assert.equal(actual[band].n,layout[band].n)
      assert.equal(actual[band].indices.length,layout[band].indices.length)
    }
    const mask=site(kind)
    stop(mask,pad,u,bus,true)
    assert.equal(mask.busPads.length,1)
    assert(!mask.solids.length&&!mask.fixtures.length&&!mask.bags.length&&!mask.base.n&&!mask.near.n)
  }
})

test('the rear rail contains every low fitting while district roofs stay inside the boarding pad',()=>{
  const peaks=new Set(),b=q(2.6,0)
  for(const kind of kinds){
    const t=site(kind),grade=t.h(q(-1.17,0))
    streetFixtures(t).shelter(t,b,u,grade,bus)
    const level=t.h(q(3.91,.53)),all=[...vertices(t.base,b),...vertices(t.near,b)]
    assert(all.every(a=>Math.abs(a.x)<1.505&&Math.abs(a.z)<.81))
    const low=all.filter(a=>a.h-t.h(q(2.6+a.x,a.z))<2.08)
    assert(low.length&&low.every(a=>a.z>=.4649&&a.z<=.6151))
    const old=['lilong','quay','arcade'].includes(kind)
    assert.equal(all.some(a=>a.t===T.greyTile),old)
    peaks.add(Math.round(1000*(Math.max(...all.map(a=>a.h))-level)))
    assert(all.some(a=>a.t===T.light)&&all.some(a=>a.t===T.glass))
  }
  assert.equal(peaks.size,4)
})

test('the two localized poster slots can share a screen with a painted river scene',()=>{
  const t=site('gardens')
  t.seed=8349 // Printed pair facing passengers, painted range at the rear.
  t.base.edition={lang:'zh',prints:[]}
  streetFixtures(t).shelter(t,q(2.6,0),u,t.h(q(-1.17,0)),bus)
  const all=vertices(t.base,q(2.6,0))
  assert.equal(all.filter(a=>a.t===T.bill&&a.z<.54).length,8)
  assert(all.some(a=>a.c===0xcd5035&&a.z>.54))
})

test('walking from the boarding point around the bench and bag at two mapped shelters',()=>{
  for(const [seed,p,id,name] of [
    ['Elsewhere',[25092621.25555206,-13947161.276515888],'stop/25092621256,-13947161277','新城大街'],
    ['Salt-1XQQGTC',[-17146221.993012603,5665902.036196396],'stop/-17146221993,5665902036','北门大道']
  ]){
    const d=new Land(new World(seed)).generate(...p.map(tile),0,'explore'),space=new Space()
    space.add(d)
    const seat=d.fixtures.find(g=>g.id===id),bag=d.containers.find(g=>g.id===id+'/lost')
    assert.equal(seat.type,'seat')
    assert.equal(bag.kind,'bag')
    const q=basis(seat.p,unit(sub(seat.p,p)))
    assert(dist(bag.p,q(1.253,0))<.001)
    for(const text of [name,'公交','周边道路'])assert(d.labels.some(l=>l.text===text))
    const path=[p,q(-1.59,-.15),q(-1.55,-.856),q(0,-.89),q(.08,-.755),q(1.171,-.817),
      q(2.041,-.751),q(2.041,.179),q(2.01,1.115),q(0,1.144),q(-1.985,.97),q(-1.973,-.209),p]
    let current=p,y=space.ground(p)
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],n=Math.ceil(dist(a,b)/.12)
      for(let j=1;j<=n;j++){
        const target=lerp(a,b,j/n)
        current=space.move(current,sub(target,current),y,.34,1.74)
        assert(dist(current,target)<.01,'walk blocked at '+current)
        y=space.ground(current,y)
      }
    }
  }
})
