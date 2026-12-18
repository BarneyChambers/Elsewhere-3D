import {test} from 'node:test'
import assert from 'node:assert/strict'
import {point,line,polygon,add,tileAt,segDist2,centerBox,dist2,width} from '../src/geo.js'
import {placeSign} from '../src/sites.js'
import {vergeLamp,clearLamp,signPositions} from '../src/streetlights.js'
import {Land} from '../src/tiles.js'
import {World} from '../Elsewhere/src/world.js'

test('an angled boarding approach stays clear when a lamp moves towards the kerb',()=>{
  const road=line('lane',[[0,0],[80,0]],{highway:'residential',width:'8'})
  const walk=line('approach',[[42,14],[42,6.5]],{highway:'footway'},{roadAnchor:[38,0]})
  const light=point('lane/lamp/1/1',[41,7],{highway:'street_lamp'})
  const fs=[road,light,walk],before=structuredClone(fs)
  assert.equal(clearLamp([41,4.84],fs,light.id),false)
  const post=vergeLamp(light,fs)
  assert.ok(post&&post.p[1]>4.58)
  assert.ok(segDist2(post.p,walk.p.at(-1),walk.roadAnchor)>(width(walk.tags)/2+.58)**2)
  assert.deepEqual(fs,before)
})

test('a narrow survey verge moves outside the painted lane and clear of a crossing driveway',()=>{
  const main=line('main',[[5,5],[120,5]],{highway:'primary',width:'9'})
  const drive=line('access',[[62,5],[62,35]],{highway:'service',service:'driveway'})
  const node=point('main/lamp/1/1',[62,7],{highway:'street_lamp'})
  const fs=[main,drive,node],before=structuredClone(fs)
  const post=vergeLamp(node,fs)
  assert(post.p[1]>10.08&&Math.abs(post.p[0]-62)>1.98)
  assert.equal(post.u[1],-1)
  assert.deepEqual(vergeLamp(node,[node,drive,main]),post)
  assert.deepEqual(fs,before)
  const wall=polygon('home',[[42,10],[82,10],[82,36],[42,36]],{building:'house'})
  assert.equal(vergeLamp(node,[...fs,wall]),undefined)
  assert.equal(clearLamp([25,9.67],fs),false)
})

test('a mapped lantern in a real city sits off every road in its home and neighbouring sectors',()=>{
  const w=new World('Salt-1XQQGTC'),land=new Land(w)
  const d=land.generate(29107,-38890,0)
  const lamps=d.solids.filter(s=>s.lamp&&!s.lamp.signal)
  assert(lamps.length>0)
  const roads=w.query([d.origin[0]-99,d.origin[1]-99,d.origin[0]+99,d.origin[1]+99],19)
    .filter(f=>f.kind==='line'&&!f.tags.tunnel&&f.tags.highway&&!['steps','footway','cycleway','path'].includes(f.tags.highway))
  for(const s of lamps){
    assert(dist2(s.a,s.b)===0)
    for(const f of roads)for(let i=1;i<f.p.length;i++)
      assert.ok(segDist2(s.a,f.p[i-1],f.p[i])>=(width(f.tags)*.5+.58)**2,f.id)
  }
})

test('a village sign may cross a sector seam but is never built twice or inside a pedestrian path',()=>{
  const road=line('road',[[63,-40],[63,40]],{highway:'tertiary',width:'8'})
  const path=line('path',[[68,-40],[68,40]],{highway:'footway',width:'2'})
  const wall=polygon('houses',[[45,-30],[59,-30],[59,30],[45,30]],{building:'yes'})
  const sign=point('place',[63,0],{place:'village',name:'Glen'})
  const fs=[road,wall,sign,path],copy=structuredClone(fs)
  const first=signPositions(sign,fs).next().value
  assert.ok(first.p[0]>69)
  assert.deepEqual(signPositions(sign,[...fs].reverse()).next().value,first)
  const origin=tileAt(sign.p[0]),owner=tileAt(first.p)
  assert.notEqual(origin,owner)
  const build=(key,obstacles=[])=>{
    const tile={fs,owns:p=>tileAt(p)===key,h:()=>4,vehicles:[],solids:[...obstacles],
      base:{pole(){},box(){}},label(){},solid(a){this.solids.push({a})}}
    placeSign(tile,sign)
    return tile.solids.filter(o=>o.sign)
  }
  assert.deepEqual(build(origin),[])
  assert.deepEqual(build(owner),[{a:first.p,sign:'place'}])
  const blocker={a:first.p,b:first.p,r:.7,y:4,h:2}
  assert.deepEqual(build(owner,[{...blocker,y:-6}]),build(owner))
  const [other]=build(owner,[blocker])
  assert.ok(dist2(first.p,other.a)>1.13**2)
  assert.deepEqual(fs,copy)
})

test('a Northwick street sign clears all five carriageways at the real game start',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const d=land.generate(0,0,0)
  const signs=d.solids.filter(s=>s.sign==='p0/0/0')
  assert.equal(signs.length,1)
  const p=signs[0].a
  const fs=w.query(centerBox([0,0],100),19)
  const node=fs.find(f=>f.id==='p0/0/0')
  assert.deepEqual(node.p,[[0,0]])
  assert.deepEqual(d.features.find(f=>f.id===node.id).p,node.p)
  const {u}=signPositions(node,fs).next().value
  assert.ok(dist2(p,[0,0])>30)
  for(const f of fs){
    if(f.kind!=='line'||!f.tags.highway||f.tags.tunnel)continue
    for(let i=1;i<f.p.length;i++)for(let x=-1.4;x<=1.401;x+=.2)
      assert.ok(segDist2(add(p,u,x),f.p[i-1],f.p[i])>(width(f.tags)/2+.13)**2,f.id)
  }
  assert.ok(d.labels.some(l=>l.text==='Northwick'&&l.c===0x2d453e))
})
