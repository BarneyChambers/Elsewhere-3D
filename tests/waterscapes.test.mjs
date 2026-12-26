import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {World,sampleWaterscape} from '../Elsewhere/src/index.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {Game} from '../src/game.js'
import {inspect} from '../src/inspection.js'
import {localWaterStage} from '../src/map.js'
import {boatWater} from '../src/boat-water.js'
import {depthAt} from '../src/swim.js'
import {surveyBanks,paintBanks,surveyBand} from '../src/waterscapes.js'
import {tile,centerBox,SIZE,HALF} from '../src/geo.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'

const w=new World('Halcyon'),land=new Land(w)
const visits=w.waterscapeDestinations()
const reach=i=>w.waterscapesIn(centerBox(visits[i].p,1))[0]
const save=id=>JSON.parse(readFileSync(new URL('../assets/postcards/'+id+'.json',import.meta.url)))
const newGame=s=>new Game(s,{mode:s.mode,nonce:s.nonce,saved:s})
const index=(d,p)=>Math.floor(p[1]-d.origin[1]+HALF)*SIZE+Math.floor(p[0]-d.origin[0]+HALF)

test('all eight Postcards have a dry, walkable start, local survey and matching height',()=>{
  assert.equal(visits.length,8)
  for(const {feature,p,name} of visits){
    const {code}=feature.waterscape
    const s=save(code==='flats'?'creeks':code)
    const g=newGame(s),d=land.generate(...p.map(tile),0)
    assert.equal(g.town,name)
    assert.deepEqual(g.p,p)
    assert.equal(g.snapshot().clock,s.clock)
    assert.equal(inspect(w,p).waterscape.code,code)
    assert.ok(transferList(d).includes(d.bands.buffer))
    g.space.add(d)
    assert.equal(g.space.water(p),false)
    assert.ok(!g.space.solid(p,g.space.ground(p),.38))
    assert.ok(Math.abs(w.groundAt(...p)-g.space.ground(p))<.1,name)
    for(const minutes of [0,372,4320]){g.clock=minutes;assert.equal(g.space.water(p),false)}
  }
})

test('each tidal and river contour controls surface ink, navigation, movement and save restoration',()=>{
  let count=0
  for(const [site,period] of [[reach(0),8640],[reach(3),744]]){
    const g=newGame(save(period===744?'creeks':'plain'))
    g.clock=0
    for(const f of site.features){
      const {inundation,code,centre:p}=f.waterscape
      if(!inundation)continue
      count++
      const d=land.generate(...p.map(tile),0)
      const i=index(d,p)
      assert.ok(d.features.some(r=>r.id===f.id&&r.waterscape.inundation===inundation))
      const box=centerBox(d.origin,HALF)
      const banks=surveyBanks({box,waterscapes:[site]})
      const rgba=new Uint8Array(SIZE*SIZE*4)
      paintBanks(rgba,SIZE,banks)
      assert.equal(rgba[i*4+3],(period===744?3:110)+Math.round(100*inundation))
      assert.equal(rgba[i*4+3],surveyBand(d,p))
      g.space.add(d)
      const crossing=Math.asin(inundation**(period===744?.5:.125))*period/Math.PI
      const version=g.navVersion
      for(const t of [0,crossing-.1,crossing+.1,period/2,period-crossing-.1,period-crossing+.1,period]){
        g.clock=t
        const wet=t>=crossing&&t<=period-crossing
        assert.equal(g.space.water(p),wet,f.id)
        assert.equal(d.shore[i],wet?1:0)
        const depth=depthAt(g.space,p)
        const standing=boatWater(g.space,p)
        if(wet){
          assert.ok(standing.estimated)
          assert.ok(Math.abs(depth*.89-standing.depth)<1e-8)
          if(t===period/2)assert.equal(depth,.31)
          else assert.ok(depth>0&&depth<.05)
        }else{
          assert.equal(depth,0)
          assert.equal(standing,null)
        }
        assert.equal(localWaterStage(code,t).level>=inundation,wet)
      }
      assert.equal(g.navVersion,version+2)
      g.clock=period/2
      const resumed=newGame(g.snapshot())
      g.space.remove(d.key)
      assert.equal(g.space.wetlands.size,0)
      resumed.space.add(land.generate(...p.map(tile),0))
      assert.equal(resumed.space.water(p),true)
      g.clock=0
    }
  }
  assert.equal(count,9)
})

