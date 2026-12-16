import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {canyonPoint,canyonSample} from '../Elsewhere/src/canyons.js'
import {add,dist,GRID,HALF,SIZE,sub,tile} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {depthAt} from '../src/swim.js'
import {habitat} from '../src/audio-field.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'

const world=new World('Halcyon'),land=new Land(world)
function load(space,p){
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  return space.get(p)
}

test('walk the entire dry wash and its trail through streamed sectors with solid sides and open ends',()=>{
  const site=world.canyon('slot'),space=new Space()
  for(const lateral of [0,1.12]){
    let prev
    for(let along=-site.half;along<=site.half;along+=.5){
      const p=canyonPoint(site,along,lateral),d=load(space,p),y=space.height(p)
      assert.ok(Math.abs(y-world.groundAt(...p))<.12)
      assert.equal(space.solid(p,y,.38),false)
      assert.equal(space.water(p),false)
      assert.ok(!d.shore||!d.shore[Math.floor(p[0]-d.origin[0]+HALF)+Math.floor(p[1]-d.origin[1]+HALF)*SIZE])
      if(prev){
        const end=space.move(prev,sub(p,prev),space.ground(prev))
        assert.ok(dist(end,p)<.001,'blocked at '+along+' m')
      }
      prev=p
    }
  }
  assert.ok(space.sectors.size>=6)
  assert.equal(habitat({space,p:site.p}).pool,undefined)
  const wash=space.get(site.p).features.find(f=>f.canyon?.part==='wash')
  assert.equal(wash.canyon.id,site.id)
  assert.equal(wash.canyon.axis,undefined)
  assert.equal(wash.tags.intermittent,'yes')
  for(const side of [-1,1]){
    const p=site.p,h=space.height(p),rim=add(p,site.v,side*site.width)
    load(space,rim)
    assert.ok(space.cast(p,h+1.6,rim,h+1.6)<1)
    const end=space.move(p,sub(rim,p),h),s=canyonSample(site,...end)
    assert.ok(Math.abs(s.lateral)<s.width/2)
  }
  for(const d of space.sectors.values()){
    const east=space.get(add(d.origin,[1,0],SIZE)),south=space.get(add(d.origin,[0,1],SIZE))
    for(let i=0;i<=GRID;i++){
      if(east)assert.equal(d.heights[i*(GRID+1)+GRID],east.heights[i*(GRID+1)])
      if(south)assert.equal(d.heights[GRID*(GRID+1)+i],south.heights[i])
    }
  }
})

test('the gorge retains its flowing river, swimmable channel and dry destinations',()=>{
  const site=world.canyon('gorge'),space=new Space()
  for(const along of [-527,0,577]){
    const p=canyonPoint(site,along),s=canyonSample(site,...p)
    for(const side of [-1,1]){
      const bank=add(p,site.v,side*(s.width/2+4)),inside=add(p,site.v,side*(s.width/2-2))
      load(space,bank)
      load(space,inside)
      assert.equal(space.water(bank),false)
      assert.ok(space.water(inside))
    }
    const d=load(space,p),c=d.channels.find(f=>f.id===site.channel)
    assert.equal(c.widths.length,c.p.length)
    assert.equal(depthAt(space,p),1)
    assert.ok(Math.abs(space.height(p)-world.watercourseAt(...p).elevation)<.01)
    assert.ok(d.shore[Math.floor(p[0]-d.origin[0]+HALF)+Math.floor(p[1]-d.origin[1]+HALF)*SIZE])
  }
  const stops=world.canyonDestinations()
  assert.equal(stops.length,6)
  for(const {feature,p} of stops){
    const d=load(space,p)
    assert.ok(d.features.find(f=>f.id===feature.id))
    assert.equal(space.water(p),false)
    assert.equal(space.solid(p,space.ground(p),.38),false)
    assert.ok(Math.abs(space.height(p)-world.groundAt(...p))<.12)
  }
})

test('airborne views follow the surveyed slot and gorge out to the tapered ends',()=>{
  for(const kind of ['slot','gorge']){
    const site=world.canyon(kind),origin=panoramaOrigin(site.p),m=panorama(land,origin,256)
    let rock=0,river=0
    for(let i=0;i<m.colour.length/4;i++){
      const material=m.colour[i*4+3]
      if(material!==1&&material!==(kind==='slot'?254:255))continue
      const p=[m.position[i*3]+origin[0],m.position[i*3+2]+origin[1]],s=canyonSample(site,...p)
      if(!s||s.weight<=.02||Math.abs(s.lateral)>s.wall)continue
      assert.equal(material===1,kind==='gorge'&&Math.abs(s.lateral)<=s.width/2)
      if(material===1)river++
      else rock++
      if(i%13===0)assert.ok(Math.abs(m.position[i*3+1]-world.groundAt(...p))<.001)
    }
    assert.ok(rock>400)
    assert.equal(river>0,kind==='gorge')
  }
})
