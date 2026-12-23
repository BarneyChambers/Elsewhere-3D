import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,basis,dir,dist,dot,gridHash,normal,polygon,rect,sub} from '../src/geo.js'
import {streetFixtures} from '../src/street-fixtures.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const pins=[-.72,-.4,.4,.72],p=[10724782.14,-2338299.911],v=dir(.763),along=normal(v),q=basis(p,v)
const y=164.831
function post(kind,Type=Batch,close=false,terminals=pins){
  const tags={building:'yes','elsewhere:district':'zh/'+kind+'/row'}
  const wall=polygon('home',rect(q(0,close?.39:6),v,4,.35),tags)
  let seed=0
  while(gridHash(seed,...p.map(Math.round))%3!==2)seed++
  const tile={seed,district:{lang:'zh',chinese:'lane'},blocks:[wall],labels:[],base:new Type(p),near:new Type(p),
    label(c,u,b,w,h,text,side,flip){
      this.labels.push({text,flip,u})
      this.base.panel(c,u,b,w,h,0xffffff,T.sign)
    }}
  streetFixtures(tile).mast(tile,p,v,y,terminals)
  return tile
}

function vertices(m){
  const {data,indices}=m.bake(),pts=[]
  assert.ok(indices.every(i=>i*STRIDE<data.length)&&data.every(Number.isFinite))
  for(let i=0;i<data.length;i+=STRIDE){
    const offset=[data[i],data[i+2]]
    pts.push({x:dot(offset,v),z:dot(offset,along),h:data[i+1]-y,skin:data[i+8],colour:data[i+9]})
  }
  return pts
}

test('old brush bands, lane notices and newer hazard markings all fit the original .135 m column',()=>{
  for(const kind of ['lilong','quay','finance','gardens','workUnits']){
    const t=post(kind),layout=post(kind,BatchLayout)
    const old=['lilong','quay'].includes(kind)
    for(const k of ['base','near']){
      assert.equal(t[k].n,layout[k].n)
      assert.equal(t[k].indices.length,layout[k].indices.length)
    }
    const pts=[...vertices(t.base),...vertices(t.near)]
    const low=pts.filter(a=>a.h<=2.04)
    assert.ok(low.every(a=>Math.hypot(a.x,a.z)<=.135))
    assert.ok(low.some(a=>a.colour===(old?0x98442e:0xe4a041)))
    assert.equal(t.labels.length,Number(old))
    if(old){
      assert.match(t.labels[0].text,/^(禁止攀登|当心触电)$/)
      assert.equal(t.labels[0].flip,1)
      assert.ok(dot(normal(t.labels[0].u),v)<-.999)
    }
    assert.ok(pts.every(a=>a.h<=8.131&&Math.abs(a.x)<.825))
    for(const x of pins){
      const pin=pts.filter(a=>a.skin===T.ceramic&&Math.abs(a.x-x)<.076)
      assert.ok(pin.some(a=>a.h>7.96&&a.h<8.06)&&pin.some(a=>a.h<7.84))
    }
  }
})

test('shorter crossarms retain four insulators without a brace hanging in open space',()=>{
  for(const kind of ['lilong','finance'])for(const offsets of [[-.72,-.4,.285,.481],[-.72,-.546,-.372,-.198]]){
    const t=post(kind,Batch,false,offsets)
    const head=[...vertices(t.base),...vertices(t.near)].filter(a=>a.h>6.88)
    assert.ok(head.every(a=>a.x<=Math.max(0,offsets[3])+.125))
    for(const x of offsets)assert.ok(head.some(a=>a.skin===T.ceramic&&a.h>7.94&&Math.abs(a.x-x)<.075))
  }
})

test('a narrow gap at a house keeps the original wire reach without low fittings or cross braces',()=>{
  for(const close of [false,true]){
    const t=post('lilong',Batch,close)
    const pts=[...vertices(t.base),...vertices(t.near)]
    const hardware=pts.filter(a=>a.h<7.65&&Math.hypot(a.x,a.z)>.14)
    assert.equal(hardware.length>0,!close)
    assert.ok(hardware.every(a=>a.h>3))
  }
})

test('the raised post at Shangpu keeps the house accessible and all four lines reach the next pole',()=>{
  const land=new Land(new World('Elsewhere',{cacheScale:.07}))
  const d=land.generate(2376,-9773,0,'explore'),space=new Space()
  const door=d.doors.find(s=>s.id==='p2/73/-299/bijflq7~bb/lot2-1')
  const posts=d.solids.filter(s=>s.r===.135&&dist(s.a,s.b)<.0001)
  const high=posts.find(s=>dist(s.a,door.p)<1.45)
  assert.ok(Math.abs(high.y-door.y-3.55)<.0001)
  space.add(d)
  const start=add(door.p,door.out,1.73),end=add(door.p,door.out,-.954)
  const gap=(a,b)=>dist(space.move(a,sub(b,a),door.y,.34),b)
  assert.ok(gap(start,end)>1)
  space.open.add(door.id)
  assert.ok(!space.solid(high.a,door.y,.34,1.68))
  assert.ok(gap(start,end)<.001&&gap(end,start)<.001)
  const axis=[.631275136,.775558961],next=add(high.a,normal(axis),-34)
  const other=posts.find(s=>dist(s.a,next)<.002)
  assert.equal(other.h,8)
  const data=d.base.data
  for(const post of [high,other])for(const pin of pins){
    const [x,z]=sub(add(post.a,axis,pin),d.origin),h=post.y+post.h-.02
    let hits=0
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]!==T.solid||data[k+9]!==0x272924)continue
      if(Math.hypot(data[k]-x,data[k+2]-z,data[k+1]-h)<.024)hits++
    }
    assert.ok(hits>=3,'wire missed its insulator')
  }
  assert.deepEqual(land.generate(2376,-9773,0,'explore','near'),d.near)
})