test('a Delta-2 field inspection identifies the surveyed side channel and excludes its dry bar',()=>{
  const world=new World('Delta-2'),land=new Land(world)
  const profile=world.riverProfile('floodplain/-3/3/thread0')
  const p=profile.points[Math.floor(profile.points.length*.5)].p
  const readings=Object.fromEntries(inspect(world,p).waterscape.facts)
  assert.equal(readings.Channel,profile.name)
  assert.equal(readings['Side channel length'],Math.round(profile.metres)+' m')
  assert.equal(readings['Fall along channel'],profile.fall.toFixed(2)+' m')
  const sector=land.generate(...p.map(tile),0,'explore')
  assert.ok(sector.features.some(f=>f.id===profile.id))
  const space=new Space()
  space.add(sector)
  assert.equal(space.water(p),true)
  const site=world.waterscapesIn(centerBox(p,1))[0]
  const dry=site.features.find(f=>f.waterscape.part==='bar').waterscape.centre
  assert.equal(Object.fromEntries(inspect(world,dry).waterscape.facts).Channel,undefined)
})

test('open channels stay wet and the shingle, dune and tombolo stay dry across sector seams',()=>{
  const space=new Space()
  for(const site of [reach(0),reach(3)])for(const f of site.features){
    const {part,centre:p}=f.waterscape
    if(!['thread','oxbow','bar','levee','tidal_channel','lagoon','tombolo','spit'].includes(part))continue
    const wet=!!sampleWaterscape(site,...p).water
    assert.equal(wet,['thread','oxbow','tidal_channel','lagoon'].includes(part))
    if(!space.get(p))space.add(land.generate(...p.map(tile),0))
    for(const t of [0,372,4320]){
      space.setWaterClock(t)
      assert.equal(space.water(p),wet,f.id)
    }
    const left=space.get(p),right=land.generate(tile(p[0])+1,tile(p[1]),0)
    const n=Math.sqrt(left.heights.length)
    for(let z=0;z<n;z++)assert.ok(Math.abs(left.heights[z*n+n-1]-right.heights[z*n])<.001)
  }
})

test('the two banks agree on every shoreline corner across a worker seam',()=>{
  let wet=0,tidal=0,land=0
  for(const [id,axis,water] of [['estuary',0,5],['braids',0,3],['fjord',1,1]]){
    const origin=save(id).p.map(v=>tile(v)*SIZE)
    const next=origin.slice()
    next[axis]+=SIZE
    const [left,right]=[origin,next].map(p=>{
      const box=centerBox(p,HALF),d=surveyBanks({box,waterscapes:w.waterscapesIn(box)})
      const data=new Uint8Array(SIZE*SIZE*4)
      paintBanks(data,SIZE,d)
      return {bands:d.bands,data}
    })
    const stride=axis?1:SIZE,step=axis?SIZE:1
    for(let j=1;j<SIZE;j++){
      const a=j*stride+(SIZE-1)*step,b=j*stride
      const cells=[[left,a-stride],[right,b-stride],[left,a],[right,b]]
      const bands=cells.map(([tile,k])=>tile.bands[k]||1)
      if(bands.every(code=>code===bands[0]))continue
      for(const [i,[tile,k]] of cells.entries()){
        const code=bands[i],index=4*k,data=tile.data
        const slot=(axis?[3,1,2,0]:[3,2,1,0])[i]
        const packed=(data[index+1]&127)|((data[index+2]&1)<<7)
        const foreign=bands.filter(c=>c!==code).length
        assert.equal((packed>>(slot*2))&3,foreign,id+' '+j+' '+i)
        assert.equal(data[index+2]>=126,bands.includes(2))
        if(code===2){
          wet++
          assert.equal(data[index]>>3,5)
          assert.equal(data[index]&7,water)
          assert.ok(data[index+3]>=211&&data[index+3]<=254)
        }else if(code>2){
          tidal++
          assert.equal(data[index+3],code)
        }else{
          land++
          assert.equal(data[index+3],255)
        }
      }
    }
  }
  assert.ok(wet&&tidal&&land)
})

test('flight vertices carry matching tide and flood thresholds',()=>{
  for(const i of [2,7]){
    const {position,colour,origin}=panorama(land,panoramaOrigin(visits[i].p))
    let n=0
    const site=reach(i)
    for(let k=0;k<position.length/3;k+=7){
      const kind=colour[k*4+3]
      if(kind<80||kind>=252)continue
      const q=sampleWaterscape(site,origin[0]+position[k*3],origin[1]+position[k*3+2])
      assert.equal(kind-80,Math.round(100*q.inundation))
      assert.equal(colour[k*4+2]&1,i===2?1:0)
      n++
    }
    assert.ok(n>30)
  }
})
