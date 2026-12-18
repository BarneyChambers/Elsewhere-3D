import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,dir,dist,dot,hash,heading,nearest,normal,prevailingWind,random,sub,tile,unit} from '../src/geo.js'
import {Game} from '../src/game.js'
import {infected} from '../src/horde.js'
import {advance} from './fixture.mjs'
import {Land} from '../src/tiles.js'
import {StreetDebris} from '../src/street-debris.js'
import {STRIDE,T} from '../src/mesh.js'

const fixture=()=>({
  seed:9,rooms:[],ids:new Map(),junctions:[],fs:[],paths:[],tracks:[],blocks:[],doors:[],entrances:[],wrecks:[],solids:[],box:[-64,-64,64,64],
  h:()=>0,owns:()=>true,
  near:{rows:[],drape(tile,p,u,y,w,d,colour,tex){this.rows.push({p,u,y,w,d,colour,tex})},quad(){}}
})
const byType=(rows,tex)=>rows.filter(c=>c.tex===tex)
const street=d=>d.road('road',[-54,0],[54,0],[1,0],108,3,true)
const validId=(s,key,seed,min)=>{
  while(hash(s+key,seed)%10<min)s+='x'
  return s
}

test('wet drifts collect along the grate lip and downwind of a surviving tree',()=>{
  const t=fixture(),d=new StreetDebris(t.seed)
  street(d)
  const p=[11,4.54],wind=dir(prevailingWind(t.seed))
  d.drain(validId('grate','/clog',t.seed,4),[-12,2.72],[1,0],1)
  d.tree(validId('plane','/shed',t.seed,3),p,9)
  d.tree('woodland',[41,34],9)
  d.finish(t)
  const piles=byType(t.near.rows,T.litter)
  assert.equal(piles.length,4)
  const [g,,tree]=piles
  assert(Math.abs(g.p[0]+12)+g.w/2<2)
  assert(g.p[1]+g.d/2<=3.01)
  assert(Math.abs(dot(sub(tree.p,p),normal(wind)))<1e-7)
  assert(dot(sub(tree.p,p),wind)>1.3)
  assert(!piles.some(v=>Math.abs(v.p[0])<9))
})

test('the wind-facing base of an occupied lot catches leaves away from the entrance',()=>{
  const t=fixture(),wind=dir(prevailingWind(t.seed)),u=[wind[1],-wind[0]],q=basis([0,0],u)
  let id='terrace'
  while(random(hash(id+'/wall-drift',t.seed))()>.54)id+='x'
  const f={id,box:[-12,-12,12,12],tags:{building:'house'},p:[q(-5,0),q(5,0),q(5,8),q(-5,8)]}
  t.ids.set(id,f)
  t.blocks.push(f)
  t.rooms.push(f)
  const survey=()=>{
    t.near.rows=[]
    const d=new StreetDebris(t.seed)
    d.road('lane',q(-50,-5),q(50,-5),u,100,3,true)
    d.finish(t)
    return byType(t.near.rows,T.litter)
  }
  const piles=survey()
  assert.equal(piles.length,2)
  const p=piles[0].p
  assert(dot(p,wind)<-.27&&dot(p,wind)>-.3)
  assert.deepEqual(piles,survey())
  t.doors.push({p,w:1.42})
  assert.deepEqual(survey(),[])
})

test('a remaining wreck owns a single pair of tyre tracks and torn packaging',()=>{
  const t=fixture(),d=new StreetDebris(t.seed)
  street(d)
  for(const [id,x] of [['tram',-30],['saved',0],['wreck',15]]){
    t.wrecks.push({id,p:[x,-2],u:[1,0]})
    d.incident(id,[1,0],-1,1,14)
  }
  t.roadworthy=new Set(['saved','tram'])
  const before=structuredClone(t.wrecks)
  d.finish(t)
  const rows=t.near.rows
  assert.equal(byType(rows,T.mark).length,14)
  assert.equal(byType(rows,T.paper).length,3)
  assert(byType(rows,T.grime).every(r=>r.p[1]<-3))
  assert(byType(rows,T.paper).every(r=>r.p[0]>15&&r.p[1]<-3))
  assert.deepEqual(t.wrecks,before)
  assert.equal(t.solids.length,0)
  t.near.rows=[]
  t.explore=true
  d.finish(t)
  assert.equal(t.near.rows.length,0)
})

const samples=(s,tex,colour)=>{
  const rows=[],a=s.near.data
  for(let i=0;i<a.length;i+=STRIDE)if(a[i+8]===tex&&(colour===undefined||a[i+9]===colour)){
    rows.push([s.origin[0]+a[i],s.origin[1]+a[i+2]])
  }
  return rows
}
test('Gables keeps the lane open past its real incident',()=>{
  const land=new Land(new World('Salt-1XQQGTC')),ij=[2239946.151,446727.441].map(tile)
  const d=land.generate(...ij,0,'horde')
  const rubber=samples(d,T.mark,0x343236),leaves=samples(d,T.litter),drains=samples(d,T.drain)
  const road='p0/42/8/b1ba7o3z~abb/s',id=road+'/1/22/1'
  const v=d.wrecks.find(w=>w.id===id)
  assert(v&&d.containers.some(c=>c.id===id))
  assert.equal(rubber.length,40)
  assert(rubber.every(p=>dot(sub(p,v.p),v.u)<-1.25&&dist(p,v.p)<10))
  for(const side of [-1,1]){
    const wheel=add(add(v.p,v.u,-1.42),normal(v.u),.731*side)
    assert(rubber.some(p=>dist(p,wheel)<.18))
  }
  assert.equal(samples(d,T.weeds,0xa18a49).length,24)
  assert(drains.length>=8&&leaves.some(p=>drains.some(q=>dist(p,q)<.65)))
  const replay={origin:d.origin,near:land.generate(...ij,0,'horde','near')}
  assert.deepEqual(samples(replay,T.litter),leaves)
  assert.deepEqual(samples(replay,T.mark,0x343236),rubber)
  const clean={origin:d.origin,near:land.generate(...ij,0,'explore','near')}
  assert.equal(samples(clean,T.mark,0x343236).length,0)
  assert.equal(samples(clean,T.weeds,0xa18a49).length,0)
  const [a,b]=d.features.find(f=>f.id===road).p
  const axis=unit(sub(b,a)),mid=nearest(v.p,a,b),start=add(mid,axis,-7.81)
  const g=new Game({seed:'Salt-1XQQGTC',town:'Gables',centre:mid,p:start,yaw:heading(axis)},{mode:'horde'})
  g.integrate(d)
  g.y=g.space.ground(start)
  const along=p=>dot(sub(p,mid),axis)
  for(let i=0;i<100&&along(g.p)<3.31;i++)advance(g,.05,{w:true})
  assert(along(g.p)>3.25)
  const flow=g.horde.flow
  flow.update(g,true,g.p)
  assert(flow.cost[flow.index(start)]<=15)
  g.enemies=[-1,0,1].map(i=>infected('pursuer'+i,add(start,axis,i*.82),3,true))
  advance(g,5.61)
  assert.equal(g.enemies.length,3)
  assert(g.enemies.every(z=>along(z.p)>2))
})
