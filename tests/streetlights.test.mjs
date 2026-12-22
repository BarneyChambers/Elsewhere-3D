import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Space} from '../src/space.js'
import {STRIDE,T} from '../src/mesh.js'
import {point,line,polygon,add,tileAt,segDist2,centerBox,dist2,width,tile,centroid,surface,lerp} from '../src/geo.js'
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

test('doorway poles retain their surveyed cable head and leave a straight walk inside',()=>{
  // A tailor, a greengrocer across a sector boundary, a bookseller, a
  // second tailor, a house owned by a neighbour and a window box.
  for(const [seed,id,p] of [
    ['barney','p1/-1/2/bwsiwp~bba/lot2-2',[-12070.54046,26988.73928]],
    ['Salt-1XQQGTC','p0/0/0/ward/2u~bbabaabbb/lot2-1',[328.65045,-346.50397]],
    ['Survey-92ebb5fd','p0/0/0/ward/4s~aaabb/lot5-1',[147.60753,-588.26844]],
    ['Survey-92ebb5fd','p0/0/0/ward/4s~aaabb/lot7-0',[102.54946,-480.99550]],
    ['barney','p1/1/1/b1j5ej90~ababbba/lot4-0',[17012.10781,20927.73330]],
    ['barney','p1/1/1/bmy2mtp~aabbbb/lot1-3',[16140.77408,21113.68304]]
  ]){
    const world=new World(seed),land=new Land(world),space=new Space()
    const load=q=>{
      if(!space.get(q))space.add(land.generate(...q.map(tile),0))
      return space.get(q)
    }
    const d=load(p),host=world.query(centerBox(p,28),19).find(f=>f.id===id)
    const door=load(centroid(host.p)).doors.find(d=>d.id===id)
    const posts=d.solids.filter(s=>s.r===.135&&dist2(s.a,p)<.001**2)
    assert.equal(posts.length,1,id)
    const [post]=posts,ground=surface(d.heights,d.origin,...post.a)
    assert(post.y>door.y+3.2)
    assert(Math.abs(post.y+post.h-ground-8)<1e-5)
    // Check the visible shaft as well as its collider. A shortened
    // collider alone would still put a timber post in the player's face.
    let lo=Infinity,hi=-Infinity,bracket=-Infinity
    const data=d.base.data
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]===T.metal&&data[k+9]===0x50575a&&
         dist2([data[k]+d.origin[0],data[k+2]+d.origin[1]],post.a)<.14**2)
        bracket=Math.max(bracket,data[k+1])
      if(data[k+8]!==T.wood||data[k+9]!==0x66513d)continue
      if(dist2([data[k]+d.origin[0],data[k+2]+d.origin[1]],post.a)>.14**2)continue
      lo=Math.min(lo,data[k+1]);hi=Math.max(hi,data[k+1])
    }
    assert(bracket>post.y&&bracket<door.y+3.64)
    assert(Math.abs(lo-post.y)<.001&&Math.abs(hi-ground-8.13)<.001)
    const a=add(door.p,door.out,1.18),b=add(door.p,door.out,-.84)
    load(a);load(b)
    space.open.add(door.id)
    assert.equal(space.cast(a,door.y+1.3,b,door.y+1.3,.33),1,id)
    for(let i=0;i<=24;i++)assert.equal(space.solid(lerp(a,b,i/24),door.y,.32,1.72),false,id)
    assert.equal(space.room(b,door.y)?.id,id)
  }
})

test('an adjacent pole outside the walking corridor keeps its footing',()=>{
  const p=[-175.13227,-476.60884],land=new Land(new World('barney'))
  const d=land.generate(...p.map(tile),0,'coarse')
  const post=d.solids.find(s=>s.r===.135&&dist2(s.a,p)<.001**2)
  assert.equal(post.h,8)
  assert.equal(post.y,surface(d.heights,d.origin,...post.a))
})
