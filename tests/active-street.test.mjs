import test from 'node:test'
import assert from 'node:assert/strict'
import {add,dist,lerp,line,point,centerBox,segDist2,tile} from '../src/geo.js'
import {World} from '../Elsewhere/src/index.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {pointFeature} from '../src/sites.js'
import {vergeLamp} from '../src/streetlights.js'
import {signalPlan} from '../src/signals.js'

function block(extra=[]){
  const track=line('high/pavement1/1',[[-120,5.05],[120,5.05]],{highway:'cycleway',width:'2'})
  const deck=[],dots=[],labels=[],solids=[]
  return {paths:[track,...extra],tracks:[],fs:[track,...extra],box:centerBox([0,0],75),
    base:{drape:(...args)=>deck.push(args),pole(){},box(){}},near:{drape:(...args)=>dots.push(args)},
    h:p=>1+.02*p[0],owns:()=>true,solid:(a,b,y,h,_,r)=>solids.push({a,b,y,h,r}),
    label:(...args)=>labels.push(args),deck,dots,labels,solids}
}

test('the tactile strip sits on the path side of either dropped kerb and remains passable',()=>{
  for(const side of [-1,1]){
    const f=point('kerb',[0,4*side],{barrier:'kerb',kerb:'lowered'},{ramp:{u:[1,0],side}})
    const tile=block()
    pointFeature(tile,f)
    assert.equal(tile.deck.length,1)
    assert.ok(tile.dots.length>12)
    for(const [,p] of [...tile.deck,...tile.dots])assert.ok(p[1]*side>4&&p[1]*side<4.75)
    assert.equal(tile.solids.length,0)
  }
})

test('the two-sided cycle sign clears the track and yields its position to a station approach',()=>{
  const guide=point('post',[5,6.31],{tourism:'information',ref:'C220'},{cycleSign:{u:[1,0]}})
  const tile=block()
  pointFeature(tile,guide)
  assert.equal(tile.solids.length,1)
  assert.equal(tile.solids[0].sign,guide.id)
  assert.deepEqual(tile.labels.map(a=>a[5]),['C220','C220'])
  assert.equal(tile.labels[0][7],-tile.labels[1][7])
  const walk=line('entry',[[5,7],[5,6]],{highway:'footway'},{roadAnchor:[5,0]})
  const conflict=block([walk])
  pointFeature(conflict,guide)
  assert.equal(conflict.solids.length,0)
  const verge=block()
  verge.solids.push({a:guide.p[0],b:guide.p[0],r:.18})
  pointFeature(verge,guide)
  const post=verge.solids.find(s=>s.sign===guide.id)
  assert.ok(post&&dist(post.a,guide.p[0])<3)
  assert.equal(post.a[1],guide.p[0][1])
})

test('lights and signals retain the full width of both signed routes',()=>{
  const host=line('high',[[-120,0],[120,0]],{highway:'secondary'})
  const side=line('side',[[0,-120],[0,120]],{highway:'residential'})
  const paths=[-1,1].map(s=>line('path'+s,[[-120,s*5.05],[120,s*5.05]],
    {highway:s<0?'footway':'cycleway',width:'2'},{pavement:host.id}))
  const lamp=point('high/lamp/0/1',[55,5.7],{highway:'street_lamp'})
  const signal=point('lights',[0,0],{highway:'traffic_signals'})
  const fs=[host,side,...paths,lamp,signal]
  const lights=signalPlan(signal,fs)
  assert.equal(lights.length,4)
  for(const {p} of [vergeLamp(lamp,fs),...lights])for(const path of paths)
    assert.ok(segDist2(p,...path.p)>1.2**2,'obstructed pavement at '+p)
})

test('the C1894 crossing and a neighbouring commercial threshold retain separate reachable grades',()=>{
  const w=new World('Survey-db9ebe01'),land=new Land(w),space=new Space()
  const at=[298522.29,-27169.54],area=centerBox(at,60)
  const link=w.query(area,17).find(f=>f.id==='walk/298522290,-27169543/link')
  const a=link.p[0],b=link.p.at(-1)
  const load=p=>{
    if(space.get(p))return space.get(p)
    const sector=land.generate(...p.map(tile),0)
    space.add(sector)
    return sector
  }
  load(a)
  let h=space.ground(a)
  for(let j=1;j<=100;j++){
    const p=lerp(a,b,j/100)
    load(p)
    const y=space.ground(p)
    assert.ok(!space.solid(p,y,.45,1.55))
    assert.ok(Math.abs(y-h)<.0501*dist(a,b)/100,p)
    h=y
  }
  const door=load([298540.436,-27166.852]).doors.find(d=>d.id==='cape/2/b1pvgg36~bbaaa/lot1-2')
  const approach=add(door.p,door.out,1)
  load(approach)
  assert.ok(Math.abs(space.height(approach)-door.y)<.2)
  space.open.add(door.id)
  const inside=space.move(approach,door.out.map(n=>-2*n),door.y)
  assert.equal(space.room(inside)?.id,door.room??door.id)
  assert.ok(dist(space.move(inside,door.out.map(n=>2*n),door.y),approach)<.02)
})
