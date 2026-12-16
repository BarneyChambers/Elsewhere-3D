import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {islandsIn} from '../Elsewhere/src/isles.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {islandSkyline} from '../src/isle-skyline.js'
import {coastPosition,coastDisplay,lapTime} from '../src/coast-run.js'
import {trackDrive,restoreRuns} from '../src/road-tests.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {tile,dist,sub,turn,heading,lerp,clamp,facing} from '../src/geo.js'

const card=JSON.parse(readFileSync(new URL('../assets/postcards/underway.json',import.meta.url)))
const world=new World(card.seed),land=new Land(world)
const site=islandsIn(world,world.earth.isles.box).find(s=>s.id==='isles/meridian')
const roads=site.features.filter(f=>f.isle.loop),total=roads[0].isle.loop.metres
const cache=new Map()

function load(g,p){
  for(let i=tile(p[0]-21);i<=tile(p[0]+21);i++)for(let j=tile(p[1]-21);j<=tile(p[1]+21);j++){
    const key=i+':'+j
    if(g.space.sectors.has(key))continue
    if(!cache.has(key)){
      const d=land.generate(i,j,0)
      for(const f of d.features.filter(f=>f.isle?.loop)){
        const marks=f.isle.loop.marks
        assert.equal(marks.length,f.p.length)
        for(let k=1;k<marks.length;k++)
          assert(Math.abs(Math.abs(marks[k]-marks[k-1])-dist(f.p[k-1],f.p[k]))<.0001)
      }
      for(const kind of ['base','near','glass','mask'])delete d[kind]
      cache.set(key,d)
    }
    g.integrate(structuredClone(cache.get(key)))
  }
}
function point(at){
  const d=(at%total+total)%total
  for(const f of roads){
    const ds=f.isle.loop.marks
    if((ds.at(-1)-d)*(ds[0]-d)>0)continue
    for(let i=1;i<ds.length;i++){
      const t=(d-ds[i-1])/(ds[i]-ds[i-1])
      if(t>=0&&t<=1)return {p:lerp(f.p[i-1],f.p[i],t),f}
    }
  }
  assert.fail('No part of S1 carries '+at)
}
function start(direction,at){
  const config=structuredClone(card)
  const g=new Game(config,{mode:'explore',nonce:config.nonce,saved:config}),v=g.vehicles[g.driving]
  const {p,f}=point(at??-71*direction),yaw=direction*Math.PI/2
  Object.assign(v,{p,y:structureAt(f.structure,p),yaw,u:facing(yaw)})
  g.p=p.slice();g.camYaw=g.yaw=yaw;g.y=v.y
  load(g,p)
  g.reindex()
  trackDrive(g,v,0)
  return {g,v}
}

// Apply only the normal driving controls, never the pose. The steering
// target is a point about 24 m ahead. In the keyboard run a key press
// lasts 200 ms or more, even when the simulation steps much faster.
for(const direction of [1,-1])test('S1 can be lapped on '+(direction===1?'keys':'analogue input')+' and its best survives a save',()=>{
  const {g,v}=start(direction)
  const hz=30,dt=1/hz
  let peak=0,keys,slip=0,bends=0
  for(let tick=0;tick<hz*128&&!v.runs?.coast;tick++){
    if(tick%3===0)load(g,v.p)
    const pos=coastPosition(g,v)
    assert(pos,'left S1 at '+v.p)
    const way=point(pos.at).f
    const aim=point(pos.at+direction*(.42*g.speed+11)).p
    const error=turn(v.yaw,heading(sub(aim,v.p)))
    const steer=clamp(12.3*error-1.51*(v.spin||0),-1,1)
    const bend=way.isle.bend||point(pos.at+direction*156).f.isle.bend
    const gas=clamp(.28+((bend?115:215)-g.speed*3.6)*.21,-1,1)
    if(direction===-1)keys={pad:{gas,steer}}
    else if(tick%6===0)keys={w:gas>.15,s:gas<-.25,a:steer<-.5,d:steer>.5}
    g.tick++;g.time+=dt;g.motor(keys,dt)
    trackDrive(g,v,dt)
    peak=Math.max(peak,g.speed*3.6)
    slip=Math.max(slip,Math.abs(Math.atan2(v.lateral,v.v))*180/Math.PI)
    if(way.isle.bend&&g.speed*3.6>108)bends++
    assert.equal(v.hp,100)
    assert.equal(v.surface,'asphalt')
    assert(!v.airborne)
  }
  assert(peak>175&&slip<3.5&&bends>hz*35)
  const r=v.runs.coast
  assert(r.value>85&&r.value<110)
  assert.equal(r.direction,direction)
  assert.equal(r.splits.length,3)
  assert(r.splits.every((s,i)=>s>(r.splits[i-1]||0)&&s<r.value))
  assert(r.line.length<=64&&dist(r.line.at(-1),r.line[0])<3)
  assert(coastDisplay(g.roadClock).includes('Personal best'))
  const save=validateSurvivor(g.snapshot(),card.seed)
  assert(!save.roadClock)
  const restored=new Game(save,{mode:save.mode,nonce:save.nonce,saved:save})
  assert.deepEqual(restored.vehicles[v.id].runs.coast,r)
})

