import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {centerBox,dist,inShape,line,point,tile} from '../src/geo.js'
import {planJunctions,touchesJunction} from '../src/junctions.js'
import {streetFeatures} from '../src/street-lots.js'
import {roadContact} from '../src/road-grip.js'
import {roadSpace} from '../src/roadside.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'

const origin=[0,0],box=centerBox(origin,64)
const main=line('main',[[-70,0],[2,0],[70,0]],{highway:'secondary',width:8,maxspeed:'50'})
const side=(tags={},p=[[0,-40],[0,40]])=>line('side',p,{highway:'residential',width:6,surface:'brick',...tags})

test('a crossroads follows both widths, including a grade sample inside the turn',()=>{
  const fs=[main,side()],before=structuredClone(fs)
  const [j]=planJunctions(fs,box)
  assert.equal(j.corners.length,4)
  assert.equal(j.arms.filter(a=>a.mark==='yield').length,2)
  for(const c of j.corners){
    for(const p of c.p)assert.ok(Math.abs(dist(c.centre,p)-c.r)<1e-6)
    const [a,b]=[c.p[0],c.p.at(-1)].sort((a,b)=>Math.abs(a[0])-Math.abs(b[0]))
    assert.ok(Math.abs(Math.abs(a[0])-3)<1e-6&&Math.abs(Math.abs(b[1])-4)<1e-6)
  }
  assert.ok(inShape([3.3,4.3],j))
  assert.ok(!touchesJunction([j],[5,6]))
  assert.ok(touchesJunction([j],[5,6],2))
  assert.deepEqual(fs,before)
})

test('T junctions keep the far kerb and only mark incoming lanes',()=>{
  const stem=side({oneway:'yes'},[[0,-40],origin])
  const [j]=planJunctions([main,stem],box)
  assert.equal(j.corners.length,2)
  assert.equal(j.box[3],4)
  assert.equal(j.arms.filter(a=>a.mark==='yield').length,1)
  const [out]=planJunctions([main,side({oneway:'-1'},stem.p)],box)
  assert.ok(!out.arms.some(a=>a.mark))
  const lights=point('lights',origin,{highway:'traffic_signals'})
  const [lit]=planJunctions([main,stem,lights],box)
  assert.ok(lit.arms.every(a=>a.mark==='stop'))
})

test('separate levels, driveways, paths and near misses do not interrupt the road',()=>{
  for(const tags of [{bridge:'yes'},{layer:'1'},{tunnel:'yes'},{highway:'service'},{highway:'footway'},
    {highway:'motorway'},{junction:'roundabout'},{surface:'gravel'},{access:'private'}])
    assert.deepEqual(planJunctions([main,side(tags)],box),[])
  assert.deepEqual(planJunctions([main,side({},[[0,-55],[0,-7]])],box),[])
})

test('E37 and the parallel street get separate kerb returns across the old bridge seam',()=>{
  const world=new World('Hollow-ULRIC6'),here=[2620653,-9941376],box=centerBox(here,48)
  const fs=streetFeatures(world,box),junctions=planJunctions(fs,box)
  const major=junctions.find(j=>inShape(here,j)),local=junctions.find(j=>inShape([2620674,-9941373],j))
  assert.ok(major&&local&&major!==local)
  assert.equal(major.surface,'concrete')
  assert.equal(major.corners.length,4)
  assert.equal(local.corners.length,4)
  assert.ok(!major.p.some(p=>inShape(p,local)))
  assert.ok(!local.p.some(p=>inShape(p,major)))
  const stops=major.arms.filter(a=>a.mark==='stop')
  assert.equal(stops.length,2)
  for(const a of stops){
    assert.ok(a.walk&&a.w<4&&a.line>9&&a.line<a.depth)
    assert.ok(a.sign&&!touchesJunction(junctions,a.sign,.45))
  }
  assert.equal(major.arms.filter(a=>a.w===9&&!a.mark&&a.opening>3.55&&a.opening<a.depth).length,2)
  assert.equal(local.arms.filter(a=>a.mark==='yield'&&a.crosswalk+1<a.line).length,2)
  assert.ok(local.corners.every(c=>c.ramp))
})

test('the motorway opening is local to the dry span and identical across sector boundaries',()=>{
  const motorway=line('road',[[63,-100],[63,100]],{highway:'motorway',lanes:'4'})
  const dry=line('dry',[[38,0],[88,0]],{highway:'tertiary',bridge:'yes',layer:'1',maxspeed:'50'})
  const wet=line('other',[[20,27],[100,27]],{highway:'secondary',bridge:'yes',layer:'1'})
  const stream=line('water',[[41,22],[41,32]],{waterway:'stream'})
  const road=line('straight',[[0,-28],[120,-28]],{highway:'secondary'})
  const fs=streetFeatures({query:()=>[dry,motorway,wet,stream,road]},box)
  const left=planJunctions(fs,box),right=planJunctions(fs,centerBox([128,0],64))
  assert.equal(left.length,1)
  assert.ok(inShape([63,0],left[0]))
  assert.deepEqual(left,right)
})

test('a skew turn straddling a sector edge has one surface on both sides',()=>{
  const fs=[main,side({},[[43,-40],[83,40]])]
  const [a]=planJunctions(fs,box),[b]=planJunctions(fs,centerBox([128,0],64))
  assert.deepEqual(a,b)
  assert.ok(a.box[0]<64&&a.box[2]>64)
  assert.ok(a.corners.some(c=>c.start>7))
})

test('the rounded turn clears a parked car’s nose and leaves other decks alone',()=>{
  const fs=[main,side()],junctions=planJunctions(fs,box)
  const clear=roadSpace({fs,box,junctions})
  assert.equal(clear([6.7,2.7],1,'main',2),false)
  assert.equal(clear([8,2.7],1,'main',2),true)
  const deck={env:{},roads:[side()],features:[],junctions}
  const space={get:()=>deck,height:()=>0}
  assert.equal(roadContact(space,[0,5],false,false,0).grip,1)
  assert.equal(roadContact(space,[0,5],false,false,5).label,'Brick')
})

test('Calle de la Vega has a clear asphalt turn, with paving stones retained up the side street',()=>{
  const land=new Land(new World('Salt-1X5H1H9')),space=new Space()
  const centre=[3227742.702,-8911158.064],corner=[3227747.03462,-8911163.44767]
  const d=land.generate(...centre.map(tile),0,'explore')
  space.add(d)
  const turn=d.junctions.find(j=>inShape(centre,j))
  assert.ok(inShape(corner,turn))
  assert.equal(roadContact(space,corner,false,false,space.height(corner)).grip,1)
  assert.equal(roadContact(space,corner,true,false).name,'snow')
  const beyond=[3227739.54,-8911136.7]
  assert.equal(roadContact(space,beyond,false,false).label,'Paving')
  assert.ok(!d.vehicles.some(v=>inShape(v.p,turn)))
  assert.ok(!d.scenery.some(f=>inShape(f.p,turn)))
  assert.deepEqual(land.generate(...centre.map(tile),0,'explore','near'),d.near)
})
