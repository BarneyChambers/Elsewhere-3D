import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'
import {Land} from '../src/tiles.js'
import {centerBox,centroid,tile,inShape,surface,GRID,HALF,SIZE,lerp} from '../src/geo.js'
import {waterProfiles,waterHeight,localProfiles} from '../src/basins.js'
import {Space} from '../src/space.js'

const near=(a,b)=>assert(Math.abs(a-b)<.0005,a+' versus '+b)
test('an isolated Elsewhere water polygon traversing 400 m of relief is level across tiles and aerial LODs',()=>{
  const w=new World('Ember-Field'),land=new Land(w),r=land.relief,origin=[183538,1578385]
  const lake=w.query(centerBox(origin,225),19).find(f=>f.id==='pond/55/475')
  const outline=structuredClone(lake.p)
  const rim=lake.p.map(p=>r.height(...p))
  assert(Math.max(...rim)-Math.min(...rim)>400)
  const level=waterProfiles(r,[lake])[0].level
  assert(level>Math.min(...rim)&&level<Math.max(...rim))
  const space=new Space()
  const tiles=new Map()
  for(let i=tile(lake.box[0])-1;i<=tile(lake.box[2])+1;i++)for(let j=tile(lake.box[1])-1;j<=tile(lake.box[3])+1;j++){
    const t=land.generate(i,j,0)
    tiles.set(t.key,t);space.add(t)
    if(t.shore)for(let x=0;x<=SIZE;x+=4)for(let y=0;y<=SIZE;y+=4){
      const q=[t.origin[0]-HALF+x,t.origin[1]-HALF+y]
      if(inShape(q,lake))near(surface(t.heights,t.origin,...q),level)
    }
    const west=tiles.get((i-1)+':'+j),north=tiles.get(i+':'+(j-1)),stride=GRID+1
    for(let k=0;k<=GRID;k++){
      if(west)assert.equal(t.heights[k*stride],west.heights[k*stride+GRID])
      if(north)assert.equal(t.heights[k],north.heights[GRID*stride+k])
    }
  }
  // Sample actual metre-space waterline points, including at oblique corners.
  for(let j=0;j<lake.p.length;j++)for(const f of [0,.25,.5,.75]){
    const p=lerp(lake.p[j],lake.p[(j+1)%lake.p.length],f)
    near(space.height(p),level)
  }
  assert(space.water(origin))
  for(const offset of [-390,122,-1203]){
    const o=panoramaOrigin([origin[0],origin[1]+offset])
    const m=panorama(land,o,1024)
    let inside=0
    for(let i=0;i<m.position.length/3;i++){
      if(m.colour[4*i+3]>1)continue
      const p=[o[0]+m.position[3*i],o[1]+m.position[3*i+2]]
      if(inShape(p,lake)){near(m.position[3*i+1],level);inside++}
    }
    assert(inside>700)
  }
  assert.deepEqual(lake.p,outline)
})

test('an island keeps its dry centre, while its entire rim shares the shoreline height',()=>{
  const w=new World('Ember-Field'),land=new Land(w)
  const fs=w.query(centerBox([156594,1569511],364),19),lake=fs.find(f=>f.id==='pond/47/472')
  const island=lake.holes[0],p=centroid(island),space=new Space()
  const level=waterProfiles(land.relief,[lake])[0].level
  for(let i=tile(p[0])-1;i<=tile(p[0])+1;i++)for(let j=tile(p[1])-1;j<=tile(p[1])+1;j++)space.add(land.generate(i,j,0))
  assert(!space.water(p))
  assert(space.height(p)>level)
  for(const edge of island)near(space.height(edge),level)
})

test('coasts use sea level, tributary basins use the generator and channels keep their slope',()=>{
  const p=[[-36,-42],[36,-42],[36,42],[-36,42]]
  const area={id:'test',kind:'area',box:[-36,-42,36,42],p,tags:{natural:'water',water:'sea'}}
  const r={height:()=>439,w:{watercourseAt:()=>({id:'basin/2',elevation:88.7})}}
  const sea=waterProfiles(r,[area])
  assert.equal(waterHeight(sea,0,0,61),0)
  const basin={...area,centre:[0,0],id:'basin/2',tags:{natural:'water',water:'lake'}}
  const river={...area,id:'river/0',tags:{natural:'water',water:'river'}}
  const plans=waterProfiles(r,[basin,river])
  assert.equal(plans.length,1)
  near(waterHeight(plans,36,32,113),88.7)
  assert.equal(localProfiles(plans,centerBox([924,550],77)).length,0)
  assert.equal(waterHeight(plans,660,63,392),392)
})
