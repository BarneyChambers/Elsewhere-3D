import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {geometry} from '../src/actors.js'
import {add,dist,line,point,polygon,rect,sub} from '../src/geo.js'
import {bendLamps,restoreLamp} from '../src/lamp-impact.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {streetQuarter} from '../src/russian-streets.js'
import {placeSign,pointFeature} from '../src/sites.js'
import {Space} from '../src/space.js'
import {lamp,stop} from '../src/streets.js'
import {Land} from '../src/tiles.js'

const origin=[0,0],axis=[1,0],name='Новая улица'
const bus=point('stop/1',origin,{highway:'bus_stop',name})
const block=(id,kind,z)=>polygon(id,rect([0,z],axis,14,5),{building:'yes','elsewhere:district':'ru/'+kind+'/block'})
const forms=['perimeter','timber','estate','foundry','exchange']
function street(kind,lang='ru',C=Batch){
  return {origin,key:'0:0',seed:8301,district:{lang,large:true},blocks:[block('home',kind,10)],paths:[],
    solids:[],shadows:[],lights:[],fixtures:[],labels:[],obstacles:[],bags:[],props:[],
    base:new C(),near:new C(),h:()=>0,owns:()=>true,
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})},
    obstacle(...args){this.obstacles.push(args)},prop(...args){this.props.push(args)},
    loot(...args){this.bags.push(args)},label(...args){this.labels.push(args)}}
}

test('a Russian street follows the closest mapped frontage, including a tie across a corner',()=>{
  const tile=street('perimeter')
  tile.blocks.push(block('cottage','timber',-10),block('mill','foundry',-18))
  assert.equal(streetQuarter(tile,origin),'timber')
  tile.blocks.reverse()
  assert.equal(streetQuarter(tile,origin),'timber')
  assert.equal(streetQuarter(tile,[0,.1]),'perimeter')
  assert.equal(streetQuarter(tile,[0,-15]),'foundry')
  assert.equal(streetQuarter(tile,[100,0]),'estate')
  tile.district.large=false
  assert.equal(streetQuarter(tile,[100,0]),'timber')
})

test('the folded, gabled, arched and glazed shelters retain two open ends, the seated span and the lost bag',()=>{
  const reference=street('estate','en')
  stop(reference,origin,axis,bus)
  assert(!reference.busPads)
  const materials={perimeter:T.clock,timber:T.boards,estate:T.wallTile,foundry:T.wallTile,exchange:T.glass}
  for(const kind of forms){
    const t=street(kind),layout=street(kind,'ru',BatchLayout)
    stop(t,origin,axis,bus)
    stop(layout,origin,axis,bus)
    for(const field of ['solids','obstacles','fixtures','bags','shadows'])assert.deepEqual(t[field],reference[field])
    assert.equal(t.props[0][0],'bench')
    assert.equal(t.bags[0][0],bus.id+'/lost')
    assert.equal(t.busPads.length,1)
    for(const text of ['А',name]){
      const signs=t.labels.filter(l=>l[5]===text)
      assert.deepEqual(signs.map(l=>l[7]),[-1,1])
      assert(signs.every(l=>l[9]===true))
    }
    assert(!t.labels.some(l=>l[5]==='BUS'))
    const materialsUsed=new Set()
    for(const part of ['base','near']){
      const {data,indices}=t[part].bake()
      assert.equal(t[part].n,layout[part].n)
      assert.equal(indices.length,layout[part].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(i=>i<t[part].n))
      for(let k=0;k<data.length;k+=STRIDE){
        const x=data[k]-2.6,y=data[k+1],z=data[k+2]
        materialsUsed.add(data[k+8])
        if(x< -1.55)continue
        assert(Math.abs(x)<1.55&&Math.abs(z)<.84&&y<3.1)
        if(y<2&&Math.abs(x)<.72)assert(z>.41)
      }
    }
    assert(materialsUsed.has(materials[kind]))
    assert(t.base.n+t.near.n<1800)
  }
})

test('narrow paths keep only a stop flag and a seam neighbour paints the same boarding pad without a second seat',()=>{
  const path=line('walk',[[-6,1.6],[6,1.6]],{highway:'footway'},{pavement:'main'})
  const t=street('estate')
  t.paths.push(path)
  stop(t,origin,axis,bus)
  assert.equal(t.solids.length,1)
  assert(!t.busPads&&!t.bags.length&&!t.fixtures.length)
  assert(t.labels.some(l=>l[5]==='А'))
  const node=point('stop/2',[63,0],bus.tags)
  const owner=street('estate'),other=street('estate')
  owner.paths=other.paths=[line('road',[[20,-7],[160,-7]],{highway:'primary'})]
  other.owns=()=>false
  other.box=[64,-64,192,64]
  for(const tile of [owner,other])pointFeature(tile,node)
  assert(owner.busPads[0].p[0]>64)
  assert.equal(owner.fixtures.length,1)
  assert.deepEqual(owner.busPads,other.busPads)
  assert(!other.solids.length&&!other.labels.length&&!other.base.n&&!other.near.n)
})

