import test from 'node:test'
import assert from 'node:assert/strict'
import {basis,centerBox,line,width} from '../src/geo.js'
import {roadSpace,kerbs} from '../src/roadside.js'
import {Batch} from '../src/mesh.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {cityAt,cityPlan,pavingTypes,streetPaving} from '../src/regions.js'

const source='p1/14/7~p2/51/26:41/grade/4',id=source+'/limit/1'
const u=[.6,.8],q=basis([0,0],u)
const way=line(id,[q(-46,0),q(46,0)],{highway:'secondary',maxspeed:'50',surface:'asphalt'})
const half=width(way.tags)*.5
function sidewalk(road=source,a=q(-42,half+1),b=q(42,half+1)){
  return line(road+'/pavement1/1',[a,b],{highway:'footway',footway:'sidewalk',width:'1.9'})
}
function sector(...walks){
  return {fs:[way,...walks],box:centerBox([0,0],64),h:()=>0,owns:()=>true,near:new Batch(),seed:16}
}
function paint(...walks){
  const tile=sector(...walks)
  kerbs(tile,way,u,basis(way.p[0],u),0,92,92,1)
  return tile.near.bake()
}

test('a signed road keeps its parallel kerb beside a walk named before the speed split',()=>{
  const same=paint(sidewalk(id))
  assert(same.data.length)
  assert.deepEqual(paint(sidewalk()),same)
  assert.deepEqual(paint(sidewalk(source,q(42,half+1),q(-42,half+1))),same)
  assert(paint(sidewalk(source+'/part/0')).data.length<same.data.length)
  assert(paint(sidewalk(),sidewalk(source,q(-1,half-1),q(1,half+2))).data.length<same.data.length)
})

test('only a parallel kerb can share the parent sidewalk, with driveways and crossings still clear',()=>{
  const p=q(0,half),valid=roadSpace(sector(sidewalk()))
  assert(valid(p,.8,id,1,u))
  assert(!valid(p,.8,id,1))
  assert(!valid(p,.8,id+'/part/1',1,u))
  assert(!valid(p,.8,source+'/limit/2/extra',1,u))
  for(const tags of [{highway:'service',service:'driveway'},{highway:'footway',footway:'crossing'}]){
    const path=line('other',[q(0,half-2),q(0,half+2)],tags)
    assert(!roadSpace(sector(sidewalk(),path))(p,.8,id,1,u))
  }
})

test('the last sidewalk in Заречин keeps its concrete slabs across the end of the addresses',()=>{
  const world=new World('Survey-554294837158',{cacheScale:.06}),land=new Land(world)
  const sector=(i,j)=>land.generate(i,j,0,'explore','coarse')
  // Approach from outside the town. The walk bends south, so the bounding
  // box also covers sectors where the sidewalk never touches the ground.
  for(const [i,j] of [[56864,192436],[56862,192436],[56862,192435],[56858,192435]]){
    const edge=sector(i,j)
    assert.equal(edge.census,undefined)
    assert.equal(edge.paving,pavingTypes.panel)
  }
  const town=sector(56857,192435),city=cityAt(world,'p0/136/461',town.origin)
  assert.equal(town.census.language,'ru')
  assert.equal(town.census.town,city.key)
  assert.equal(city.biome,'savanna')
  assert.equal(city.family,'court')
  assert.equal(town.paving,pavingTypes.panel)
  assert.equal(sector(56863,192435).paving,0)
  assert.equal(sector(56865,192436).paving,0)
})

test('a public sidewalk follows either end of a link, regardless of survey order',()=>{
  const world=new World('Survey-554294837158',{cacheScale:.06})
  const p=[7277824,24631680],box=centerBox(p,64)
  const walk=id=>sidewalk(id,[p[0]-72,p[1]],[p[0]+72,p[1]])
  const local=walk('p1/464/1569~p0/136/461:0'),remote=walk('p1/464/1569/b24/s')
  for(const paths of [[local,remote],[remote,local]]){
    assert.equal(streetPaving({world,box,paths}),pavingTypes.panel)
    assert.equal(streetPaving({world,box,paths,isles:true}),0)
  }
  assert.equal(streetPaving({world,box,paths:[remote]}),0)
  for(const tags of [{bridge:'yes'},{tunnel:'yes'},{access:'private'},{foot:'no'},{footway:'crossing'}]){
    const path={...local,tags:{...local.tags,...tags}}
    assert.equal(streetPaving({world,box,paths:[path]}),0)
  }
})

test('hot Russian paving leaves cold settlements and other regions on their own finishes',()=>{
  const hot={biome:'savanna',temperature:.76,moisture:.4,elevation:110}
  for(const [lang,biome,family] of [
    ['ru','savanna','panel'],['ru','rainforest','panel'],['ru','taiga','timber'],
    ['ar','savanna','court'],['zh','savanna','lantern'],['en','savanna','court']
  ]){
    const district=cityPlan(lang,{...hot,biome},{t:1},42)
    assert.equal(streetPaving({district}),pavingTypes[family])
  }
})
