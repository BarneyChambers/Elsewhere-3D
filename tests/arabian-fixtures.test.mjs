import test from 'node:test'
import assert from 'node:assert/strict'
import {assertNearReplay} from './mesh-replay.mjs'
import {World} from '../Elsewhere/src/world.js'
import {geometry} from '../src/actors.js'
import {arabianQuarter} from '../src/arabian-street-fittings.js'
import {add,basis,dist,dot,line,normal,point,polygon,rect,sub} from '../src/geo.js'
import {bendLamps,restoreLamp} from '../src/lamp-impact.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {placeSign,pointFeature} from '../src/sites.js'
import {Space} from '../src/space.js'
import {streetFixtures} from '../src/street-fixtures.js'
import {lamp,stop} from '../src/streets.js'
import {Land} from '../src/tiles.js'

const origin=[0,0],axis=[1,0],name='شارع قلعة السرو الرئيسي'
const bus=point('stop/1',origin,{highway:'bus_stop',name})
const block=(id,quarter,z)=>polygon(id,rect([0,z],axis,14,5),{building:'yes','elsewhere:district':quarter+'/block'})
const kinds=['boulevard','souk','courts','coastal','hillside','villas','depot']

function street(kind,road='tertiary',C=Batch){
  return {origin,key:'0:0',seed:8301,district:{lang:'ar',large:true},blocks:[block('home','ar/'+kind,13)],
    paths:[line('lane',[[-12,-6],[12,-6]],{highway:road})],base:new C(),near:new C(),
    solids:[],shadows:[],lights:[],fixtures:[],labels:[],obstacles:[],bags:[],props:[],
    h:()=>0,owns:()=>true,solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})},
    obstacle(...a){this.obstacles.push(a)},prop(...a){this.props.push(a)},
    loot(...a){this.bags.push(a)},label(...a){this.labels.push(a)}}
}

test('ordinary fixtures survive an absent or unrelated language, and mixed frontages stay in the local region',()=>{
  const samples=[undefined,{lang:'en'},{lang:'ur'},{lang:'fr'},{}].map(district=>{
    const t=street('courts')
    t.district=district
    assert.equal(streetFixtures(t),undefined)
    lamp(t,origin,axis,'lamp0')
    stop(t,origin,axis,bus)
    assert(!t.busPads)
    assert.equal(t.labels[0][5],'BUS')
    return [t.solids,t.fixtures,t.lights,t.labels,t.props,t.base.bake(),t.near.bake()]
  })
  for(const s of samples.slice(1))assert.deepEqual(s,samples[0])
  const t=street('souk')
  t.blocks.push(block('lane','zh/lilong',7),block('flat','ru/estate',5))
  assert.equal(arabianQuarter(t,origin),'souk')
  t.blocks.shift()
  assert.equal(arabianQuarter(t,origin),'boulevard')
  t.district.port=true
  assert.equal(arabianQuarter(t,origin),'coastal')
})

test('sloping bus stops retain the same seat, platform, rear wall, bag and both open ends',()=>{
  const u=[.6,.8],q=basis(origin,u),v=normal(u)
  for(const kind of kinds){
    const t=street(kind),layout=street(kind,'tertiary',BatchLayout),reference=street(kind)
    delete reference.district
    for(const tile of [t,layout,reference]){
      tile.h=p=>832.1-.069*p[1]
      stop(tile,origin,u,bus)
    }
    for(const field of ['solids','obstacles','fixtures','bags','shadows'])assert.deepEqual(t[field],reference[field])
    assert.deepEqual(t.busPads,layout.busPads)
    assert.equal(t.busPads.length,1)
    assert.equal(t.bags[0][0],bus.id+'/lost')
    const roof=new Set(),b=q(2.6,0),y=Math.max(t.h(b),t.h(q(-1.17,0)))
    for(const band of ['base','near']){
      const {data,indices}=t[band].bake()
      assert.equal(t[band].n,layout[band].n)
      assert.equal(indices.length,layout[band].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(j=>j<t[band].n))
      for(let j=0;j<data.length;j+=STRIDE){
        const local=sub([data[j],data[j+2]],b)
        const x=dot(local,u),z=dot(local,v),h=data[j+1]-y
        if(x< -1.55)continue
        assert(Math.abs(x)<1.52&&Math.abs(z)<.81&&h<3.08)
        if(h<2&&Math.abs(x)<.81)assert(z>.41)
        if(h>2.36)roof.add(data[j+8])
      }
    }
    const skin={coastal:T.cloth,boulevard:T.photovoltaic}
    assert(roof.has(skin[kind]??T.seam))
    assert(t.base.n+t.near.n<1550)
  }
})