test('the S1 timer follows the tunnel height, rejects shortcuts and cannot be finished by rocking over the line',()=>{
  const {g,v}=start(1,-1)
  const update=(d,above=false)=>{
    const {p,f}=point(d)
    load(g,p)
    v.p=p;v.v=20;v.y=above?12:structureAt(f.structure,p)
    trackDrive(g,v,.1)
  }
  for(const d of [1,-1,1,-1,1])update(d)
  assert(g.roadClock.lap)
  assert(!v.runs?.coast)
  update(500)
  assert(!g.roadClock.lap)
  update(502,true)
  assert.equal(coastPosition(g,v),undefined)
  update(-3);update(-1);update(1)
  v.hp--;update(3)
  assert(!g.roadClock.lap)
  update(-3);update(-1);update(1)
  v.p=[v.p[0],v.p[1]+8]
  trackDrive(g,v,.1)
  assert(!g.roadClock.lap&&!v.runs?.coast)
})

test('the distant shell follows the tunnel lane without an end wall or sky gap',()=>{
  const f=roads.find(r=>r.isle.role==='bore')
  const vertices=[],indices=[]
  islandSkyline([{features:[f]}],site.o,(...v)=>vertices.push(v)-1,indices)
  // The two visible ends stay open. A transverse cut through the middle
  // of every straight section must touch both walls, the road and roof.
  for(let i=1;i<f.p.length;i++){
    const x=(f.p[i-1][0]+f.p[i][0])/2-site.o[0],z=f.p[0][1]-site.o[1]
    const edge=new Set()
    for(let j=0;j<indices.length;j+=3){
      const tri=indices.slice(j,j+3).map(n=>vertices[n])
      assert(tri.every(v=>v.every(Number.isFinite)))
      assert(tri.some(v=>v[0]!==tri[0][0]))
      if(!tri.some(v=>v[0]>x)||!tri.some(v=>v[0]<x))continue
      if(tri.every(v=>v[2]===z-f.isle.width/2))edge.add('left')
      if(tri.every(v=>v[2]===z+f.isle.width/2))edge.add('right')
      if(tri.every(v=>v[1]<5.1))edge.add('road')
      if(tri.every(v=>v[1]>10))edge.add('roof')
    }
    assert.equal(edge.size,4)
  }
})

test('the distance to the west portal counts down along the lane in front of you',()=>{
  for(const direction of [1,-1]){
    const {g,v}=start(direction,-70*direction)
    assert(coastDisplay(g.roadClock).includes('70 m'))
    v.u=facing(-v.yaw)
    trackDrive(g,v,0)
    assert(coastDisplay(g.roadClock).includes(Math.round(total-70)+' m'))
    delete v.y
    assert.equal(coastPosition(g,v),undefined)
  }
})

test('lap records validate splits and display rounded minutes',()=>{
  assert.equal(lapTime(59.999),'1:00.00')
  const v={runs:{coast:{value:80,direction:1,splits:[10,25,24],day:1,setup:[0,0,0,0,0],line:[[1,1],[1,2]]}}}
  const r=v.runs.coast
  for(const bad of [r,{...r,direction:'1',splits:[10,25,72]},{...r,splits:Array(3)}]){
    v.runs={coast:bad}
    restoreRuns(v)
    assert(!v.runs)
  }
  v.runs={coast:{...r,splits:[10,25,72]}}
  restoreRuns(v)
  assert.deepEqual(v.runs.coast.splits,[10,25,72])
})

test('a driver resumes on the bridge or in the tunnel even when the separate walking floor is missing',()=>{
  for(const position of [2770,386]){
    const {g,v}=start(1,position)
    const save=g.snapshot()
    assert(save.floor)
    for(const legacy of [false,true]){
      const state=structuredClone(save)
      if(legacy)delete state.floor
      const game=new Game(state,{mode:'explore',nonce:state.nonce,saved:state})
      load(game,state.p)
      game.readyAtSpawn(true)
      assert(!game.swimming,'swimming at '+position+' legacy '+legacy)
      assert.equal(game.y,v.y)
      assert.equal(game.y,game.vehicles[game.driving].y)
      assert.equal(game.snapshot().floor.id,save.floor.id)
    }
  }
})
