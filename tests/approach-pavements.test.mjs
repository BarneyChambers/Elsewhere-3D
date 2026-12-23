import test from 'node:test'
import assert from 'node:assert/strict'
import {basis,centerBox,line,width} from '../src/geo.js'
import {roadSpace,kerbs} from '../src/roadside.js'
import {Batch} from '../src/mesh.js'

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