test('minor roads get narrow flags and a lean roof while a footway keeps only the two-sided stop flag',()=>{
  for(const road of ['service','residential','living_street']){
    const t=street('boulevard',road),main=street('boulevard')
    for(const tile of [t,main])stop(tile,origin,axis,bus)
    assert(t.labels[0][3]<main.labels[0][3])
    assert(t.base.n+t.near.n<=main.base.n+main.near.n)
    for(const title of [name,'حافلة']){
      const sides=t.labels.filter(l=>l[5]===title)
      assert.deepEqual(sides.map(l=>l[7]),[-1,1])
      assert(sides.every(l=>l[8].rtl&&l[9]))
    }
    const verge=street('courts',road)
    verge.paths.push(line('walk',[[-6,1.6],[6,1.6]],{highway:'footway'},{pavement:'main'}))
    stop(verge,origin,axis,bus)
    assert.equal(verge.solids.length,1)
    assert(!verge.fixtures.length&&!verge.bags.length&&!verge.busPads)
    assert.deepEqual(verge.labels.map(l=>l[5]),['حافلة',name,'حافلة',name])
  }
  const node=point('stop/2',[63,0],bus.tags),owner=street('courts'),other=street('courts')
  owner.paths=other.paths=[line('road',[[20,-7],[160,-7]],{highway:'primary'})]
  other.owns=()=>false
  other.box=[64,-64,192,64]
  for(const t of [owner,other])pointFeature(t,node)
  assert(owner.busPads[0].p[0]>64)
  assert.deepEqual(other.busPads,owner.busPads)
  assert(!other.fixtures.length&&!other.base.n&&!other.near.n)
})

test('town and street plaques preserve the surveyed name on both faces and the original place post',()=>{
  const town=point('place',origin,{place:'town',name:'بئر الجبل'})
  const t=street('courts'),plain=street('courts')
  delete plain.district
  for(const tile of [t,plain]){
    tile.fs=[town,...tile.paths]
    tile.vehicles=[]
    placeSign(tile,town)
  }
  assert.deepEqual(t.solids,plain.solids)
  assert.equal(t.solids[0].sign,town.id)
  streetFixtures(t).plaque(t,origin,axis,5,name)
  assert.deepEqual(t.labels.map(l=>l[5]),[town.tags.name,town.tags.name,name,name])
  assert.deepEqual(t.labels.map(l=>l[7]),[-1,1,-1,1])
  assert(t.labels.every(l=>l[8].rtl))
  assert(t.labels.slice(2).every(l=>l[9]))
})

test('lanterns, pendants and reflectors share the night source and fold inside their own mesh ranges',()=>{
  const u=[.6,.8]
  for(const kind of kinds){
    const t=street(kind),layout=street(kind,'primary',BatchLayout)
    for(const tile of [t,layout]){
      lamp(tile,origin,u,'lamp0')
      lamp(tile,[8,5],u,'signal',{timing:5})
    }
    assert.deepEqual(t.solids,layout.solids)
    const [post,signal]=t.solids
    assert.equal(signal.lamp.signal,'signal')
    assert.deepEqual(post.lamp.source,{p:add(origin,u,1.21),y:post.h+.07,kind:'lamp'})
    const d={...t,base:t.base.bake(),near:t.near.bake()}
    const old=[d.base.data.slice(),d.near.data.slice()]
    const batches={d,base:{geometry:geometry(d.base)},near:{geometry:geometry(d.near)}}
    const breaks=new Map([['0:0/lamp/0,0',[Math.atan2(.6,-.8),Math.PI*.5,0,.9]]])
    restoreLamp({breaks},d,post)
    bendLamps(batches,2)
    assert(post.snapped&&!d.lights.length)
    const {base,n,near,m}=post.lamp
    assert(n+m<380)
    for(const [i,b,start,size] of [[0,d.base,base,n],[1,d.near,near,m]]){
      const x=start*STRIDE,z=(start+size)*STRIDE
      assert.deepEqual(b.data.slice(0,x),old[i].slice(0,x))
      assert.deepEqual(b.data.slice(z),old[i].slice(z))
      for(let j=x;j<z;j+=STRIDE){
        assert(b.data[j+1]>=0&&b.data[j+1]<.38)
        assert.notEqual(b.data[j+8],T.light)
      }
    }
  }
})

test('a real shaded bench remains accessible after a late detail load and its stop name stays in the sign atlas',()=>{
  const land=new Land(new World('Salt-1XQQGTC')),space=new Space()
  const tile=land.generate(-95088,26027,0,'explore'),id='stop/-12171263987,3331438063'
  space.add(tile)
  const seat=tile.fixtures.find(f=>f.id===id),bag=tile.containers.find(c=>c.id===id+'/lost')
  assert.equal(seat.type,'seat')
  assert.equal(bag.kind,'bag')
  assert(dist(bag.p,seat.p)<1.26)
  for(const title of [name,'حافلة'])assert(tile.labels.some(l=>l.text===title&&l.style?.rtl))
  assert(!tile.omittedDirections)
  const start=add(seat.p,seat.front,1.742),end=add(seat.p,seat.front,.873)
  assert(dist(space.move(start,sub(end,start),space.height(end)),end)<.02)
  assertNearReplay(land,-95088,26027,tile.near)
})
