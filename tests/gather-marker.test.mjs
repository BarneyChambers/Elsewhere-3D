import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {dist,tileAt} from '../src/geo.js'
import {drawWildPatch,wildObjects} from '../src/wild-sign-mesh.js'
import {gatheringMarker} from '../src/gather-marker.js'
import {gatherWalk,endGatherWalk} from '../src/gather-walk.js'
import {beginGatherWalk} from '../src/gather-guide.js'
import {tradeAction} from '../src/trade-school.js'
import {markSurvey} from '../src/map-return.js'

function ground(i,y){
  const t=flat(i,0)
  t.heights.fill(y)
  t.fieldwork={centre:t.origin,materials:{clay:3,gravel:1,sand:4,rush:2}}
  return t
}
function field(y=0,shoulder=1){
  const g=world({mode:'survival',testKit:false},ground(0,y))
  g.integrate(ground(1,y))
  g.readyAtSpawn(false)
  g.p=[59,0];g.y=y;g.shoulder=shoulder
  g.tradeskills={day:g.day,known:[],squares:['0:0']}
  return g
}
function accepted(g,id='sand'){
  assert(beginGatherWalk(g,gatherWalk(g,id)))
  return gatheringMarker(g)
}
function samples(g){
  const out=[]
  wildObjects(g,out)
  return out.filter(f=>f.sample)
}

test('the four field samples have separate silhouettes, a visible tally per unit and a bounded double-sided mesh',()=>{
  const sizes=new Set()
  for(const id of ['gravel','clay','sand','rush']){
    for(let amount=1;amount<=4;amount++){
      const m=new Batch()
      drawWildPatch(m,{sample:{id,amount}})
      const {data,indices}=m.bake()
      assert(data.every(Number.isFinite))
      assert(indices.every(i=>i<m.n))
      assert(indices.length/3<500)
      let root=Infinity,tip=-Infinity
      const tally=new Set(),faces=new Set()
      for(let i=0;i<data.length;i+=STRIDE){
        const [x,y,z,nx,ny,nz]=data.subarray(i,i+6)
        assert(Math.abs(Math.hypot(nx,ny,nz)-1)<1e-5)
        root=Math.min(root,y);tip=Math.max(tip,y)
        if(z>.303&&y<.8)tally.add(x)
        if(x>.45&&y>1)faces.add(Math.sign(nz))
      }
      assert(root<0&&tip>1.5)
      assert.equal(tally.size,amount*2)
      assert(faces.has(-1)&&faces.has(1))
      if(amount===1)sizes.add(m.n)
    }
  }
  assert.equal(sizes.size,4)
})

test('a preview creates no scenery, an accepted leg creates one non-physical marker until the player changes their mind',()=>{
  const g=field(23),drops=structuredClone(g.drops)
  const plan=gatherWalk(g,'rush')
  assert(!samples(g).length)
  assert(beginGatherWalk(g,plan))
  const first=gatheringMarker(g)
  assert.equal(first.type,'wildPatch')
  assert.equal(first.crop,'rush')
  assert.equal(first.sample.amount,2)
  assert(!g.space.solid(first.p,first.y,.34,1.58))
  assert.deepEqual(samples(g),[first])
  assert.strictEqual(samples(g)[0],first)
  const next=accepted(g,'gravel')
  assert.notEqual(first.id,next.id)
  assert.deepEqual(samples(g),[next])
  assert(!g.structures.length)
  assert.deepEqual(g.drops,drops)
  endGatherWalk(g)
  assert(!samples(g).length)
  assert(!g.marker)
  accepted(g)
  markSurvey(g,[-16,15],'Camp')
  assert(!samples(g).length)
  assert.deepEqual(g.marker,[-16,15])
})

test('both shoulder positions keep the sample ahead, clear of the player and on the marked side of the seam',()=>{
  for(const side of [-1,1]){
    const g=field(183,side),f=accepted(g)
    assert.equal(f.y,183)
    assert.equal(tileAt(f.p),'1:0')
    assert(f.p[0]>g.marker[0]+1)
    assert(f.p[1]*side>.7)
    assert(dist(f.p,g.marker)<2.6)
    g.p=g.marker.slice()
    g.updateGuidance()
    assert(!g.marker)
    assert.deepEqual(samples(g),[f])
    assert(tradeAction(g,'sand'))
    assert(!samples(g).length)
  }
})

test('height replacement and unloading invalidate the cache, while a crowded, wet or occluded site has no floating stake',()=>{
  const g=field(100),stake=accepted(g),sector=g.space.get(stake.p)
  assert.equal(stake.y,100)
  sector.heights=new Float32Array(sector.heights.length).fill(100.25)
  const moved=gatheringMarker(g)
  assert.equal(moved.y,100.25)
  assert.equal(moved.id,stake.id)
  g.structures.push({p:moved.p,y:moved.y})
  g.time+=.36
  const fallback=gatheringMarker(g)
  assert(dist(fallback.p,moved.p)>.85)
  g.space.water=()=>true
  sector.wetLimit=88
  assert(!samples(g).length)
  g.space.water=()=>false
  g.space.cast=()=>.5
  g.time+=.36
  assert(!samples(g).length)
  g.space.cast=()=>1
  g.time+=.36
  assert(samples(g).length)
  g.space.remove('1:0')
  assert(!samples(g).length)
})

test('ordinary Halcyon sectors keep the gravel sample planted across coarse and full terrain passes',()=>{
  const seed='Halcyon',p=[-86859,28005],land=new Land(new World(seed))
  const g=new Game({seed,p,centre:p.slice(),town:'The Batch',yaw:Math.PI/2},{mode:'survival',nonce:47,testKit:false})
  for(const i of [-679,-678])g.integrate(land.generate(i,219,0,'survival','coarse'))
  g.readyAtSpawn(false)
  g.tradeskills={day:g.day,known:[],squares:[tileAt(g.p)]}
  const initial=accepted(g,'gravel')
  assert.equal(initial.sample.amount,2)
  assert.equal(initial.y,g.space.ground(initial.p,g.y))
  for(const pass of ['full','coarse']){
    g.integrate(land.generate(-678,219,0,'survival',pass))
    const [f]=samples(g)
    assert.equal(f.y,g.space.ground(f.p,g.y))
    assert.equal(f.id,initial.id)
    assert.equal(tileAt(f.p),'-678:219')
  }
})