test('town signs retain the original two-sided name, post and surveyed owner',()=>{
  const town=point('place',origin,{place:'town',name:'Боровицы'})
  const t=street('perimeter'),generic=street('perimeter','en')
  for(const tile of [t,generic]){
    tile.fs=[town,line('main',[[-8,0],[8,0]],{highway:'residential'})]
    tile.vehicles=[]
    placeSign(tile,town)
  }
  assert.equal(t.solids.length,1)
  assert.deepEqual(t.solids,generic.solids)
  assert.equal(t.solids[0].sign,town.id)
  assert.deepEqual(t.labels.map(l=>[l[5],l[7]]),[['Боровицы',-1],['Боровицы',1]])
  assert(t.labels.every(l=>l[8].ink===0x22272b))
})

test('Russian lanterns keep their night source, settle above the pavement and release only their own vertex ranges',()=>{
  const u=[.6,.8]
  for(const kind of forms){
    const t=street(kind),layout=street(kind,'ru',BatchLayout)
    for(const tile of [t,layout]){
      lamp(tile,origin,u,'lamp0')
      lamp(tile,[7,6],u,'signal',{timing:5})
    }
    assert.deepEqual(t.solids,layout.solids)
    const [post,signal]=t.solids
    assert.equal(signal.lamp.signal,'signal')
    assert.deepEqual(post.lamp.source,{p:add(origin,u,1.21),y:post.h+.07,kind:'lamp'})
    assert.equal(t.lights[0],post.lamp.source)
    const d={...t,base:t.base.bake(),near:t.near.bake()}
    const drawn={d,base:{geometry:geometry(d.base)},near:{geometry:geometry(d.near)}}
    const before=[d.base.data.slice(),d.near.data.slice()]
    const breaks=new Map([['0:0/lamp/0,0',[Math.atan2(.6,-.8),Math.PI*.5,0,.9]]])
    restoreLamp({breaks},d,post)
    assert(post.snapped&&!d.lights.length)
    bendLamps(drawn,2)
    const {base,n,near,m}=post.lamp
    for(const [index,batch,start,size] of [[0,d.base,base,n],[1,d.near,near,m]]){
      const a=start*STRIDE,b=a+size*STRIDE,original=before[index]
      assert.deepEqual(batch.data.slice(0,a),original.slice(0,a))
      assert.deepEqual(batch.data.slice(b),original.slice(b))
      assert.notDeepEqual(batch.data.slice(a,b),original.slice(a,b))
      for(let k=a;k<b;k+=STRIDE){
        assert(batch.data[k+1]>=0&&batch.data[k+1]<.39)
        assert.notEqual(batch.data[k+8],T.light)
      }
    }
  }
})

function checkSurveyPosts(tile){
  const {data}=tile.base
  const posts=tile.solids.filter(s=>s.r===.135&&s.h===8&&s.a===s.b)
  assert(posts.length&&tile.solids.some(s=>s.lamp))
  let wire=false
  for(const s of posts){
    assert(!s.lamp&&!s.tree&&!s.loose&&!s.span)
    const at=[s.a[0]-tile.origin[0],s.a[1]-tile.origin[1]]
    let ceramic=0
    for(let i=0;i<data.length;i+=STRIDE){
      if(Math.abs(data[i+1]-s.y-7.98)>.18||dist([data[i],data[i+2]],at)>.85)continue
      if(data[i+8]===T.porcelain)ceramic++
      if(data[i+8]===T.solid&&data[i+9]===0x272924)wire=true
    }
    assert.equal(ceramic,56)
  }
  assert(wire)
}

test('a named Russian estate stop survives a late detail load with a clear approach and an accessible bag',()=>{
  const land=new Land(new World('Salt-1XQQGTC')),space=new Space()
  const tile=land.generate(31002,-10540,0,'explore')
  checkSurveyPosts(tile)
  space.add(tile)
  const id='stop/3968245275,-1349066460',seat=tile.fixtures.find(f=>f.id===id)
  const bag=tile.containers.find(c=>c.id===id+'/lost')
  assert.equal(seat.type,'seat')
  assert.equal(bag.kind,'bag')
  assert(dist(bag.p,seat.p)<1.26)
  for(const text of ['А',name])assert(tile.labels.some(l=>l.text===text))
  assert(!tile.omittedDirections)
  const start=add(seat.p,seat.front,1.742),end=add(seat.p,seat.front,.873)
  assert(dist(space.move(start,sub(end,start),space.height(end)),end)<.02)
  assert.deepEqual(land.generate(31002,-10540,0,'explore','near'),tile.near)
})
