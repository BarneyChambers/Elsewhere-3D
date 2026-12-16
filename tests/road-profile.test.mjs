import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {streetFeatures} from '../src/street-lots.js'
import {centerBox,line,width} from '../src/geo.js'
import {roadSurface,roadSurfaces,roadWidths,surfaceRoads,isLooseRoad} from '../src/road-profile.js'
import {lineColour} from '../src/aerial.js'
import {groundInk,roadInk,paint,layer} from '../src/ground.js'
import {mapRecords} from '../src/tiles.js'

const path=[[-200,0],[0,0],[180,24]]
const finish=f=>f.roadSurface||roadSurface(f.tags)
test('ten road widths follow the carriageway, with separate private access and explicit widths',()=>{
  const tiers=[['motorway',4],['trunk',4],['primary',3],['primary',2],['secondary',2],
    ['tertiary',2],['residential'],['living_street'],['service'],['track']]
  const values=tiers.map(([highway,lanes])=>width({highway,lanes}))
  assert.equal(new Set(values).size,10)
  assert.deepEqual(values,roadWidths)
  assert.ok(values.every((v,i)=>!i||v<values[i-1]))
  assert.equal(width({highway:'motorway',lanes:'4',width:'16.4'}),16.4)
  assert.equal(width({highway:'service',service:'driveway'}),2.8)
  assert.equal(width({highway:'service',service:'alley'}),3.4)
  assert.equal(width({highway:'motorway_link',lanes:'1'}),5.7)
  assert.ok(layer({tags:{highway:'motorway',lanes:'4'}})>layer({tags:{highway:'motorway_link',lanes:'1'}}))
  assert.equal(width({waterway:'river'}),16)
  assert.equal(width({aeroway:'runway'}),38)
})

test('town streets and rural routes generate all 14 distinct finishes at both detail levels',()=>{
  const urban=new Set(),rural=new Set(),codes=new Set(),colours=new Set()
  for(const highway of ['motorway','primary','residential','living_street','service','unclassified','track']){
    const tags={highway,surface:highway==='track'?'ground':highway==='living_street'?'paving_stones':'asphalt'}
    const roads=Array.from({length:128},(_,i)=>line('road/'+i,path,tags))
    const source=structuredClone(roads)
    for(const f of surfaceRoads(roads,521)){
      const type=finish(f)
      const region=['track','unclassified','motorway'].includes(highway)?rural:urban
      region.add(type)
      const red=groundInk(roadInk(f.tags,f.roadSurface))
      assert.ok(red>0&&red<255)
      codes.add(red)
      colours.add(lineColour(f.tags,f.roadSurface))
      if(highway==='motorway')assert.ok(!isLooseRoad(f.tags,f.roadSurface))
      if(highway==='track')assert.ok(isLooseRoad(f.tags,f.roadSurface))
    }
    assert.deepEqual(roads,source)
  }
  assert.deepEqual(new Set([...urban,...rural]),new Set(roadSurfaces))
  assert.ok(urban.size>=10&&rural.size>=10)
  assert.equal(codes.size,14)
  assert.equal(colours.size,14)
  assert.ok(!colours.has(undefined))
})

test('a generated motorway, its town streets and surrounding farms span every width and finish',()=>{
  const world=new World('Survey-8d8afa50')
  const fs=streetFeatures(world,centerBox([-6695,-23010],5000),14)
  const roads=fs.filter(f=>f.kind==='line'&&['motorway','trunk','primary','secondary','tertiary','unclassified',
    'residential','living_street','service','track'].includes(f.tags.highway))
  const sizes=new Set(roads.map(f=>width(f.tags)))
  assert.ok(roadWidths.every(w=>sizes.has(w)))
  assert.deepEqual(new Set(roads.map(finish)),new Set(roadSurfaces))
  assert.ok(roads.some(f=>f.tags.highway==='motorway'&&width(f.tags)===18))
  assert.ok(roads.some(f=>f.tags.highway==='track'&&finish(f)==='clay'))
})

test('a split road retains its finish through a bridge, speed changes and sector clips',()=>{
  const tags={highway:'secondary',surface:'asphalt',lanes:'2'}
  const fs=[line('avenue:0/part/0/limit/2',path,{...tags,maxspeed:'50'},{source:'avenue:0'}),
    line('avenue:1/bridge/500',path,{...tags,bridge:'yes'},{source:'avenue:1'}),
    line('avenue:2/part/700',path,{...tags,maxspeed:'80'}),line('avenue',path,tags)]
  for(let seed=1;seed<=24;seed++){
    const roads=surfaceRoads(fs,seed)
    const pieces=mapRecords(roads,centerBox([124,4],64))
    assert.equal(pieces.length,4)
    assert.ok(pieces.every(f=>finish(f)===finish(roads[0])))
    assert.deepEqual(pieces.map(f=>f.tags),fs.map(f=>f.tags))
  }
})

// Record the terrain worker's vector strokes without a browser or GPU.
test('four lane roads have continuous shoulders, a double centre and two dashed dividers',t=>{
  const strokes=[]
  globalThis.Path2D=class{
    points=[]
    moveTo(...p){this.points.push(p)}
    lineTo(...p){this.points.push(p)}
  }
  globalThis.OffscreenCanvas=class{
    getContext(){return this}
    save(){} restore(){} beginPath(){} setTransform(){} fillRect(){}
    setLineDash(d){this.dash=d}
    stroke(p){strokes.push({points:p.points,ink:this.strokeStyle,width:this.lineWidth,dash:this.dash,cap:this.lineCap})}
    getImageData(){return {data:new Uint8ClampedArray(64)}}
    isContextLost(){return true}
  }
  t.after(()=>{delete globalThis.OffscreenCanvas;delete globalThis.Path2D})
  const render=(x,road)=>{
    const origin=[x,0],box=centerBox(origin,64)
    strokes.length=0
    paint({origin,box,fs:[road],shadows:[],env:{biome:'grass'}},4)
    return strokes.slice()
  }
  const motorway=line('motorway',path,{highway:'motorway',lanes:'4',surface:'fresh_asphalt'})
  const a=render(0,motorway),b=render(128,motorway)
  assert.ok(a.some(s=>s.width===18))
  assert.ok(a.some(s=>s.width>14&&s.width<16&&s.ink.endsWith(',17)')))
  assert.ok(a.some(s=>s.width===.86&&s.ink.endsWith(',253)')))
  const dividers=a.filter(s=>s.dash.length)
  assert.equal(dividers.length,2)
  assert.ok(dividers[0].points[0][1]<-3&&dividers[1].points[0][1]>3)
  for(const [i,s] of b.filter(s=>s.dash.length).entries()){
    for(const [k,[x,z]] of s.points.entries()){
      assert.ok(Math.abs(x+128-dividers[i].points[k][0])<1e-7)
      assert.equal(z,dividers[i].points[k][1])
    }
  }
  // Keep the asphalt filled at a turn without painting a U across the junction.
  const approach=render(0,line('approach',path,{highway:'tertiary',lanes:'2',surface:'asphalt'}))
  const edge=approach.findIndex(s=>s.width>5&&s.ink.endsWith(',53)'))
  assert.ok(edge>0)
  assert.equal(approach[edge-1].cap,'round')
  assert.equal(approach[edge].cap,'butt')
  assert.equal(approach[edge+1].cap,'butt')
  const dirt=render(0,line('track',path,{highway:'unclassified',surface:'dirt'}))
  assert.ok(dirt.every(s=>!s.dash.length&&s.ink.endsWith(',128)')))
  assert.ok(dirt.some(s=>s.ink.includes(',146,')))
})
